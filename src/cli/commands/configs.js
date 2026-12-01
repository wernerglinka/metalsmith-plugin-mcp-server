import { generateConfigsTool } from '../../tools/generate-configs.js';
import { sanitizePath } from '../../utils/path-security.js';
import { fail, printToolResult, valueOrPrompt } from '../io.js';

/**
 * Generate configuration files for a Metalsmith plugin
 * Writes biome.json, .editorconfig and .gitignore by default
 * @param {string} [userPath] - The directory where config files will be generated; asked for when missing
 * @param {string[]} [configs] - Subset to generate: biome, editorconfig, gitignore, release-it
 * @returns {Promise<void>}
 */
export async function run(userPath, configs) {
  const given = await valueOrPrompt(userPath, {
    header: 'Generate configuration files',
    question: 'Output path',
    defaultValue: '.',
    label: 'Output path'
  });

  try {
    // Sanitize the path to prevent traversal attacks
    const path = sanitizePath(given, process.cwd());
    const result = await generateConfigsTool({
      outputPath: path,
      // Omitted: the tool's default set (biome, editorconfig, gitignore)
      ...(configs ? { configs } : {})
    });

    printToolResult(result);
  } catch (error) {
    fail('Error generating configs:', error);
  }
}
