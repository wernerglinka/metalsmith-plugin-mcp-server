/**
 * Tests for the small shared utilities: lcov reader, command runner and
 * plugin discovery.
 */

import { strict as assert } from 'node:assert';
import { after, before, describe, it } from 'node:test';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseLcovLineCoverage, readLcovCoverage } from '../src/utils/lcov.js';
import { runCommand } from '../src/utils/run-command.js';
import { findPluginDirectories, isMetalsmithPlugin } from '../src/utils/plugin-discovery.js';

describe('lcov reader', () => {
  it('sums LF and LH values across files', () => {
    const lcov = ['SF:a.js', 'LF:10', 'LH:5', 'end_of_record', 'SF:b.js', 'LF:30', 'LH:25', 'end_of_record'].join('\n');
    assert.equal(parseLcovLineCoverage(lcov), 75);
  });

  it('returns null when there are no executable lines', () => {
    assert.equal(parseLcovLineCoverage('TN:\n'), null);
  });

  it('returns null when the plugin has no lcov file', async () => {
    assert.equal(await readLcovCoverage(os.tmpdir()), null);
  });
});

describe('command runner', () => {
  it('captures output and exit code', async () => {
    const ok = await runCommand(process.execPath, ['-e', 'console.log("out"); console.error("err")'], process.cwd());
    assert.equal(ok.success, true);
    assert.equal(ok.stdout.trim(), 'out');
    assert.equal(ok.stderr.trim(), 'err');

    const bad = await runCommand(process.execPath, ['-e', 'process.exit(3)'], process.cwd());
    assert.equal(bad.success, false);
    assert.equal(bad.code, 3);
  });

  it('stops a command that exceeds its time limit', async () => {
    const started = Date.now();
    const result = await runCommand(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], process.cwd(), {
      timeoutMs: 300
    });
    assert.equal(result.success, false);
    assert.equal(result.timedOut, true);
    assert.match(result.stderr, /timed out/);
    assert.ok(Date.now() - started < 5000);
  });

  it('reports a missing executable instead of throwing', async () => {
    const result = await runCommand('definitely-not-a-real-binary', [], process.cwd());
    assert.equal(result.success, false);
    assert.ok(result.stderr.length > 0);
  });
});

describe('plugin discovery', () => {
  let tmpDir;

  const addPackage = async (dir, pkg) => {
    await fs.mkdir(path.join(tmpDir, dir), { recursive: true });
    if (pkg) {
      await fs.writeFile(path.join(tmpDir, dir, 'package.json'), JSON.stringify(pkg));
    }
  };

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mcp-discovery-'));
    await addPackage('metalsmith-one', { name: 'metalsmith-one' });
    await addPackage('scoped', { name: '@someone/metalsmith-two' });
    await addPackage('by-keyword', { name: 'other-name', keywords: ['metalsmith-plugin'] });
    await addPackage('a-site', { name: 'my-site', keywords: ['metalsmith'] });
    await addPackage('no-package');
    await addPackage('node_modules/metalsmith-hidden', { name: 'metalsmith-hidden' });
    await addPackage('.cache', { name: 'metalsmith-dot' });
  });

  after(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('recognises plugins by name or keyword', () => {
    assert.equal(isMetalsmithPlugin({ name: 'metalsmith-x' }), true);
    assert.equal(isMetalsmithPlugin({ name: '@scope/metalsmith-x' }), true);
    assert.equal(isMetalsmithPlugin({ name: 'x', keywords: ['metalsmith-plugin'] }), true);
    assert.equal(isMetalsmithPlugin({ name: 'x', keywords: ['metalsmith'] }), false);
    assert.equal(isMetalsmithPlugin({}), false);
    assert.equal(isMetalsmithPlugin(null), false);
  });

  it('finds only the plugins directly inside a directory', async () => {
    const found = (await findPluginDirectories(tmpDir)).map((dir) => path.basename(dir));
    assert.deepEqual(found, ['by-keyword', 'metalsmith-one', 'scoped']);
  });
});
