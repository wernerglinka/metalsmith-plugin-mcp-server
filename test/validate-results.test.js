/**
 * Tests for validation as data (validatePlugin) and for checks whose result
 * must not depend on anything outside their own inputs.
 */

import { strict as assert } from 'node:assert';
import { after, before, describe, it } from 'node:test';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { validatePlugin, validatePluginTool } from '../src/tools/validate-plugin.js';
import { calculateScore } from '../src/tools/validate/report.js';

describe('validation results', () => {
  let tmpDir;

  const writeLcov = (found, hit) =>
    fs.writeFile(path.join(tmpDir, 'coverage/lcov.info'), `SF:src/index.js\nLF:${found}\nLH:${hit}\nend_of_record\n`);

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mcp-results-'));
    await fs.mkdir(path.join(tmpDir, 'src'));
    await fs.mkdir(path.join(tmpDir, 'coverage'));
    await fs.writeFile(
      path.join(tmpDir, 'package.json'),
      JSON.stringify({
        name: 'metalsmith-results',
        scripts: { 'test:coverage': 'node --test --experimental-test-coverage' }
      })
    );
    await fs.writeFile(path.join(tmpDir, 'src/index.js'), 'export default () => (files, ms, done) => done();\n');
  });

  after(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('returns findings as data with a score', async () => {
    const { results, total, score } = await validatePlugin({ path: tmpDir, checks: ['structure'] });
    assert.ok(Array.isArray(results.passed));
    assert.ok(results.failed.some((item) => item.includes('README.md')));
    assert.equal(total, results.passed.length + results.failed.length + results.warnings.length);
    assert.deepEqual(calculateScore(results), { total, score });
  });

  it('does not let recommendations lower the score', () => {
    const base = { passed: ['a', 'b', 'c'], failed: ['d'], warnings: [], recommendations: [] };
    assert.deepEqual(calculateScore(base), { total: 4, score: 75 });
    assert.deepEqual(calculateScore({ ...base, recommendations: ['x', 'y', 'z'] }), { total: 4, score: 75 });
  });

  it('scores a result with only recommendations as 100', () => {
    assert.deepEqual(calculateScore({ passed: [], failed: [], warnings: [], recommendations: ['x'] }), {
      total: 0,
      score: 100
    });
  });

  it('scores an empty result as zero instead of NaN', () => {
    assert.deepEqual(calculateScore({ passed: [], failed: [], warnings: [], recommendations: [] }), {
      total: 0,
      score: 0
    });
  });

  it('throws for a missing directory, which the tool reports as an error', async () => {
    const missing = path.join(tmpDir, 'missing');
    await assert.rejects(validatePlugin({ path: missing }));
    assert.equal((await validatePluginTool({ path: missing })).isError, true);
  });

  it('applies the coverage threshold to native lcov reports', async () => {
    await writeLcov(100, 50);
    const low = await validatePlugin({ path: tmpDir, checks: ['coverage'] });
    assert.ok(low.results.warnings.some((item) => item.includes('Low test coverage: 50%')));

    await writeLcov(100, 95);
    const high = await validatePlugin({ path: tmpDir, checks: ['coverage'] });
    assert.ok(high.results.passed.some((item) => item.includes('Excellent test coverage: 95%')));
    assert.equal(high.results.warnings.length, 0);
  });

  it('honours a custom coverage threshold', async () => {
    await writeLcov(100, 50);
    await fs.writeFile(
      path.join(tmpDir, '.metalsmith-plugin-validation.json'),
      JSON.stringify({ rules: { tests: { coverageThreshold: 40 } } })
    );
    const { results } = await validatePlugin({ path: tmpDir, checks: ['coverage'] });
    await fs.rm(path.join(tmpDir, '.metalsmith-plugin-validation.json'));
    assert.ok(results.passed.some((item) => item.includes('Good test coverage: 50%')));
  });

  it('reports performance patterns independently of other checks', async () => {
    // `structure` produces warnings or failures here; they must not change
    // what the performance-patterns check concludes about clean source.
    const alone = await validatePlugin({ path: tmpDir, checks: ['performance-patterns'] });
    const combined = await validatePlugin({ path: tmpDir, checks: ['coverage', 'structure', 'performance-patterns'] });
    const verdict = '✓ No obvious performance anti-patterns detected';
    assert.ok(alone.results.passed.includes(verdict));
    assert.ok(combined.results.passed.includes(verdict));
  });

  it('does not mistake ordinary code for hardcoded locale values', async () => {
    const source = [
      "export const swap = (text) => text.replace(/(a)(b)/, '$2$1');",
      'const language = options.language; // length of the list is 100%',
      "const text = await readFile(file, 'utf-8'); // charset is detected",
      'const digits = /\\d{1,300}/;',
      'export const lengths = { en: 2 };'
    ].join('\n');
    await fs.writeFile(path.join(tmpDir, 'src/clean.js'), source);
    const { results } = await validatePlugin({ path: tmpDir, checks: ['hardcoded-values', 'i18n-readiness'] });
    await fs.rm(path.join(tmpDir, 'src/clean.js'));
    assert.deepEqual(results.warnings, []);
  });

  it('still reports real hardcoded locale values', async () => {
    const source = [
      'const html = \'<html lang="en"><meta charset="utf-8">\';',
      "const style = 'width: 320px';",
      "const price = '$19.99';",
      "const total = '1,000 files';"
    ].join('\n');
    await fs.writeFile(path.join(tmpDir, 'src/dirty.js'), source);
    const { results } = await validatePlugin({ path: tmpDir, checks: ['hardcoded-values', 'i18n-readiness'] });
    await fs.rm(path.join(tmpDir, 'src/dirty.js'));
    const warnings = results.warnings.join('\n');
    for (const expected of [
      'Hardcoded language',
      'Hardcoded charset',
      'CSS dimensions',
      'currency',
      'number formatting'
    ]) {
      assert.ok(warnings.includes(expected), `missing: ${expected}\n${warnings}`);
    }
  });

  it('does not recommend adding a dependency for hand-written helpers', async () => {
    await fs.writeFile(path.join(tmpDir, 'src/helpers.js'), 'export const get = (o, k) => o[k];\n');
    const { results } = await validatePlugin({ path: tmpDir, checks: ['performance-patterns'] });
    await fs.rm(path.join(tmpDir, 'src/helpers.js'));
    const all = [...results.warnings, ...results.recommendations].join('\n');
    assert.ok(all.includes('Custom utility functions (get)'));
    assert.equal(all.includes('lodash'), false);
  });
});
