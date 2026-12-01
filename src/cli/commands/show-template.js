import { showTemplateTool } from '../../tools/show-template.js';
import { fail, printToolResult, prompt, styles } from '../io.js';

const VALID_TEMPLATES = ['release-it', 'package-scripts', 'biome', 'gitignore', 'editorconfig'];

/**
 * Show recommended configuration templates
 * Displays the recommended configuration for various file types
 * @param {string} [template] - Template type to display; asked for when missing
 * @returns {Promise<void>}
 */
export async function run(template) {
  // Interactive mode if template is missing
  if (!template) {
    console.log(styles.header('\nShow configuration template\n'));
    console.log('Available templates:');
    console.log('  release-it      - .release-it.json with secure GitHub token handling');
    console.log('  package-scripts - package.json scripts for secure releases');
    console.log('  biome           - biome.json unified lint + format config');
    console.log('  gitignore       - .gitignore for Metalsmith plugins');
    console.log('  editorconfig    - .editorconfig for consistent coding style\n');

    template = await prompt('Template type');

    if (!template) {
      console.error(styles.error('\nError: Template type is required'));
      process.exit(1);
    }
  }

  if (!VALID_TEMPLATES.includes(template)) {
    console.error(styles.error(`\nError: Invalid template type. Valid options: ${VALID_TEMPLATES.join(', ')}`));
    process.exit(1);
  }

  try {
    printToolResult(await showTemplateTool({ template }));
  } catch (error) {
    fail('Error showing template:', error);
  }
}
