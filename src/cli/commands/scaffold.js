import { pluginScaffoldTool } from '../../tools/plugin-scaffold.js';
import { sanitizePath } from '../../utils/path-security.js';
import { readUserConfig } from '../../utils/user-config.js';
import { fail, printToolResult, prompt, styles } from '../io.js';

/**
 * Scaffold a new Metalsmith plugin
 * Creates a complete plugin structure with all necessary files and configurations
 * @param {string} name - The name of the plugin (exact name as provided by user)
 * @param {string} description - What the plugin does (required)
 * @param {string} [userOutputPath] - The directory where the plugin will be created (uses config default if not provided)
 * @param {Object} [overrides] - Values from flags; each one beats .metalsmith-plugin-mcp
 * @param {string[]} [overrides.features] - Features to include
 * @param {string} [overrides.license] - License identifier
 * @param {string} [overrides.author] - Author as "Name <email>"
 * @param {string} [overrides.githubUser] - GitHub account for repository URLs
 * @returns {Promise<void>}
 */
export async function run(name, description, userOutputPath, overrides = {}) {
  // Interactive mode if parameters are missing
  if (!name) {
    console.log(styles.header('\nScaffold a new Metalsmith plugin\n'));
    name = await prompt('Plugin name');

    if (!name) {
      console.error(styles.error('\nError: Plugin name is required'));
      process.exit(1);
    }
  }

  if (!description) {
    description = await prompt('Plugin description');

    if (!description) {
      console.error(styles.error('\nError: Plugin description is required'));
      process.exit(1);
    }
  }

  const config = await readUserConfig();

  let outputPath = userOutputPath;
  if (!outputPath) {
    const defaultPath = config.outputPath || '.';
    // Only ask when someone can answer; scripts get the configured default.
    outputPath = process.stdin.isTTY ? await prompt('Output path', defaultPath) : defaultPath;
  }

  // Sanitize the output path to prevent traversal attacks
  outputPath = sanitizePath(outputPath || '.', process.cwd());

  try {
    const result = await pluginScaffoldTool({
      name,
      description,
      outputPath,
      features: overrides.features ?? config.features,
      author: overrides.author ?? config.author,
      githubUser: overrides.githubUser,
      license: overrides.license ?? config.license
    });

    printToolResult(result);
  } catch (error) {
    fail('Error scaffolding plugin:', error);
  }
}
