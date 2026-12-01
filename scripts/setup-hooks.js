#!/usr/bin/env node

/**
 * Setup git hooks for automatic formatting and linting
 */

import { chmodSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const preCommitHook = `#!/bin/sh

# Pre-commit hook to format and lint code before committing

echo "🎨 Running Biome (format + lint)..."
npm run lint

# Re-add any files that were formatted
git add .

echo "✅ Pre-commit checks passed!"
`;

try {
  const hookPath = join('.git', 'hooks', 'pre-commit');
  writeFileSync(hookPath, preCommitHook);
  chmodSync(hookPath, 0o755);
  console.log('✅ Pre-commit hook installed successfully!');
  console.log('   Code will now be automatically formatted and linted before each commit.');
} catch (error) {
  console.error('❌ Error installing pre-commit hook:', error.message);
  process.exit(1);
}
