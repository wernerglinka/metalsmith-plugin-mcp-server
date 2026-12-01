# Testing the Metalsmith MCP Server

This guide shows you how to test the MCP server locally before using it with Claude.

## Method 1: CLI Testing (Recommended)

The easiest way to test the MCP server is using the CLI interface:

### Test with npx (no installation required)

```bash
# Show help and available commands
npx metalsmith-plugin-mcp-server --help

# Create a test plugin (name and description are required)
npx metalsmith-plugin-mcp-server scaffold test-plugin "A test plugin for validation" ./test-output

# Validate the created plugin (structure-based)
npx metalsmith-plugin-mcp-server validate ./test-output/test-plugin

# Test functional validation (runs tests and coverage)
npx metalsmith-plugin-mcp-server validate ./test-output/test-plugin --functional

# Generate config files (existing files are never overwritten)
npx metalsmith-plugin-mcp-server configs ./test-output/test-plugin
npx metalsmith-plugin-mcp-server configs ./some-empty-dir --configs=biome,release-it

# Test template commands
npx metalsmith-plugin-mcp-server list-templates
npx metalsmith-plugin-mcp-server get-template plugin/CLAUDE.md
npx metalsmith-plugin-mcp-server get-template configs/release-it.json

# Test CLAUDE.md installation and smart merge
npx metalsmith-plugin-mcp-server install-claude-md ./test-output/test-plugin
npx metalsmith-plugin-mcp-server install-claude-md ./test-output/test-plugin --dry-run
```

### Test with local installation

```bash
# If you've cloned the repository
npm install
npm link

# Now use the CLI (description is required)
metalsmith-plugin-mcp-server scaffold test-plugin "A test plugin for local testing"
metalsmith-plugin-mcp-server validate ./test-plugin
```

### Test with configuration file

Create a `.metalsmith-plugin-mcp` file:

```json
{
  "license": "MIT",
  "author": "Test Author <test@example.com>",
  "outputPath": "./test-plugins"
}
```

Then run:

```bash
# Description is still required even with config file
npx metalsmith-plugin-mcp-server scaffold configured-plugin "Plugin created with configuration defaults"
```

## Testing Validation Configuration

You can test custom validation rules by creating a configuration file:

### 1. Create a test plugin with custom validation config

```bash
# Create a minimal plugin
mkdir -p test-config-plugin/src
echo '{"name": "test-plugin", "version": "1.0.0", "license": "MIT"}' > test-config-plugin/package.json
echo 'export default () => {}' > test-config-plugin/src/index.js
echo '# Test Plugin\n\n## Usage\n\nThis is how to use it.' > test-config-plugin/README.md

# Create validation config
cat << 'EOF' > test-config-plugin/.metalsmith-plugin-validation.json
{
  "rules": {
    "structure": {
      "enabled": true,
      "requiredDirs": ["src"],
      "requiredFiles": ["src/index.js"],
      "recommendedDirs": []
    },
    "tests": {
      "enabled": false
    },
    "documentation": {
      "enabled": true,
      "requiredSections": ["Usage"],
      "recommendedSections": ["Installation", "Options"]
    },
    "packageJson": {
      "namePrefix": "",
      "requiredScripts": [],
      "recommendedScripts": ["build"]
    }
  },
  "recommendations": {
    "showCommands": false,
    "templateSuggestions": false
  }
}
EOF

# Test validation with config
npx metalsmith-plugin-mcp-server validate test-config-plugin

# Test without config (rename it temporarily)
mv test-config-plugin/.metalsmith-plugin-validation.json test-config-plugin/.metalsmith-plugin-validation.json.bak
npx metalsmith-plugin-mcp-server validate test-config-plugin

# Restore config
mv test-config-plugin/.metalsmith-plugin-validation.json.bak test-config-plugin/.metalsmith-plugin-validation.json
```

### 2. Understanding Validation Output

The validation output shows:

- ✓ **Passed**: Requirements that are met
- ✗ **Failed**: Critical issues that must be fixed
- ⚠ **Warnings**: Quality concerns (e.g., low test coverage)
- 💡 **Recommendations**: Optional improvements with actionable commands

