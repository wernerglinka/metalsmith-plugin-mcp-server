#!/usr/bin/env node

/**
 * CLI wrapper for the Metalsmith Plugin MCP Server
 *
 * This provides a command-line interface for using the MCP server tools
 * without requiring an AI assistant setup.
 */

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path, { dirname, join } from 'node:path';
import { promises as fs } from 'node:fs';
import { homedir } from 'node:os';
import chalk from 'chalk';
import readline from 'node:readline';
import { parseArgs } from 'node:util';
import { sanitizePath } from './utils/path-security.js';
import { DEFAULT_CONFIG, readUserConfig } from './utils/user-config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Chalk styling constants for consistent output formatting
 */
const styles = {
  error: chalk.red,
  success: chalk.green,
  warning: chalk.yellow,
  info: chalk.gray,
  bold: chalk.bold,
  header: chalk.bold
};

/**
 * Prompt user for input
 * @param {string} question - The question to ask
 * @param {string} [defaultValue] - Default value if user presses enter
 * @returns {Promise<string>} User's input
 */
function prompt(question, defaultValue) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  return new Promise((resolve) => {
    const displayQuestion = defaultValue ? `${question} (${styles.info(defaultValue)}): ` : `${question}: `;

    rl.question(displayQuestion, (answer) => {
      rl.close();
      resolve(answer.trim() || defaultValue || '');
    });
  });
}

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
 * Split a comma-separated flag value into a list.
 * @param {string|undefined} value - e.g. "biome,gitignore"
 * @returns {string[]|undefined} Trimmed entries, or undefined when the flag was not given
 */
const parseList = (value) =>
  value === undefined
    ? undefined
    : value
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean);

/**
 * Print a tool's response: text on stdout, or on stderr with exit code 1
 * when the tool reports an error.
 * @param {Object} result - MCP tool response
 * @returns {void}
 */
function printToolResult(result) {
  const text = result?.content?.[0]?.text ?? '';
  if (result?.isError) {
    console.error(styles.error(text));
    process.exit(1);
  }
  console.log(text);
}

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

const command = positionals[0] ?? (flags.version ? 'version' : 'help');
const args = positionals;

/**
 * Display help information for the CLI
 * Shows available commands, usage examples, and setup instructions
 * @returns {void}
 */
