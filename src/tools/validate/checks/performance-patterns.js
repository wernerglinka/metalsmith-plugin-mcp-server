import { promises as fs } from 'node:fs';
import path from 'node:path';
import { glob } from 'node:fs/promises';

const UTILITY_PATTERNS = [
  { pattern: /function\s+get\s*\(/, name: 'get' },
  { pattern: /function\s+pick\s*\(/, name: 'pick' },
  { pattern: /function\s+identity\s*\(/, name: 'identity' },
  { pattern: /const\s+get\s*=/, name: 'get' },
  { pattern: /const\s+pick\s*=/, name: 'pick' },
  { pattern: /const\s+identity\s*=/, name: 'identity' }
];

export async function checkPerformancePatterns(pluginPath, results) {
  try {
    const jsFiles = await Array.fromAsync(glob('src/**/*.js', { cwd: pluginPath }));
    // Tracked locally: the shared warnings list also holds other checks' findings.
    let foundAntiPattern = false;

    for (const file of jsFiles) {
      try {
        const content = await fs.readFile(path.join(pluginPath, file), 'utf-8');

        const functionPattern = /function\s+\w+\s*\([^)]*\)\s*\{([\s\S]*?)\}/g;
        let match;
        while ((match = functionPattern.exec(content)) !== null) {
          const functionBody = match[1];
          if (/const\s+\w*(?:Map|Dict|Config|Options)\s*=\s*\{/.test(functionBody)) {
            foundAntiPattern = true;
            results.warnings.push(
              `⚠ Object defined inside function in ${file} - move to module level for better performance`
            );
            results.recommendations.push(
              '💡 Move constant objects (typeMap, configMap, etc.) to module level to avoid recreation'
            );
          }
        }

        const foundUtils = [];
        for (const util of UTILITY_PATTERNS) {
          if (util.pattern.test(content) && !foundUtils.includes(util.name)) {
            foundUtils.push(util.name);
          }
        }

        if (foundUtils.length > 0) {
          foundAntiPattern = true;
          results.warnings.push(
            `⚠ Custom utility functions (${foundUtils.join(', ')}) in ${file} - check whether a language feature already covers them`
          );
          results.recommendations.push(
            '💡 Replace hand-written get/pick/identity helpers with optional chaining (a?.b?.c), destructuring, or an inline arrow function; remove them if used only once'
          );
        }

        if (/\+\s*['"`].*\n.*\+\s*['"`]/.test(content)) {
          results.recommendations.push(
            `💡 String concatenation detected in ${file} - consider template literals for better readability`
          );
        }
      } catch {
        // skip unreadable files
      }
    }

    if (!foundAntiPattern) {
      results.passed.push('✓ No obvious performance anti-patterns detected');
    }
  } catch (error) {
    results.warnings.push(`⚠ Could not check performance patterns: ${error.message}`);
  }
}
