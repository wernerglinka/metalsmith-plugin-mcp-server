#!/usr/bin/env node

/**
 * Metalsmith MCP Server
 *
 * Entry point — registers the server's tools with the MCP SDK and starts
 * a stdio transport. Tool implementations live in src/tools/<name>.js
 * and are wrapped here with zod schemas so the SDK validates inputs
 * before dispatch.
 *
 * Communication is JSON-RPC over stdio:
 * - stdin:  requests from the client
 * - stdout: protocol responses (NEVER write non-protocol data here)
 * - stderr: free for diagnostic logging
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import chalk from 'chalk';
import { z } from 'zod';

// Force-disable ANSI color codes in tool responses. chalk auto-detects
// non-TTY stdout, but FORCE_COLOR can override that. Pin level=0 so MCP
// responses stay clean regardless of the environment the server runs in.
chalk.level = 0;

import { pluginScaffoldTool } from './tools/plugin-scaffold.js';
import { CHECK_NAMES, DEFAULT_CHECKS, validatePluginTool } from './tools/validate-plugin.js';
import { generateConfigsTool } from './tools/generate-configs.js';
import { updateDepsTool } from './tools/update-deps.js';
import { showTemplateTool } from './tools/show-template.js';
import { auditPluginTool } from './tools/audit-plugin.js';
import { listTemplatesTool } from './tools/list-templates.js';
import { getTemplateTool } from './tools/get-template.js';
import { installClaudeMdTool } from './tools/install-claude-md.js';
import { diffTemplateTool } from './tools/diff-template.js';
import { GITHUB_USER_PATTERN } from './utils/user-config.js';

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Reflect the published version in MCP capability negotiation.
let serverVersion = '0.0.0';
try {
  const pkg = JSON.parse(await fs.readFile(path.join(__dirname, '..', 'package.json'), 'utf8'));
  serverVersion = pkg.version;
} catch (error) {
  console.error('Warning: Could not read package.json version:', error.message);
}

const server = new McpServer({
  name: 'metalsmith-plugin-mcp-server',
  version: serverVersion
});

/**
 * Tool annotations: hints that let a client tell tools that only read from
 * tools that write files or run the plugin's own scripts. None of the tools
 * reach beyond the local machine except update-deps, which queries and
 * installs from the npm registry.
 */
const READ_ONLY = { readOnlyHint: true, openWorldHint: false };
const WRITES_FILES = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };

/**
 * Output schemas for the tools whose findings a client is likely to act on.
 * Each of these tools returns the same data as `structuredContent` next to
 * its text report.
 */
const VALIDATE_OUTPUT = {
  passed: z.array(z.string()).describe('Requirements that are met'),
  failed: z.array(z.string()).describe('Must-fix findings'),
  warnings: z.array(z.string()).describe('Quality concerns'),
  recommendations: z.array(z.string()).describe('Optional improvements, with the command to run where one exists'),
  total: z.number().describe('Number of scored items: passed, failed and warnings'),
  score: z.number().describe('Quality score, 0 to 100. Recommendations do not lower it')
};

const AUDIT_OUTPUT = {
  pluginName: z.string(),
  overallHealth: z.enum(['EXCELLENT', 'GOOD', 'FAIR', 'NEEDS IMPROVEMENT', 'POOR']),
  results: z.object({
    validation: z.object({ score: z.number().nullable(), passed: z.boolean() }),
    linting: z.object({ passed: z.boolean(), fixed: z.boolean() }),
    formatting: z.object({ passed: z.boolean(), fixed: z.boolean() }),
    tests: z.object({
      passed: z.boolean(),
      stats: z.object({
        passing: z.number().optional(),
        failing: z.number().optional(),
        total: z.number().optional()
      })
    }),
    coverage: z.object({ percentage: z.number().nullable(), passed: z.boolean() })
  })
};

