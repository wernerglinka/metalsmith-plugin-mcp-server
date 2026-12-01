import { auditPlugin } from '../../tools/audit-plugin.js';
import { sanitizePath } from '../../utils/path-security.js';
import { fail, valueOrPrompt } from '../io.js';

/**
 * Run comprehensive plugin audit
 * Runs validation, linting, formatting, tests, and coverage checks
 * @param {string} [userPath] - Path to the plugin directory to audit; asked for when missing
 * @param {boolean} [fix=false] - Whether to apply automatic fixes
 * @param {string} [outputFormat='console'] - Output format (console, json, markdown)
 * @returns {Promise<void>}
 */
export async function run(userPath, fix = false, outputFormat = 'console') {
  const given = await valueOrPrompt(userPath, {
    header: 'Run comprehensive plugin audit',
    question: 'Plugin path',
    defaultValue: '.',
    label: 'Plugin path'
  });

  try {
    // Sanitize the path to prevent traversal attacks
    const path = sanitizePath(given, process.cwd());
    const result = await auditPlugin({ path, fix, output: outputFormat });

    // Progress goes to stderr; the report itself is the only thing on stdout,
    // so `--output=json > report.json` yields a clean file.
    if (result) {
      console.log(result);
    }
  } catch (error) {
    fail('Error running plugin audit:', error);
  }
}
