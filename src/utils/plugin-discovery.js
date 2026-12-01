/**
 * Plugin discovery
 *
 * One rule for "is this directory a Metalsmith plugin", shared by every tool
 * that walks a parent directory (batch-audit, update-deps).
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';

/** Directories that never hold a plugin of their own. */
const EXCLUDED_DIRS = new Set(['node_modules', 'coverage', 'dist', 'build', 'lib', 'tmp', 'temp']);

/**
 * Decide from a parsed package.json whether the package is a Metalsmith plugin.
 * Either signal is enough: the conventional `metalsmith-` name (scoped or not)
 * or the `metalsmith-plugin` keyword.
 *
 * @param {Object} pkg - Parsed package.json
 * @returns {boolean} True for a Metalsmith plugin
 */
export function isMetalsmithPlugin(pkg) {
  if (!pkg || typeof pkg.name !== 'string') {
    return false;
  }
  const unscopedName = pkg.name.replace(/^@[^/]+\//, '');
  const keywords = Array.isArray(pkg.keywords) ? pkg.keywords : [];
  return unscopedName.startsWith('metalsmith-') || keywords.includes('metalsmith-plugin');
}

/**
 * Read and parse a directory's package.json.
 *
 * @param {string} dir - Directory to read from
 * @returns {Promise<Object|null>} Parsed package.json, or null if absent or invalid
 */
export async function readPackageJson(dir) {
  try {
    return JSON.parse(await fs.readFile(path.join(dir, 'package.json'), 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Find the Metalsmith plugins that sit directly inside a parent directory.
 *
 * @param {string} parentPath - Directory whose immediate children are checked
 * @returns {Promise<string[]>} Sorted absolute plugin paths
 */
export async function findPluginDirectories(parentPath) {
  const entries = await fs.readdir(parentPath, { withFileTypes: true });
  const candidates = entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && !EXCLUDED_DIRS.has(entry.name))
    .map((entry) => path.resolve(parentPath, entry.name));

  const checked = await Promise.all(
    candidates.map(async (dir) => (isMetalsmithPlugin(await readPackageJson(dir)) ? dir : null))
  );
  return checked.filter(Boolean).sort();
}
