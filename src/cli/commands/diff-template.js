import { diffTemplateTool } from '../../tools/diff-template.js';
import { sanitizePath } from '../../utils/path-security.js';
import { fail, printToolResult, valueOrPrompt } from '../io.js';

/**
 * Diff a plugin against the current scaffold templates
 * @param {string} [userPath] - Plugin directory; asked for when missing
 * @param {string[]} [only] - Restrict the diff to these template or target paths
 * @returns {Promise<void>}
 */
export async function run(userPath, only) {
  const given = await valueOrPrompt(userPath, {
    header: 'Diff a plugin against scaffold templates',
    question: 'Plugin path',
    defaultValue: '.',
    label: 'Plugin path'
  });

  try {
    // Sanitize the path to prevent traversal attacks
    const path = sanitizePath(given, process.cwd());
    const result = await diffTemplateTool({ path, templates: only });

    printToolResult(result);
  } catch (error) {
    fail('Error running template diff:', error);
  }
}
