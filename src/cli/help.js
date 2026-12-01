/**
 * Help and version output for the CLI.
 */

import { promises as fs } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import chalk from 'chalk';
import { fail, styles } from './io.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Display help information for the CLI
 * Shows available commands, usage examples, and setup instructions
 * @returns {void}
 */
export function showHelp() {
  console.log(chalk.bold('\nMetalsmith Plugin MCP Server'));
  console.log(chalk.gray('MCP server for scaffolding and validating high-quality Metalsmith plugins\n'));

  console.log(chalk.bold('Usage:'));
  console.log('  npx metalsmith-plugin-mcp-server <command> [options]\n');

  console.log(chalk.bold('Commands:'));
  console.log('  help                          Show this help message');
  console.log('  version                       Show version information');
  console.log('  server                        Start the MCP server (for AI assistants)');
  console.log('  config                        Show current configuration and setup');
  console.log(
    '  scaffold [name] [description] [path] [--features=a,b] [--license=MIT] [--author="Name <email>"] [--github-user=name]'
  );
  console.log('                                Create a new Metalsmith plugin');
  console.log('  validate [path] [--functional] Validate plugin against enhanced quality standards');
  console.log('  audit [path] [--fix] [--output=json|markdown] Run comprehensive plugin audit');
  console.log('  batch-audit [path] [--fix] [--output=json|markdown] Run audit on multiple plugins');
  console.log('  configs [path] [--configs=a,b] Generate configuration files');
  console.log('  show-template [type]          Display recommended configuration templates');
  console.log('  list-templates                List all available templates');
  console.log('  get-template [name]           Get specific template content (e.g., plugin/CLAUDE.md)');
  console.log('  install-claude-md [path] [--replace] [--dry-run] Install CLAUDE.md with AI assistant instructions');
  console.log('  update-deps [path] [--major] [--test] [--dry-run] Update dependencies in plugin(s)');
  console.log('  diff-template [path] [--templates=a,b] Diff plugin against current scaffold templates\n');

  console.log(chalk.gray('Note: Commands can be run in guided mode by omitting parameters\n'));

  console.log(chalk.bold('Examples:'));
  console.log('  npx metalsmith-plugin-mcp-server version                   # Show version');
  console.log('  npx metalsmith-plugin-mcp-server config                    # Show current setup');
  console.log('  npx metalsmith-plugin-mcp-server scaffold my-plugin "Processes my files" ./plugins');
  console.log('  npx metalsmith-plugin-mcp-server scaffold                  # Guided mode');
  console.log('  npx metalsmith-plugin-mcp-server validate ./metalsmith-existing-plugin # Enhanced quality checks');
  console.log('  npx metalsmith-plugin-mcp-server validate ./ --functional # Run tests & coverage');
  console.log('  npx metalsmith-plugin-mcp-server audit ./my-plugin       # Comprehensive plugin audit');
  console.log('  npx metalsmith-plugin-mcp-server audit ./my-plugin --fix # Audit with automatic fixes');
  console.log('  npx metalsmith-plugin-mcp-server batch-audit ./plugins   # Audit multiple plugins');
  console.log('  npx metalsmith-plugin-mcp-server configs ./my-plugin');
  console.log('  npx metalsmith-plugin-mcp-server show-template release-it  # Show .release-it.json template');
  console.log('  npx metalsmith-plugin-mcp-server list-templates            # Show all available templates');
  console.log('  npx metalsmith-plugin-mcp-server get-template plugin/CLAUDE.md # Get CLAUDE.md template');
  console.log('  npx metalsmith-plugin-mcp-server install-claude-md         # Smart merge CLAUDE.md in current dir');
  console.log('  npx metalsmith-plugin-mcp-server install-claude-md --replace # Replace existing CLAUDE.md');
  console.log('  npx metalsmith-plugin-mcp-server install-claude-md --dry-run # Preview changes without applying');
  console.log('  npx metalsmith-plugin-mcp-server update-deps ./plugins     # Update all plugins');
  console.log('  npx metalsmith-plugin-mcp-server update-deps ./my-plugin   # Update single plugin');
  console.log('  npx metalsmith-plugin-mcp-server update-deps ./ --test      # Update, then run tests');
  console.log('  npx metalsmith-plugin-mcp-server update-deps ./my-plugin --major # Include major versions');
  console.log('  npx metalsmith-plugin-mcp-server diff-template ./my-plugin # Show drift from latest scaffold');
  console.log(
    '  npx metalsmith-plugin-mcp-server diff-template . --templates=plugin/package.json.template # Diff one file\n'
  );

  console.log(chalk.bold('Enhanced Validation Includes:'));
  console.log('  • Marketing language detection (flags buzzwords like "intelligent", "seamless")');
  console.log('  • Module system consistency (prevents CJS/ESM mixing that causes errors)');
  console.log('  • Hardcoded values detection (finds values that should be configurable)');
  console.log('  • Performance anti-patterns (objects in functions, redundant utilities)');
  console.log('  • Internationalization readiness (detects English-only outputs)\n');

  console.log(chalk.bold('MCP Server Setup:'));
  console.log('  For use with Claude Desktop or Claude Code, run:');
  console.log('  npx metalsmith-plugin-mcp-server server\n');

  console.log(chalk.gray('For more information, visit:'));
  console.log(chalk.gray('https://github.com/wernerglinka/metalsmith-plugin-mcp-server\n'));
}

/**
 * Show version information
 * Displays the current version of the metalsmith-plugin-mcp-server
 * @returns {Promise<void>}
 */
export async function showVersion() {
  try {
    const packageJsonPath = join(__dirname, '..', '..', 'package.json');
    const packageJson = JSON.parse(await fs.readFile(packageJsonPath, 'utf8'));

    console.log(styles.header(`\n${packageJson.name}`));
    console.log(styles.info(`Version: ${packageJson.version}`));
    console.log(styles.info(`Description: ${packageJson.description}`));
    console.log();
  } catch (error) {
    fail('Error reading version information:', error);
  }
}
