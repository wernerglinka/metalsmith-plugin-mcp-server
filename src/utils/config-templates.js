/**
 * Canonical configuration templates
 *
 * The files under templates/configs/ are the single source of truth for
 * every config the server hands out. plugin-scaffold copies them into new
 * plugins, the `configs` tool writes them into existing ones, and
 * `show-template` prints them. Nothing else may carry its own copy.
 */

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TEMPLATES_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../templates');

/**
 * Config name (as used by the `configs` and `show-template` tools) mapped
 * to its template file and the file name it gets inside a plugin.
 */
export const CONFIG_TEMPLATES = {
  biome: { source: 'configs/biome.json.template', target: 'biome.json' },
  editorconfig: { source: 'configs/.editorconfig.template', target: '.editorconfig' },
  gitignore: { source: 'configs/.gitignore.template', target: '.gitignore' },
  'release-it': { source: 'configs/release-it.json.template', target: '.release-it.json' }
};

/**
 * Read a template file relative to the templates directory
 * @param {string} relativePath - e.g. 'configs/biome.json.template'
 * @returns {Promise<string>} Template content
 */
export function readTemplateFile(relativePath) {
  return fs.readFile(path.join(TEMPLATES_DIR, relativePath), 'utf-8');
}

/**
 * Read the canonical content of a named config
 * @param {string} name - One of the CONFIG_TEMPLATES keys
 * @returns {Promise<string>} Config file content
 */
export function readConfigTemplate(name) {
  const entry = CONFIG_TEMPLATES[name];
  if (!entry) {
    throw new Error(`Unknown config type: ${name}`);
  }
  return readTemplateFile(entry.source);
}
