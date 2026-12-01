import { strict as assert } from 'node:assert';
import { describe, it, before, after } from 'node:test';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validatePluginTool } from '../src/tools/validate-plugin.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturesDir = path.join(__dirname, 'fixtures');

describe('validate-plugin tool', function () {
  before(async function () {
    // Create test fixtures
    await createTestPlugin('valid-plugin');
    await createTestPlugin('minimal-plugin', { minimal: true });
    await createTestPlugin('invalid-plugin', { invalid: true });
  });

  after(async function () {
    // Clean up fixtures
    await fs.rm(fixturesDir, { recursive: true, force: true });
  });

  it('should validate a well-structured plugin', async function () {
    const result = await validatePluginTool({
      path: path.join(fixturesDir, 'valid-plugin'),
      checks: ['structure', 'tests', 'docs', 'package-json']
    });

    assert.notEqual(result.isError, true);
    const text = result.content[0].text;
    assert.ok(text.includes('Plugin meets quality standards'));
  });

  it('should detect missing required files', async function () {
    const result = await validatePluginTool({
      path: path.join(fixturesDir, 'invalid-plugin'),
      checks: ['structure']
    });

    const text = result.content[0].text;
    assert.ok(text.includes('Missing required'));
  });

  it('should check test coverage', async function () {
    const result = await validatePluginTool({
      path: path.join(fixturesDir, 'valid-plugin'),
      checks: ['tests', 'coverage']
    });

    const text = result.content[0].text;
    assert.ok(text.includes('test'));
  });

  it('should validate package.json standards', async function () {
    const result = await validatePluginTool({
      path: path.join(fixturesDir, 'valid-plugin'),
      checks: ['package-json']
    });

    const text = result.content[0].text;
    assert.ok(text.includes('package.json'));
    assert.ok(text.includes('follows convention'));
  });

  it('should handle non-existent plugin directory', async function () {
    const result = await validatePluginTool({
      path: path.join(fixturesDir, 'non-existent'),
      checks: ['structure']
    });

    assert.equal(result.isError, true);
    assert.ok(result.content[0].text.includes('Failed to validate'));
  });

  it('should check Biome configuration', async function () {
    const result = await validatePluginTool({
      path: path.join(fixturesDir, 'valid-plugin'),
      checks: ['biome']
    });

    const text = result.content[0].text;
    assert.ok(text.includes('Biome configuration found'));
  });

  it('should handle missing Biome configuration', async function () {
    const result = await validatePluginTool({
      path: path.join(fixturesDir, 'minimal-plugin'),
      checks: ['biome']
    });

    const text = result.content[0].text;
    assert.ok(text.includes('Consider adding a Biome configuration'));
  });

  it('should check coverage reports when available', async function () {
    // Create a mock coverage directory and report
    const coverageDir = path.join(fixturesDir, 'valid-plugin', 'coverage');
    await fs.mkdir(coverageDir, { recursive: true });

    const coverageSummary = {
      total: {
        lines: { pct: 95.5 }
      }
    };

    await fs.writeFile(path.join(coverageDir, 'coverage-summary.json'), JSON.stringify(coverageSummary, null, 2));

    const result = await validatePluginTool({
      path: path.join(fixturesDir, 'valid-plugin'),
      checks: ['coverage']
    });

    const text = result.content[0].text;
    assert.ok(text.includes('Coverage reports found'));
    assert.ok(text.includes('95.5%'));
  });

  it('should handle all check types in one validation', async function () {
    const result = await validatePluginTool({
      path: path.join(fixturesDir, 'valid-plugin'),
      checks: ['structure', 'tests', 'docs', 'package-json', 'biome', 'coverage']
    });

    assert.notEqual(result.isError, true);
    const text = result.content[0].text;
    assert.ok(text.includes('Quality score'));
    assert.ok(text.includes('Passed'));
  });

  it('should provide quality score and summary', async function () {
    const result = await validatePluginTool({
      path: path.join(fixturesDir, 'valid-plugin'),
      checks: ['structure', 'tests']
    });

    const text = result.content[0].text;
    assert.ok(text.includes('Quality score:'));
    assert.ok(text.includes('%'));
    assert.ok(text.includes('Total checks:'));
  });

  it('should handle plugins with missing recommended directories', async function () {
    const result = await validatePluginTool({
      path: path.join(fixturesDir, 'minimal-plugin'),
      checks: ['structure']
    });

    const text = result.content[0].text;
    assert.ok(text.includes('Consider adding directory'));
  });

  it('should validate package.json name convention', async function () {
    const result = await validatePluginTool({
      path: path.join(fixturesDir, 'valid-plugin'),
      checks: ['package-json']
    });

    const text = result.content[0].text;
    assert.ok(text.includes('Plugin name follows convention'));
  });

  describe('Performance validation', function () {
    it('should check for efficient files object iteration', async function () {
      // Create plugin with good performance patterns
      const pluginDir = path.join(fixturesDir, 'performance-good');
      await createPerformancePlugin(pluginDir, {
        hasObjectKeys: true,
        hasRegExpPrecompiled: true,
        hasBufferHandling: true,
        hasDestructuring: true
      });

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['performance']
      });

      const text = result.content[0].text;
      assert.ok(text.includes('Proper files object iteration detected'));
      assert.ok(text.includes('RegExp patterns appear optimally placed'));
      assert.ok(text.includes('Efficient Buffer handling'));
    });

    it('should detect performance issues', async function () {
      // Create plugin with performance issues
      const pluginDir = path.join(fixturesDir, 'performance-bad');
      await createPerformancePlugin(pluginDir, {
        hasRegExpInLoop: true,
        hasStringConcatenation: true,
        hasObjectCloning: true
      });

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['performance']
      });

      const text = result.content[0].text;
      assert.ok(text.includes('Pre-compile RegExp patterns outside loops'));
      assert.ok(text.includes('Use Buffer methods instead of string concatenation'));
      assert.ok(text.includes('Avoid cloning the entire files object'));
    });

    it('should validate async plugin patterns', async function () {
      const pluginDir = path.join(fixturesDir, 'performance-async');
      await createPerformancePlugin(pluginDir, {
        hasAsyncOperations: true,
        hasDoneCallback: true
      });

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['performance']
      });

      const text = result.content[0].text;
      assert.ok(text.includes('Proper async plugin pattern with done() callback'));
    });
  });

  describe('Security validation', function () {
    it('should detect dangerous operations', async function () {
      const pluginDir = path.join(fixturesDir, 'security-dangerous');
      await createSecurityPlugin(pluginDir, {
        hasEval: true,
        hasShellExecution: true,
        hasHardcodedSecrets: true
      });

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['security']
      });

      const text = result.content[0].text;
      assert.ok(text.includes('eval() usage detected'));
      assert.ok(text.includes('Shell execution without input validation'));
      assert.ok(text.includes('Hardcoded secrets detected'));
    });

    it('should validate secure patterns', async function () {
      const pluginDir = path.join(fixturesDir, 'security-good');
      await createSecurityPlugin(pluginDir, {
        hasErrorHandling: true,
        hasContentValidation: true,
        hasAuditScript: true
      });

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['security']
      });

      const text = result.content[0].text;
      assert.ok(text.includes('Error handling detected'));
      assert.ok(text.includes('File content validation detected'));
    });

    it('should not comment on audit scripts or pinned versions', async function () {
      const pluginDir = path.join(fixturesDir, 'security-deps');
      await createSecurityPlugin(pluginDir, {
        hasPinnedVersions: true,
        hasAuditScript: true
      });

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['security']
      });

      // Whether a plugin has an audit script or pins versions is the
      // author's choice; neither is reported in either direction.
      const text = result.content[0].text;
      assert.ok(!text.includes('pinned versions'));
      assert.ok(!text.includes('pinning'));
      assert.ok(!text.includes('audit'));
    });
  });

  describe('Metalsmith patterns validation', function () {
    it('should validate proper plugin factory pattern', async function () {
      const pluginDir = path.join(fixturesDir, 'patterns-factory');
      await createMetalsmithPlugin(pluginDir, {
        hasFactoryPattern: true,
        hasCorrectSignature: true,
        manipulatesFiles: true,
        hasMetadata: true
      });

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['metalsmith-patterns']
      });

      const text = result.content[0].text;
      assert.ok(text.includes('Proper two-phase plugin factory pattern detected'));
      assert.ok(text.includes('Correct Metalsmith plugin function signature detected'));
      assert.ok(text.includes('Plugin properly interacts with files object'));
      assert.ok(text.includes('Plugin works with file metadata'));
    });

    it('should detect plugin pattern issues', async function () {
      const pluginDir = path.join(fixturesDir, 'patterns-issues');
      await createMetalsmithPlugin(pluginDir, {
        hasDirectExport: true,
        hasAsyncWithoutDone: true,
        noFileInteraction: true
      });

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['metalsmith-patterns']
      });

      const text = result.content[0].text;
      assert.ok(text.includes('Consider using factory pattern'));
      assert.ok(text.includes('Plugin should interact with the files object'));
    });

    it('should validate content processing patterns', async function () {
      const pluginDir = path.join(fixturesDir, 'patterns-content');
      await createMetalsmithPlugin(pluginDir, {
        processesContents: true,
        hasBufferCheck: true,
        hasFileFiltering: true,
        hasOptionsValidation: true
      });

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['metalsmith-patterns']
      });

      const text = result.content[0].text;
      assert.ok(text.includes('Proper Buffer validation for file.contents'));
      assert.ok(text.includes('Plugin filters files by type/pattern'));
      assert.ok(text.includes('Plugin handles options properly'));
    });
  });

  it('should handle all new validation checks together', async function () {
    const result = await validatePluginTool({
      path: path.join(fixturesDir, 'valid-plugin'),
      checks: ['structure', 'tests', 'docs', 'package-json', 'performance', 'security', 'metalsmith-patterns']
    });

    assert.notEqual(result.isError, true);
    const text = result.content[0].text;
    assert.ok(text.includes('Quality score'));
    assert.ok(text.includes('Plugin meets quality standards'));
  });

  describe('Edge cases and error handling', function () {
    it('should handle JSDoc validation', async function () {
      const pluginDir = path.join(fixturesDir, 'jsdoc-test');
      await createJSDocPlugin(pluginDir, {
        hasTypedef: true,
        hasFunctionDoc: true,
        hasReturnType: true
      });

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['jsdoc']
      });

      const text = result.content[0].text;
      assert.ok(text.includes('JSDoc @typedef for Options found'));
      assert.ok(text.includes('Main export function has JSDoc documentation'));
    });

    it('should handle integration validation', async function () {
      const pluginDir = path.join(fixturesDir, 'integration-test');
      await createIntegrationPlugin(pluginDir);

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['integration']
      });

      const text = result.content[0].text;
      assert.ok(text.includes('Plugin accesses global metadata'));
    });

    it('should handle functional validation mode', async function () {
      const result = await validatePluginTool({
        path: path.join(fixturesDir, 'valid-plugin'),
        checks: ['structure'],
        functional: true
      });

      assert.notEqual(result.isError, true);
      const text = result.content[0].text;
      assert.ok(text.includes('appropriate')); // Should include "complexity is appropriate"
    });

    it('should handle missing files gracefully in performance validation', async function () {
      const pluginDir = path.join(fixturesDir, 'empty-performance');
      await fs.mkdir(pluginDir, { recursive: true });
      await fs.mkdir(path.join(pluginDir, 'src'), { recursive: true });
      await fs.writeFile(path.join(pluginDir, 'package.json'), '{}');

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['performance']
      });

      assert.notEqual(result.isError, true);
    });

    it('should handle plugins with async operations but missing done callback', async function () {
      const pluginDir = path.join(fixturesDir, 'async-no-done');
      await createPerformancePlugin(pluginDir, {
        hasAsyncOperations: true
        // No hasDoneCallback
      });

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['performance']
      });

      const text = result.content[0].text;
      assert.ok(text.includes('may cause build issues'));
    });

    it('should validate security with environment variable logging', async function () {
      const pluginDir = path.join(fixturesDir, 'env-logging');
      await createSecurityPlugin(pluginDir, {
        hasEnvLogging: true
      });

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['security']
      });

      const text = result.content[0].text;
      assert.ok(text.includes('Environment variables in logging'));
    });

    it('should validate plugin function name setting', async function () {
      const pluginDir = path.join(fixturesDir, 'name-property');
      await createMetalsmithPlugin(pluginDir, {
        hasNameProperty: true
      });

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['metalsmith-patterns']
      });

      const text = result.content[0].text;
      assert.ok(text.includes('Plugin function name set for debugging'));
    });

    it('should validate chainability patterns', async function () {
      const pluginDir = path.join(fixturesDir, 'chainability');
      await createMetalsmithPlugin(pluginDir, {
        isNonPlugin: true,
        noFactoryPattern: true,
        noDirectExport: true
      });

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['metalsmith-patterns']
      });

      const text = result.content[0].text;
      assert.ok(text.includes('return metalsmith instance'));
    });

    it('should validate error propagation in async plugins', async function () {
      const pluginDir = path.join(fixturesDir, 'error-propagation');
      await createMetalsmithPlugin(pluginDir, {
        hasAsyncOperations: true,
        hasDoneCallback: true,
        hasErrorPropagation: true
      });

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['metalsmith-patterns']
      });

      const text = result.content[0].text;
      assert.ok(text.includes('Proper error propagation in async plugin'));
    });

    it('should warn about missing error propagation', async function () {
      const pluginDir = path.join(fixturesDir, 'no-error-propagation');
      await createMetalsmithPlugin(pluginDir, {
        hasAsyncOperations: true,
        hasDoneCallback: true,
        noErrorPropagation: true
      });

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['metalsmith-patterns']
      });

      const text = result.content[0].text;
      assert.ok(text.includes('should propagate errors via done(err)'));
    });

    it('should handle validation errors gracefully', async function () {
      // Create plugin directory with malformed file that will cause errors
      const pluginDir = path.join(fixturesDir, 'error-test');
      await fs.mkdir(pluginDir, { recursive: true });
      await fs.mkdir(path.join(pluginDir, 'src'), { recursive: true });

      // Create a malformed package.json that might cause JSON parse errors
      await fs.writeFile(path.join(pluginDir, 'package.json'), '{ invalid json }');
      await fs.writeFile(path.join(pluginDir, 'src/index.js'), 'export default function() {}');

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['metalsmith-patterns']
      });

      assert.notEqual(result.isError, true);
      // Should handle errors gracefully
    });

    it('should test various recommendation paths', async function () {
      const pluginDir = path.join(fixturesDir, 'recommendations');
      await createMetalsmithPlugin(pluginDir, {
        noOptionsValidation: true,
        noNameProperty: true
      });

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['metalsmith-patterns']
      });

      const text = result.content[0].text;
      assert.ok(text.includes('Add default options handling'));
      assert.ok(text.includes('Set function name for better debugging'));
    });

    it('should handle edge cases in checkStructure', async function () {
      const result = await validatePluginTool({
        path: path.join(fixturesDir, 'valid-plugin'),
        checks: ['structure'],
        functional: false
      });

      const text = result.content[0].text;
      assert.ok(text.includes('Directory'));
    });

    it('should test functional mode complexities', async function () {
      // Test with a plugin that would trigger complexity recommendations
      const pluginDir = path.join(fixturesDir, 'complex-plugin');
      await createComplexPlugin(pluginDir);

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['structure'],
        functional: true
      });

      assert.notEqual(result.isError, true);
    });

    it('should test deepMerge function with custom validation config', async function () {
      const pluginDir = path.join(fixturesDir, 'custom-validation-config');
      await fs.mkdir(pluginDir, { recursive: true });

      // Create a custom validation config
      const customConfig = {
        rules: {
          tests: {
            coverageThreshold: 95,
            requireFixtures: true
          },
          documentation: {
            requiredSections: ['Custom Section'],
            recommendedSections: ['Another Section']
          }
        },
        recommendations: {
          showCommands: false
        }
      };

      await fs.writeFile(
        path.join(pluginDir, '.metalsmith-plugin-validation.json'),
        JSON.stringify(customConfig, null, 2)
      );

      // Create a basic plugin structure
      await createMetalsmithPlugin(pluginDir);

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['tests', 'docs']
      });

      assert.notEqual(result.isError, true);
      // The deepMerge function should have been called to merge the custom config
      // Just check that the validation ran without errors - this will call deepMerge
    });

    it('should test runCommand function through functional validation', async function () {
      const pluginDir = path.join(fixturesDir, 'functional-command');
      await createMetalsmithPlugin(pluginDir, {
        hasFactoryPattern: true,
        manipulatesFiles: true
      });

      // Create a package.json with test scripts
      const packageJson = {
        name: 'test-metalsmith-plugin',
        version: '1.0.0',
        main: 'src/index.js',
        scripts: {
          test: 'echo "test passed"',
          'test:coverage': 'echo "coverage: 100%"'
        }
      };
      await fs.writeFile(path.join(pluginDir, 'package.json'), JSON.stringify(packageJson, null, 2));

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['tests'],
        functional: true
      });

      assert.notEqual(result.isError, true);
      // The runCommand function should have been called to run the test scripts
    });

    it('should test error handling in runCommand function', async function () {
      const pluginDir = path.join(fixturesDir, 'functional-error');
      await createMetalsmithPlugin(pluginDir, {
        hasFactoryPattern: true,
        manipulatesFiles: true
      });

      // Create a package.json with a failing test script
      const packageJson = {
        name: 'test-metalsmith-plugin',
        version: '1.0.0',
        main: 'src/index.js',
        scripts: {
          test: 'exit 1', // This will fail
          'test:coverage': 'exit 1' // This will also fail
        }
      };
      await fs.writeFile(path.join(pluginDir, 'package.json'), JSON.stringify(packageJson, null, 2));

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['tests'],
        functional: true
      });

      assert.notEqual(result.isError, true);
      // Should handle command failures gracefully
    });

    it('should test complexity analysis edge cases', async function () {
      const pluginDir = path.join(fixturesDir, 'complexity-edge-cases');
      await fs.mkdir(pluginDir, { recursive: true });
      await fs.mkdir(path.join(pluginDir, 'src'), { recursive: true });

      // Create a plugin with various complexity patterns
      const complexPlugin = `export default function plugin(options = {}) {
  return function (files, metalsmith, done) {
    // Multiple nested loops and conditions
    for (const filepath of Object.keys(files)) {
      if (filepath.endsWith('.md')) {
        for (let i = 0; i < 5; i++) {
          if (i % 2 === 0) {
            // Nested complexity
            const file = files[filepath];
            file.processed = true;
          }
        }
      }
    }
    
    // More complex control flow
    try {
      if (options.enabled) {
        processFiles();
      } else {
        throw new Error('disabled');
      }
    } catch (err) {
      return done(err);
    }
    
    done();
  };
  
  function processFiles() {
    // Additional function complexity
    return true;
  }
}`;

      await fs.writeFile(path.join(pluginDir, 'src/index.js'), complexPlugin);

      const packageJson = {
        name: 'test-complex-plugin',
        version: '1.0.0',
        main: 'src/index.js'
      };
      await fs.writeFile(path.join(pluginDir, 'package.json'), JSON.stringify(packageJson, null, 2));

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['structure']
      });

      assert.notEqual(result.isError, true);
      // Should analyze complexity correctly
    });

    it('should test missing file handling in various checks', async function () {
      const pluginDir = path.join(fixturesDir, 'missing-files');
      await fs.mkdir(pluginDir, { recursive: true });

      // Create minimal structure - missing most files
      const packageJson = {
        name: 'test-minimal-plugin',
        version: '1.0.0'
      };
      await fs.writeFile(path.join(pluginDir, 'package.json'), JSON.stringify(packageJson, null, 2));

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['structure', 'tests', 'docs', 'biome', 'jsdoc', 'performance', 'security']
      });

      assert.notEqual(result.isError, true);
      // Should handle missing files gracefully across all check types
    });

    it('should test recommended files exist path', async function () {
      const pluginDir = path.join(fixturesDir, 'recommended-files');
      await fs.mkdir(pluginDir, { recursive: true });
      await fs.mkdir(path.join(pluginDir, 'src'), { recursive: true });

      // Create plugin structure with recommended files
      await createMetalsmithPlugin(pluginDir);

      // Create recommended files that should be detected as existing
      await fs.writeFile(path.join(pluginDir, '.release-it.json'), '{}');
      await fs.writeFile(path.join(pluginDir, '.prettierrc'), '{}');
      await fs.writeFile(path.join(pluginDir, '.editorconfig'), '{}');

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['structure']
      });

      assert.notEqual(result.isError, true);
      const text = result.content[0].text;
      assert.ok(text.includes('Recommended file .release-it.json exists'));
    });

    it('should test runCommand with process exit codes', async function () {
      const pluginDir = path.join(fixturesDir, 'exit-codes');
      await createMetalsmithPlugin(pluginDir, {
        hasFactoryPattern: true,
        manipulatesFiles: true
      });

      // Create a package.json with commands that have different exit codes
      const packageJson = {
        name: 'test-metalsmith-plugin',
        version: '1.0.0',
        main: 'src/index.js',
        scripts: {
          test: 'echo "test completed" && exit 0',
          'test:coverage': 'echo "Lines: 85% (17/20)" && exit 0'
        }
      };
      await fs.writeFile(path.join(pluginDir, 'package.json'), JSON.stringify(packageJson, null, 2));

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['tests'],
        functional: true
      });

      assert.notEqual(result.isError, true);
      // Should handle different command exit codes
    });

    it('should test stderr handling in runCommand', async function () {
      const pluginDir = path.join(fixturesDir, 'stderr-command');
      await createMetalsmithPlugin(pluginDir, {
        hasFactoryPattern: true,
        manipulatesFiles: true
      });

      // Create a package.json with a command that writes to stderr
      const packageJson = {
        name: 'test-metalsmith-plugin',
        version: '1.0.0',
        main: 'src/index.js',
        scripts: {
          test:
            process.platform === 'win32' ? 'echo "error message" 1>&2 && exit 0' : 'echo "error message" >&2; exit 0',
          'test:coverage': 'echo "coverage: 100%"'
        }
      };
      await fs.writeFile(path.join(pluginDir, 'package.json'), JSON.stringify(packageJson, null, 2));

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['tests'],
        functional: true
      });

      assert.notEqual(result.isError, true);
      // Should handle stderr output gracefully
    });

    it('should test various complexity thresholds', async function () {
      const pluginDir = path.join(fixturesDir, 'complexity-thresholds');
      await fs.mkdir(pluginDir, { recursive: true });
      await fs.mkdir(path.join(pluginDir, 'src'), { recursive: true });

      // Create a plugin with very high complexity to trigger different threshold paths
      const highComplexityPlugin = `export default function plugin(options = {}) {
  return function (files, metalsmith, done) {
    // Extremely complex nested structure to trigger high complexity warnings
    for (const filepath of Object.keys(files)) {
      if (filepath.endsWith('.md')) {
        for (let i = 0; i < 10; i++) {
          for (let j = 0; j < 10; j++) {
            for (let k = 0; k < 5; k++) {
              if (i % 2 === 0) {
                if (j % 3 === 0) {
                  if (k % 2 === 0) {
                    // Deep nesting
                    const file = files[filepath];
                    if (file.contents) {
                      file.processed = true;
                      file.complexity = i + j + k;
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
    done();
  };
}`;

      await fs.writeFile(path.join(pluginDir, 'src/index.js'), highComplexityPlugin);

      const packageJson = {
        name: 'test-high-complexity-plugin',
        version: '1.0.0',
        main: 'src/index.js'
      };
      await fs.writeFile(path.join(pluginDir, 'package.json'), JSON.stringify(packageJson, null, 2));

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['structure']
      });

      assert.notEqual(result.isError, true);
      // Should detect and report high complexity
    });

    it('should test missing main file and error boundaries', async function () {
      const pluginDir = path.join(fixturesDir, 'missing-main');
      await fs.mkdir(pluginDir, { recursive: true });

      // Create package.json pointing to non-existent main file
      const packageJson = {
        name: 'test-missing-main-plugin',
        version: '1.0.0',
        main: 'src/non-existent.js'
      };
      await fs.writeFile(path.join(pluginDir, 'package.json'), JSON.stringify(packageJson, null, 2));

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['structure', 'performance', 'security', 'metalsmith-patterns']
      });

      assert.notEqual(result.isError, true);
      // Should handle missing main file gracefully in all validation checks
    });

    it('should test with existing test fixtures', async function () {
      const pluginDir = path.join(fixturesDir, 'with-fixtures');
      await createMetalsmithPlugin(pluginDir);

      // Create test fixtures directory with files
      await fs.mkdir(path.join(pluginDir, 'test/fixtures/basic'), { recursive: true });
      await fs.writeFile(path.join(pluginDir, 'test/fixtures/basic/sample.md'), '# Test');
      await fs.writeFile(path.join(pluginDir, 'test/fixtures/basic/index.html'), '<html></html>');

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['tests']
      });

      assert.notEqual(result.isError, true);
      const text = result.content[0].text;
      assert.ok(text.includes('Test fixtures present'));
    });

    it('should test functional validation with coverage output', async function () {
      const pluginDir = path.join(fixturesDir, 'coverage-output');
      await createMetalsmithPlugin(pluginDir, {
        hasFactoryPattern: true,
        manipulatesFiles: true
      });

      // Create a package.json with test scripts that return coverage percentage
      const packageJson = {
        name: 'test-metalsmith-plugin',
        version: '1.0.0',
        main: 'src/index.js',
        scripts: {
          test: 'echo "test passed"',
          'test:coverage': 'echo "Lines: 95% (19/20)"'
        }
      };
      await fs.writeFile(path.join(pluginDir, 'package.json'), JSON.stringify(packageJson, null, 2));

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['tests'],
        functional: true
      });

      assert.notEqual(result.isError, true);
      const text = result.content[0].text;
      assert.ok(text.includes('Coverage generated successfully'));
    });

    it('should test documentation with all required sections', async function () {
      const pluginDir = path.join(fixturesDir, 'complete-docs');
      await createMetalsmithPlugin(pluginDir);

      // Create a comprehensive README with all expected sections
      const readme = `# Test Plugin

## Installation

npm install test-plugin

## Usage

\`\`\`js
const plugin = require('test-plugin');
\`\`\`

## Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| enabled | boolean | true | Enable processing |

## Examples

Basic usage example.

## API

### plugin(options)

Main function.

## License

MIT
`;
      await fs.writeFile(path.join(pluginDir, 'README.md'), readme);

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['docs']
      });

      assert.notEqual(result.isError, true);
      const text = result.content[0].text;
      assert.ok(text.includes('Installation'));
      assert.ok(text.includes('Usage'));
      assert.ok(text.includes('Options'));
    });

    it('should test package.json with all recommended fields', async function () {
      const pluginDir = path.join(fixturesDir, 'complete-package');
      await fs.mkdir(pluginDir, { recursive: true });
      await fs.mkdir(path.join(pluginDir, 'src'), { recursive: true });

      await createMetalsmithPlugin(pluginDir);

      // Create a comprehensive package.json
      const packageJson = {
        name: 'metalsmith-test-plugin',
        version: '1.0.0',
        description: 'A comprehensive test plugin',
        main: 'src/index.js',
        license: 'MIT',
        author: 'Test Author <test@example.com>',
        scripts: {
          test: 'mocha test',
          'test:coverage': 'c8 mocha test',
          lint: 'eslint src test',
          format: 'prettier --write src test',
          build: 'microbundle'
        },
        repository: {
          type: 'git',
          url: 'https://github.com/test/metalsmith-test-plugin'
        },
        keywords: ['metalsmith', 'plugin'],
        engines: {
          node: '>=18.0.0'
        },
        files: ['src/', 'lib/', 'README.md'],
        homepage: 'https://github.com/test/metalsmith-test-plugin#readme',
        bugs: {
          url: 'https://github.com/test/metalsmith-test-plugin/issues'
        }
      };
      await fs.writeFile(path.join(pluginDir, 'package.json'), JSON.stringify(packageJson, null, 2));

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['package-json']
      });

      assert.notEqual(result.isError, true);
      const text = result.content[0].text;
      assert.ok(text.includes('Plugin name follows convention')); // Should validate the name
    });

    it('should test all validation with comprehensive plugin', async function () {
      const pluginDir = path.join(fixturesDir, 'comprehensive');
      await fs.mkdir(pluginDir, { recursive: true });
      await fs.mkdir(path.join(pluginDir, 'src'), { recursive: true });
      await fs.mkdir(path.join(pluginDir, 'test/fixtures/basic'), { recursive: true });

      // Create a comprehensive plugin with all features
      const comprehensivePlugin = `/**
 * A comprehensive Metalsmith plugin for testing
 * @param {Object} options - Plugin options
 * @param {boolean} options.enabled - Enable processing
 * @returns {Function} Metalsmith plugin function
 */
export default function plugin(options = {}) {
  const defaults = { enabled: true };
  options = { ...defaults, ...options };
  
  // Set function name for debugging
  Object.defineProperty(plugin, 'name', { value: 'comprehensivePlugin' });
  
  return function (files, metalsmith, done) {
    // Check options validation
    if (typeof options !== 'object') {
      return done(new Error('Options must be an object'));
    }
    
    // Access global metadata
    const metadata = metalsmith.metadata();
    
    // Process files efficiently
    Object.keys(files).filter(filepath => filepath.endsWith('.md')).forEach(filepath => {
      const file = files[filepath];
      
      // Buffer handling
      if (Buffer.isBuffer(file.contents)) {
        const content = file.contents.toString();
        file.contents = Buffer.from(content + '\\n<!-- processed -->');
      }
      
      // Add metadata
      file.processed = true;
      file.timestamp = Date.now();
    });
    
    done();
  };
}`;

      await fs.writeFile(path.join(pluginDir, 'src/index.js'), comprehensivePlugin);

      // Create test fixtures
      await fs.writeFile(path.join(pluginDir, 'test/fixtures/basic/sample.md'), '# Test');

      // Create configs
      await fs.writeFile(path.join(pluginDir, '.release-it.json'), '{}');
      await fs.writeFile(path.join(pluginDir, 'biome.json'), '{}');

      // Create comprehensive package.json
      const packageJson = {
        name: 'metalsmith-comprehensive-plugin',
        version: '1.0.0',
        description: 'A comprehensive test plugin',
        main: 'src/index.js',
        license: 'MIT',
        scripts: {
          test: 'echo "test passed"',
          'test:coverage': 'echo "Lines: 100% (50/50)"',
          lint: 'eslint src test'
        },
        repository: {
          type: 'git',
          url: 'https://github.com/test/metalsmith-comprehensive-plugin'
        },
        keywords: ['metalsmith', 'plugin'],
        engines: {
          node: '>=18.0.0'
        }
      };
      await fs.writeFile(path.join(pluginDir, 'package.json'), JSON.stringify(packageJson, null, 2));

      // Create README
      const readme = `# Metalsmith Comprehensive Plugin

## Installation
npm install metalsmith-comprehensive-plugin

## Usage
\`\`\`js
const plugin = require('metalsmith-comprehensive-plugin');
\`\`\`

## Options
| Option | Type | Default | Description |
|--------|------|---------|-------------|
| enabled | boolean | true | Enable processing |

## License
MIT
`;
      await fs.writeFile(path.join(pluginDir, 'README.md'), readme);

      const result = await validatePluginTool({
        path: pluginDir,
        functional: true // Test all checks in functional mode
      });

      assert.notEqual(result.isError, true);
      // This comprehensive test should trigger many of the uncovered code paths
    });

    it('should test non-functional mode recommended directories', async function () {
      const pluginDir = path.join(fixturesDir, 'non-functional');
      await createMetalsmithPlugin(pluginDir);

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['structure'],
        functional: false // Explicitly test non-functional mode
      });

      assert.notEqual(result.isError, true);
      // Should check recommended directories in traditional mode
    });

    it('should test alternative recommendation paths for non-release files', async function () {
      const pluginDir = path.join(fixturesDir, 'alt-recommendations');
      await createMetalsmithPlugin(pluginDir);

      // Don't create .release-it.json, so it tests the alternative path
      // The test will check for other recommended files and trigger line 227-228

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['structure']
      });

      assert.notEqual(result.isError, true);
      const text = result.content[0].text;
      assert.ok(text.includes('Consider adding')); // Should have recommendations
    });

    it('should test runCommand spawn error handling', async function () {
      const pluginDir = path.join(fixturesDir, 'spawn-error');
      await createMetalsmithPlugin(pluginDir, {
        hasFactoryPattern: true,
        manipulatesFiles: true
      });

      // Create a package.json with an invalid command that will cause spawn error
      const packageJson = {
        name: 'test-metalsmith-plugin',
        version: '1.0.0',
        main: 'src/index.js',
        scripts: {
          test: '/this/command/does/not/exist',
          'test:coverage': 'echo "coverage: 100%"'
        }
      };
      await fs.writeFile(path.join(pluginDir, 'package.json'), JSON.stringify(packageJson, null, 2));

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['tests'],
        functional: true
      });

      assert.notEqual(result.isError, true);
      // Should handle spawn errors gracefully
    });

    it('should test complexity analysis with file iteration edge cases', async function () {
      const pluginDir = path.join(fixturesDir, 'complexity-edges');
      await fs.mkdir(pluginDir, { recursive: true });
      await fs.mkdir(path.join(pluginDir, 'src'), { recursive: true });

      // Create a plugin that triggers specific complexity edge cases
      const edgeCasePlugin = `export default function plugin(options = {}) {
  return function (files, metalsmith, done) {
    // Test specific patterns that might trigger uncovered lines
    const keys = Object.keys(files);
    if (keys.length === 0) {
      return done();
    }
    
    // Trigger various edge conditions
    keys.forEach(filepath => {
      try {
        const file = files[filepath];
        if (!file) return;
        
        // Various processing patterns
        if (file.contents && file.contents.length > 0) {
          file.processed = true;
        }
      } catch (err) {
        // Error handling pattern
        return done(err);
      }
    });
    
    done();
  };
}`;

      await fs.writeFile(path.join(pluginDir, 'src/index.js'), edgeCasePlugin);

      const packageJson = {
        name: 'test-complexity-edges',
        version: '1.0.0',
        main: 'src/index.js'
      };
      await fs.writeFile(path.join(pluginDir, 'package.json'), JSON.stringify(packageJson, null, 2));

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['structure'],
        functional: true
      });

      assert.notEqual(result.isError, true);
      // Should analyze complexity and hit edge case paths
    });

    it('should test various uncovered error paths', async function () {
      const pluginDir = path.join(fixturesDir, 'error-paths');
      await createMetalsmithPlugin(pluginDir);

      // Create a scenario that might trigger uncovered paths
      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['tests', 'structure'],
        functional: false // Use non-functional mode to trigger different paths
      });

      assert.notEqual(result.isError, true);
      // Should test various error handling paths
    });

    it('should validate GitHub auto-generated release notes', async function () {
      const pluginDir = path.join(fixturesDir, 'release-notes-test');
      await createTestPlugin('release-notes-test');

      // Create .release-it.json with GitHub auto-generated release notes
      const releaseItConfig = {
        github: {
          release: true,
          autoGenerate: true
        }
      };
      await fs.writeFile(path.join(pluginDir, '.release-it.json'), JSON.stringify(releaseItConfig, null, 2));

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['release-notes']
      });

      assert.notEqual(result.isError, true);
      const text = result.content[0].text;
      assert.ok(text.includes('✓ Release-it configured with GitHub auto-generated release notes'));
    });

    it('should detect missing autoGenerate configuration', async function () {
      const pluginDir = path.join(fixturesDir, 'no-release-notes');
      await createTestPlugin('no-release-notes');

      // Create .release-it.json without autoGenerate
      const releaseItConfig = {
        github: {
          release: true
        }
      };
      await fs.writeFile(path.join(pluginDir, '.release-it.json'), JSON.stringify(releaseItConfig, null, 2));

      const result = await validatePluginTool({
        path: pluginDir,
        checks: ['release-notes']
      });

      assert.notEqual(result.isError, true);
      const text = result.content[0].text;
      assert.ok(
        text.includes('💡 Consider setting github.autoGenerate to true in .release-it.json for automatic release notes')
      );
    });
  });

  describe('ESM-only scaffold (v3.0.0)', function () {
    it('should fail when README code block uses require()', async function () {
      const pluginDir = path.join(fixturesDir, 'esm-readme-require');
      await createEsmPluginFixture(pluginDir, {
        readmeExample: "const plugin = require('metalsmith-foo');\nMetalsmith(__dirname).use(plugin());"
      });

      const result = await validatePluginTool({ path: pluginDir, checks: ['module-consistency'] });
      const text = result.content[0].text;
      assert.ok(text.includes('README code blocks contain CommonJS syntax'), 'should flag CJS syntax in README');
      assert.ok(text.includes('require()'), 'should name require() as the offending token');
    });

    it('should fail when README code block uses __dirname', async function () {
      const pluginDir = path.join(fixturesDir, 'esm-readme-dirname');
      await createEsmPluginFixture(pluginDir, {
        readmeExample: "import plugin from 'metalsmith-foo';\nMetalsmith(__dirname).use(plugin());"
      });

      const result = await validatePluginTool({ path: pluginDir, checks: ['module-consistency'] });
      const text = result.content[0].text;
      assert.ok(text.includes('__dirname'), 'should flag __dirname');
      assert.ok(text.includes('import.meta.dirname'), 'should recommend import.meta.dirname');
    });

    it('should fail when README code block uses module.exports', async function () {
      const pluginDir = path.join(fixturesDir, 'esm-readme-module-exports');
      await createEsmPluginFixture(pluginDir, {
        readmeExample: 'module.exports = function plugin() {};'
      });

      const result = await validatePluginTool({ path: pluginDir, checks: ['module-consistency'] });
      const text = result.content[0].text;
      assert.ok(text.includes('module.exports'), 'should flag module.exports');
    });

    it('should fail when package.json is missing "type": "module"', async function () {
      const pluginDir = path.join(fixturesDir, 'esm-missing-type-module');
      await createEsmPluginFixture(pluginDir, { omitTypeModule: true });

      const result = await validatePluginTool({ path: pluginDir, checks: ['module-consistency'] });
      const text = result.content[0].text;
      assert.ok(text.includes('package.json is missing "type": "module"'), 'should flag missing type: module');
    });

    it('should pass for a clean ESM-only plugin', async function () {
      const pluginDir = path.join(fixturesDir, 'esm-clean');
      await createEsmPluginFixture(pluginDir);

      const result = await validatePluginTool({ path: pluginDir, checks: ['module-consistency'] });
      const text = result.content[0].text;
      assert.ok(text.includes('✓ README examples use ESM syntax'), 'should pass ESM check');
      assert.ok(!text.includes('CommonJS syntax'), 'should not flag any CJS syntax');
    });

    it('should flag microbundle and lib/ as legacy artifacts', async function () {
      const pluginDir = path.join(fixturesDir, 'esm-legacy-build');
      await createEsmPluginFixture(pluginDir, {
        extraPackageJson: {
          main: 'lib/index.cjs',
          module: 'lib/index.js',
          devDependencies: { microbundle: '^0.15.0' }
        },
        createLibDir: true
      });

      const result = await validatePluginTool({ path: pluginDir, checks: ['package-json'] });
      const text = result.content[0].text;
      assert.ok(text.includes('microbundle'), 'should list microbundle as legacy dep');
      assert.ok(text.includes('`main`, `module`') || text.includes('main`, `module'), 'should flag main/module fields');
      assert.ok(text.includes('`lib/`') || text.includes('lib/'), 'should flag lib/ directory');
    });
  });

  describe('Theory-of-operations doc validation', function () {
    it('should warn when docs/THEORY.md is missing', async function () {
      const pluginDir = path.join(fixturesDir, 'theory-missing');
      await fs.mkdir(pluginDir, { recursive: true });

      const result = await validatePluginTool({ path: pluginDir, checks: ['theory-doc'] });
      const text = result.content[0].text;
      assert.ok(text.includes('Missing docs/THEORY.md'), 'should flag missing theory doc as a warning');
    });

    it('should warn when docs/THEORY.md is still the unfilled stub', async function () {
      const pluginDir = path.join(fixturesDir, 'theory-stub');
      await fs.mkdir(path.join(pluginDir, 'docs'), { recursive: true });
      await fs.writeFile(
        path.join(pluginDir, 'docs/THEORY.md'),
        '# Theory of Operations\n\n<!-- TODO: Replace this stub with a real theory-of-operations document -->\n'
      );

      const result = await validatePluginTool({ path: pluginDir, checks: ['theory-doc'] });
      const text = result.content[0].text;
      assert.ok(text.includes('still the unfilled scaffold stub'), 'should flag unfilled stub as a warning');
    });

    it('should pass when docs/THEORY.md has been filled in', async function () {
      const pluginDir = path.join(fixturesDir, 'theory-filled');
      await fs.mkdir(path.join(pluginDir, 'docs'), { recursive: true });
      await fs.writeFile(
        path.join(pluginDir, 'docs/THEORY.md'),
        '# Theory of Operations\n\nThis plugin transforms HTML files in the Metalsmith pipeline by injecting metadata tags.\n'
      );

      const result = await validatePluginTool({ path: pluginDir, checks: ['theory-doc'] });
      const text = result.content[0].text;
      assert.ok(
        text.includes('docs/THEORY.md exists and has been filled in'),
        'should pass when stub markers are gone'
      );
    });
  });

  describe('CI/CD recommended files validation', function () {
    it('should recommend test-matrix.yml when missing', async function () {
      // Minimal plugin fixture without any .github/workflows files. Structure
      // check should surface a specific recommendation pointing at the matrix
      // workflow template, not a generic "missing file" note.
      const pluginDir = path.join(fixturesDir, 'missing-test-matrix');
      await fs.mkdir(path.join(pluginDir, 'src'), { recursive: true });
      await fs.mkdir(path.join(pluginDir, 'test'), { recursive: true });
      await fs.writeFile(
        path.join(pluginDir, 'package.json'),
        JSON.stringify({ name: 'metalsmith-x', version: '1.0.0' })
      );
      await fs.writeFile(path.join(pluginDir, 'src/index.js'), 'export default () => () => {};\n');
      await fs.writeFile(path.join(pluginDir, 'README.md'), '# x\n');

      const result = await validatePluginTool({ path: pluginDir, checks: ['structure'] });
      const text = result.content[0].text;
      assert.ok(text.includes('.github/workflows/test-matrix.yml'), 'should name the missing matrix workflow file');
      assert.ok(
        text.includes('multiple Node.js versions'),
        'should include the matrix-workflow-specific recommendation message'
      );
    });

    it('should recommend dependabot.yml when missing', async function () {
      const pluginDir = path.join(fixturesDir, 'missing-dependabot');
      await fs.mkdir(path.join(pluginDir, 'src'), { recursive: true });
      await fs.mkdir(path.join(pluginDir, 'test'), { recursive: true });
      await fs.writeFile(
        path.join(pluginDir, 'package.json'),
        JSON.stringify({ name: 'metalsmith-x', version: '1.0.0' })
      );
      await fs.writeFile(path.join(pluginDir, 'src/index.js'), 'export default () => () => {};\n');
      await fs.writeFile(path.join(pluginDir, 'README.md'), '# x\n');

      const result = await validatePluginTool({ path: pluginDir, checks: ['structure'] });
      const text = result.content[0].text;
      assert.ok(text.includes('.github/dependabot.yml'), 'should name the missing dependabot config');
      assert.ok(
        text.includes('automated weekly dependency updates'),
        'should include the dependabot-specific recommendation message'
      );
    });
  });

  describe('Modular plugin layout (src/**/*.js scanning)', function () {
    // Content-pattern checks must look at every file under src/, not just
    // src/index.js. Plugins that split work into modules (config.js,
    // file-processor.js, etc.) used to trigger false-positive warnings
    // because the validator only scanned the entry file.

    it('should detect files-object iteration in a sibling module', async function () {
      const pluginDir = path.join(fixturesDir, 'modular-iteration');
      await fs.mkdir(path.join(pluginDir, 'src'), { recursive: true });
      await fs.writeFile(
        path.join(pluginDir, 'src/index.js'),
        `import { processFiles } from './file-processor.js';
export default function plugin(options = {}) {
  return function (files, metalsmith, done) {
    processFiles(files, metalsmith, options).then(() => done()).catch(done);
  };
}\n`
      );
      await fs.writeFile(
        path.join(pluginDir, 'src/file-processor.js'),
        `export async function processFiles(files, metalsmith, options) {
  const matched = metalsmith.match(options.pattern || '**/*.md', Object.keys(files));
  for (const name of matched.filter((n) => !n.startsWith('_'))) {
    const file = files[name];
    file.contents = Buffer.from(file.contents.toString().toUpperCase());
  }
}\n`
      );
      await fs.writeFile(
        path.join(pluginDir, 'package.json'),
        JSON.stringify({ name: 'metalsmith-x', version: '1.0.0' })
      );

      const result = await validatePluginTool({ path: pluginDir, checks: ['performance', 'metalsmith-patterns'] });
      const text = result.content[0].text;
      assert.ok(text.includes('Proper files object iteration detected'), 'should credit iteration in module');
      assert.ok(
        text.includes('File filtering before processing detected'),
        'should credit metalsmith.match() filtering'
      );
      assert.ok(text.includes('Plugin properly interacts with files object'), 'should credit module file access');
      assert.ok(
        !text.includes('Use Object.keys(files) or for...in to iterate'),
        'should NOT recommend iteration when a module already does it'
      );
      assert.ok(
        !text.includes('Consider filtering files before expensive content transformations'),
        'should NOT recommend filtering when a module already filters'
      );
      assert.ok(
        !text.includes('Plugin should interact with the files object'),
        'should NOT warn about missing file interaction'
      );
    });

    it('should detect native-method usage in a sibling module', async function () {
      const pluginDir = path.join(fixturesDir, 'modular-native');
      await fs.mkdir(path.join(pluginDir, 'src'), { recursive: true });
      await fs.writeFile(
        path.join(pluginDir, 'src/index.js'),
        `import { run } from './runner.js';
export default function plugin(options = {}) {
  return function (files, metalsmith, done) {
    run(files, metalsmith).then(() => done()).catch(done);
  };
}\n`
      );
      await fs.writeFile(
        path.join(pluginDir, 'src/runner.js'),
        `export async function run(files, metalsmith) {
  const debug = metalsmith.debug('metalsmith-x');
  const matches = metalsmith.match('**/*.md', Object.keys(files));
  debug('matched %d files', matches.length);
}\n`
      );
      await fs.writeFile(
        path.join(pluginDir, 'package.json'),
        JSON.stringify({ name: 'metalsmith-x', version: '1.0.0' })
      );

      const result = await validatePluginTool({ path: pluginDir, checks: ['metalsmith-patterns'] });
      const text = result.content[0].text;
      assert.ok(text.includes('Using metalsmith.debug() for debugging'), 'should credit metalsmith.debug() in module');
      assert.ok(
        text.includes('Using metalsmith.match() for pattern matching'),
        'should credit metalsmith.match() in module'
      );
    });

    it('should keep export-shape checks scoped to the entry file', async function () {
      // The factory pattern, function signature, and Object.defineProperty(name)
      // checks must look at the entry file only — they're statements about the
      // default export. A module exporting a non-plugin function shouldn't
      // count as the entry's factory.
      const pluginDir = path.join(fixturesDir, 'modular-entry-shape');
      await fs.mkdir(path.join(pluginDir, 'src'), { recursive: true });
      await fs.writeFile(
        path.join(pluginDir, 'src/index.js'),
        `import { processFiles } from './file-processor.js';
function plugin(options = {}) {
  return function (files, metalsmith, done) {
    processFiles(files).then(() => done()).catch(done);
  };
}
Object.defineProperty(plugin, 'name', { value: 'metalsmithX' });
export default plugin;\n`
      );
      await fs.writeFile(
        path.join(pluginDir, 'src/file-processor.js'),
        `export async function processFiles(files) {
  for (const name of Object.keys(files)) {
    files[name].contents = Buffer.from(files[name].contents.toString());
  }
}\n`
      );
      await fs.writeFile(
        path.join(pluginDir, 'package.json'),
        JSON.stringify({ name: 'metalsmith-x', version: '1.0.0' })
      );

      const result = await validatePluginTool({ path: pluginDir, checks: ['metalsmith-patterns'] });
      const text = result.content[0].text;
      assert.ok(
        text.includes('Plugin function name set for debugging'),
        'should credit Object.defineProperty in entry'
      );
      assert.ok(
        text.includes('Correct Metalsmith plugin function signature detected'),
        'should credit entry signature'
      );
    });
  });
});