const DIFF_OUTPUT = {
  pluginName: z.string(),
  summary: z.object({ matches: z.number(), drifted: z.number(), missing: z.number(), errors: z.number() }),
  files: z.array(
    z.object({
      target: z.string().describe('File path inside the plugin'),
      template: z.string().describe('Scaffold template it is compared with'),
      kind: z.enum(['structural', 'content', 'static']).optional(),
      status: z.enum(['matches', 'missing', 'drifted', 'error']),
      patch: z.string().optional().describe('Unified diff for a drifted file, truncated when long'),
      message: z.string().optional().describe('Why the comparison failed, for status error')
    })
  )
};

server.registerTool(
  'plugin-scaffold',
  {
    annotations: { title: 'Scaffold plugin', ...WRITES_FILES },
    description:
      "Scaffold a complete Metalsmith plugin (src/, test/, package.json, README.md, CLAUDE.md, GitHub workflows). Use only for NEW plugins in an empty directory — never against an existing project. Pass the user's exact plugin name (do not add a `metalsmith-` prefix); both name and description are required.",
    inputSchema: {
      name: z.string().describe('Plugin name (use EXACT name provided by user; do not add metalsmith- prefix)'),
      description: z.string().describe('What the plugin does (ask the user if not provided)'),
      features: z
        .array(z.enum(['async-processing', 'background-processing', 'metadata-generation']))
        .default(['async-processing'])
        .describe(
          'Optional features:\n- async-processing: batch processing and async capabilities\n- background-processing: worker thread support\n- metadata-generation: metadata extraction and generation'
        ),
      outputPath: z.string().default('.').describe('Path where the plugin will be created'),
      author: z
        .string()
        .optional()
        .describe(
          'Plugin author as "Name <email>". Omit to use the author from .metalsmith-plugin-mcp, then git config user.name / user.email.'
        ),
      githubUser: z
        .string()
        .regex(GITHUB_USER_PATTERN)
        .optional()
        .describe(
          'GitHub account or organisation that will own the repository, used in the package.json and README URLs. Omit to use githubUser from .metalsmith-plugin-mcp, then git config github.user.'
        ),
      license: z
        .enum(['MIT', 'Apache-2.0', 'ISC', 'BSD-3-Clause', 'UNLICENSED'])
        .default('MIT')
        .describe('License for the plugin (UNLICENSED for proprietary)')
    }
  },
  (args) => pluginScaffoldTool(args)
);

server.registerTool(
  'validate',
  {
    annotations: { title: 'Validate plugin', ...WRITES_FILES },
    description:
      "Check an existing Metalsmith plugin against quality standards. Read-only unless functional is set, which executes the plugin's own npm test and coverage scripts, so only set it for a plugin you trust.",
    inputSchema: {
      path: z.string().describe('Path to the plugin directory'),
      checks: z
        .array(z.enum(CHECK_NAMES))
        .default(DEFAULT_CHECKS)
        .describe('Specific checks to perform. Use metalsmith-patterns for plugin-specific validations.'),
      functional: z
        .boolean()
        .default(false)
        .describe('Run functional checks (executes test/coverage commands rather than just inspecting config).')
    },
    outputSchema: VALIDATE_OUTPUT
  },
  (args) => validatePluginTool(args)
);

server.registerTool(
  'configs',
  {
    annotations: { title: 'Generate config files', ...WRITES_FILES, idempotentHint: true },
    description: 'Generate configuration files following enhanced standards.',
    inputSchema: {
      outputPath: z.string().default('.').describe('Path where configs will be created'),
      configs: z
        .array(z.enum(['biome', 'editorconfig', 'gitignore', 'release-it']))
        .default(['biome', 'editorconfig', 'gitignore'])
        .describe('Configuration files to generate')
    }
  },
  (args) => generateConfigsTool(args)
);

