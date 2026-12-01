import { promises as fs } from 'node:fs';
import path from 'node:path';
import chalk from 'chalk';
import { sanitizePath } from '../utils/path-security.js';
import { CONFIG_TEMPLATES, readConfigTemplate } from '../utils/config-templates.js';

/**
 * Generate configuration files following enhanced standards
 * @param {Object} args - Tool arguments
 * @param {string} args.outputPath - Output directory
 * @param {string[]} args.configs - Configuration files to generate
 * @returns {Promise<Object>} Tool response
 */
export async function generateConfigsTool(args) {
  const { outputPath: userPath = '.', configs = ['biome', 'editorconfig', 'gitignore'] } = args;

  // Sanitize the output path to prevent traversal attacks
  const outputPath = sanitizePath(userPath, process.cwd());

  const generated = [];
  const errors = [];

  try {
    // Ensure output directory exists
    await fs.mkdir(outputPath, { recursive: true });

    // Generate requested configs
    for (const config of configs) {
      try {
        const entry = CONFIG_TEMPLATES[config];
        if (!entry) {
          errors.push(`Unknown config type: ${config}`);
          continue;
        }
        await writeConfig(outputPath, config, entry.target);
        generated.push(entry.target);
      } catch (error) {
        errors.push(`Failed to generate ${config}: ${error.message}`);
      }
    }

    // Generate report
    const report = [chalk.bold('📝 Configuration Generation Report'), ''];

    if (generated.length > 0) {
      report.push(chalk.green.bold('Generated files:'));
      generated.forEach((file) => report.push(chalk.green(`  ✓ ${file}`)));
    }

    if (errors.length > 0) {
      report.push('');
      report.push(chalk.red.bold('Errors:'));
      errors.forEach((error) => report.push(chalk.red(`  ✗ ${error}`)));
    }

    report.push('');
    report.push('Next steps:');
    report.push('  1. Review the generated configuration files');
    report.push('  2. Adjust settings to match your project needs');
    report.push('  3. Run npm install to add any required dependencies');

    return {
      content: [
        {
          type: 'text',
          text: report.join('\n')
        }
      ]
    };
  } catch (error) {
    return {
      content: [
        {
          type: 'text',
          text: `Failed to generate configs: ${error.message}`
        }
      ],
      isError: true
    };
  }
}

/**
 * Write one config file from its canonical template. Existing files are
 * never overwritten.
 *
 * @param {string} outputPath - Directory to write into
 * @param {string} name - Config name (a CONFIG_TEMPLATES key)
 * @param {string} target - File name inside the plugin
 */
async function writeConfig(outputPath, name, target) {
  const configPath = path.join(outputPath, target);

  try {
    await fs.access(configPath);
    throw new Error(`${target} already exists`);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }

  await fs.writeFile(configPath, await readConfigTemplate(name));
}
