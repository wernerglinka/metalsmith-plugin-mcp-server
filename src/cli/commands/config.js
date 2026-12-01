import { promises as fs } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_CONFIG } from '../../utils/user-config.js';
import { styles } from '../io.js';

/**
 * Show current configuration and setup
 * Displays the current .metalsmith-plugin-mcp configuration with explanations
 * @returns {Promise<void>}
 */
export async function run() {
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
    styles.info(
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