/**
 * Create an ESM-only plugin fixture for module-consistency and legacy-flagging tests.
 * Writes a minimal but valid plugin with configurable README example and package.json extras.
 */
async function createEsmPluginFixture(pluginDir, options = {}) {
  await fs.mkdir(path.join(pluginDir, 'src'), { recursive: true });
  await fs.mkdir(path.join(pluginDir, 'test'), { recursive: true });

  const packageJson = {
    name: 'metalsmith-esm-fixture',
    version: '1.0.0',
    description: 'ESM fixture',
    license: 'MIT',
    exports: './src/index.js',
    files: ['src/**/*.js', 'LICENSE', 'README.md'],
    scripts: {
      test: "node --test 'test/**/*.test.js'"
    },
    engines: { node: '>= 22.0.0' },
    ...options.extraPackageJson
  };
  if (!options.omitTypeModule) {
    packageJson.type = 'module';
  }
  await fs.writeFile(path.join(pluginDir, 'package.json'), JSON.stringify(packageJson, null, 2));

  await fs.writeFile(
    path.join(pluginDir, 'src/index.js'),
    `export default function plugin(options = {}) {
  return function (files, metalsmith, done) { done(); };
}
`
  );

  const example =
    options.readmeExample ??
    "import Metalsmith from 'metalsmith';\nimport plugin from 'metalsmith-esm-fixture';\nMetalsmith(import.meta.dirname).use(plugin());";
  await fs.writeFile(
    path.join(pluginDir, 'README.md'),
    `# metalsmith-esm-fixture\n\n## Usage\n\n\`\`\`js\n${example}\n\`\`\`\n`
  );

  if (options.createLibDir) {
    await fs.mkdir(path.join(pluginDir, 'lib'), { recursive: true });
    await fs.writeFile(path.join(pluginDir, 'lib/index.js'), '// built artifact\n');
  }
}