function showHelp() {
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
 * Start the MCP server for AI assistant integration
 * Spawns the actual MCP server process and handles its lifecycle
 * @returns {void}
 */
function startServer() {
  // Start the actual MCP server
  const serverPath = join(__dirname, 'index.js');
  const child = spawn('node', [serverPath], {
    stdio: 'inherit'
  });

  child.on('error', (err) => {
    console.error(chalk.red('Failed to start MCP server:'), err);
    process.exit(1);
  });

  child.on('exit', (code) => {
    if (code !== 0) {
      console.error(chalk.red(`MCP server exited with code ${code}`));
      process.exit(code);
    }
  });
}

/**
 * Scaffold a new Metalsmith plugin
 * Creates a complete plugin structure with all necessary files and configurations
 * @param {string} name - The name of the plugin (exact name as provided by user)
 * @param {string} description - What the plugin does (required)
 * @param {string} [userOutputPath] - The directory where the plugin will be created (uses config default if not provided)
 * @param {Object} [overrides] - Values from flags; each one beats .metalsmith-plugin-mcp
 * @param {string[]} [overrides.features] - Features to include
 * @param {string} [overrides.license] - License identifier
 * @param {string} [overrides.author] - Author as "Name <email>"
 * @param {string} [overrides.githubUser] - GitHub account for repository URLs
 * @returns {Promise<void>}
 */
async function runScaffold(name, description, userOutputPath, overrides = {}) {
  // Interactive mode if parameters are missing
  if (!name) {
    console.log(styles.header('\nScaffold a new Metalsmith plugin\n'));
    name = await prompt('Plugin name');

    if (!name) {
      console.error(styles.error('\nError: Plugin name is required'));
      process.exit(1);
    }
  }

  if (!description) {
    description = await prompt('Plugin description');

    if (!description) {
      console.error(styles.error('\nError: Plugin description is required'));
      process.exit(1);
    }
  }

  // Load user configuration
  const config = await readUserConfig();

  let outputPath = userOutputPath;
  if (!outputPath) {
    const defaultPath = config.outputPath || '.';
    // Only ask when someone can answer; scripts get the configured default.
    outputPath = process.stdin.isTTY ? await prompt('Output path', defaultPath) : defaultPath;
  }

  // Sanitize the output path to prevent traversal attacks
  outputPath = sanitizePath(outputPath || '.', process.cwd());

  try {
    // Import and run the scaffold tool directly
    const { pluginScaffoldTool } = await import('./tools/plugin-scaffold.js');
    const result = await pluginScaffoldTool({
      name,
      description,
      outputPath,
      features: overrides.features ?? config.features,
      author: overrides.author ?? config.author,
      githubUser: overrides.githubUser,
      license: overrides.license ?? config.license
    });

    printToolResult(result);
  } catch (error) {
    console.error(styles.error('Error scaffolding plugin:'), error.message);
    process.exit(1);
  }
}

/**
 * Validate an existing Metalsmith plugin
 * Checks the plugin against quality standards including structure, tests, docs, and configuration
 * @param {string} path - Path to the plugin directory to validate
 * @returns {Promise<void>}
 */
async function runValidate(userPath, functional = false) {
  // Interactive mode if path is missing
  if (!userPath) {
    console.log(styles.header('\nValidate a Metalsmith plugin\n'));
    userPath = await prompt('Plugin path', '.');

    if (!userPath) {
      console.error(styles.error('\nError: Plugin path is required'));
      process.exit(1);
    }
  }

  try {
    // Sanitize the path to prevent traversal attacks
    const path = sanitizePath(userPath, process.cwd());

    // Import and run the validate tool directly
    const { validatePluginTool } = await import('./tools/validate-plugin.js');
    const result = await validatePluginTool({
      path,
      functional
    });

    printToolResult(result);
  } catch (error) {
    console.error(chalk.red('Error validating plugin:'), error.message);
    process.exit(1);
  }
}

/**
 * Run comprehensive plugin audit
 * Runs validation, linting, formatting, tests, and coverage checks
 * @param {string} path - Path to the plugin directory to audit
 * @param {boolean} fix - Whether to apply automatic fixes
 * @param {string} outputFormat - Output format (console, json, markdown)
 * @returns {Promise<void>}
 */
async function runAudit(userPath, fix = false, outputFormat = 'console') {
  // Interactive mode if path is missing
  if (!userPath) {
    console.log(styles.header('\nRun comprehensive plugin audit\n'));
    userPath = await prompt('Plugin path', '.');

    if (!userPath) {
      console.error(styles.error('\nError: Plugin path is required'));
      process.exit(1);
    }
  }

  try {
    // Sanitize the path to prevent traversal attacks
    const path = sanitizePath(userPath, process.cwd());

    // Import and run the audit tool directly
    const { auditPlugin } = await import('./tools/audit-plugin.js');
    const result = await auditPlugin({
      path,
      fix,
      output: outputFormat
    });

    // Progress goes to stderr; the report itself is the only thing on stdout,
    // so `audit --output=json > report.json` yields a clean file.
    if (result) {
      console.log(result);
    }
  } catch (error) {
    console.error(chalk.red('Error running plugin audit:'), error.message);
    process.exit(1);
  }
}

/**
 * Run batch audit on multiple plugins
 * Finds and audits all plugins in a directory, providing summary report
 * @param {string} path - Path to search for plugin directories
 * @param {boolean} fix - Whether to apply automatic fixes
 * @param {string} outputFormat - Output format (console, json, markdown)
 * @returns {Promise<void>}
 */
async function runBatchAudit(userPath, fix = false, outputFormat = 'console') {
  // Interactive mode if path is missing
  if (!userPath) {
    console.log(styles.header('\nRun batch audit on multiple plugins\n'));
    userPath = await prompt('Search path', '.');

    if (!userPath) {
      console.error(styles.error('\nError: Search path is required'));
      process.exit(1);
    }
  }

  try {
    // Sanitize the path to prevent traversal attacks
    const path = sanitizePath(userPath, process.cwd());

    // Import and run the batch audit tool directly
    const { batchAudit } = await import('./tools/batch-audit.js');
    const result = await batchAudit({
      path,
      fix,
      output: outputFormat
    });

    // Progress goes to stderr; the report itself is the only thing on stdout,
    // so `audit --output=json > report.json` yields a clean file.
    if (result) {
      console.log(result);
    }
  } catch (error) {
    console.error(chalk.red('Error running batch audit:'), error.message);
    process.exit(1);
  }
}

/**
 * Generate configuration files for a Metalsmith plugin
 * Writes biome.json, .editorconfig and .gitignore by default
 * @param {string} outputPath - The directory where config files will be generated
 * @param {string[]} [configs] - Subset to generate: biome, editorconfig, gitignore, release-it
 * @returns {Promise<void>}
 */
async function runGenerateConfigs(userOutputPath, configs) {
  // Interactive mode if path is missing
  let outputPath = userOutputPath;
  if (!outputPath) {
    console.log(styles.header('\nGenerate configuration files\n'));
    outputPath = await prompt('Output path', '.');

    if (!outputPath) {
      console.error(styles.error('\nError: Output path is required'));
      process.exit(1);
    }
  }

  // Sanitize the output path to prevent traversal attacks
  outputPath = sanitizePath(outputPath, process.cwd());

  try {
    // Import and run the generate configs tool directly
    const { generateConfigsTool } = await import('./tools/generate-configs.js');
    const result = await generateConfigsTool({
      outputPath,
      // Omitted: the tool's default set (biome, editorconfig, gitignore)
      ...(configs ? { configs } : {})
    });

    printToolResult(result);
  } catch (error) {
    console.error(chalk.red('Error generating configs:'), error.message);
    process.exit(1);
  }
}

/**
 * Show version information
 * Displays the current version of the metalsmith-plugin-mcp-server
 * @returns {Promise<void>}
 */
async function showVersion() {
  try {
    const packageJsonPath = join(__dirname, '..', 'package.json');
    const packageJson = JSON.parse(await fs.readFile(packageJsonPath, 'utf8'));

    console.log(styles.header(`\n${packageJson.name}`));
    console.log(styles.info(`Version: ${packageJson.version}`));
    console.log(styles.info(`Description: ${packageJson.description}`));
    console.log();
  } catch (error) {
    console.error(styles.error('Error reading version information:'), error.message);
    process.exit(1);
  }
}

/**
 * Show current configuration and setup
 * Displays the current .metalsmith-plugin-mcp configuration with explanations
 * @returns {Promise<void>}
 */
async function showConfig() {
  console.log(styles.header('\nMetalsmith Plugin MCP Server Configuration\n'));

  // Find config files and their sources
  const configFiles = [
    { path: join(process.cwd(), '.metalsmith-plugin-mcp'), label: 'Local (current directory)' },
    { path: join(homedir(), '.metalsmith-plugin-mcp'), label: 'Global (home directory)' }
  ];

  const foundConfigs = [];
  let mergedConfig = { ...DEFAULT_CONFIG };

  for (const configFile of configFiles) {
    try {
      const content = await fs.readFile(configFile.path, 'utf8');
      const config = JSON.parse(content);
      foundConfigs.push({ ...configFile, config, content });
      mergedConfig = { ...mergedConfig, ...config };
    } catch {
      // Config file doesn't exist or is invalid
    }
  }

  // Show configuration sources
  console.log(styles.bold('Configuration Sources:'));
  if (foundConfigs.length === 0) {
    console.log(styles.info('  No configuration files found - using defaults\n'));
  } else {
    foundConfigs.forEach((found) => {
      console.log(styles.success(`  ✓ ${found.label}: ${found.path}`));
    });
    console.log();
  }

  // Show effective configuration
  console.log(styles.bold('Current Configuration:'));
  console.log(`  Output Path: ${styles.info(mergedConfig.outputPath)}`);
  console.log(`  License: ${styles.info(mergedConfig.license)}`);
  console.log(
    `  Author: ${styles.info(mergedConfig.author || 'Not set - will use git config user.name / user.email')}`
  );
  console.log(
    `  GitHub User: ${styles.info(mergedConfig.githubUser || 'Not set - will use git config github.user, else "yourusername"')}`
  );

  if (mergedConfig.features && mergedConfig.features.length > 0) {
    console.log(`  Features: ${styles.info(mergedConfig.features.join(', '))}`);
  } else {
    console.log(`  Features: ${styles.info('None (override default)')}`);
  }
  console.log();

  // Show feature explanations
  if (mergedConfig.features && mergedConfig.features.length > 0) {
    console.log(styles.bold('Feature Explanations:'));
    mergedConfig.features.forEach((feature) => {
      switch (feature) {
        case 'async-processing':
          console.log('  • async-processing: Adds batch processing and async capabilities');
          break;
        case 'background-processing':
          console.log('  • background-processing: Adds worker thread support for concurrent processing');
          break;
        case 'metadata-generation':
          console.log('  • metadata-generation: Adds metadata extraction and generation features');
          break;
        default:
          console.log(`  • ${feature}: ${styles.warning('Unknown feature - may cause errors')}`);
      }
    });
    console.log();
  }

  // Show how configuration affects scaffolding
  console.log(styles.bold('How This Affects Plugin Creation:'));
  console.log(`  • New plugins will be created in: ${styles.info(mergedConfig.outputPath)}`);
  console.log(`  • Default license will be: ${styles.info(mergedConfig.license)}`);
  if (mergedConfig.author) {
    console.log(`  • Author will be set to: ${styles.info(mergedConfig.author)}`);
  } else {
    console.log('  • Author will be detected from git config or prompted');
  }
  if (mergedConfig.features && mergedConfig.features.length > 0) {
    console.log(`  • Features will be automatically included: ${styles.info(mergedConfig.features.join(', '))}`);
  } else {
    console.log('  • No features will be included (overrides default async-processing)');
  }
  console.log();

  // Show example configuration file
  console.log(styles.bold('Example Configuration File:'));
  console.log(styles.info('Create .metalsmith-plugin-mcp in your project root or home directory:'));
  console.log();
  console.log(
    chalk.gray(
      JSON.stringify(
        {
          license: 'MIT',
          author: 'Your Name <your.email@example.com>',
          githubUser: 'your-github-name',
          outputPath: './plugins',
          features: ['async-processing', 'metadata-generation']
        },
        null,
        2
      )
    )
  );
  console.log();

  // Show config file locations checked
  console.log(styles.bold('Configuration File Search Order:'));
  console.log(styles.info('  1. .metalsmith-plugin-mcp (current directory)'));
  console.log(styles.info('  2. .metalsmith-plugin-mcp (home directory)'));
  console.log(styles.info('  Later files override earlier ones\n'));

  console.log(styles.bold('Valid Features:'));
  console.log(styles.info('  • async-processing: Adds batch processing and async capabilities'));
  console.log(styles.info('  • background-processing: Adds worker thread support for concurrent processing'));
  console.log(styles.info('  • metadata-generation: Adds metadata extraction and generation features\n'));

  console.log(styles.bold('Valid Licenses:'));
  console.log(styles.info('  MIT, Apache-2.0, ISC, BSD-3-Clause, UNLICENSED\n'));
}

/**
 * Show recommended configuration templates
 * Displays the recommended configuration for various file types
 * @param {string} template - Template type to display
 * @returns {Promise<void>}
 */
async function runShowTemplate(template) {
  // Interactive mode if template is missing
  if (!template) {
    console.log(styles.header('\nShow configuration template\n'));
    console.log('Available templates:');
    console.log('  release-it      - .release-it.json with secure GitHub token handling');
    console.log('  package-scripts - package.json scripts for secure releases');
    console.log('  biome           - biome.json unified lint + format config');
    console.log('  gitignore       - .gitignore for Metalsmith plugins');
    console.log('  editorconfig    - .editorconfig for consistent coding style\n');

    template = await prompt('Template type');

    if (!template) {
      console.error(styles.error('\nError: Template type is required'));
      process.exit(1);
    }
  }

  const validTemplates = ['release-it', 'package-scripts', 'biome', 'gitignore', 'editorconfig'];
  if (!validTemplates.includes(template)) {
    console.error(styles.error(`\nError: Invalid template type. Valid options: ${validTemplates.join(', ')}`));
    process.exit(1);
  }

  try {
    // Import and run the show template tool directly
    const { showTemplateTool } = await import('./tools/show-template.js');
    const result = await showTemplateTool({ template });

    printToolResult(result);
  } catch (error) {
    console.error(styles.error('Error showing template:'), error.message);
    process.exit(1);
  }
}

/**
 * List all available templates
 * Shows all templates that can be retrieved with get-template
 * @returns {Promise<void>}
 */
async function runListTemplates() {
  try {
    // Import and run the list templates tool directly
    const { listTemplatesTool } = await import('./tools/list-templates.js');
    const result = await listTemplatesTool();

    printToolResult(result);
  } catch (error) {
    console.error(styles.error('Error listing templates:'), error.message);
    process.exit(1);
  }
}

/**
 * Get specific template content
 * Retrieves the exact content of a specific template file
 * @param {string} template - Template name (e.g., "plugin/CLAUDE.md")
 * @returns {Promise<void>}
 */
async function runGetTemplate(template) {
  // Interactive mode if template is missing
  if (!template) {
    console.log(styles.header('\nGet template content\n'));
    console.log('Use "list-templates" to see all available templates.\n');
    console.log('Examples:');
    console.log('  plugin/CLAUDE.md        - AI development context');
    console.log('  configs/release-it.json - Release configuration');
    console.log('  configs/biome.json      - Biome lint + format configuration\n');

    template = await prompt('Template name (e.g., plugin/CLAUDE.md)');

    if (!template) {
      console.error(styles.error('\nError: Template name is required'));
      process.exit(1);
    }
  }

  try {
    // Import and run the get template tool directly
    const { getTemplateTool } = await import('./tools/get-template.js');
    const result = await getTemplateTool({ template });

    printToolResult(result);
  } catch (error) {
    console.error(styles.error('Error getting template:'), error.message);
    process.exit(1);
  }
}

/**
 * Install CLAUDE.md into a plugin directory. The work is done by the same
 * tool the MCP server exposes; the CLI only adds a confirmation prompt
 * before changing an existing file from a terminal.
 * @param {string} userPath - Path where to install CLAUDE.md (defaults to current directory)
 * @param {Object} options - Installation options
 * @param {boolean} options.replace - Force full replacement instead of smart merge
 * @param {boolean} options.dryRun - Show what would be changed without making changes
 * @returns {Promise<void>}
 */
async function runInstallClaudeMd(userPath = '.', options = {}) {
  const { replace = false, dryRun = false } = options;

  try {
    const targetPath = sanitizePath(userPath || '.', process.cwd());

    const exists = await fs.access(path.join(targetPath, 'CLAUDE.md')).then(
      () => true,
      () => false
    );

    // Ask before merging into an existing file, but only when someone is
    // there to answer; scripts and AI assistants run without a TTY.
    if (exists && !replace && !dryRun && process.stdin.isTTY) {
      const answer = await prompt('Merge the MCP Server Integration section into the existing CLAUDE.md? (Y/n)');
      if (['n', 'no'].includes(answer.toLowerCase())) {
        console.log(styles.info('Installation cancelled'));
        return;
      }
    }

    const { installClaudeMdTool } = await import('./tools/install-claude-md.js');
    const result = await installClaudeMdTool({ path: targetPath, replace, dryRun });
    const text = result.content[0].text;

    if (result.isError) {
      console.error(styles.error(text));
      process.exit(1);
    }
    console.log(text);
  } catch (error) {
    console.error(styles.error('Error installing CLAUDE.md:'), error.message);
    process.exit(1);
  }
}

/**
 * Update dependencies in Metalsmith plugin(s)
 * Uses npm outdated to find updates and npm install to apply them
 * @param {string} path - Path to plugin directory or parent directory containing plugins
 * @param {Object} options - Update options
 * @param {boolean} options.test - Run tests after a successful update
 * @param {boolean} options.major - Include major version updates
 * @returns {Promise<void>}
 */
async function runUpdateDeps(userPath, options = {}) {
  const { test = false, major = false } = options;

  // Interactive mode if path is missing
  let path = userPath;
  if (!path) {
    console.log(styles.header('\nUpdate plugin dependencies\n'));

    const choice = await prompt('Update (A)ll plugins in current directory or specific (P)lugin?', 'A');

    if (choice.toLowerCase() === 'a' || choice.toLowerCase() === 'all') {
      path = '.';
    } else {
      path = await prompt('Plugin path', '.');

      if (!path) {
        console.error(styles.error('\nError: Plugin path is required'));
        process.exit(1);
      }
    }
  }

  // Sanitize the path to prevent traversal attacks
  path = sanitizePath(path, process.cwd());

  try {
    // Import and run the update deps tool directly
    const { updateDepsTool } = await import('./tools/update-deps.js');
    const result = await updateDepsTool({
      path,
      major, // Minor/patch only unless --major is passed
      dryRun: options.dryRun === true,
      test
    });

    printToolResult(result);
  } catch (error) {
    console.error(chalk.red('Error updating dependencies:'), error.message);
    process.exit(1);
  }
}

async function runDiffTemplate(userPath, only) {
  let pathArg = userPath;
  if (!pathArg) {
    console.log(styles.header('\nDiff a plugin against scaffold templates\n'));
    pathArg = await prompt('Plugin path', '.');
    if (!pathArg) {
      console.error(styles.error('\nError: Plugin path is required'));
      process.exit(1);
    }
  }

  pathArg = sanitizePath(pathArg, process.cwd());

  try {
    const { diffTemplateTool } = await import('./tools/diff-template.js');
    const result = await diffTemplateTool({ path: pathArg, templates: only });
    printToolResult(result);
  } catch (error) {
    console.error(chalk.red('Error running template diff:'), error.message);
    process.exit(1);
  }
}

// Main CLI logic
const OUTPUT_FORMATS = ['console', 'json', 'markdown'];
const outputFormat = flags.output ?? 'console';
if (!OUTPUT_FORMATS.includes(outputFormat)) {
  console.error(styles.error(`Error: --output must be one of: ${OUTPUT_FORMATS.join(', ')}`));
  process.exit(1);
}

switch (flags.help ? 'help' : command) {
  case 'help':
    showHelp();
    break;

  case 'version':
    showVersion();
    break;

  case 'server':
    startServer();
    break;

  case 'config':
    showConfig();
    break;

  case 'scaffold':
    runScaffold(args[1], args[2], args[3], {
      features: parseList(flags.features),
      license: flags.license,
      author: flags.author,
      githubUser: flags['github-user']
    });
    break;

  case 'validate':
    runValidate(args[1], flags.functional === true);
    break;

  case 'audit':
    runAudit(args[1], flags.fix === true, outputFormat);
    break;

  case 'batch-audit':
    runBatchAudit(args[1], flags.fix === true, outputFormat);
    break;

  case 'configs':
    runGenerateConfigs(args[1], parseList(flags.configs));
    break;

  case 'show-template':
    runShowTemplate(args[1]);
    break;

  case 'list-templates':
    runListTemplates();
    break;

  case 'get-template':
    runGetTemplate(args[1]);
    break;

  case 'install-claude-md':
    runInstallClaudeMd(args[1], { replace: flags.replace === true, dryRun: flags['dry-run'] === true });
    break;

  case 'update-deps':
    // --install is accepted for backwards compatibility: updating already
    // installs, so the flag has nothing left to do.
    runUpdateDeps(args[1], {
      test: flags.test === true,
      major: flags.major === true,
      dryRun: flags['dry-run'] === true
    });
    break;

  case 'diff-template':
    runDiffTemplate(args[1], parseList(flags.templates));
    break;

  default:
    console.error(styles.error(`Unknown command: ${command}\n`));
    showHelp();
    process.exit(1);
}
