/**
 * Tests for update-deps. Nothing here needs the npm registry: the plugins
 * under test have no dependencies, so `npm outdated` has nothing to look up.
 */

import { strict as assert } from 'node:assert';
import { after, before, describe, it } from 'node:test';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { saveStyle, updateDepsTool } from '../src/tools/update-deps.js';

describe('update-deps', () => {
  let tmpDir;

  const addPackage = async (dir, pkg) => {
    await fs.mkdir(path.join(tmpDir, dir), { recursive: true });
    await fs.writeFile(path.join(tmpDir, dir, 'package.json'), JSON.stringify(pkg));
  };

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mcp-update-deps-'));
    await addPackage('plugins/metalsmith-a', { name: 'metalsmith-a', version: '1.0.0' });
    await addPackage('plugins/metalsmith-b', { name: 'metalsmith-b', version: '1.0.0' });
    await addPackage('plugins/unrelated', { name: 'unrelated', version: '1.0.0' });
    await fs.mkdir(path.join(tmpDir, 'empty'));
  });

  after(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('keeps the way a dependency is declared', () => {
    assert.equal(saveStyle('^1.2.0'), 'caret');
    assert.equal(saveStyle('~1.2.0'), 'tilde');
    assert.equal(saveStyle('1.2.0'), 'exact');
    assert.equal(saveStyle('>=1.2.0'), 'caret');
    assert.equal(saveStyle(undefined), 'caret');
  });

  it('treats a directory with a package.json as a single plugin', async () => {
    const result = await updateDepsTool({ path: path.join(tmpDir, 'plugins/unrelated'), dryRun: true });
    assert.notEqual(result.isError, true);
    assert.ok(result.content[0].text.includes('Total plugins processed: 1'));
    assert.ok(result.content[0].text.includes('unrelated'));
  });

  it('finds the Metalsmith plugins inside a parent directory', async () => {
    const result = await updateDepsTool({ path: path.join(tmpDir, 'plugins'), dryRun: true });
    const text = result.content[0].text;
    assert.ok(text.includes('Total plugins processed: 2'));
    assert.ok(text.includes('metalsmith-a'));
    assert.ok(text.includes('metalsmith-b'));
    assert.equal(text.includes('unrelated'), false);
  });

  it('says so when there is nothing to update', async () => {
    const result = await updateDepsTool({ path: path.join(tmpDir, 'empty'), dryRun: true });
    assert.ok(result.content[0].text.includes('No plugins found'));
  });

  it('reports an inaccessible path as an error', async () => {
    const result = await updateDepsTool({ path: path.join(tmpDir, 'missing'), dryRun: true });
    assert.equal(result.isError, true);
  });
});