/**
 * Create a test plugin fixture
 */
async function createTestPlugin(name, options = {}) {
  const pluginDir = path.join(fixturesDir, name);
  await fs.mkdir(pluginDir, { recursive: true });

  if (options.invalid) {
    // Create an invalid plugin structure
    await fs.writeFile(path.join(pluginDir, 'index.js'), '// Invalid plugin');
    return;
  }

  // Create basic structure
  await fs.mkdir(path.join(pluginDir, 'src'), { recursive: true });
  await fs.mkdir(path.join(pluginDir, 'test'), { recursive: true });

  // Create package.json
  const packageJson = {
    name: `metalsmith-${name}`,
    version: '1.0.0',
    description: `Test plugin ${name}`,
    main: 'src/index.js',
    license: 'MIT',
    scripts: {
      test: 'mocha test',
      lint: 'eslint src test'
    },
    repository: {
      type: 'git',
      url: `https://github.com/test/${name}`
    },
    keywords: ['metalsmith', 'plugin'],
    engines: {
      node: '>=18.0.0'
    }
  };

  if (!options.minimal) {
    packageJson.scripts['test:coverage'] = 'c8 npm test';
    packageJson.scripts.format = 'prettier --write .';
  }

  await fs.writeFile(path.join(pluginDir, 'package.json'), JSON.stringify(packageJson, null, 2));

  // Create src/index.js
  await fs.writeFile(
    path.join(pluginDir, 'src/index.js'),
    `export default function plugin(options = {}) {
  return function (files, metalsmith, done) {
    done();
  };
}`
  );

  // Create README.md
  let readme = `# metalsmith-${name}

> Test plugin ${name}

## Installation

\`\`\`bash
npm install metalsmith-${name}
\`\`\`
`;

  if (!options.minimal) {
    readme += `
## Usage

\`\`\`js
import plugin from 'metalsmith-${name}';
\`\`\`

## Options

- \`option\`: Description

## Examples

\`\`\`js
metalsmith.use(plugin({ option: 'value' }));
\`\`\`
`;
  }

  await fs.writeFile(path.join(pluginDir, 'README.md'), readme);

  // Create test file
  await fs.writeFile(
    path.join(pluginDir, 'test/index.test.js'),
    `import { expect } from 'chai';
import plugin from '../src/index.js';

describe('plugin', () => {
  it('should export a function', () => {
    assert.equal(typeof plugin, 'function');
  });
});`
  );

  if (!options.minimal) {
    // Create additional recommended structure
    await fs.mkdir(path.join(pluginDir, 'src/utils'), { recursive: true });
    await fs.mkdir(path.join(pluginDir, 'src/processors'), { recursive: true });
    await fs.mkdir(path.join(pluginDir, 'test/fixtures'), { recursive: true });

    // Create Biome config
    await fs.writeFile(path.join(pluginDir, 'biome.json'), '{}');

    // Create LICENSE
    await fs.writeFile(path.join(pluginDir, 'LICENSE'), 'MIT License');
  }
}

