import { updateDepsTool } from '../../tools/update-deps.js';
import { sanitizePath } from '../../utils/path-security.js';
import { fail, printToolResult, prompt, styles } from '../io.js';

/**
 * Update dependencies in Metalsmith plugin(s)
 * Uses npm outdated to find updates and npm install to apply them
 * @param {string} [userPath] - Plugin directory or parent directory containing plugins; asked for when missing
 * @param {Object} [options] - Update options
 * @param {boolean} [options.test=false] - Run tests after a successful update
 * @param {boolean} [options.major=false] - Include major version updates
 * @param {boolean} [options.dryRun=false] - Show what would change without touching anything
 * @returns {Promise<void>}
 */
export async function run(userPath, options = {}) {
  const { test = false, major = false, dryRun = false } = options;

  // Interactive mode if path is missing
  let target = userPath;
  if (!target) {
    console.log(styles.header('\nUpdate plugin dependencies\n'));

    const choice = await prompt('Update (A)ll plugins in current directory or specific (P)lugin?', 'A');

    if (choice.toLowerCase() === 'a' || choice.toLowerCase() === 'all') {
      target = '.';
    } else {
      target = await prompt('Plugin path', '.');

      if (!target) {
        console.error(styles.error('\nError: Plugin path is required'));
        process.exit(1);
      }
    }
  }

  // Sanitize the path to prevent traversal attacks
  target = sanitizePath(target, process.cwd());

  try {
    // Minor/patch only unless --major is passed
    printToolResult(await updateDepsTool({ path: target, major, dryRun, test }));
  } catch (error) {
    fail('Error updating dependencies:', error);
  }
}
