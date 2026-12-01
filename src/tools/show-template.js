import chalk from 'chalk';
import { CONFIG_TEMPLATES, readConfigTemplate, readTemplateFile } from '../utils/config-templates.js';
import { render } from '../utils/render.js';

/**
 * Show recommended configuration templates
 * @param {Object} args - Tool arguments
 * @param {string} args.template - Template to display
 * @returns {Promise<Object>} Tool response
 */
export async function showTemplateTool(args) {
  const { template } = args;

  try {
    const templateContent = await getTemplate(template);

    const report = [
      chalk.bold(`📋 ${template} Template`),
      '',
      chalk.gray('Copy this configuration to your project:'),
      '',
      templateContent,
      '',
      chalk.yellow('💡 Usage Notes:'),
      ...getUsageNotes(template)
    ];

    return {
      content: [
        {
          type: 'text',
          text: report.join('\n')
        }
      ]
    };
  } catch (error) {
    return {
      content: [
        {
          type: 'text',
          text: `Failed to show template: ${error.message}`
        }
      ],
      isError: true
    };
  }
}

/**
 * Get template content for the specified template type. Config templates
 * come straight from templates/configs/, the same files plugin-scaffold
 * and the configs tool use.
 */
function getTemplate(template) {
  if (template === 'package-scripts') {
    return getPackageScriptsTemplate();
  }
  if (CONFIG_TEMPLATES[template]) {
    return readConfigTemplate(template);
  }
  throw new Error(`Unknown template: ${template}`);
}

/**
 * Get usage notes for the specified template
 */
function getUsageNotes(template) {
  switch (template) {
    case 'release-it':
      return [
        '  • Uses GH_TOKEN environment variable for GitHub authentication',
        '  • Requires GitHub CLI (gh) to be installed and authenticated',
        '  • Use with secure release scripts that export GH_TOKEN="$(gh auth token)"',
        '  • The tokenRef: "GH_TOKEN" matches the environment variable name',
        '  • npm.publish is false on purpose: publishing to npm stays a manual step'
      ];

    case 'package-scripts':
      return [
        '  • Tests run via the native node:test runner (no mocha/chai required)',
        '  • Coverage uses --experimental-test-coverage (Node >= 22)',
        '  • Lint + format handled by a single tool: @biomejs/biome',
        '  • Release script handles GitHub token securely via gh CLI',
        '  • --ci flag bypasses interactive prompts for automated releases'
      ];

    case 'biome':
      return [
        '  • Single tool replaces both ESLint and Prettier',
        '  • Run `npx biome check --write .` to lint + format in one pass',
        '  • Run `npx biome format .` for format-only checks',
        '  • Respects .gitignore via vcs.useIgnoreFile'
      ];

    case 'gitignore':
      return [
        '  • Covers Node.js, IDE, OS-specific, and build artifacts',
        '  • Includes test coverage and log file patterns',
        '  • Excludes environment files and temporary directories',
        '  • Optimized for Metalsmith plugin development workflow'
      ];

    case 'editorconfig':
      return [
        '  • Ensures consistent coding style across different editors',
        '  • Uses 2-space indentation for JavaScript and JSON files',
        '  • Enforces Unix line endings and UTF-8 encoding',
        '  • Special handling for Markdown and YAML files'
      ];

    default:
      return ['  • No specific usage notes available'];
  }
}

/**
 * Build the package-scripts template from the scaffold's own package.json
 * and release script, so it can never drift from what plugin-scaffold
 * writes.
 */
async function getPackageScriptsTemplate() {
  const packageTemplate = await readTemplateFile('plugin/package.json.template');
  const rendered = render(packageTemplate, {
    pluginName: 'your-plugin',
    description: '',
    author: '',
    license: 'MIT',
    features: []
  });
  const { scripts } = JSON.parse(rendered);
  const releaseScript = await readTemplateFile('plugin/scripts/release.sh.template');

  return `Add these scripts to your package.json:

${JSON.stringify({ scripts }, null, 2)}

And create ./scripts/release.sh (then run: chmod +x scripts/release.sh):

${releaseScript}`;
}