/**
 * Create a test plugin for performance validation
 */
async function createPerformancePlugin(pluginDir, patterns = {}) {
  await fs.mkdir(pluginDir, { recursive: true });
  await fs.mkdir(path.join(pluginDir, 'src'), { recursive: true });

  let pluginCode = `export default function plugin(options = {}) {
  return function (files, metalsmith, done) {`;

  if (patterns.hasObjectKeys) {
    pluginCode += `
    Object.keys(files).forEach(filepath => {
      const file = files[filepath];`;
  }

  if (patterns.hasRegExpPrecompiled) {
    pluginCode += `
    const pattern = /\\.md$/;
    if (pattern.test(filepath)) {`;
  }

  if (patterns.hasRegExpInLoop) {
    pluginCode += `
    Object.keys(files).forEach(filepath => {
      const pattern = new RegExp('\\.md$');
      if (pattern.test(filepath)) {`;
  }

  if (patterns.hasBufferHandling) {
    pluginCode += `
      if (file.contents && Buffer.isBuffer(file.contents)) {
        const content = file.contents.toString();`;
  }

  if (patterns.hasStringConcatenation) {
    pluginCode += `
        file.contents = Buffer.from(content + "<!-- processed -->");`;
  }

  if (patterns.hasDestructuring) {
    pluginCode += `
      const { contents, stats } = file;`;
  }

  if (patterns.hasObjectCloning) {
    pluginCode += `
    const filesCopy = JSON.parse(JSON.stringify(files));`;
  }

  if (patterns.hasAsyncOperations) {
    pluginCode += `
    await processFile(file);`;
  }

  // Close any open blocks
  if (patterns.hasObjectKeys || patterns.hasRegExpInLoop) {
    pluginCode += `
      }
    });`;
  }

  if (patterns.hasDoneCallback || !patterns.hasAsyncOperations) {
    pluginCode += `
    done();`;
  }

  pluginCode += `
  };
}`;

  await fs.writeFile(path.join(pluginDir, 'src/index.js'), pluginCode);

  // Create basic package.json
  const packageJson = {
    name: 'test-performance-plugin',
    version: '1.0.0',
    main: 'src/index.js'
  };
  await fs.writeFile(path.join(pluginDir, 'package.json'), JSON.stringify(packageJson, null, 2));
}