server.registerTool(
  'show-template',
  {
    annotations: { title: 'Show config template', ...READ_ONLY },
    description: 'Display a recommended configuration template for Metalsmith plugins.',
    inputSchema: {
      template: z
        .enum(['release-it', 'package-scripts', 'biome', 'gitignore', 'editorconfig'])
        .describe('Template to display')
    }
  },
  (args) => showTemplateTool(args)
);

server.registerTool(
  'list-templates',
  {
    annotations: { title: 'List templates', ...READ_ONLY },
    description:
      'List every template the server can hand back via get-template. Call this before guessing a template name.'
  },
  () => listTemplatesTool()
);

server.registerTool(
  'get-template',
  {
    annotations: { title: 'Get template', ...READ_ONLY },
    description:
      'Retrieve the exact content of a specific template file. Run list-templates first to see available names. Use these templates verbatim instead of improvising.',
    inputSchema: {
      template: z.string().describe('Template name (e.g. "plugin/CLAUDE.md", "configs/release-it.json")')
    }
  },
  (args) => getTemplateTool(args)
);

server.registerTool(
  'install-claude-md',
  {
    annotations: {
      title: 'Install CLAUDE.md',
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: false
    },
    description:
      'Install a CLAUDE.md in an existing Metalsmith plugin. Smart-merges the MCP Server Integration section into any existing CLAUDE.md so user customizations survive.',
    inputSchema: {
      path: z.string().default('.').describe('Directory path where CLAUDE.md should be created'),
      replace: z.boolean().default(false).describe('Replace existing CLAUDE.md completely (default: smart merge)'),
      dryRun: z.boolean().default(false).describe('Preview the merge without writing')
    }
  },
  (args) => installClaudeMdTool(args)
);

server.registerTool(
  'diff-template',
  {
    annotations: { title: 'Diff against scaffold', ...READ_ONLY },
    description:
      'Diff a plugin against the current scaffold templates. Reports which files match, are missing, or have drifted (with unified diff snippets). Use to keep aging plugins in sync with the latest scaffold.',
    inputSchema: {
      path: z.string().default('.').describe('Plugin directory path'),
      templates: z
        .array(z.string())
        .optional()
        .describe(
          'Optional filter — restrict the diff to specific templates by template path (e.g. "plugin/package.json.template") or target path (e.g. ".github/workflows/test.yml"). Omit to diff every tracked template.'
        )
    },
    outputSchema: DIFF_OUTPUT
  },
  (args) => diffTemplateTool(args)
);

server.registerTool(
  'update-deps',
  {
    annotations: { title: 'Update dependencies', readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    description:
      'Update dependencies in Metalsmith plugin(s) using npm outdated and npm install. Unless dryRun is set, this runs npm install in the target, which executes package lifecycle scripts, and with test set it also runs the test script of that plugin; only run it against a plugin you trust.',
    inputSchema: {
      path: z.string().default('.').describe('Plugin directory or parent containing plugins'),
      major: z.boolean().default(false).describe('Include major version updates (default: minor/patch only)'),
      dryRun: z.boolean().default(false).describe('Show what would be updated without making changes'),
      test: z.boolean().default(false).describe("Run the plugin's tests after a successful update")
    }
  },
  (args) => updateDepsTool(args)
);

server.registerTool(
  'audit-plugin',
  {
    annotations: { title: 'Audit plugin', ...WRITES_FILES },
    description:
      "Run a comprehensive plugin audit (validation + lint + tests + coverage) and return a health report. Executes the plugin's own npm scripts (lint, format, test, coverage), so only run it against a plugin you trust.",
    inputSchema: {
      path: z.string().default('.').describe('Plugin directory path'),
      fix: z.boolean().default(false).describe('Apply automatic fixes where possible'),
      output: z.enum(['console', 'markdown', 'json']).default('console').describe('Output format for the audit report')
    },
    outputSchema: AUDIT_OUTPUT
  },
  (args) => auditPluginTool(args)
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Metalsmith MCP Server started');
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
