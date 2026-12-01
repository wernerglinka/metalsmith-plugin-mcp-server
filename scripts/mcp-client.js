/**
 * Shared helper for the MCP smoke scripts: starts the server over stdio
 * with the SDK's own client, so every script goes through the real
 * protocol handshake and schema validation.
 */

import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const serverPath = fileURLToPath(new URL('../src/index.js', import.meta.url));

/**
 * Run a smoke test against a live server inside a temporary directory.
 * Exits the process with 1 if the callback throws.
 *
 * @param {string} title - Shown in the output
 * @param {(ctx: {call: Function, tmpDir: string}) => Promise<void>} fn - Test body
 * @returns {Promise<void>}
 */
export async function smokeTest(title, fn) {
  console.log(`${title}\n`);
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mcp-smoke-'));
  const client = new Client({ name: 'smoke-test', version: '1.0.0' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverPath],
    // Scaffolded test plugins live in a temp directory; their initial commit
    // does not need a signature, and asking the signing agent for one would
    // make the smoke test wait for approval.
    env: { ...process.env, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'commit.gpgsign', GIT_CONFIG_VALUE_0: 'false' },
    stderr: 'ignore'
  });

  /**
   * Call a tool and return its text; throws when the tool reports an error.
   * @param {string} name - Tool name
   * @param {Object} args - Tool arguments
   * @returns {Promise<string>} Text of the first content block
   */
  const call = async (name, args) => {
    const result = await client.callTool({ name, arguments: args });
    const text = result.content?.[0]?.text ?? '';
    if (result.isError) {
      throw new Error(`${name} returned an error: ${text}`);
    }
    return text;
  };

  let failed = false;
  try {
    await client.connect(transport);
    await fn({ call, tmpDir });
    console.log('\n✅ Passed');
  } catch (error) {
    failed = true;
    console.error(`\n❌ Failed: ${error.message}`);
  } finally {
    await client.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
  process.exit(failed ? 1 : 0);
}