/**
 * Create a test plugin for security validation
 */
async function createSecurityPlugin(pluginDir, patterns = {}) {
  await fs.mkdir(pluginDir, { recursive: true });
  await fs.mkdir(path.join(pluginDir, 'src'), { recursive: true });

  let pluginCode = `export default function plugin(options = {}) {
  return function (files, metalsmith, done) {`;

  if (patterns.hasEval) {
    pluginCode += `
    const result = eval('1 + 1');`;
  }

  if (patterns.hasShellExecution) {
    pluginCode += `
    const { exec } = require('child_process');
    exec('ls -la');`;
  }

  if (patterns.hasHardcodedSecrets) {
    pluginCode += `
    const apiKey = "sk-1234567890abcdef";
    const password = "supersecret123";`;
  }

  if (patterns.hasErrorHandling) {
    pluginCode += `
    try {
      // File operations
      Object.keys(files).forEach(filepath => {
        const file = files[filepath];
        if (file.contents) {
          file.processed = true;
        }
      });
    } catch (error) {
      return done(error);
    }`;
  }

  if (patterns.hasContentValidation) {
    pluginCode += `
    Object.keys(files).forEach(filepath => {
      const file = files[filepath];
      if (typeof file.contents !== 'undefined' && Buffer.isBuffer(file.contents)) {
        // Process content
      }
    });`;
  }

  if (patterns.hasEnvLogging) {
    pluginCode += `
    console.log('API Key:', process.env.API_KEY);
    console.log('Environment:', process.env);`;
  }

  pluginCode += `
    done();
  };
}`;

  await fs.writeFile(path.join(pluginDir, 'src/index.js'), pluginCode);

  // Create package.json with security-related scripts
  const packageJson = {
    name: 'test-security-plugin',
    version: '1.0.0',
    main: 'src/index.js',
    scripts: {}
  };

  if (patterns.hasAuditScript) {
    packageJson.scripts.audit = 'npm audit';
  }

  if (patterns.hasPinnedVersions) {
    packageJson.dependencies = {
      'some-lib': '1.2.3'
    };
  }

  await fs.writeFile(path.join(pluginDir, 'package.json'), JSON.stringify(packageJson, null, 2));
}

