#!/usr/bin/env node

/**
 * Smoke test for the plugin-scaffold tool over MCP: scaffolds a plugin
 * with every feature and checks the files each feature needs.
 */

import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { smokeTest } from './mcp-client.js';

const EXPECTED_FILES = [
  'package.json',
  'README.md',
  'CLAUDE.md',
  'src/index.js',
  'src/processors/async.js',
  'src/workers/pool.js',
  'src/metadata/generator.js',
  'test/index.test.js'
];

smokeTest('🚀 Testing plugin-scaffold tool...', async ({ call, tmpDir }) => {
  console.log(
    await call('plugin-scaffold', {
      name: 'metalsmith-smoke-plugin',
      description: 'A plugin created by the smoke test',
      features: ['async-processing', 'background-processing', 'metadata-generation'],
      outputPath: tmpDir
    })
  );

  const pluginPath = path.join(tmpDir, 'metalsmith-smoke-plugin');
  for (const file of EXPECTED_FILES) {
    await fs.access(path.join(pluginPath, file)).catch(() => assert.fail(`${file} was not created`));
  }
  console.log(`\n📁 ${EXPECTED_FILES.length} expected files present`);
});
