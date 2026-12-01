/**
 * Plugin Scaffold Tool
 *
 * This tool generates a complete Metalsmith plugin structure with enhanced standards.
 * It creates everything needed for a professional plugin:
 * - Source code structure with proper organization
 * - Comprehensive test setup with fixtures
 * - Production-ready documentation
 * - Modern configuration files (ESLint, Prettier, etc.)
 * - Package.json with all necessary metadata
 *
 * The generated plugins follow patterns from high-quality plugins like
 * metalsmith-optimize-images, ensuring consistency and maintainability.
 */

import { promises as fs } from 'node:fs'; // File system operations (async/await style)
import path from 'node:path'; // Path manipulation utilities
import { fileURLToPath } from 'node:url'; // Convert import.meta.url to file path
import validateNpmPackageName from 'validate-npm-package-name'; // Validate npm package names
import chalk from 'chalk'; // Colored terminal output

// Our utility functions for template processing
import { copyTemplate } from '../utils/template.js';
import { generatePluginStructure } from '../utils/structure.js';
import { sanitizePath } from '../utils/path-security.js';
import { GITHUB_USER_PATTERN, authorName, resolveAuthor, resolveGithubUser } from '../utils/user-config.js';
import { runCommand } from '../utils/run-command.js';

// Get the directory containing this file (needed for finding templates)
const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Scaffold a new Metalsmith plugin with enhanced standards
 *
 * This is the main function that Claude calls when using the plugin-scaffold tool.
 * It validates inputs, creates the directory structure, and generates all files.
 *
 * @param {Object} args - Tool arguments from Claude
 * @param {string} args.name - Plugin name (exact name as provided by user)
 * @param {string} args.description - Required description of what the plugin does
 * @param {string[]} [args.features=[]] - Additional features to include
 * @param {string} [args.outputPath='.'] - Output directory path
 * @param {string} [args.author] - Plugin author; falls back to .metalsmith-plugin-mcp, then git config
 * @param {string} [args.githubUser] - GitHub account for repository URLs; falls back to .metalsmith-plugin-mcp, then git config github.user
 * @param {string} [args.license='MIT'] - Plugin license
 * @returns {Promise<Object>} MCP tool response object
 */
