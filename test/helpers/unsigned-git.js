/**
 * Importing this module turns off commit signing for every git process the
 * tests start, directly or through the CLI and the server.
 *
 * plugin-scaffold makes an initial commit in the plugin it creates. With
 * signing enabled in the developer's git config, each of those commits
 * asks the signing agent for a signature, so the suite would prompt for
 * approval dozens of times and hang whenever the agent is locked. The
 * repositories involved are throwaway ones in the OS temp directory; the
 * setting never reaches a real repository because it lives only in this
 * process's environment.
 */

export const UNSIGNED_GIT_ENV = {
  GIT_CONFIG_COUNT: '1',
  GIT_CONFIG_KEY_0: 'commit.gpgsign',
  GIT_CONFIG_VALUE_0: 'false'
};

Object.assign(process.env, UNSIGNED_GIT_ENV);
