import './helpers/unsigned-git.js';
import { strict as assert } from 'node:assert';
import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { glob } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { generateConfigsTool } from '../src/tools/generate-configs.js';
import { getTemplateTool } from '../src/tools/get-template.js';
import { pluginScaffoldTool } from '../src/tools/plugin-scaffold.js';
import { showTemplateTool } from '../src/tools/show-template.js';
import { validatePluginTool } from '../src/tools/validate-plugin.js';
import { smartMergeClaudeMd } from '../src/utils/claude-md-merge.js';
import { CONFIG_TEMPLATES, readConfigTemplate } from '../src/utils/config-templates.js';

const rootDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const cliPath = path.join(rootDir, 'src/cli.js');
const configNames = Object.keys(CONFIG_TEMPLATES);

describe('single source of truth for configs', () => {
  let tmpDir;
  let pluginPath;

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mcp-configs-'));
    const result = await pluginScaffoldTool({
      name: 'metalsmith-source-of-truth',
      description: 'A test plugin',
      outputPath: tmpDir
    });
    assert.notEqual(result.isError, true);
    pluginPath = path.join(tmpDir, 'metalsmith-source-of-truth');
  });

  after(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('scaffold, configs and show-template all hand out the same content', async () => {
    const configsDir = path.join(tmpDir, 'configs-out');
    const generated = await generateConfigsTool({ outputPath: configsDir, configs: configNames });
    assert.notEqual(generated.isError, true);

    for (const name of configNames) {
      const canonical = await readConfigTemplate(name);
      const { target } = CONFIG_TEMPLATES[name];

      assert.equal(await fs.readFile(path.join(pluginPath, target), 'utf-8'), canonical, `scaffold ${target}`);
      assert.equal(await fs.readFile(path.join(configsDir, target), 'utf-8'), canonical, `configs ${target}`);

      const shown = await showTemplateTool({ template: name });
      assert.notEqual(shown.isError, true);
      assert.ok(shown.content[0].text.includes(canonical), `show-template ${name}`);
    }
  });

  it('never hands out a release-it config that publishes to npm', async () => {
    const shown = await showTemplateTool({ template: 'release-it' });
    const canonical = JSON.parse(await readConfigTemplate('release-it'));

    assert.equal(canonical.npm.publish, false);
    assert.equal(canonical.git.commitMessage, 'Release ${version}');
    assert.equal(/"publish":\s*true/.test(shown.content[0].text), false);
  });

  it('config templates are static: no template tags left for a renderer', async () => {
    for (const name of configNames) {
      const canonical = await readConfigTemplate(name);
      assert.equal(/\{\{|\{%/.test(canonical), false, `${name} contains template tags`);
    }
  });

  it('show-template package-scripts lists the scaffold scripts', async () => {
    const shown = await showTemplateTool({ template: 'package-scripts' });
    const text = shown.content[0].text;
    const pkg = JSON.parse(await fs.readFile(path.join(pluginPath, 'package.json'), 'utf-8'));

    assert.notEqual(shown.isError, true);
    assert.ok(text.includes(JSON.stringify({ scripts: pkg.scripts }, null, 2)));
    assert.ok(text.includes(await fs.readFile(path.join(pluginPath, 'scripts/release.sh'), 'utf-8')));
  });

  it('the scaffolded release script forwards every flag to release-it', async () => {
    // A script that drops --dry-run turns a rehearsal into a real release.
    const script = await fs.readFile(path.join(pluginPath, 'scripts/release.sh'), 'utf8');
    assert.ok(script.includes('npx release-it "$RELEASE_TYPE" "$@"'));
    assert.equal(script, await fs.readFile(path.join(rootDir, 'scripts/release.sh'), 'utf8'));
  });

  it('the CLI configs command honors --configs', async () => {
    const outDir = path.join(tmpDir, 'cli-configs');
    await promisify(execFile)(process.execPath, [cliPath, 'configs', outDir, '--configs=release-it']);
    assert.deepEqual(await fs.readdir(outDir), ['.release-it.json']);
  });
});

describe('validator self-consistency', () => {
  let tmpDir;

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mcp-self-'));
  });

  after(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('a fresh scaffold has no failures and only the THEORY stub warning', async () => {
    const features = ['async-processing', 'background-processing', 'metadata-generation'];
    await pluginScaffoldTool({
      name: 'metalsmith-self-check',
      description: 'A test plugin',
      features,
      outputPath: tmpDir
    });

    const result = await validatePluginTool({ path: path.join(tmpDir, 'metalsmith-self-check') });
    const lines = result.content[0].text.split('\n');

    assert.deepEqual(
      lines.filter((line) => line.includes('✗')),
      []
    );
    const warnings = lines.filter((line) => line.includes('⚠'));
    assert.equal(warnings.length, 1, `unexpected warnings:\n${warnings.join('\n')}`);
    assert.ok(warnings[0].includes('docs/THEORY.md'));
  });

  it('every template the validator recommends can be retrieved', async () => {
    const checkFiles = await Array.fromAsync(glob('src/tools/validate/**/*.js', { cwd: rootDir }));
    const names = new Set();
    for (const file of checkFiles) {
      const source = await fs.readFile(path.join(rootDir, file), 'utf-8');
      for (const match of source.matchAll(/get-template ([\w./-]+[\w-])/g)) {
        names.add(match[1]);
      }
      // The validator must not point at CLI forms that do not exist.
      assert.equal(/scaffold \$\{/.test(source), false, `${file} recommends a scaffold sub-command`);
      assert.equal(/configs \. (?!--configs=)/.test(source), false, `${file} recommends an unsupported configs form`);
    }

    assert.ok(names.size > 5);
    for (const name of names) {
      const result = await getTemplateTool({ template: name });
      assert.notEqual(result.isError, true, `get-template ${name} failed`);
    }
  });
});

describe('smartMergeClaudeMd with a wrong hint', () => {
  it('inserts instead of slicing when the exact heading is absent', () => {
    const existing = '# My plugin\n\nNotes.\n\n### MCP notes\n\nmine\nEND';
    const template = '# T\n\n## MCP Server Integration (CRITICAL)\n\nbody\n\n## Next\n';

    const merged = smartMergeClaudeMd(existing, template, { hasMcpSection: true });

    assert.ok(merged.endsWith('mine\nEND'), 'existing content must be kept intact');
    assert.ok(merged.startsWith('# My plugin\n\n## MCP Server Integration (CRITICAL)'));
    assert.equal(merged.split('## MCP Server Integration (CRITICAL)').length, 2);
  });
});
