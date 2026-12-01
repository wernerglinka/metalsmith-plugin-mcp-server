#!/usr/bin/env node

/**
 * CLI wrapper for the Metalsmith Plugin MCP Server
 *
 * This provides a command-line interface for using the MCP server tools
 * without requiring an AI assistant setup. This file only parses the
 * arguments and dispatches; each command lives in src/cli/commands/.
 */

import { parseArgs } from 'node:util';
import { showHelp, showVersion } from './cli/help.js';
import { parseList, styles } from './cli/io.js';

/**
 * Every flag any command accepts. Parsing is strict, so a mistyped flag is
 * reported instead of being silently ignored.
 */
const CLI_OPTIONS = {
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
  functional: { type: 'boolean' },
  fix: { type: 'boolean' },
  output: { type: 'string' },
  configs: { type: 'string' },
  templates: { type: 'string' },
  replace: { type: 'boolean' },
  'dry-run': { type: 'boolean' },
  major: { type: 'boolean' },
  install: { type: 'boolean' },
  test: { type: 'boolean' },
  features: { type: 'string' },
  license: { type: 'string' },
  author: { type: 'string' },
  'github-user': { type: 'string' }
};

/**
 * Command name to the module that implements it. Modules are loaded on
 * demand, so `help` and `version` do not pay for the tool implementations.
 */
const COMMANDS = {
  server: () => import('./cli/commands/server.js'),
  config: () => import('./cli/commands/config.js'),
  scaffold: () => import('./cli/commands/scaffold.js'),
  validate: () => import('./cli/commands/validate.js'),
  audit: () => import('./cli/commands/audit.js'),
  'batch-audit': () => import('./cli/commands/batch-audit.js'),
  configs: () => import('./cli/commands/configs.js'),
  'show-template': () => import('./cli/commands/show-template.js'),
  'list-templates': () => import('./cli/commands/list-templates.js'),
  'get-template': () => import('./cli/commands/get-template.js'),
  'install-claude-md': () => import('./cli/commands/install-claude-md.js'),
  'update-deps': () => import('./cli/commands/update-deps.js'),
  'diff-template': () => import('./cli/commands/diff-template.js')
};

const OUTPUT_FORMATS = ['console', 'json', 'markdown'];

/**
 * Arguments each command's `run` takes, built from the parsed command line.
 *
 * @param {string[]} args - Positionals; args[0] is the command name
 * @param {Object} flags - Parsed flags
 * @param {string} outputFormat - Validated --output value
 * @returns {Object<string, Array>} Command name to its argument list
 */
const commandArguments = (args, flags, outputFormat) => ({
  scaffold: [
    args[1],
    args[2],
    args[3],
    {
      features: parseList(flags.features),
      license: flags.license,
      author: flags.author,
      githubUser: flags['github-user']
    }
  ],
  validate: [args[1], flags.functional === true],
  audit: [args[1], flags.fix === true, outputFormat],
  'batch-audit': [args[1], flags.fix === true, outputFormat],
  configs: [args[1], parseList(flags.configs)],
  'show-template': [args[1]],
  'get-template': [args[1]],
  'install-claude-md': [args[1], { replace: flags.replace === true, dryRun: flags['dry-run'] === true }],
  // --install is accepted for backwards compatibility: updating already
  // installs, so the flag has nothing left to do.
  'update-deps': [
    args[1],
    { test: flags.test === true, major: flags.major === true, dryRun: flags['dry-run'] === true }
  ],
  'diff-template': [args[1], parseList(flags.templates)]
});

/**
 * Parse the command line and run the requested command.
 * @returns {Promise<void>}
 */
async function main() {
  let flags;
  let positionals;
  try {
    ({ values: flags, positionals } = parseArgs({
      args: process.argv.slice(2),
      options: CLI_OPTIONS,
      allowPositionals: true,
      strict: true
    }));
  } catch (error) {
    console.error(styles.error(`Error: ${error.message}`));
    console.error('Run "npx metalsmith-plugin-mcp-server help" for the list of commands and flags.');
    process.exit(1);
  }

  const outputFormat = flags.output ?? 'console';
  if (!OUTPUT_FORMATS.includes(outputFormat)) {
    console.error(styles.error(`Error: --output must be one of: ${OUTPUT_FORMATS.join(', ')}`));
    process.exit(1);
  }

  const command = flags.help ? 'help' : (positionals[0] ?? (flags.version ? 'version' : 'help'));

  if (command === 'help') {
    showHelp();
    return;
  }
  if (command === 'version') {
    await showVersion();
    return;
  }
  if (!Object.hasOwn(COMMANDS, command)) {
    console.error(styles.error(`Unknown command: ${command}\n`));
    showHelp();
    process.exit(1);
  }

  const { run } = await COMMANDS[command]();
  await run(...(commandArguments(positionals, flags, outputFormat)[command] ?? []));
}

main();