When config is used:

- Tests can be disabled completely
- Custom required/recommended sections
- Different naming conventions
- Shorter recommendation messages

## Method 2: Manual MCP Protocol Testing

The MCP server communicates using JSON-RPC over stdio. You can test it manually:

### 1. List Available Tools

```bash
echo '{"jsonrpc": "2.0", "id": 1, "method": "tools/list"}' | node src/index.js
```

This should return a JSON response listing every MCP tool the server exposes (`plugin-scaffold`, `validate`, `configs`, `update-deps`, `show-template`, `list-templates`, `get-template`, `install-claude-md`, `audit-plugin`, `diff-template`).

### 2. Test Plugin Scaffolding

```bash
echo '{"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": "plugin-scaffold", "arguments": {"name": "test-plugin", "description": "A test plugin for validation purposes", "features": ["async-processing"], "outputPath": "./test-output"}}}' | node src/index.js
```

### 3. Test Plugin Validation

First create a simple plugin structure, then validate it:

```bash
mkdir -p test-plugin/src test-plugin/test
echo '{"name": "metalsmith-test", "version": "1.0.0"}' > test-plugin/package.json
echo 'export default function() {}' > test-plugin/src/index.js
echo '# Test Plugin' > test-plugin/README.md

echo '{"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {"name": "validate", "arguments": {"path": "./test-plugin", "checks": ["structure", "package-json"]}}}' | node src/index.js
```

### 4. Test Configuration Generation

```bash
echo '{"jsonrpc": "2.0", "id": 4, "method": "tools/call", "params": {"name": "configs", "arguments": {"outputPath": "./test-configs", "configs": ["biome", "editorconfig"]}}}' | node src/index.js
```

## Method 3: Using the Test Scripts

The `scripts/` directory holds smoke scripts that start the server and
call it through the MCP SDK's own client, in a temporary directory. Each
exits non-zero when the tool reports an error or the expected files are
missing.

### Run All Tests

```bash
npm run test:mcp
```

### Test Individual Tools

```bash
# Test plugin scaffolding
npm run test:scaffold

# Test plugin validation
npm run test:validate

# Test config generation
npm run test:configs
```

## Method 4: Integration with Claude Desktop

To use this with Claude Desktop, you need to configure it in your MCP settings:

### 1. Create MCP Configuration

Add this to your Claude Desktop MCP configuration file:

**macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
**Windows**: `%APPDATA%/Claude/claude_desktop_config.json`

**Option A: Using npx (recommended)**

```json
{
  "mcpServers": {
    "metalsmith-plugin-server": {
      "command": "npx",
      "args": ["metalsmith-plugin-mcp-server", "server"],
      "env": {
        "NODE_ENV": "production"
      }
    }
  }
}
```

**Option B: Using local installation**

```json
{
  "mcpServers": {
    "metalsmith-plugin-server": {
      "command": "node",
      "args": ["/path/to/metalsmith-plugin-mcp-server/src/index.js"],
      "env": {
        "NODE_ENV": "production"
      }
    }
  }
}
```

### 2. Restart Claude Desktop

After adding the configuration, restart Claude Desktop for the changes to take effect.

### 3. Test in Claude

Ask Claude something like:

> "Can you create a new Metalsmith plugin for processing markdown files?"

Claude should be able to use the plugin-scaffold tool to generate a complete plugin structure.

## Method 5: Claude Code

Register the server with Claude Code, then ask for a plugin as above:

```bash
# Published version
claude mcp add metalsmith-plugin npx "metalsmith-plugin-mcp-server@latest" "server"

# Local checkout
claude mcp add metalsmith-plugin-dev node /path/to/metalsmith-plugin-mcp-server/src/index.js
```

## Expected Output

When tools run successfully, you should see:

### Plugin Scaffold Success

