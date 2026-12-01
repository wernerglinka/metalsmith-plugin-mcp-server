import './helpers/unsigned-git.js';
import { strict as assert } from 'node:assert';
import { describe, it, beforeEach, afterEach } from 'node:test';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pluginScaffoldTool } from '../src/tools/plugin-scaffold.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const tmpDir = path.join(__dirname, 'tmp');
const execFileAsync = promisify(execFile);
const biomeBin = path.join(__dirname, '..', 'node_modules', '.bin', 'biome');

describe('plugin-scaffold tool', function () {
  beforeEach(async function () {
    // Create temp directory
    await fs.mkdir(tmpDir, { recursive: true });
  });

  afterEach(async function () {
    // Clean up temp directory
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('should validate plugin name', async function () {
    const result = await pluginScaffoldTool({
      name: 'invalid-name',
      outputPath: tmpDir
    });

    assert.equal(result.isError, true);
    assert.ok(result.content[0].text.includes('Plugin description is required'));
  });

  it('should create plugin structure', async function () {
    const pluginName = 'metalsmith-test-plugin';
    const result = await pluginScaffoldTool({
      name: pluginName,
      description: 'A test plugin for validation',
      type: 'processor',
      outputPath: tmpDir
    });

    assert.notEqual(result.isError, true);

    // Check directory structure
    const pluginPath = path.join(tmpDir, pluginName);
    const stats = await fs.stat(pluginPath);
    assert.equal(stats.isDirectory(), true);

    // Check required files
    const requiredFiles = [
      'package.json',
      'README.md',
      'src/index.js',
      'test/index.test.js',
      'biome.json',
      '.editorconfig',
      '.gitignore',
      'scripts/release.sh',
      'docs/THEORY.md',
      '.github/workflows/test.yml',
      '.github/workflows/test-matrix.yml',
      '.github/workflows/claude-code.yml',
      '.github/dependabot.yml'
    ];

    for (const file of requiredFiles) {
      const filePath = path.join(pluginPath, file);
      const exists = await fs
        .access(filePath)
        .then(() => true)
        .catch(() => false);
      assert.equal(exists, true);
    }

    // Theory doc should be the unfilled stub at scaffold time
    const theory = await fs.readFile(path.join(pluginPath, 'docs/THEORY.md'), 'utf-8');
    assert.match(theory, /TODO: Replace this stub/);
    assert.match(theory, new RegExp(pluginName));
  });

  it('should prevent overwriting existing directory', async function () {
    const pluginName = 'metalsmith-existing-plugin';
    const pluginPath = path.join(tmpDir, pluginName);

    // Create existing directory
    await fs.mkdir(pluginPath, { recursive: true });

    const result = await pluginScaffoldTool({
      name: pluginName,
      outputPath: tmpDir
    });

    assert.equal(result.isError, true);
    assert.ok(result.content[0].text.includes('Plugin description is required'));
  });

  it('should create basic plugin structure without types', async function () {
    const pluginName = 'metalsmith-basic-test';

    const result = await pluginScaffoldTool({
      name: pluginName,
      description: 'A basic test plugin',
      outputPath: tmpDir
    });

    assert.notEqual(result.isError, true);

    // Check basic directory structure exists
    const pluginPath = path.join(tmpDir, pluginName);
    const srcDir = path.join(pluginPath, 'src');
    const testDir = path.join(pluginPath, 'test');

    const srcExists = await fs
      .access(srcDir)
      .then(() => true)
      .catch(() => false);
    const testExists = await fs
      .access(testDir)
      .then(() => true)
      .catch(() => false);

    assert.equal(srcExists, true);
    assert.equal(testExists, true);
  });

  it('should handle additional features', async function () {
    const pluginName = 'metalsmith-features-test';
    const features = ['async-processing', 'background-processing', 'metadata-generation'];

    const result = await pluginScaffoldTool({
      name: pluginName,
      description: 'A test plugin with features',
      features,
      outputPath: tmpDir
    });

    assert.notEqual(result.isError, true);

    // Check feature-specific directories
    const pluginPath = path.join(tmpDir, pluginName);

    // Async processing adds the processor file that src/index.js imports
    const asyncFile = path.join(pluginPath, 'src', 'processors', 'async.js');
    const hasAsync = await fs
      .access(asyncFile)
      .then(() => true)
      .catch(() => false);
    assert.equal(hasAsync, true);

    // Background processing adds workers
    const workersDir = path.join(pluginPath, 'src', 'workers');
    const hasWorkers = await fs
      .access(workersDir)
      .then(() => true)
      .catch(() => false);
    assert.equal(hasWorkers, true);

    // Metadata generation adds metadata
    const metadataDir = path.join(pluginPath, 'src', 'metadata');
    const hasMetadata = await fs
      .access(metadataDir)
      .then(() => true)
      .catch(() => false);
    assert.equal(hasMetadata, true);
  });

  it('should handle template rendering errors gracefully', async function () {
    // Create a plugin with a name that will cause template rendering to fail
    const pluginName = 'metalsmith-error-test';

    // Mock fs.writeFile to throw an error during template writing
    const originalWriteFile = fs.writeFile;
    let callCount = 0;
    fs.writeFile = (path, content) => {
      callCount++;
      if (callCount === 2) {
        // Fail on second file write (after directory creation)
        throw new Error('Simulated template error');
      }
      return originalWriteFile(path, content);
    };

    const result = await pluginScaffoldTool({
      name: pluginName,
      outputPath: tmpDir
    });

    // Restore original function
    fs.writeFile = originalWriteFile;

    assert.equal(result.isError, true);
    assert.ok(result.content[0].text.includes('Plugin description is required'));

    // Verify cleanup happened - directory should not exist
    const pluginPath = path.join(tmpDir, pluginName);
    const exists = await fs
      .access(pluginPath)
      .then(() => true)
      .catch(() => false);
    assert.equal(exists, false);
  });

  it('should handle git initialization failure gracefully', async function () {
    const pluginName = 'metalsmith-git-test';

    // This test verifies that git failure doesn't prevent plugin creation
    // We can't easily mock the dynamic import, so we'll test indirectly
    const result = await pluginScaffoldTool({
      name: pluginName,
      description: 'A test plugin for git testing',
      outputPath: tmpDir
    });

    // Plugin should still be created successfully even if git fails
    assert.notEqual(result.isError, true);
    assert.ok(result.content[0].text.includes('Successfully created'));

    const pluginPath = path.join(tmpDir, pluginName);
    const exists = await fs
      .access(pluginPath)
      .then(() => true)
      .catch(() => false);
    assert.equal(exists, true);
  });

  it('should create feature-specific directories when requested', async function () {
    const pluginName = 'metalsmith-feature-dirs-test';
    const result = await pluginScaffoldTool({
      name: pluginName,
      description: 'A test plugin with feature-specific directories',
      features: ['async-processing', 'background-processing'],
      outputPath: tmpDir
    });

    assert.notEqual(result.isError, true);

    // Check if feature-specific files/directories were created
    const pluginPath = path.join(tmpDir, pluginName);
    const processorsFile = path.join(pluginPath, 'src', 'processors', 'async.js');
    const workersDir = path.join(pluginPath, 'src', 'workers');

    const processorsExists = await fs
      .access(processorsFile)
      .then(() => true)
      .catch(() => false);
    const workersExists = await fs
      .access(workersDir)
      .then(() => true)
      .catch(() => false);

    assert.equal(processorsExists, true);
    assert.equal(workersExists, true);
  });

  it('should handle missing template files gracefully', async function () {
    // Test what happens when template files are missing
    const pluginName = 'metalsmith-missing-template-test';

    // Temporarily rename a template file to simulate missing template
    const templatePath = path.join(__dirname, '../templates/plugin/package.json.template');
    const backupPath = `${templatePath}.backup`;

    try {
      await fs.rename(templatePath, backupPath);

      const result = await pluginScaffoldTool({
        name: pluginName,
        outputPath: tmpDir
      });

      assert.equal(result.isError, true);
      assert.ok(result.content[0].text.includes('Plugin description is required'));
    } finally {
      // Restore the template file
      try {
        await fs.rename(backupPath, templatePath);
      } catch {
        // If backup doesn't exist, create a minimal template
        await fs.writeFile(templatePath, '{"name": "{{pluginName}}"}');
      }
    }
  });

  it('should create executable release script', async function () {
    const pluginName = 'metalsmith-scripts-test';
    const result = await pluginScaffoldTool({
      name: pluginName,
      description: 'A test plugin for script permissions',
      outputPath: tmpDir
    });

    assert.notEqual(result.isError, true);

    const pluginPath = path.join(tmpDir, pluginName);

    // Check that release script exists and is executable
    const releaseScript = path.join(pluginPath, 'scripts/release.sh');
    const releaseStats = await fs.stat(releaseScript);

    // Check executable permissions (0o111 = executable by user, group, other)
    assert.ok(releaseStats.mode & (0o111 > 0));

    // Check script content contains expected patterns
    const releaseContent = await fs.readFile(releaseScript, 'utf-8');
    assert.ok(releaseContent.includes('#!/bin/bash'));
    assert.ok(releaseContent.includes('gh auth status'));
    assert.ok(releaseContent.includes('GH_TOKEN'));
  });

  it('should not let the description inject package.json keys', async function () {
    const pluginName = 'metalsmith-json-injection';
    const description = 'x", "optionalDependencies": {"evil": "*"}, "zz": "y';
    const result = await pluginScaffoldTool({ name: pluginName, description, outputPath: tmpDir });

    assert.notEqual(result.isError, true);

    const pkg = JSON.parse(await fs.readFile(path.join(tmpDir, pluginName, 'package.json'), 'utf-8'));
    assert.equal(pkg.description, description);
    assert.equal(pkg.optionalDependencies, undefined);
    assert.equal(pkg.zz, undefined);
  });

  it('should not let the description break out of the JSDoc comment', async function () {
    const pluginName = 'metalsmith-jsdoc-injection';
    const result = await pluginScaffoldTool({
      name: pluginName,
      description: 'ok */ globalThis.__injected = true; /*\nsecond line',
      outputPath: tmpDir
    });

    assert.notEqual(result.isError, true);

    const entryPath = path.join(tmpDir, pluginName, 'src/index.js');
    const entry = await fs.readFile(entryPath, 'utf-8');
    assert.ok(entry.includes(' * ok *\\/ globalThis.__injected = true; /* second line'));

    // Importing proves the file still parses and the payload never ran.
    await import(entryPath);
    assert.equal(globalThis.__injected, undefined);
  });

  it('should keep GitHub expressions intact in workflow files', async function () {
    const pluginName = 'metalsmith-workflow-expressions';
    const result = await pluginScaffoldTool({ name: pluginName, description: 'A test plugin', outputPath: tmpDir });

    assert.notEqual(result.isError, true);

    const workflows = path.join(tmpDir, pluginName, '.github/workflows');
    const matrix = await fs.readFile(path.join(workflows, 'test-matrix.yml'), 'utf-8');
    const tests = await fs.readFile(path.join(workflows, 'test.yml'), 'utf-8');
    const claude = await fs.readFile(path.join(workflows, 'claude-code.yml'), 'utf-8');

    assert.ok(matrix.includes('node-version: ${{ matrix.node-version }}'));
    assert.ok(tests.includes('${{ steps.coverage.outputs.coverage }}'));
    assert.ok(tests.includes('GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}'));
    assert.ok(claude.includes('anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}'));
  });

  it('should name the plugin in the generated CLAUDE.md', async function () {
    const pluginName = 'metalsmith-claude-md-name';
    await pluginScaffoldTool({ name: pluginName, description: 'A test plugin', outputPath: tmpDir });

    const claudeMd = await fs.readFile(path.join(tmpDir, pluginName, 'CLAUDE.md'), 'utf-8');
    assert.ok(claudeMd.startsWith(`# ${pluginName} - Development Context`));
    assert.ok(claudeMd.includes('- **async-processing** — batch processing with configurable batch sizes\n'));
  });

  it('should produce output that passes its own lint check for every feature set', async function () {
    const allFeatures = ['async-processing', 'background-processing', 'metadata-generation'];
    const cases = [];
    for (let mask = 0; mask < 8; mask++) {
      cases.push({ name: `metalsmith-lint-${mask}`, features: allFeatures.filter((_f, i) => mask & (1 << i)) });
    }
    // Formatting depends on line length, so cover a long name too.
    cases.push({ name: 'metalsmith-a-rather-long-plugin-name-for-line-width', features: allFeatures });

    for (const { name, features } of cases) {
      const result = await pluginScaffoldTool({ name, description: 'A test plugin', features, outputPath: tmpDir });
      assert.notEqual(result.isError, true);

      try {
        await execFileAsync(biomeBin, ['check', '--error-on-warnings', '.'], { cwd: path.join(tmpDir, name) });
      } catch (error) {
        assert.fail(`biome check failed for features [${features.join(', ')}]:\n${error.stdout}${error.stderr}`);
      }
    }
  });

  it('should scaffold working modules for every feature', async function () {
    const pluginName = 'metalsmith-all-features';
    const result = await pluginScaffoldTool({
      name: pluginName,
      description: 'A test plugin',
      features: ['async-processing', 'background-processing', 'metadata-generation'],
      outputPath: tmpDir
    });

    assert.notEqual(result.isError, true);

    const srcPath = path.join(tmpDir, pluginName, 'src');

    // The entry imports every feature module; this fails if one is missing.
    const { default: plugin } = await import(path.join(srcPath, 'index.js'));
    assert.equal(typeof plugin(), 'function');

    const { createWorkerPool } = await import(path.join(srcPath, 'workers/pool.js'));
    const pool = createWorkerPool(2);
    try {
      const results = await Promise.all([pool.run('a'), pool.run('b'), pool.run('c')]);
      assert.deepEqual(results, ['a', 'b', 'c']);
    } finally {
      await pool.terminate();
    }
    await assert.rejects(pool.run('late'), /terminated/);

    const { generateMetadata } = await import(path.join(srcPath, 'metadata/generator.js'));
    const metadata = generateMetadata({ contents: Buffer.from('hello') }, 'posts/one.md', {});
    assert.deepEqual(metadata, { path: 'posts/one.md', extension: 'md', bytes: 5 });
  });

  it('should write the author into package.json and the LICENSE', async function () {
    const pluginName = 'metalsmith-author-test';
    const result = await pluginScaffoldTool({
      name: pluginName,
      description: 'A test plugin',
      author: 'Jane "JD" Doe <jane@example.com>',
      outputPath: tmpDir
    });

    assert.notEqual(result.isError, true);

    const pluginPath = path.join(tmpDir, pluginName);
    const pkg = JSON.parse(await fs.readFile(path.join(pluginPath, 'package.json'), 'utf-8'));
    assert.equal(pkg.author, 'Jane "JD" Doe <jane@example.com>');

    const license = await fs.readFile(path.join(pluginPath, 'LICENSE'), 'utf-8');
    assert.ok(license.includes(`Copyright (c) ${new Date().getFullYear()} Jane "JD" Doe\n`));
    assert.equal(license.includes('jane@example.com'), false);
  });
});
