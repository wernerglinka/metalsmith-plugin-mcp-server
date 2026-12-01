import { batchAudit } from '../../tools/batch-audit.js';
import { sanitizePath } from '../../utils/path-security.js';
import { fail, valueOrPrompt } from '../io.js';

/**
 * Run batch audit on multiple plugins
 * Finds and audits all plugins in a directory, providing summary report
 * @param {string} [userPath] - Path to search for plugin directories; asked for when missing
 * @param {boolean} [fix=false] - Whether to apply automatic fixes
 * @param {string} [outputFormat='console'] - Output format (console, json, markdown)
 * @returns {Promise<void>}
 */
export async function run(userPath, fix = false, outputFormat = 'console') {
  const given = await valueOrPrompt(userPath, {
    header: 'Run batch audit on multiple plugins',
    question: 'Search path',
    defaultValue: '.',
    label: 'Search path'
  });

  try {
    // Sanitize the path to prevent traversal attacks
    const path = sanitizePath(given, process.cwd());
    const result = await batchAudit({ path, fix, output: outputFormat });

    // Progress goes to stderr; the report itself is the only thing on stdout,
    // so `--output=json > report.json` yields a clean file.
    if (result) {
      console.log(result);
    }
  } catch (error) {
    fail('Error running batch audit:', error);
  }
}
