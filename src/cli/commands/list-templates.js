import { listTemplatesTool } from '../../tools/list-templates.js';
import { fail, printToolResult } from '../io.js';

/**
 * List all available templates
 * Shows all templates that can be retrieved with get-template
 * @returns {Promise<void>}
 */
export async function run() {
  try {
    printToolResult(await listTemplatesTool());
  } catch (error) {
    fail('Error listing templates:', error);
  }
}
