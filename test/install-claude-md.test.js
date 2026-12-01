import { strict as assert } from 'node:assert';
import { describe, it, before, after } from 'node:test';
import { join } from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { installClaudeMdTool } from '../src/tools/install-claude-md.js';
import { smartMergeClaudeMd } from '../src/utils/claude-md-merge.js';

describe('install-claude-md functionality', function () {
  let tempDir;

  before(async function () {
    tempDir = join(os.tmpdir(), `mcp-test-${Date.now()}`);
    await fs.mkdir(tempDir, { recursive: true });
  });

  after(async function () {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('should correctly merge MCP section with existing content', function () {
    // Template content with full MCP section
    const templateContent = `# Plugin Name - Development Context

## Project Overview

This is a Metalsmith plugin.

## MCP Server Integration (CRITICAL)

**IMPORTANT**: This plugin was created with \`metalsmith-plugin-mcp-server\`.

### Essential MCP Commands

\`\`\`bash
# List all available templates
list-templates

# Get specific template content
get-template plugin/CLAUDE.md
\`\`\`

### CRITICAL RULES for AI Assistants

1. **ALWAYS use MCP server templates verbatim**
2. **NEVER improvise**

## Quick Commands

Some other section content.`;

    // Existing content without MCP section
    const existingContent = `# Metalsmith Sectioned Blog Pagination - Development Guide

This plugin generates paginated blog landing pages.

## Quick Commands

\`\`\`bash
# Development
npm test
\`\`\`

## Plugin Overview

This plugin creates blog pagination metadata.`;

    const result = smartMergeClaudeMd(existingContent, templateContent, { hasMcpSection: false });

    // Verify the MCP section was added
    assert.ok(result.includes('## MCP Server Integration (CRITICAL)'));
    assert.ok(result.includes('### Essential MCP Commands'));
    assert.ok(result.includes('### CRITICAL RULES for AI Assistants'));
    assert.ok(result.includes('list-templates'));

    // Verify existing content is preserved
    assert.ok(result.includes('Metalsmith Sectioned Blog Pagination - Development Guide'));
    assert.ok(result.includes('This plugin generates paginated blog landing pages'));
    assert.ok(result.includes('## Plugin Overview'));
  });

  it('should update existing MCP section correctly', function () {
    const templateContent = `# Plugin Name

## MCP Server Integration (CRITICAL)

**IMPORTANT**: Updated MCP content.

### Essential MCP Commands

New commands here.

### CRITICAL RULES for AI Assistants

New rules here.

## Other Section

Other content.`;

    const existingContent = `# My Plugin

## MCP Server Integration (CRITICAL)

Old MCP content.

## Quick Commands

My quick commands.`;

    const result = smartMergeClaudeMd(existingContent, templateContent, { hasMcpSection: true });

    // Verify MCP section was replaced with new content
    assert.ok(result.includes('**IMPORTANT**: Updated MCP content'));
    assert.ok(result.includes('### Essential MCP Commands'));
    assert.ok(result.includes('New commands here'));
    assert.ok(!result.includes('Old MCP content'));

    // Verify other sections are preserved
    assert.ok(result.includes('## Quick Commands'));
    assert.ok(result.includes('My quick commands'));
  });

  it('should handle complete MCP section with all subsections', function () {
    // This tests that all MCP subsections are properly included in the merge
    const templateContent = `# {{ name }} - Development Context

## Project Overview

This is a Metalsmith plugin.

## MCP Server Integration (CRITICAL)

**IMPORTANT**: This plugin was created with \`metalsmith-plugin-mcp-server\`. When working on this plugin, AI assistants (Claude) MUST use the MCP server tools rather than creating their own implementations.

### Essential MCP Commands

\`\`\`bash
# List all available templates
list-templates

# Get specific template content (use these exactly as provided)
get-template plugin/CLAUDE.md
get-template configs/release-it.json
get-template configs/eslint.config.js

# Validate plugin and get actionable recommendations
validate .

# Generate configuration files
configs .
\`\`\`

### CRITICAL RULES for AI Assistants

1. **ALWAYS use MCP server templates verbatim** - Never create simplified versions
2. **ALWAYS use \`list-templates\` first** to see what's available

## Quick Commands

Other commands here.`;

    const beforeContent = `# Metalsmith Sectioned Blog Pagination - Development Guide

This plugin generates paginated blog landing pages for Metalsmith sites using a modular page building paradigm.

## Quick Commands

\`\`\`bash
# Development
npm test           # Run all tests
npm run coverage   # Generate coverage report
\`\`\`

## Plugin Overview

This plugin creates blog pagination metadata that works with sectioned/modular page builders.`;

    const result = smartMergeClaudeMd(beforeContent, templateContent, { hasMcpSection: false });

    // The entire MCP section should be present
    assert.ok(result.includes('## MCP Server Integration (CRITICAL)'));
    assert.ok(result.includes('### Essential MCP Commands'));
    assert.ok(result.includes('list-templates'));
    assert.ok(result.includes('get-template plugin/CLAUDE.md'));
    assert.ok(result.includes('### CRITICAL RULES for AI Assistants'));
    assert.ok(result.includes('**ALWAYS use MCP server templates verbatim**'));

    // Original content should still be there
    assert.ok(result.includes('Metalsmith Sectioned Blog Pagination - Development Guide'));
    assert.ok(result.includes('npm test           # Run all tests'));
  });

  describe('rendering', function () {
    const cliPath = fileURLToPath(new URL('../src/cli.js', import.meta.url));
    let pluginDir;

    before(async function () {
      pluginDir = join(tempDir, 'metalsmith-render-check');
      await fs.mkdir(pluginDir, { recursive: true });
      await fs.writeFile(
        join(pluginDir, 'package.json'),
        JSON.stringify({ name: 'metalsmith-render-check', description: 'Checks rendering' })
      );
    });

    const assertRendered = (content) => {
      assert.ok(content.startsWith('# metalsmith-render-check - Development Context'));
      assert.ok(content.includes('- **async-processing** — batch processing with configurable batch sizes\n'));
      assert.equal(content.includes('{%'), false, 'template tags must not leak into CLAUDE.md');
      assert.equal(content.includes('{{'), false, 'template variables must not leak into CLAUDE.md');
    };

    it('should render conditionals when installed through the MCP tool', async function () {
      const result = await installClaudeMdTool({ path: pluginDir, replace: true });
      assert.notEqual(result.isError, true);
      assertRendered(await fs.readFile(join(pluginDir, 'CLAUDE.md'), 'utf8'));
    });

    it('should render conditionals when installed through the CLI', async function () {
      await fs.rm(join(pluginDir, 'CLAUDE.md'), { force: true });
      await promisify(execFile)(process.execPath, [cliPath, 'install-claude-md', pluginDir]);
      assertRendered(await fs.readFile(join(pluginDir, 'CLAUDE.md'), 'utf8'));
    });
  });
});
