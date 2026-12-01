import { promises as fs } from 'node:fs';
import path from 'node:path';
import chalk from 'chalk';
import { sanitizePath } from '../utils/path-security.js';
import { findPluginDirectories, readPackageJson } from '../utils/plugin-discovery.js';
import { runCommand } from '../utils/run-command.js';

/** npm installs and test suites can be slow; allow five minutes each. */
const NPM_TIMEOUT_MS = 300_000;

/**
 * Update dependencies using npm's built-in commands
 * @param {Object} args - Tool arguments
 * @param {string} args.path - Plugin directory path or parent directory
 * @param {boolean} args.major - Include major version updates
 * @param {boolean} args.dryRun - Show what would be updated without making changes
 * @param {boolean} args.test - Run the plugin's tests after a successful update
 * @returns {Promise<Object>} Tool response
 */
export async function updateDepsTool(args) {
  const { path: userPath = '.', major = false, dryRun = false, test = false } = args;

  // Sanitize the target path to prevent traversal attacks
  const targetPath = sanitizePath(userPath, process.cwd());

  const results = [];

  try {
    // Determine if we're processing a single plugin or multiple plugins
    const plugins = await findPlugins(targetPath);

    if (plugins.length === 0) {
      return {
        content: [
          {
            type: 'text',
            text: chalk.yellow(`No plugins found to update in: ${targetPath}`)
          }
        ]
      };
    }

    // Process each plugin
    for (const pluginPath of plugins) {
      const result = await updatePluginDeps(pluginPath, { major, dryRun });
      results.push(result);

      // The update itself runs `npm install <pkg>@<version>`, so node_modules
      // and the lockfile are already current; tests can run straight away.
      if (test && result.success && result.hasUpdates && !dryRun) {
        result.testResult = await runTests(pluginPath);
      }
    }

    // Generate report
    const report = generateUpdateReport(results);

    return {
      content: [
        {
          type: 'text',
          text: report
        }
      ]
    };
  } catch (error) {
    return {
      content: [
        {
          type: 'text',
          text: `Failed to update dependencies: ${error.message}`
        }
      ],
      isError: true
    };
  }
}

/**
 * Find plugin directories to process.
 *
 * A directory with a named package.json is treated as the single target,
 * whatever it is called: the user pointed at it explicitly. Otherwise its
 * immediate subdirectories are searched for Metalsmith plugins.
 *
 * @param {string} targetPath - Plugin directory or parent of plugins
 * @returns {Promise<string[]>} Plugin directories
 */
async function findPlugins(targetPath) {
  let stats;
  try {
    stats = await fs.stat(targetPath);
  } catch {
    throw new Error(`Cannot access path: ${targetPath}`);
  }
  if (!stats.isDirectory()) {
    return [];
  }

  const pkg = await readPackageJson(targetPath);
  if (pkg?.name) {
    return [targetPath];
  }
  return findPluginDirectories(targetPath);
}

/**
 * Get outdated dependencies using npm outdated
 *
 * @param {string} pluginPath - Plugin directory
 * @returns {Promise<{success: boolean, outdated: Object, error: string|null}>}
 */
async function getOutdatedDeps(pluginPath) {
  const { code, stdout, stderr } = await runCommand('npm', ['outdated', '--json'], pluginPath, {
    timeoutMs: NPM_TIMEOUT_MS
  });

  // npm outdated exits 1 when it finds outdated dependencies; that is the
  // expected result, not a failure.
  if (code !== 0 && code !== 1) {
    return { success: false, outdated: {}, error: stderr || 'Failed to check outdated dependencies' };
  }
  try {
    return { success: true, outdated: stdout ? JSON.parse(stdout) : {}, error: null };
  } catch (error) {
    return { success: false, outdated: {}, error: `Failed to parse npm outdated output: ${error.message}` };
  }
}

/**
 * Update dependencies for a single plugin
 */
