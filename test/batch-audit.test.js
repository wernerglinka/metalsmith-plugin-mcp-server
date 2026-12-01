/**
 * Tests for batch-audit against real plugin directories in a temp folder.
 */

import { strict as assert } from 'node:assert';
import { after, before, describe, it } from 'node:test';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { batchAudit } from '../src/tools/batch-audit.js';

describe('batch-audit', () => {
  let tmpDir;

  const addPlugin = async (name, scripts) => {
    const dir = path.join(tmpDir, 'plugins', name);
    await fs.mkdir(path.join(dir, 'src'), { recursive: true });
    await fs.writeFile(path.join(dir, 'package.json'), JSON.stringify({ name, version: '1.0.0', scripts }));
    await fs.writeFile(path.join(dir, 'src/index.js'), 'export default () => (files, ms, done) => done();\n');
    await fs.writeFile(path.join(dir, 'README.md'), `# ${name}\n`);
  };

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mcp-batch-'));
    await addPlugin('metalsmith-green', { test: 'echo "# pass 2"', lint: 'echo ok', 'format:check': 'echo ok' });
    await addPlugin('metalsmith-red', { test: 'echo "# fail 1" && exit 1', lint: 'exit 1', 'format:check': 'exit 1' });
    await addPlugin('not-a-plugin', { test: 'echo ok' });
    await fs.mkdir(path.join(tmpDir, 'empty'));
  });

  after(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('audits every plugin in the directory and summarises them', async () => {
    const report = JSON.parse(await batchAudit({ path: path.join(tmpDir, 'plugins'), output: 'json' }));

    assert.equal(report.summary.total, 2);
    assert.deepEqual(
      report.results.map((r) => r.pluginName),
      ['metalsmith-green', 'metalsmith-red']
    );

    const [green, red] = report.results;
    assert.equal(green.testsPassed, true);
    assert.equal(green.linting, true);
    assert.equal(red.testsPassed, false);
    assert.equal(red.linting, false);
    assert.equal(typeof green.validationScore, 'number');
  });

  it('renders a markdown table', async () => {
    const report = await batchAudit({ path: path.join(tmpDir, 'plugins'), output: 'markdown' });
    assert.ok(report.includes('# Batch Audit Report'));
    assert.ok(report.includes('| metalsmith-green |'));
  });

  it('reports when a directory holds no plugins', async () => {
    assert.equal(await batchAudit({ path: path.join(tmpDir, 'empty') }), 'No plugin directories found');
  });
});
