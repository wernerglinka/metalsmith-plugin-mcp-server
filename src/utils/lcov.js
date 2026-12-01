/**
 * lcov reader
 *
 * The scaffold's coverage script writes `coverage/lcov.info` through Node's
 * native lcov reporter. Both `validate` and `audit-plugin` read line
 * coverage from that file.
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';

/**
 * Compute line coverage from lcov text by summing the `LF:` (lines found)
 * and `LH:` (lines hit) records of every file section.
 *
 * @param {string} lcov - Contents of an lcov.info file
 * @returns {number|null} Percentage with two decimals, or null without executable lines
 */
export function parseLcovLineCoverage(lcov) {
  let found = 0;
  let hit = 0;
  for (const line of lcov.split('\n')) {
    if (line.startsWith('LF:')) {
      found += Number.parseInt(line.slice(3), 10) || 0;
    } else if (line.startsWith('LH:')) {
      hit += Number.parseInt(line.slice(3), 10) || 0;
    }
  }
  return found === 0 ? null : Math.round((hit / found) * 10000) / 100;
}

/**
 * Read line coverage from a plugin's `coverage/lcov.info`.
 *
 * @param {string} pluginPath - Plugin directory
 * @returns {Promise<number|null>} Percentage, or null when there is no usable file
 */
export async function readLcovCoverage(pluginPath) {
  try {
    return parseLcovLineCoverage(await fs.readFile(path.join(pluginPath, 'coverage/lcov.info'), 'utf8'));
  } catch {
    return null;
  }
}