/**
 * Create a test plugin for Metalsmith pattern validation
 */
async function createMetalsmithPlugin(pluginDir, patterns = {}) {
  await fs.mkdir(pluginDir, { recursive: true });
  await fs.mkdir(path.join(pluginDir, 'src'), { recursive: true });

  let pluginCode = '';

  if (patterns.hasFactoryPattern) {
    pluginCode = `export default function plugin(options = {}) {
  const defaults = { enabled: true };
  options = { ...defaults, ...options };
  
  return function (files, metalsmith, done) {`;
  } else if (patterns.hasDirectExport) {
    pluginCode = `export default function plugin(files, metalsmith, done) {`;
  } else if (patterns.isNonPlugin && (patterns.noFactoryPattern || patterns.noDirectExport)) {
    pluginCode = `export default function plugin(metalsmith) {`;
  } else if (patterns.noOptionsValidation) {
    pluginCode = `export default function plugin() {
  return function (files, metalsmith) {`;
  } else {
    pluginCode = `export default function plugin(options = {}) {
  return function (files, metalsmith) {`;
  }

  if (patterns.manipulatesFiles) {
    pluginCode += `
    Object.keys(files).forEach(filepath => {
      const file = files[filepath];
      file.processed = true;
    });`;
  } else if (patterns.noFileInteraction) {
    pluginCode += `
    // Plugin doesn't interact with files
    console.log('Processing...');`;
  }

  if (patterns.hasMetadata) {
    pluginCode += `
    Object.keys(files).forEach(filepath => {
      const file = files[filepath];
      file.customMeta = 'value';
      file.timestamp = Date.now();
    });`;
  }

  if (patterns.processesContents) {
    pluginCode += `
    Object.keys(files).filter(filepath => filepath.endsWith('.md')).forEach(filepath => {
      const file = files[filepath];`;

    if (patterns.hasBufferCheck) {
      pluginCode += `
      if (Buffer.isBuffer(file.contents)) {
        const content = file.contents.toString();
        file.contents = Buffer.from(content + '\\n<!-- processed -->');
      }`;
    } else {
      pluginCode += `
      const content = file.contents.toString();
      file.contents = Buffer.from(content + '\\n<!-- processed -->');`;
    }

    pluginCode += `
    });`;
  }

  if (patterns.hasFileFiltering) {
    pluginCode += `
    const markdownFiles = Object.keys(files).filter(filepath => path.extname(filepath) === '.md');`;
  }

  if (patterns.hasOptionsValidation) {
    pluginCode += `
    const validatedOptions = { ...defaults, ...options };`;
  }

  if (patterns.hasAsyncWithoutDone) {
    pluginCode += `
    await someAsyncOperation();`;
  }

  if (patterns.hasErrorPropagation) {
    pluginCode += `
    try {
      await processFiles();
    } catch (err) {
      return done(err);
    }`;
  } else if (patterns.noErrorPropagation && patterns.hasAsyncOperations) {
    pluginCode += `
    await processFiles(); // No error handling`;
  }

  if (patterns.hasNameProperty && !patterns.noNameProperty) {
    pluginCode += `
    Object.defineProperty(plugin, 'name', { value: 'myPlugin' });`;
  }

  if (patterns.returnsMetalsmith && patterns.isNonPlugin) {
    pluginCode += `
    return metalsmith;`;
  }

  // Close the function
  if (patterns.isNonPlugin) {
    // Non-plugin function
    pluginCode += `
}`;
  } else if (
    patterns.hasFactoryPattern ||
    (!patterns.hasDirectExport && !patterns.hasAsyncWithoutDone && !patterns.returnsMetalsmith)
  ) {
    pluginCode += `
    done();
  };
}`;
  } else {
    pluginCode += `
    done();
}`;
  }

  await fs.writeFile(path.join(pluginDir, 'src/index.js'), pluginCode);

  // Create basic package.json
  const packageJson = {
    name: 'test-metalsmith-plugin',
    version: '1.0.0',
    main: 'src/index.js'
  };
  await fs.writeFile(path.join(pluginDir, 'package.json'), JSON.stringify(packageJson, null, 2));
}

