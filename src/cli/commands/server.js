import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { styles } from '../io.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Start the MCP server for AI assistant integration
 * Spawns the actual MCP server process and handles its lifecycle
 * @returns {void}
 */
export function run() {
  const serverPath = join(__dirname, '..', '..', 'index.js');
  const child = spawn('node', [serverPath], {
    stdio: 'inherit'
  });

  child.on('error', (err) => {
    console.error(styles.error('Failed to start MCP server:'), err);
    process.exit(1);
  });

  child.on('exit', (code) => {
    if (code !== 0) {
      console.error(styles.error(`MCP server exited with code ${code}`));
      process.exit(code);
    }
  });
}
