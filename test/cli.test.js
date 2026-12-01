/**
 * Tests for the CLI as a user runs it: a child process, with stdout and
 * stderr captured separately.
 */

import { strict as assert } from 'node:assert';
import { after, before, describe, it } from 'node:test';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCommand } from '../src/utils/run-command.js';

const cliPath = fileURLToPath(new URL('../src/cli.js', import.meta.url));

describe('CLI', () => {
  let tmpDir;
  let pluginDir;

  /** Run the CLI without a TTY, as a script or an AI assistant would. */
  const cli = (...args) => runCommand(process.execPath, [cliPath, ...args], tmpDir, { timeoutMs: 60_000 });

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mcp-cli-'));
    pluginDir = path.join(tmpDir, 'metalsmith-cli-test');
    await fs.mkdir(path.join(pluginDir, 'src'), { recursive: true });
    await fs.writeFile(
      path.join(pluginDir, 'package.json'),
      JSON.stringify({
        name: 'metalsmith-cli-test',
        version: '1.0.0',
        description: 'CLI test plugin',
        scripts: { test: 'echo "# pass 3"', lint: 'echo ok', 'format:check': 'echo ok' }
      })
    );
    await fs.writeFile(path.join(pluginDir, 'src/index.js'), 'export default () => (files, ms, done) => done();\n');
    await fs.writeFile(path.join(pluginDir, 'README.md'), '# metalsmith-cli-test\n');
  });

  after(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('prints help and version on stdout', async () => {
    const help = await cli('help');
    assert.equal(help.success, true);
    assert.ok(help.stdout.includes('Usage:'));
    assert.equal(help.stderr, '');

    const version = await cli('version');
    assert.match(version.stdout, /Version: \d+\.\d+\.\d+/);
  });

  it('fails on an unknown command', async () => {
    const result = await cli('no-such-command');
    assert.equal(result.code, 1);
    assert.ok(result.stderr.includes('Unknown command'));
  });

  it('writes the validation report to stdout so it can be redirected', async () => {
    const result = await cli('validate', pluginDir);
    assert.equal(result.success, true);
    assert.match(result.stdout, /Quality score: \d+%/);
  });

  it('keeps progress out of stdout for audit --output=json', async () => {
    const result = await cli('audit', pluginDir, '--output=json');
    assert.equal(result.success, true, result.stderr);
    const report = JSON.parse(result.stdout);
    assert.equal(report.pluginName, 'metalsmith-cli-test');
    assert.equal(report.results.tests.passed, true);
    assert.ok(result.stderr.includes('Running plugin audit'));
  });

  it('keeps progress out of stdout for batch-audit --output=json', async () => {
    const result = await cli('batch-audit', tmpDir, '--output=json');
    assert.equal(result.success, true, result.stderr);
    const report = JSON.parse(result.stdout);
    assert.equal(report.summary.total, 1);
    assert.equal(report.results[0].pluginName, 'metalsmith-cli-test');
  });

  it('lists and prints templates', async () => {
    const list = await cli('list-templates');
    assert.ok(list.stdout.includes('plugin/CLAUDE.md'));

    const shown = await cli('show-template', 'biome');
    assert.ok(shown.stdout.includes('biomejs.dev/schemas'));

    const invalid = await cli('show-template', 'eslint');
    assert.equal(invalid.code, 1);
  });

  it('installs CLAUDE.md, then merges into it without waiting for input', async () => {
    const created = await cli('install-claude-md', pluginDir);
    assert.equal(created.success, true, created.stderr);
    assert.ok(created.stdout.includes('created successfully'));

    const claudePath = path.join(pluginDir, 'CLAUDE.md');
    await fs.writeFile(claudePath, '# My notes\n\nKeep this line.\n');

    const dryRun = await cli('install-claude-md', pluginDir, '--dry-run');
    assert.ok(dryRun.stdout.includes('Dry Run'));
    assert.equal(await fs.readFile(claudePath, 'utf8'), '# My notes\n\nKeep this line.\n');

    const merged = await cli('install-claude-md', pluginDir);
    assert.equal(merged.success, true, merged.stderr);
    const content = await fs.readFile(claudePath, 'utf8');
    assert.ok(content.includes('Keep this line.'));
    assert.ok(content.includes('## MCP Server Integration (CRITICAL)'));
  });

  it('reports what update-deps would do with --dry-run and changes nothing', async () => {
    const before = await fs.readFile(path.join(pluginDir, 'package.json'), 'utf8');
    const result = await cli('update-deps', pluginDir, '--dry-run');
    assert.equal(result.success, true, result.stderr);
    assert.ok(result.stdout.includes('Dependency Update Report'));
    assert.equal(await fs.readFile(path.join(pluginDir, 'package.json'), 'utf8'), before);
  });
});
