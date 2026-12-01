#!/usr/bin/env node

/**
 * Smoke test for the validate tool over MCP: scaffolds a plugin, validates
 * it, and checks that the report carries a score and no failures.
 */

import assert from 'node:assert/strict';
import path from 'node:path';
import { smokeTest } from './mcp-client.js';

smokeTest('🔍 Testing validate tool...', async ({ call, tmpDir }) => {
  await call('plugin-scaffold', {
    name: 'metalsmith-smoke-validate',
    description: 'A plugin created by the smoke test',
    outputPath: tmpDir
  });

  const report = await call('validate', { path: path.join(tmpDir, 'metalsmith-smoke-validate') });
  console.log(report);

  assert.match(report, /Quality score: \d+%/);
  assert.ok(!report.includes('Failed ('), 'a fresh scaffold must not have failed checks');
});
