import { promises as fs } from 'node:fs';
import path from 'node:path';
import { installClaudeMdTool } from '../../tools/install-claude-md.js';
import { sanitizePath } from '../../utils/path-security.js';
import { fail, printToolResult, prompt, styles } from '../io.js';

/**
 * Install CLAUDE.md into a plugin directory. The work is done by the same
 * tool the MCP server exposes; the CLI only adds a confirmation prompt
 * before changing an existing file from a terminal.
 * @param {string} [userPath='.'] - Path where to install CLAUDE.md
 * @param {Object} [options] - Installation options
 * @param {boolean} [options.replace=false] - Force full replacement instead of smart merge
 * @param {boolean} [options.dryRun=false] - Show what would be changed without making changes
 * @returns {Promise<void>}
 */
export async function run(userPath = '.', options = {}) {
  const { replace = false, dryRun = false } = options;

  try {
    const targetPath = sanitizePath(userPath || '.', process.cwd());

    const exists = await fs.access(path.join(targetPath, 'CLAUDE.md')).then(
      () => true,
      () => false
    );

    // Ask before merging into an existing file, but only when someone is
    // there to answer; scripts and AI assistants run without a TTY.
    if (exists && !replace && !dryRun && process.stdin.isTTY) {
      const answer = await prompt('Merge the MCP Server Integration section into the existing CLAUDE.md? (Y/n)');
      if (['n', 'no'].includes(answer.toLowerCase())) {
        console.log(styles.info('Installation cancelled'));
        return;
      }
    }

    printToolResult(await installClaudeMdTool({ path: targetPath, replace, dryRun }));
  } catch (error) {
    fail('Error installing CLAUDE.md:', error);
  }
}