- ✅ New directory created with plugin name
- ✅ Complete file structure (src/, test/, package.json, README.md, etc.)
- ✅ Single ESM test file (`test/index.test.js`) — no CJS variant, no build step
- ✅ package.json uses `"type": "module"` and `"exports": "./src/index.js"` — no microbundle
- ✅ All template variables properly substituted
- ✅ Git repository initialized
- ✅ Native Metalsmith methods integrated (no external pattern matching dependencies)

### Plugin Validation Success

- ✅ Quality score and detailed report
- ✅ Recommendations for improvements
- ✅ File structure compliance check

### Config Generation Success

- ✅ Modern configuration files created
- ✅ Biome config (lint + format), .editorconfig and .gitignore by default; .release-it.json on request
- ✅ No overwriting of existing files

## Troubleshooting

### Common Issues

1. **"Cannot find module" errors**: Run `npm install` to install dependencies
2. **Template rendering errors**: Check that all template files exist in the templates/ directory
3. **Permission errors**: Ensure the output directories are writable
4. **"Unknown option" from the CLI**: flags are checked strictly; run `help` for the accepted ones

### Debug Mode

The server logs progress and warnings to stderr (stdout is reserved for the MCP JSON-RPC protocol). Run with stderr visible:

```bash
node src/index.js 2>&1 >/dev/null
```

### Logs

The server logs to stderr, so you can monitor activity:

```bash
node src/index.js 2>server.log &
tail -f server.log
```

## Testing Smart Merge Functionality

The `install-claude-md` command has smart merge capabilities that preserve existing content. Test this thoroughly:

### Testing Smart Merge with Existing Content

```bash
# Create a test plugin with existing CLAUDE.md
mkdir test-merge-plugin
cd test-merge-plugin
echo '{"name": "test-plugin", "description": "Test plugin"}' > package.json

# Create existing CLAUDE.md with custom content
cat > CLAUDE.md << 'EOF'
# test-plugin - Development Context

## Project Overview
This plugin does amazing custom things.

## Custom Development Notes
- Special requirements here
- Team-specific workflows
- Custom deployment process

## Architecture Notes
Important design decisions that must be preserved.
EOF

# Test dry run (preview changes)
npx metalsmith-plugin-mcp-server install-claude-md --dry-run

# Test smart merge (should preserve custom content; asks for confirmation in a terminal)
npx metalsmith-plugin-mcp-server install-claude-md

# Verify content was preserved and MCP section was added
cat CLAUDE.md

# Test updating existing MCP section
npx metalsmith-plugin-mcp-server install-claude-md

# Test force replacement (should overwrite everything)
npx metalsmith-plugin-mcp-server install-claude-md --replace

# Cleanup
cd .. && rm -rf test-merge-plugin
```

### Testing Without Existing CLAUDE.md

```bash
# Create plugin without CLAUDE.md
mkdir test-new-plugin
cd test-new-plugin
echo '{"name": "new-plugin", "description": "New plugin"}' > package.json

# Should create new CLAUDE.md with plugin-specific content
npx metalsmith-plugin-mcp-server install-claude-md

# Verify plugin name and description were inserted
grep "new-plugin" CLAUDE.md
grep "New plugin" CLAUDE.md

# Cleanup
cd .. && rm -rf test-new-plugin
```

## Testing Generated Plugins

After generating a plugin, verify the ESM-only setup works end to end:

```bash
cd generated-plugin-name

# Install dependencies
npm install

# Run tests (no build step — tests import src/index.js directly)
npm test

# Verify the package is importable via ESM
node -e "import('./src/index.js').then(m => console.log('ESM works:', typeof m.default))"

# Verify it's also usable from CommonJS (Node 22+ require(esm))
node -e "const plugin = require('./src/index.js').default; console.log('CJS works:', typeof plugin)"
```

## Development Testing

For development of the MCP server itself, you can run the unit tests:

```bash
# Run all MCP server tests
npm test

# Run with coverage
npm run coverage

# Run a specific test file
node --test test/plugin-scaffold.test.js

# Filter by test name
node --test --test-name-pattern="plugin-scaffold" test/*.test.js
```

This runs the Node.js native test runner and shows detailed test results and coverage information.
