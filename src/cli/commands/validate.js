import { validatePluginTool } from '../../tools/validate-plugin.js';
import { sanitizePath } from '../../utils/path-security.js';
import { fail, printToolResult, valueOrPrompt } from '../io.js';

/**
 * Validate an existing Metalsmith plugin
 * Checks the plugin against quality standards including structure, tests, docs, and configuration
 * @param {string} [userPath] - Path to the plugin directory to validate; asked for when missing
 * @param {boolean} [functional=false] - Also run the plugin's test and coverage scripts
 * @returns {Promise<void>}
 */
export async function run(userPath, functional = false) {
  const given = await valueOrPrompt(userPath, {
    header: 'Validate a Metalsmith plugin',
    question: 'Plugin path',
    defaultValue: '.',
    label: 'Plugin path'
  });

  try {
    // Sanitize the path to prevent traversal attacks
    const path = sanitizePath(given, process.cwd());
    const result = await validatePluginTool({ path, functional });

    printToolResult(result);
  } catch (error) {
    fail('Error validating plugin:', error);
  }
}