/**
 * Create a test plugin for JSDoc validation
 */
async function createJSDocPlugin(pluginDir, patterns = {}) {
  await fs.mkdir(pluginDir, { recursive: true });
  await fs.mkdir(path.join(pluginDir, 'src'), { recursive: true });

  let pluginCode = '';

  if (patterns.hasTypedef) {
    pluginCode += `/**
 * @typedef {Object} Options
 * @property {boolean} enabled - Whether plugin is enabled
 */

`;
  }

  if (patterns.hasFunctionDoc) {
    pluginCode += `/**
 * Plugin for processing files
 * @param {Options} options - Plugin options
 * @returns {import('metalsmith').Plugin} Metalsmith plugin
 */
`;
  }

  pluginCode += `export default function plugin(options = {}) {
  return function (files, metalsmith, done) {
    done();
  };
}`;

  await fs.writeFile(path.join(pluginDir, 'src/index.js'), pluginCode);

  const packageJson = {
    name: 'test-jsdoc-plugin',
    version: '1.0.0',
    main: 'src/index.js'
  };
  await fs.writeFile(path.join(pluginDir, 'package.json'), JSON.stringify(packageJson, null, 2));
}

/**
 * Create a test plugin for integration validation
 */
async function createIntegrationPlugin(pluginDir) {
  await fs.mkdir(pluginDir, { recursive: true });
  await fs.mkdir(path.join(pluginDir, 'src'), { recursive: true });

  const pluginCode = `export default function plugin(options = {}) {
  return function (files, metalsmith, done) {
    Object.keys(files).forEach(filepath => {
      const file = files[filepath];
      file.layout = 'default';
      file.collection = 'posts';
      file.metadata = metalsmith.metadata();
    });
    done();
  };
}`;

  await fs.writeFile(path.join(pluginDir, 'src/index.js'), pluginCode);

  const packageJson = {
    name: 'test-integration-plugin',
    version: '1.0.0',
    main: 'src/index.js'
  };
  await fs.writeFile(path.join(pluginDir, 'package.json'), JSON.stringify(packageJson, null, 2));

  // Create README with pipeline examples
  const readme = `# Test Integration Plugin

## Usage

\`\`\`js
metalsmith
  .use(collections())
  .use(markdown())
  .use(plugin())
  .use(layouts());
\`\`\``;

  await fs.writeFile(path.join(pluginDir, 'README.md'), readme);
}

