/**
 * End-to-end tests for the MCP server: a real client talks to the real
 * server over stdio, so schemas, annotations and dispatch are all covered.
 */

import './helpers/unsigned-git.js';
import { strict as assert } from 'node:assert';
import { after, before, describe, it } from 'node:test';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { CHECK_NAMES, DEFAULT_CHECKS } from '../src/tools/validate-plugin.js';

const rootDir = fileURLToPath(new URL('..', import.meta.url));
const pkg = JSON.parse(await fs.readFile(path.join(rootDir, 'package.json'), 'utf8'));

const EXPECTED_TOOLS = [
  'audit-plugin',
  'configs',
  'diff-template',
  'get-template',
  'install-claude-md',
  'list-templates',
  'plugin-scaffold',
  'show-template',
  'update-deps',
  'validate'
];

describe('MCP server', () => {
  let client;
  let tmpDir;
  let tools;

  const text = (result) => result.content[0].text;

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mcp-server-'));
    client = new Client({ name: 'test-client', version: '1.0.0' });
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [path.join(rootDir, 'src/index.js')],
        // The transport passes on only a short list of variables by default.
        env: { ...process.env },
        stderr: 'ignore'
      })
    );
    ({ tools } = await client.listTools());
  });

  after(async () => {
    await client.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('identifies itself with the package name and version', () => {
    assert.deepEqual(client.getServerVersion(), { name: pkg.name, version: pkg.version });
  });

  it('exposes exactly the documented tools', () => {
    assert.deepEqual(tools.map((tool) => tool.name).sort(), EXPECTED_TOOLS);
  });

  it('annotates every tool, marking the lookup tools read-only', () => {
    const readOnly = tools.filter((tool) => tool.annotations?.readOnlyHint === true).map((tool) => tool.name);
    assert.deepEqual(readOnly.sort(), ['diff-template', 'get-template', 'list-templates', 'show-template']);
    for (const tool of tools) {
      assert.equal(typeof tool.annotations?.readOnlyHint, 'boolean', `${tool.name} has no readOnlyHint`);
      assert.ok(tool.annotations.title, `${tool.name} has no title`);
    }
  });

  it('offers every implemented check in the validate schema', () => {
    const checks = tools.find((tool) => tool.name === 'validate').inputSchema.properties.checks;
    assert.deepEqual(checks.items.enum, CHECK_NAMES);
    assert.deepEqual(checks.default, DEFAULT_CHECKS);
    assert.ok(DEFAULT_CHECKS.every((name) => CHECK_NAMES.includes(name)));
  });

  it('lists templates and returns one of them', async () => {
    const listing = text(await client.callTool({ name: 'list-templates', arguments: {} }));
    assert.ok(listing.includes('plugin/CLAUDE.md'));

    const template = text(
      await client.callTool({ name: 'get-template', arguments: { template: 'configs/biome.json' } })
    );
    assert.ok(template.includes('"$schema"'));
  });

  it('shows each config template without colour codes', async () => {
    for (const template of ['release-it', 'package-scripts', 'biome', 'gitignore', 'editorconfig']) {
      const result = await client.callTool({ name: 'show-template', arguments: { template } });
      assert.notEqual(result.isError, true, template);
      assert.ok(text(result).length > 50, template);
      assert.equal(text(result).includes('\u001b['), false, `${template} output contains ANSI codes`);
    }
  });

  it('rejects arguments outside the schema', async () => {
    const result = await client.callTool({ name: 'configs', arguments: { outputPath: tmpDir, configs: ['eslint'] } });
    assert.equal(result.isError, true);
    assert.deepEqual(await fs.readdir(tmpDir), []);
  });

  it('scaffolds, validates and audits a plugin', async () => {
    const scaffold = await client.callTool({
      name: 'plugin-scaffold',
      arguments: { name: 'metalsmith-server-test', description: 'Server test plugin', outputPath: tmpDir }
    });
    assert.notEqual(scaffold.isError, true, text(scaffold));
    const pluginPath = path.join(tmpDir, 'metalsmith-server-test');

    const report = text(await client.callTool({ name: 'validate', arguments: { path: pluginPath } }));
    assert.match(report, /Quality score: \d+%/);
    assert.equal(report.includes('Failed ('), false);

    const diff = await client.callTool({ name: 'diff-template', arguments: { path: pluginPath } });
    assert.notEqual(diff.isError, true, text(diff));

    const dryRun = text(
      await client.callTool({ name: 'install-claude-md', arguments: { path: pluginPath, dryRun: true } })
    );
    assert.ok(dryRun.includes('Dry Run'));
  });

  it('declares output schemas for the tools that return findings', () => {
    const withSchema = tools.filter((tool) => tool.outputSchema).map((tool) => tool.name);
    assert.deepEqual(withSchema.sort(), ['audit-plugin', 'diff-template', 'validate']);
  });

  it('returns findings as structured content next to the text report', async () => {
    const scaffold = await client.callTool({
      name: 'plugin-scaffold',
      arguments: { name: 'metalsmith-structured-test', description: 'Structured output test', outputPath: tmpDir }
    });
    assert.notEqual(scaffold.isError, true, text(scaffold));
    const pluginPath = path.join(tmpDir, 'metalsmith-structured-test');

    // The SDK client checks structuredContent against the declared schema,
    // so a mismatch fails the call itself.
    const validation = await client.callTool({ name: 'validate', arguments: { path: pluginPath } });
    assert.deepEqual(validation.structuredContent.failed, []);
    assert.ok(validation.structuredContent.passed.length > 0);
    assert.match(text(validation), new RegExp(`Quality score: ${validation.structuredContent.score}%`));

    const diff = await client.callTool({ name: 'diff-template', arguments: { path: pluginPath } });
    const { summary, files } = diff.structuredContent;
    assert.equal(files.length, summary.matches + summary.drifted + summary.missing + summary.errors);
    assert.equal(summary.missing, 0);
    assert.ok(files.every((file) => file.target && file.status));

    await fs.unlink(path.join(pluginPath, 'biome.json'));
    const afterDelete = await client.callTool({ name: 'diff-template', arguments: { path: pluginPath } });
    assert.deepEqual(
      afterDelete.structuredContent.files.filter((file) => file.status === 'missing').map((file) => file.target),
      ['biome.json']
    );

    // No node_modules in the scaffold, so the scripts fail; the shape still has to hold.
    const audit = await client.callTool({ name: 'audit-plugin', arguments: { path: pluginPath, output: 'json' } });
    assert.notEqual(audit.isError, true, text(audit));
    assert.equal(audit.structuredContent.pluginName, 'metalsmith-structured-test');
    assert.deepEqual(JSON.parse(text(audit)), audit.structuredContent);
  });

  it('returns an error without structured content for a missing plugin', async () => {
    const result = await client.callTool({ name: 'validate', arguments: { path: path.join(tmpDir, 'nope') } });
    assert.equal(result.isError, true);
    assert.equal(result.structuredContent, undefined);
  });
});
