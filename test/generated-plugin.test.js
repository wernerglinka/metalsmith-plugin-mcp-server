/**
 * Runs the test suite of a freshly scaffolded plugin.
 *
 * The scaffold's own output is the product, so its generated tests have to
 * pass against a real Metalsmith. The plugin borrows this repository's
 * node_modules (Metalsmith is a devDependency here for that purpose), which
 * keeps the test offline.
 */

import './helpers/unsigned-git.js';
import { strict as assert } from 'node:assert';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { pluginScaffoldTool } from '../src/tools/plugin-scaffold.js';
import { validatePlugin } from '../src/tools/validate-plugin.js';
import { runCommand } from '../src/utils/run-command.js';

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const FEATURE_SETS = [[], ['async-processing'], ['async-processing', 'background-processing', 'metadata-generation']];

describe('generated plugin', () => {
  let tmpDir;

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(tmpdir(), 'generated-plugin-'));
  });

  after(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  for (const [index, features] of FEATURE_SETS.entries()) {
    const label = features.length > 0 ? features.join(', ') : 'no features';

    it(`passes its own tests and the validator (${label})`, async () => {
      const name = `metalsmith-generated-${index}`;
      const result = await pluginScaffoldTool({
        name,
        description: 'Plugin scaffolded by the test suite',
        features,
        outputPath: tmpDir,
        githubUser: 'octocat'
      });
      assert.ok(!result.isError, result.content[0].text);

      const pluginPath = path.join(tmpDir, name);
      await fs.symlink(path.join(repoRoot, 'node_modules'), path.join(pluginPath, 'node_modules'), 'dir');

      const run = await runCommand(process.execPath, ['--test', 'test/index.test.js'], pluginPath);
      assert.ok(run.success, `generated tests failed:\n${run.stdout}\n${run.stderr}`);

      const pkg = JSON.parse(await fs.readFile(path.join(pluginPath, 'package.json'), 'utf8'));
      assert.equal(pkg.repository.url, `https://github.com/octocat/${name}`);
      assert.equal(pkg.volta.node, process.versions.node);

      const { results } = await validatePlugin({ path: pluginPath });
      assert.deepEqual(results.failed, []);
      // The unfilled THEORY.md stub is the one warning a fresh scaffold is meant to carry.
      assert.deepEqual(
        results.warnings.filter((item) => !item.includes('docs/THEORY.md')),
        []
      );
    });
  }
});
