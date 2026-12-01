import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { render } from '../utils/render.js';
import { sanitizePath } from '../utils/path-security.js';
import { smartMergeClaudeMd } from '../utils/claude-md-merge.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** Module each scaffold feature adds to a plugin's src/ directory. */
const FEATURE_MARKERS = {
  'async-processing': 'src/processors/async.js',
  'background-processing': 'src/workers/pool.js',
  'metadata-generation': 'src/metadata/generator.js'
};

/**
 * Work out which scaffold features a plugin uses from the modules the
 * scaffold writes for each. Falls back to the scaffold default when none
 * is present, which is the case for plugins not created by this server.
 *
 * @param {string} pluginPath - Plugin directory
 * @returns {Promise<string[]>} Feature names
 */
async function detectFeatures(pluginPath) {
  const present = await Promise.all(
    Object.entries(FEATURE_MARKERS).map(([feature, marker]) =>
      fs.access(path.join(pluginPath, marker)).then(
        () => feature,
        () => null
      )
    )
  );
  const features = present.filter(Boolean);
  return features.length > 0 ? features : ['async-processing'];
}

/**
 * Install or update CLAUDE.md in a plugin directory. The single
 * implementation behind both the MCP tool and the CLI command.
 *
 * @param {Object} args
 * @param {string} [args.path='.'] - Plugin directory
 * @param {boolean} [args.replace=false] - Overwrite instead of merging
 * @param {boolean} [args.dryRun=false] - Report without writing
 * @returns {Promise<Object>} MCP tool response
 */
export async function installClaudeMdTool(args) {
  try {
    const { path: userPath = '.', replace = false, dryRun = false } = args;

    // Sanitize the target path to prevent traversal attacks
    const targetPath = sanitizePath(userPath, process.cwd());

    // Get plugin info from package.json if available
    let pluginName = 'your-plugin';
    let pluginDescription = 'A Metalsmith plugin';
    let camelCaseName = 'yourPlugin';

    try {
      const packageJsonPath = path.join(targetPath, 'package.json');
      const packageJson = JSON.parse(await fs.readFile(packageJsonPath, 'utf8'));

      if (packageJson.name) {
        pluginName = packageJson.name;
        camelCaseName = pluginName
          .replace(/^metalsmith-/, '') // Remove metalsmith- prefix
          .replace(/-([a-z])/g, (_match, letter) => letter.toUpperCase())
          .replace(/^([a-z])/, (_match, letter) => letter.toLowerCase());
      }

      if (packageJson.description) {
        pluginDescription = packageJson.description;
      }
    } catch {
      // No package.json found, use defaults
    }

    const features = await detectFeatures(targetPath);

    // Get the CLAUDE.md template
    const templatePath = path.join(__dirname, '../../templates/plugin/CLAUDE.md.template');
    const templateContent = await fs.readFile(templatePath, 'utf8');

    // Template variables
    const templateVars = {
      name: pluginName,
      description: pluginDescription,
      camelCaseName: camelCaseName,
      features: features,
      hasAsyncProcessing: features.includes('async-processing'),
      hasBackgroundProcessing: features.includes('background-processing'),
      hasMetadataGeneration: features.includes('metadata-generation')
    };

    // Render the template
    // Shared renderer, so this output matches what plugin-scaffold writes.
    const newContent = render(templateContent, templateVars);

    const claudeFilePath = path.join(targetPath, 'CLAUDE.md');

    // Check if CLAUDE.md already exists
    let existingContent = '';
    let fileExists = false;
    try {
      existingContent = await fs.readFile(claudeFilePath, 'utf8');
      fileExists = true;
    } catch {
      // File doesn't exist
    }

    if (dryRun) {
      // Dry run mode - just show what would happen
      let preview = '';
      if (fileExists && !replace) {
        const mergedContent = smartMergeClaudeMd(existingContent, newContent, {
          hasMcpSection: existingContent.includes('## MCP Server Integration (CRITICAL)')
        });
        preview = `**Dry Run Preview**: Smart merge mode\n\n**Changes that would be made:**\n- Add or replace the MCP Server Integration section\n- Leave everything else in the file as it is\n\n**Merged content preview:**\n\`\`\`\n${mergedContent.substring(0, 500)}...\n\`\`\``;
      } else {
        const mode = fileExists ? 'Complete replacement' : 'New file creation';
        preview = `**Dry Run Preview**: ${mode}\n\n**File that would be created:**\n\`\`\`\n${newContent.substring(0, 500)}...\n\`\`\``;
      }

      return {
        content: [
          {
            type: 'text',
            text: `🔍 Dry Run: CLAUDE.md Installation Preview

**Plugin**: ${pluginName}
**Description**: ${pluginDescription}
**Features**: ${features.join(', ') || 'none'}
**Target**: ${path.resolve(claudeFilePath)}

${preview}

Nothing was written. Run again without dry run to apply.`
          }
        ]
      };
    }

    if (fileExists && !replace) {
      // Smart merge mode
      const hasMcpSection = existingContent.includes('## MCP Server Integration (CRITICAL)');
      const mergedContent = smartMergeClaudeMd(existingContent, newContent, { hasMcpSection });

      await fs.writeFile(claudeFilePath, mergedContent, 'utf8');

      return {
        content: [
          {
            type: 'text',
            text: `✅ CLAUDE.md updated successfully with smart merge!

**Plugin**: ${pluginName}
**Description**: ${pluginDescription}
**Features**: ${features.join(', ') || 'none'}
**Mode**: Smart merge (preserved existing customizations)

**What was updated:**
- ${hasMcpSection ? 'Replaced the existing MCP Server Integration section' : 'Added the MCP Server Integration section'}
- Left everything else in the file as it was

**File location**: ${path.resolve(claudeFilePath)}`
          }
        ]
      };
    } else {
      // New file or replace mode
      await fs.writeFile(claudeFilePath, newContent, 'utf8');

      const mode = fileExists ? 'replaced' : 'created';

      return {
        content: [
          {
            type: 'text',
            text: `✅ CLAUDE.md ${mode} successfully!

**Plugin**: ${pluginName}
**Description**: ${pluginDescription}
**Features**: ${features.join(', ') || 'none'}
**Mode**: ${fileExists ? 'Complete replacement' : 'New file creation'}

**File location**: ${path.resolve(claudeFilePath)}`
          }
        ]
      };
    }
  } catch (error) {
    return {
      content: [
        {
          type: 'text',
          text: `❌ Error installing CLAUDE.md: ${error.message}`
        }
      ],
      isError: true
    };
  }
}