export async function pluginScaffoldTool(args) {
  // Extract arguments with defaults (ES6 destructuring with default values)
  const {
    name,
    features = ['async-processing'],
    outputPath = '.',
    license = 'MIT',
    description,
    author,
    githubUser
  } = args;

  // Validate required parameters
  if (!name) {
    return {
      content: [
        {
          type: 'text',
          text: 'Plugin name is required'
        }
      ],
      isError: true
    };
  }

  if (!description || description.trim() === '') {
    return {
      content: [
        {
          type: 'text',
          text: 'Plugin description is required. Please provide a meaningful description of what the plugin does.'
        }
      ],
      isError: true
    };
  }

  if (githubUser !== undefined && !GITHUB_USER_PATTERN.test(githubUser)) {
    return {
      content: [
        {
          type: 'text',
          text: `Invalid GitHub user "${githubUser}". Use the account or organisation name only, for example "octocat".`
        }
      ],
      isError: true
    };
  }

  // Validate features
  const validFeatures = ['async-processing', 'background-processing', 'metadata-generation'];
  const invalidFeatures = features.filter((feature) => !validFeatures.includes(feature));

  if (invalidFeatures.length > 0) {
    return {
      content: [
        {
          type: 'text',
          text: `Invalid features: ${invalidFeatures.join(', ')}\n\nValid features are:\n- async-processing: Adds batch processing and async capabilities\n- background-processing: Adds worker thread support for concurrent processing\n- metadata-generation: Adds metadata extraction and generation features\n\nExample: ["async-processing", "metadata-generation"]`
        }
      ],
      isError: true
    };
  }

  // Validate plugin name using npm's official validation
  const validation = validateNpmPackageName(name);
  if (!validation.validForNewPackages) {
    // Combine errors and warnings into a single array
    const errors = [...(validation.errors || []), ...(validation.warnings || [])];

    // Return an MCP error response
    return {
      content: [
        {
          type: 'text',
          text: `Invalid plugin name "${name}":\n${errors.join('\n')}`
        }
      ],
      isError: true // This tells Claude the operation failed
    };
  }

  // Warn if name doesn't follow Metalsmith convention, but don't enforce it
  let conventionWarning = '';
  if (!name.startsWith('metalsmith-')) {
    conventionWarning = `⚠️  Warning: Plugin name '${name}' doesn't follow the 'metalsmith-*' naming convention. Consider renaming to 'metalsmith-${name.replace(/^metalsmith-?/, '')}' for better discoverability.\n\n`;
  }

  // Sanitize the output path to prevent traversal attacks
  const safeOutputPath = sanitizePath(outputPath, process.cwd());

  // Construct the full path where the plugin will be created
  const pluginPath = path.join(safeOutputPath, name);

  try {
    // Check if directory already exists to avoid overwriting existing work
    try {
      await fs.access(pluginPath); // This throws if path doesn't exist

      // If we get here, the directory exists - that's an error
      return {
        content: [
          {
            type: 'text',
            text: `Directory ${pluginPath} already exists. Please remove it or choose a different name.`
          }
        ],
        isError: true
      };
    } catch {
      // Directory doesn't exist, which is what we want - proceed with creation
    }

    // Create the main plugin directory (recursive: true creates parent dirs if needed)
    await fs.mkdir(pluginPath, { recursive: true });

    // Generate directory structure based on plugin features
    // This creates the subdirectories like src/, test/, src/utils/, etc.
    const structure = generatePluginStructure(features);
    await createDirectoryStructure(pluginPath, structure);

    // Explicit author, else .metalsmith-plugin-mcp, else git config
    const resolvedAuthor = await resolveAuthor(author);
    const resolvedGithubUser = await resolveGithubUser(githubUser);

    // Prepare template data for rendering
    // These variables will be substituted into template files using {{variableName}} syntax
    const templateData = {
      pluginName: name, // Full plugin name
      name, // Alias used by CLAUDE.md.template, which install-claude-md also renders
      pluginNameShort: name.replace('metalsmith-', ''), // Short name without metalsmith prefix
      features, // Array of selected features
      functionName: toCamelCase(name.replace('metalsmith-', '')), // camelCase function name
      className: toPascalCase(name.replace('metalsmith-', '')), // PascalCase class name
      description: description.trim(),
      year: new Date().getFullYear(), // Current year for copyright
      license, // Use the license as-is
      author: resolvedAuthor, // npm "Name <email>" form, used in package.json
      authorName: authorName(resolvedAuthor), // Name only, used in the LICENSE copyright line
      githubUser: resolvedGithubUser, // Owner in the repository, bugs and badge URLs
      nodeVersion: process.versions.node, // Volta pin: the Node version the plugin was created with

      // Feature flags for conditional template rendering
      hasAsyncProcessing: features.includes('async-processing'),
      hasBackgroundProcessing: features.includes('background-processing'),
      hasMetadataGeneration: features.includes('metadata-generation'),

      // Helper functions for templates
      camelCase: toCamelCase
    };

    /*
     * The plugin generation process involves several steps:
     * 1. Copy and render template files (package.json, README.md, src/index.js, etc.)
     * 2. Generate configuration files (ESLint, Prettier, .gitignore, etc.)
     * 3. Initialize a git repository with an initial commit
     * 4. Generate a directory tree for display to the user
     */

    // Copy and render all template files with our data
    await copyTemplates(pluginPath, templateData);

    // Copy license file if requested
    if (license !== 'UNLICENSED') {
      await copyLicenseFile(pluginPath, license, templateData);
    } else {
      // Add a warning comment about UNLICENSED
      console.warn(chalk.yellow("\n⚠️  Note: UNLICENSED means 'All Rights Reserved'"));
      console.warn(chalk.yellow('   No one can use, copy, or distribute your code without explicit permission.'));
      console.warn(chalk.yellow('   Consider using an open source license like MIT for Metalsmith plugins.\n'));
    }

    // Generate modern configuration files (ESLint flat config, etc.)
    await generateConfigs(pluginPath);

    // Initialize git repository and make initial commit
    await initGitRepo(pluginPath);

    return {
      content: [
        {
          type: 'text',
          text: [
            conventionWarning,
            chalk.green(`✓ Successfully created ${name}`),
            '',
            `Plugin created at: ${path.resolve(pluginPath)}`,
            `Relative path: ${path.relative(process.cwd(), pluginPath)}`,
            `Working directory: ${process.cwd()}`,
            '',
            'Plugin structure created with the following key files:',
            '- src/index.js (main plugin file)',
            '- test/index.test.js (test suite)',
            '- package.json (package configuration)',
            '- README.md (documentation)',
            '- CLAUDE.md (AI development context)',
            '- docs/THEORY.md (theory-of-operations skeleton — fill in before first release)',
            '- .github/workflows/test.yml + test-matrix.yml + claude-code.yml',
            '- .github/dependabot.yml (weekly npm + actions updates)',
            '- biome.json (lint + format rules)',
            '',
            'Next steps:',
            `  cd ${path.relative(process.cwd(), pluginPath)}`,
            '  npm install',
            '  npm test',
            '  npm run lint',
            '',
            'Available scripts:',
            '  npm test         - Run tests',
            '  npm run coverage - Run tests with coverage',
            '  npm run lint     - Lint + format (biome check --write)',
            '  npm run format   - Format only (biome format --write)',
            '  npm run release:patch - Create a patch release',
            '',
            'Development workflow:',
            '  1. Make your changes in src/index.js',
            '  2. Add tests in test/index.test.js',
            '  3. Run npm test to verify functionality',
            '  4. Run npm run lint to check code style',
            '',
            'Happy coding!'
          ].join('\n')
        }
      ]
    };
  } catch (error) {
    // Clean up on error
    try {
      await fs.rm(pluginPath, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }

    return {
      content: [
        {
          type: 'text',
          text: `Failed to scaffold plugin: ${error.message}`
        }
      ],
      isError: true
    };
  }
}

/**
 * Create directory structure recursively
 */
async function createDirectoryStructure(basePath, structure) {
  for (const [name, content] of Object.entries(structure)) {
    const fullPath = path.join(basePath, name);

    if (typeof content === 'object' && content !== null) {
      await fs.mkdir(fullPath, { recursive: true });
      await createDirectoryStructure(fullPath, content);
    }
  }
}

/**
 * Copy and render template files
 */
async function copyTemplates(pluginPath, data) {
  const templatesDir = path.join(__dirname, '../../templates/plugin');

  // Copy common templates
  await copyTemplate(path.join(templatesDir, 'package.json.template'), path.join(pluginPath, 'package.json'), data);

  await copyTemplate(path.join(templatesDir, 'README.md.template'), path.join(pluginPath, 'README.md'), data);

  await copyTemplate(path.join(templatesDir, 'CLAUDE.md.template'), path.join(pluginPath, 'CLAUDE.md'), data);

  await copyTemplate(path.join(templatesDir, 'index.js.template'), path.join(pluginPath, 'src/index.js'), data);

  // Copy utility files
  await copyTemplate(
    path.join(templatesDir, 'utils/config.js.template'),
    path.join(pluginPath, 'src/utils/config.js'),
    data
  );

  // Copy the async processor when the async-processing feature is enabled.
  // index.js imports it via `import { processAsync } from './processors/async.js'`,
  // so it must exist whenever that import is rendered.
  if (data.hasAsyncProcessing) {
    await copyTemplate(
      path.join(templatesDir, 'processors/async.js.template'),
      path.join(pluginPath, 'src/processors/async.js'),
      data
    );
  }

  // Same reasoning for the other features: index.js imports these modules
  // whenever the matching feature flag is set.
  if (data.hasBackgroundProcessing) {
    await copyTemplate(
      path.join(templatesDir, 'workers/pool.js.template'),
      path.join(pluginPath, 'src/workers/pool.js'),
      data
    );
    await copyTemplate(
      path.join(templatesDir, 'workers/worker.js.template'),
      path.join(pluginPath, 'src/workers/worker.js'),
      data
    );
  }

  if (data.hasMetadataGeneration) {
    await copyTemplate(
      path.join(templatesDir, 'metadata/generator.js.template'),
      path.join(pluginPath, 'src/metadata/generator.js'),
      data
    );
  }

  // Copy test templates
  await copyTemplate(
    path.join(templatesDir, 'index.test.js.template'),
    path.join(pluginPath, 'test/index.test.js'),
    data
  );

  // Copy theory-of-operations doc skeleton
  await copyTemplate(path.join(templatesDir, 'docs/THEORY.md.template'), path.join(pluginPath, 'docs/THEORY.md'), data);

  // Copy test fixtures
  await copyTestFixtures(templatesDir, pluginPath, data);

  // Copy release script
  await copyTemplate(
    path.join(templatesDir, 'scripts/release.sh.template'),
    path.join(pluginPath, 'scripts/release.sh'),
    data
  );

  // Copy GitHub workflow files
  await copyGitHubWorkflows(pluginPath);

  // Make scripts executable
  await fs.chmod(path.join(pluginPath, 'scripts/release.sh'), 0o755);
}

/**
 * Copy GitHub workflow and config files for complementary CI/CD architecture.
 *
 * Three workflows ship by default:
 *   - test.yml         single-Node CI on push/PR; owns the coverage badge.
 *   - test-matrix.yml  multi-Node verification on PR only.
 *   - claude-code.yml  AI code review.
 *
 * Plus a Dependabot config under .github/dependabot.yml for weekly npm and
 * github-actions updates.
 */
async function copyGitHubWorkflows(pluginPath) {
  const workflowsDir = path.join(__dirname, '../../templates/workflows');
  const githubDir = path.join(__dirname, '../../templates/github');
  const targetWorkflowsDir = path.join(pluginPath, '.github/workflows');
  const targetGithubDir = path.join(pluginPath, '.github');

  await fs.mkdir(targetWorkflowsDir, { recursive: true });

  // Workflow and Dependabot files are copied verbatim, never rendered:
  // GitHub's own `${{ ... }}` expressions use the same delimiters as
  // Nunjucks and would be evaluated away (e.g. `${{ matrix.node-version }}`
  // becomes `$NaN`).
  const staticFiles = [
    [path.join(workflowsDir, 'test.yml.template'), path.join(targetWorkflowsDir, 'test.yml')],
    [path.join(workflowsDir, 'test-matrix.yml.template'), path.join(targetWorkflowsDir, 'test-matrix.yml')],
    [path.join(workflowsDir, 'claude-code.yml.template'), path.join(targetWorkflowsDir, 'claude-code.yml')],
    [path.join(githubDir, 'dependabot.yml.template'), path.join(targetGithubDir, 'dependabot.yml')]
  ];

  for (const [source, target] of staticFiles) {
    await fs.copyFile(source, target);
  }
}

/**
 * Copy test fixture files
 */
async function copyTestFixtures(templatesDir, targetDir, data) {
  const fixturesDir = path.join(templatesDir, 'fixtures');
  const targetFixturesDir = path.join(targetDir, 'test/fixtures');

  try {
    await copyFixtureTree(fixturesDir, targetFixturesDir, data);
  } catch (error) {
    // Fixtures are optional, don't fail if they don't exist
    console.error('Warning: Could not copy test fixtures:', error.message);
  }
}

/**
 * Recursively copy a fixture directory tree, rendering *.template files and
 * copying everything else verbatim. Recursion matters because fixtures nest
 * a `src/` subdirectory (Metalsmith's default source), e.g.
 * fixtures/basic/src/index.html — a flat copy would try to copyFile a
 * directory and fail.
 */
async function copyFixtureTree(sourceDir, targetDir, data) {
  await fs.mkdir(targetDir, { recursive: true });
  const entries = await fs.readdir(sourceDir, { withFileTypes: true });

  for (const entry of entries) {
    const sourcePath = path.join(sourceDir, entry.name);

    if (entry.isDirectory()) {
      await copyFixtureTree(sourcePath, path.join(targetDir, entry.name), data);
    } else {
      const targetPath = path.join(targetDir, entry.name.replace('.template', ''));
      if (entry.name.endsWith('.template')) {
        await copyTemplate(sourcePath, targetPath, data);
      } else {
        await fs.copyFile(sourcePath, targetPath);
      }
    }
  }
}

/**
 * Copy license file with template rendering
 */
async function copyLicenseFile(pluginPath, license, data) {
  const licensesDir = path.join(__dirname, '../../templates/licenses');
  const licenseTemplate = path.join(licensesDir, `${license}.template`);
  const targetPath = path.join(pluginPath, 'LICENSE');

  try {
    await copyTemplate(licenseTemplate, targetPath, data);
  } catch (error) {
    console.error(`Warning: Could not copy ${license} license template:`, error.message);
  }
}

/**
 * Generate configuration files
 */
async function generateConfigs(pluginPath) {
  const configsDir = path.join(__dirname, '../../templates/configs');

  // Copy configuration files
  const configs = [
    ['biome.json.template', 'biome.json'],
    ['.editorconfig.template', '.editorconfig'],
    ['.gitignore.template', '.gitignore'],
    ['.nvmrc.template', '.nvmrc'],
    ['release-it.json.template', '.release-it.json']
  ];

  for (const [source, target] of configs) {
    await fs.copyFile(path.join(configsDir, source), path.join(pluginPath, target));
  }
}

/** Limit for each git step. Signing a commit can wait on the user's approval. */
const GIT_TIMEOUT_MS = 60_000;

/**
 * Initialize a git repository with an initial commit. Optional: a failure
 * is reported on stderr and the scaffold still succeeds. Each step is
 * bounded, so a commit that waits on a locked signing agent cannot hang
 * the tool.
 *
 * @param {string} pluginPath - Plugin directory
 * @returns {Promise<void>}
 */
async function initGitRepo(pluginPath) {
  const steps = [['init'], ['add', '.'], ['commit', '-m', 'Initial commit']];

  for (const gitArgs of steps) {
    const { success, stderr } = await runCommand('git', gitArgs, pluginPath, { timeoutMs: GIT_TIMEOUT_MS });
    if (!success) {
      console.error(`Git setup stopped at "git ${gitArgs[0]}": ${stderr.trim()}`);
      return;
    }
  }
}

/**
 * Convert string to camelCase
 */
function toCamelCase(str) {
  return str
    .split('-')
    .map((word, index) => (index === 0 ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join('');
}

/**
 * Convert string to PascalCase
 */
function toPascalCase(str) {
  return str
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('');
}
