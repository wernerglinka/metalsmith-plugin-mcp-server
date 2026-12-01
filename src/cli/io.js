/**
 * Shared terminal helpers for the CLI commands: styling, prompting, flag
 * parsing and printing a tool's response.
 */

import readline from 'node:readline';
import chalk from 'chalk';

/**
 * Chalk styling constants for consistent output formatting
 */
export const styles = {
  error: chalk.red,
  success: chalk.green,
  warning: chalk.yellow,
  info: chalk.gray,
  bold: chalk.bold,
  header: chalk.bold
};

/**
 * Prompt user for input
 * @param {string} question - The question to ask
 * @param {string} [defaultValue] - Default value if user presses enter
 * @returns {Promise<string>} User's input
 */
export function prompt(question, defaultValue) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  return new Promise((resolve) => {
    const displayQuestion = defaultValue ? `${question} (${styles.info(defaultValue)}): ` : `${question}: `;

    rl.question(displayQuestion, (answer) => {
      rl.close();
      resolve(answer.trim() || defaultValue || '');
    });
  });
}

/**
 * Split a comma-separated flag value into a list.
 * @param {string|undefined} value - e.g. "biome,gitignore"
 * @returns {string[]|undefined} Trimmed entries, or undefined when the flag was not given
 */
export const parseList = (value) =>
  value === undefined
    ? undefined
    : value
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean);

/**
 * Print a tool's response: text on stdout, or on stderr with exit code 1
 * when the tool reports an error.
 * @param {Object} result - MCP tool response
 * @returns {void}
 */
export function printToolResult(result) {
  const text = result?.content?.[0]?.text ?? '';
  if (result?.isError) {
    console.error(styles.error(text));
    process.exit(1);
  }
  console.log(text);
}

/**
 * Return the value, or ask for it when it was not given on the command line.
 * Exits with code 1 when the answer is empty.
 *
 * @param {string|undefined} value - Value from the command line
 * @param {Object} ask - How to ask for it
 * @param {string} ask.header - Heading shown before the question
 * @param {string} ask.question - The question
 * @param {string} [ask.defaultValue] - Answer used when the user presses enter
 * @param {string} ask.label - Name used in the "is required" error
 * @returns {Promise<string>} The value
 */
export async function valueOrPrompt(value, { header, question, defaultValue, label }) {
  if (value) {
    return value;
  }
  console.log(styles.header(`\n${header}\n`));
  const answer = await prompt(question, defaultValue);
  if (!answer) {
    console.error(styles.error(`\nError: ${label} is required`));
    process.exit(1);
  }
  return answer;
}

/**
 * Report a failed command on stderr and exit with code 1.
 *
 * @param {string} what - e.g. "Error validating plugin:"
 * @param {Error} error - The failure
 * @returns {never}
 */
export function fail(what, error) {
  console.error(styles.error(what), error.message);
  process.exit(1);
}
