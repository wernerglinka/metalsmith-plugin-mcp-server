/**
 * Child-process runner shared by every tool that executes a plugin's npm
 * scripts. Asynchronous, so a slow test suite never blocks the MCP server's
 * event loop, and bounded, so a hanging one cannot stall it forever.
 */

import { spawn } from 'node:child_process';

/** Default limit for a single command. */
export const DEFAULT_TIMEOUT_MS = 60_000;

/**
 * Run a command and capture its output. Never rejects: failures, including
 * a missing binary and a timeout, are reported in the result.
 *
 * @param {string} command - Executable to run
 * @param {string[]} args - Arguments, passed without a shell
 * @param {string} cwd - Working directory
 * @param {Object} [options]
 * @param {number} [options.timeoutMs] - Kill the command after this long
 * @returns {Promise<{success: boolean, code: number|null, stdout: string, stderr: string, timedOut: boolean}>}
 */
export function runCommand(command, args, cwd, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let timedOut = false;

    child.stdout.on('data', (data) => {
      stdout += data.toString();
    });
    child.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
    }, timeoutMs);

    child.on('error', (error) => {
      clearTimeout(timer);
      resolve({ success: false, code: null, stdout, stderr: stderr || error.message, timedOut });
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      if (timedOut) {
        const seconds = Math.round(timeoutMs / 1000);
        resolve({ success: false, code, stdout, stderr: `Command timed out after ${seconds} seconds`, timedOut });
        return;
      }
      resolve({ success: code === 0, code, stdout, stderr, timedOut });
    });
  });
}
