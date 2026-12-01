/**
 * User configuration and author resolution
 *
 * Shared by the CLI and the plugin-scaffold tool so both resolve defaults
 * the same way.
 */

import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/**
 * Default configuration values
 */
export const DEFAULT_CONFIG = {
  features: ['async-processing'],
  license: 'MIT',
  author: '',
  githubUser: '',
  outputPath: '.'
};

/**
 * Author used when nothing else is configured
 */
export const FALLBACK_AUTHOR = 'Your Name';

/**
 * GitHub account used in repository URLs when nothing else is configured
 */
export const FALLBACK_GITHUB_USER = 'yourusername';

/**
 * A GitHub user or organisation name: letters, digits and single hyphens
 */
export const GITHUB_USER_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;

/**
 * Read user configuration from .metalsmith-plugin-mcp file
 * Looks in current directory and home directory
 * @returns {Promise<Object>} User configuration merged with defaults
 */
export async function readUserConfig() {
  const configFiles = [join(process.cwd(), '.metalsmith-plugin-mcp'), join(homedir(), '.metalsmith-plugin-mcp')];

  let userConfig = {};

  for (const configFile of configFiles) {
    try {
      const content = await fs.readFile(configFile, 'utf8');
      const config = JSON.parse(content);
      userConfig = { ...userConfig, ...config };
    } catch {
      // Config file doesn't exist or is invalid, skip it
    }
  }

  return { ...DEFAULT_CONFIG, ...userConfig };
}

/**
 * Read one value from git config
 * @param {string} key - Config key, e.g. 'user.name'
 * @returns {Promise<string>} The value, or '' when unset or git is unavailable
 */
async function readGitConfig(key) {
  try {
    const { stdout } = await execFileAsync('git', ['config', '--get', key]);
    return stdout.trim();
  } catch {
    return '';
  }
}

/**
 * Resolve the plugin author
 *
 * Order: explicit value, then `author` from .metalsmith-plugin-mcp, then
 * git config (`user.name`, with `user.email` when set), then a placeholder.
 *
 * @param {string} [explicit] - Author passed by the caller
 * @param {Object} [deps] - Injectable lookups
 * @param {Function} [deps.readConfig] - Returns the user configuration
 * @param {Function} [deps.gitConfig] - Returns a git config value by key
 * @returns {Promise<string>} Author in npm "Name <email>" form where known
 */
export async function resolveAuthor(explicit, deps = {}) {
  const { readConfig = readUserConfig, gitConfig = readGitConfig } = deps;

  if (typeof explicit === 'string' && explicit.trim()) {
    return explicit.trim();
  }

  const config = await readConfig();
  if (typeof config.author === 'string' && config.author.trim()) {
    return config.author.trim();
  }

  const name = await gitConfig('user.name');
  if (name) {
    const email = await gitConfig('user.email');
    return email ? `${name} <${email}>` : name;
  }

  return FALLBACK_AUTHOR;
}

/**
 * Resolve the GitHub account that owns the plugin repository
 *
 * Order: explicit value, then `githubUser` from .metalsmith-plugin-mcp, then
 * git config `github.user`, then a placeholder. Values that are not a valid
 * GitHub name are skipped.
 *
 * @param {string} [explicit] - Account passed by the caller
 * @param {Object} [deps] - Injectable lookups
 * @param {Function} [deps.readConfig] - Returns the user configuration
 * @param {Function} [deps.gitConfig] - Returns a git config value by key
 * @returns {Promise<string>} GitHub user or organisation name
 */
export async function resolveGithubUser(explicit, deps = {}) {
  const { readConfig = readUserConfig, gitConfig = readGitConfig } = deps;
  const valid = (value) => typeof value === 'string' && GITHUB_USER_PATTERN.test(value.trim());

  if (valid(explicit)) {
    return explicit.trim();
  }

  const config = await readConfig();
  if (valid(config.githubUser)) {
    return config.githubUser.trim();
  }

  const fromGit = await gitConfig('github.user');
  return valid(fromGit) ? fromGit.trim() : FALLBACK_GITHUB_USER;
}

/**
 * Read the GitHub account from a package.json `repository` field
 * @param {Object} pkg - Parsed package.json
 * @returns {string} Account name, or the placeholder when it cannot be read
 */
export function githubUserFromPackage(pkg) {
  const url = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url || '';
  const match = url.match(/github(?:\.com)?[:/]([A-Za-z0-9-]+)\//);
  return match ? match[1] : FALLBACK_GITHUB_USER;
}

/**
 * Strip the email and URL parts from an npm-style author string
 * @param {string} author - e.g. 'Jane Doe <jane@example.com> (https://example.com)'
 * @returns {string} e.g. 'Jane Doe'
 */
export function authorName(author) {
  return author.replace(/\s*[<(].*$/, '').trim() || author;
}
