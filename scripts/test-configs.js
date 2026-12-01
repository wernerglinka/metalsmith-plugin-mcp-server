#!/usr/bin/env node

/**
 * Smoke test for the configs tool over MCP: generates configuration files
 * and checks that exactly the requested ones exist.
 */

import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import { smokeTest } from './mcp-client.js';

smokeTest('⚙️  Testing configs tool...', async ({ call, tmpDir }) => {
  console.log(await call('configs', { outputPath: tmpDir, configs: ['biome', 'gitignore', 'release-it'] }));

  const files = (await fs.readdir(tmpDir)).sort();
  assert.deepEqual(files, ['.gitignore', '.release-it.json', 'biome.json']);

  console.log('\n📄 Configuration files created:');
  for (const file of files) {
    console.log(`  - ${file}`);
  }
});
