import { getTemplateTool } from '../../tools/get-template.js';
import { fail, printToolResult, prompt, styles } from '../io.js';

/**
 * Get specific template content
 * Retrieves the exact content of a specific template file
 * @param {string} [template] - Template name (e.g., "plugin/CLAUDE.md"); asked for when missing
 * @returns {Promise<void>}
 */
export async function run(template) {
  // Interactive mode if template is missing
  if (!template) {
    console.log(styles.header('\nGet template content\n'));
    console.log('Use "list-templates" to see all available templates.\n');
    console.log('Examples:');
    console.log('  plugin/CLAUDE.md        - AI development context');
    console.log('  configs/release-it.json - Release configuration');
    console.log('  configs/biome.json      - Biome lint + format configuration\n');

    template = await prompt('Template name (e.g., plugin/CLAUDE.md)');

    if (!template) {
      console.error(styles.error('\nError: Template name is required'));
      process.exit(1);
    }
  }

  try {
    printToolResult(await getTemplateTool({ template }));
  } catch (error) {
    fail('Error getting template:', error);
  }
}