async function updatePluginDeps(pluginPath, options) {
  const { major, dryRun } = options;
  const pluginName = path.basename(pluginPath);

  try {
    // First, check what's outdated
    const outdatedResult = await getOutdatedDeps(pluginPath);

    if (!outdatedResult.success) {
      return {
        plugin: pluginName,
        path: pluginPath,
        success: false,
        output: '',
        error: outdatedResult.error,
        hasUpdates: false
      };
    }

    const outdated = outdatedResult.outdated;
    const deps = Object.keys(outdated);

    if (deps.length === 0) {
      return {
        plugin: pluginName,
        path: pluginPath,
        success: true,
        output: 'All dependencies are up to date',
        error: '',
        hasUpdates: false
      };
    }

    // Filter dependencies based on major flag
    const depsToUpdate = [];
    const updateInfo = [];

    for (const dep of deps) {
      const info = outdated[dep];
      const current = info.current;
      const wanted = info.wanted;
      const latest = info.latest;

      // Determine if this is a major update
      const currentMajor = current ? parseInt(current.split('.')[0], 10) : 0;
      const latestMajor = latest ? parseInt(latest.split('.')[0], 10) : 0;
      const isMajor = latestMajor > currentMajor;

      if (major || !isMajor) {
        const targetVersion = major ? latest : wanted;
        if (targetVersion && targetVersion !== current) {
          depsToUpdate.push(`${dep}@${targetVersion}`);
          updateInfo.push(`${dep}: ${current} → ${targetVersion}${isMajor ? ' (major)' : ''}`);
        }
      } else if (wanted !== current) {
        // For non-major updates when major flag is false
        depsToUpdate.push(`${dep}@${wanted}`);
        updateInfo.push(`${dep}: ${current} → ${wanted}`);
      }
    }

    if (depsToUpdate.length === 0) {
      return {
        plugin: pluginName,
        path: pluginPath,
        success: true,
        output: major ? 'All dependencies are up to date' : 'No minor/patch updates available',
        error: '',
        hasUpdates: false
      };
    }

    // If dry run, just report what would be updated
    if (dryRun) {
      return {
        plugin: pluginName,
        path: pluginPath,
        success: true,
        output: updateInfo.join('\n'),
        error: '',
        hasUpdates: true,
        dryRun: true
      };
    }

    // Actually update the dependencies
    const updateResult = await runNpmUpdate(pluginPath, depsToUpdate);

    return {
      plugin: pluginName,
      path: pluginPath,
      success: updateResult.success,
      output: updateInfo.join('\n'),
      error: updateResult.error,
      hasUpdates: updateResult.success
    };
  } catch (error) {
    return {
      plugin: pluginName,
      path: pluginPath,
      success: false,
      output: '',
      error: error.message,
      hasUpdates: false
    };
  }
}

/**
 * How a dependency is currently declared in package.json.
 *
 * @param {string|undefined} range - Declared range, e.g. `^1.2.0`
 * @returns {'exact'|'tilde'|'caret'} Save style to keep on update
 */
export function saveStyle(range) {
  if (typeof range !== 'string') {
    return 'caret';
  }
  if (range.startsWith('~')) {
    return 'tilde';
  }
  return /^\d/.test(range) ? 'exact' : 'caret';
}

/** npm flags that reproduce each save style. */
const SAVE_FLAGS = {
  caret: ['--save-prefix=^'],
  tilde: ['--save-prefix=~'],
  exact: ['--save-exact']
};

/**
 * Install the given `name@version` specs, keeping the way each dependency
 * is declared: `^1.2.0` becomes `^1.3.0`, `~1.2.0` becomes `~1.2.5`, and an
 * exact pin stays an exact pin. npm takes one save style per run, so the
 * specs are grouped by style.
 *
 * @param {string} pluginPath - Plugin directory
 * @param {string[]} packages - `name@version` specs
 * @returns {Promise<{success: boolean, output: string, error: string}>}
 */