/**
 * Create a complex plugin for testing complexity analysis
 */
async function createComplexPlugin(pluginDir) {
  await fs.mkdir(pluginDir, { recursive: true });
  await fs.mkdir(path.join(pluginDir, 'src'), { recursive: true });

  // Create a plugin with many lines and functions to trigger complexity recommendations
  const complexCode = `import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import util from 'util';
import events from 'events';
import stream from 'stream';
import url from 'url';
import querystring from 'querystring';
import zlib from 'zlib';
import os from 'os';
import cluster from 'cluster';

export default function plugin(options = {}) {
  return function (files, metalsmith, done) {
    function process1() { return 'process1'; }
    function process2() { return 'process2'; }
    function process3() { return 'process3'; }
    function process4() { return 'process4'; }
    function process5() { return 'process5'; }
    function process6() { return 'process6'; }
    function process7() { return 'process7'; }
    function process8() { return 'process8'; }
    function process9() { return 'process9'; }
    function process10() { return 'process10'; }
    
    Object.keys(files).forEach(filepath => {
      const file = files[filepath];
      file.processed = true;
      // Many lines of processing...
      const line1 = 'line1';
      const line2 = 'line2';
      const line3 = 'line3';
      const line4 = 'line4';
      const line5 = 'line5';
      const line6 = 'line6';
      const line7 = 'line7';
      const line8 = 'line8';
      const line9 = 'line9';
      const line10 = 'line10';
      const line11 = 'line11';
      const line12 = 'line12';
      const line13 = 'line13';
      const line14 = 'line14';
      const line15 = 'line15';
      const line16 = 'line16';
      const line17 = 'line17';
      const line18 = 'line18';
      const line19 = 'line19';
      const line20 = 'line20';
      const line21 = 'line21';
      const line22 = 'line22';
      const line23 = 'line23';
      const line24 = 'line24';
      const line25 = 'line25';
      const line26 = 'line26';
      const line27 = 'line27';
      const line28 = 'line28';
      const line29 = 'line29';
      const line30 = 'line30';
      const line31 = 'line31';
      const line32 = 'line32';
      const line33 = 'line33';
      const line34 = 'line34';
      const line35 = 'line35';
      const line36 = 'line36';
      const line37 = 'line37';
      const line38 = 'line38';
      const line39 = 'line39';
      const line40 = 'line40';
      const line41 = 'line41';
      const line42 = 'line42';
      const line43 = 'line43';
      const line44 = 'line44';
      const line45 = 'line45';
      const line46 = 'line46';
      const line47 = 'line47';
      const line48 = 'line48';
      const line49 = 'line49';
      const line50 = 'line50';
      const line51 = 'line51';
      const line52 = 'line52';
      const line53 = 'line53';
      const line54 = 'line54';
      const line55 = 'line55';
      const line56 = 'line56';
      const line57 = 'line57';
      const line58 = 'line58';
      const line59 = 'line59';
      const line60 = 'line60';
      const line61 = 'line61';
      const line62 = 'line62';
      const line63 = 'line63';
      const line64 = 'line64';
      const line65 = 'line65';
      const line66 = 'line66';
      const line67 = 'line67';
      const line68 = 'line68';
      const line69 = 'line69';
      const line70 = 'line70';
      const line71 = 'line71';
      const line72 = 'line72';
      const line73 = 'line73';
      const line74 = 'line74';
      const line75 = 'line75';
      const line76 = 'line76';
      const line77 = 'line77';
      const line78 = 'line78';
      const line79 = 'line79';
      const line80 = 'line80';
      const line81 = 'line81';
      const line82 = 'line82';
      const line83 = 'line83';
      const line84 = 'line84';
      const line85 = 'line85';
      const line86 = 'line86';
      const line87 = 'line87';
      const line88 = 'line88';
      const line89 = 'line89';
      const line90 = 'line90';
      const line91 = 'line91';
      const line92 = 'line92';
      const line93 = 'line93';
      const line94 = 'line94';
      const line95 = 'line95';
      const line96 = 'line96';
      const line97 = 'line97';
      const line98 = 'line98';
      const line99 = 'line99';
      const line100 = 'line100';
      const line101 = 'line101';
      const line102 = 'line102';
      const line103 = 'line103';
      const line104 = 'line104';
      const line105 = 'line105';
      const line106 = 'line106';
      const line107 = 'line107';
      const line108 = 'line108';
      const line109 = 'line109';
      const line110 = 'line110';
      const line111 = 'line111';
      const line112 = 'line112';
      const line113 = 'line113';
      const line114 = 'line114';
      const line115 = 'line115';
      const line116 = 'line116';
      const line117 = 'line117';
      const line118 = 'line118';
      const line119 = 'line119';
      const line120 = 'line120';
      const line121 = 'line121';
      const line122 = 'line122';
      const line123 = 'line123';
      const line124 = 'line124';
      const line125 = 'line125';
      const line126 = 'line126';
      const line127 = 'line127';
      const line128 = 'line128';
      const line129 = 'line129';
      const line130 = 'line130';
      const line131 = 'line131';
      const line132 = 'line132';
      const line133 = 'line133';
      const line134 = 'line134';
      const line135 = 'line135';
      const line136 = 'line136';
      const line137 = 'line137';
      const line138 = 'line138';
      const line139 = 'line139';
      const line140 = 'line140';
      const line141 = 'line141';
      const line142 = 'line142';
      const line143 = 'line143';
      const line144 = 'line144';
      const line145 = 'line145';
      const line146 = 'line146';
      const line147 = 'line147';
      const line148 = 'line148';
      const line149 = 'line149';
      const line150 = 'line150';
      const line151 = 'line151';
      const line152 = 'line152';
      const line153 = 'line153';
      const line154 = 'line154';
      const line155 = 'line155';
      const line156 = 'line156';
      const line157 = 'line157';
      const line158 = 'line158';
      const line159 = 'line159';
      const line160 = 'line160';
      
      // Now process all those variables
      process1();
      process2();
      process3();
      process4();
      process5();
      process6();
      process7();
      process8();
      process9();
      process10();
    });
    
    done();
  };
}`;

  await fs.writeFile(path.join(pluginDir, 'src/index.js'), complexCode);

  const packageJson = {
    name: 'test-complex-plugin',
    version: '1.0.0',
    main: 'src/index.js'
  };
  await fs.writeFile(path.join(pluginDir, 'package.json'), JSON.stringify(packageJson, null, 2));
}