async function runNpmUpdate(pluginPath, packages) {
  const pkg = (await readPackageJson(pluginPath)) || {};
  const declared = { ...pkg.optionalDependencies, ...pkg.devDependencies, ...pkg.dependencies };

  const groups = Object.groupBy(packages, (spec) => saveStyle(declared[spec.slice(0, spec.lastIndexOf('@'))]));

  let output = '';
  for (const [style, specs] of Object.entries(groups)) {
    const { success, stdout, stderr } = await runCommand(
      'npm',
      ['install', ...specs, ...SAVE_FLAGS[style]],
      pluginPath,
      {
        timeoutMs: NPM_TIMEOUT_MS
      }
    );
    output += stdout;
    if (!success) {
      return { success: false, output, error: stderr };
    }
  }
  return { success: true, output, error: '' };
}

/**
 * Run tests in a plugin directory
 *
 * @param {string} pluginPath - Plugin directory
 * @returns {Promise<{success: boolean, output: string, error: string}>}
 */
async function runTests(pluginPath) {
  const { success, stdout, stderr } = await runCommand('npm', ['test'], pluginPath, { timeoutMs: NPM_TIMEOUT_MS });
  return { success, output: stdout, error: stderr };
}

/**
 * Generate update report
 */
function generateUpdateReport(results) {
  const lines = [chalk.bold('📦 Dependency Update Report'), ''];

  const failed = results.filter((r) => !r.success);
  const withUpdates = results.filter((r) => r.hasUpdates);
  const noUpdates = results.filter((r) => r.success && !r.hasUpdates);

  // Summary
  lines.push(chalk.bold('Summary:'));
  lines.push(`Total plugins processed: ${results.length}`);
  lines.push(`Plugins with updates: ${withUpdates.length}`);
  lines.push(`Plugins up-to-date: ${noUpdates.length}`);
  lines.push(`Failed: ${failed.length}`);
  lines.push('');

  // Plugins with updates
  if (withUpdates.length > 0) {
    lines.push(chalk.green.bold(`✅ Plugins with updates (${withUpdates.length}):`));
    withUpdates.forEach((result) => {
      lines.push(chalk.green(`  ${result.plugin}:`));

      // Display the updates
      const updateLines = result.output.split('\n');
      updateLines.forEach((line) => {
        if (line.trim()) {
          lines.push(`    ${line.trim()}`);
        }
      });

      if (result.dryRun) {
        lines.push(chalk.yellow('    (dry run - no changes made)'));
      }

      // Show test results if available
      if (result.testResult) {
        if (result.testResult.success) {
          lines.push(chalk.green('    ✓ Tests passed'));
        } else {
          lines.push(chalk.red('    ✗ Tests failed'));
          if (result.testResult.error) {
            lines.push(chalk.red(`      ${result.testResult.error}`));
          }
        }
      }

      lines.push('');
    });
  }

  // Plugins that are up-to-date
  if (noUpdates.length > 0) {
    lines.push(chalk.blue.bold(`ℹ️  Up-to-date plugins (${noUpdates.length}):`));
    noUpdates.forEach((result) => {
      lines.push(chalk.blue(`  ✓ ${result.plugin}`));
    });
    lines.push('');
  }

  // Failed plugins
  if (failed.length > 0) {
    lines.push(chalk.red.bold(`❌ Failed plugins (${failed.length}):`));
    failed.forEach((result) => {
      lines.push(chalk.red(`  ✗ ${result.plugin}: ${result.error}`));
    });
    lines.push('');
  }

  // Next steps
  if (withUpdates.length > 0) {
    const hasDryRun = results.some((r) => r.dryRun);
    const hasTestRun = results.some((r) => r.testResult);

    if (hasDryRun) {
      lines.push(chalk.bold('Next steps:'));
      lines.push('• Run without --dry-run to apply updates');
    } else {
      lines.push(chalk.bold('Next steps:'));
      lines.push('• Review the updates above; package.json and the lockfile are already updated');
      if (!hasTestRun) {
        lines.push('• Run tests in updated plugins to ensure compatibility');
      }
      lines.push('• Check for any breaking changes in major version updates');
    }
  }

  return lines.join('\n');
}
