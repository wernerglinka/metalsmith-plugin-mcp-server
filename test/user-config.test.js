import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { authorName, FALLBACK_AUTHOR, resolveAuthor } from '../src/utils/user-config.js';

const noConfig = async () => ({ author: '' });
const noGit = async () => '';
const git = (values) => async (key) => values[key] || '';

describe('resolveAuthor', () => {
  it('should prefer an explicit author', async () => {
    const author = await resolveAuthor('  Explicit Person  ', {
      readConfig: async () => ({ author: 'Config Person' }),
      gitConfig: git({ 'user.name': 'Git Person' })
    });
    assert.equal(author, 'Explicit Person');
  });

  it('should fall back to the configured author when none is passed', async () => {
    for (const explicit of [undefined, '', '   ']) {
      const author = await resolveAuthor(explicit, {
        readConfig: async () => ({ author: 'Config Person <config@example.com>' }),
        gitConfig: git({ 'user.name': 'Git Person' })
      });
      assert.equal(author, 'Config Person <config@example.com>');
    }
  });

  it('should fall back to git config name and email', async () => {
    const author = await resolveAuthor(undefined, {
      readConfig: noConfig,
      gitConfig: git({ 'user.name': 'Git Person', 'user.email': 'git@example.com' })
    });
    assert.equal(author, 'Git Person <git@example.com>');
  });

  it('should use the git name alone when no email is set', async () => {
    const author = await resolveAuthor(undefined, {
      readConfig: noConfig,
      gitConfig: git({ 'user.name': 'Git Person' })
    });
    assert.equal(author, 'Git Person');
  });

  it('should use the placeholder when nothing is configured', async () => {
    assert.equal(await resolveAuthor(undefined, { readConfig: noConfig, gitConfig: noGit }), FALLBACK_AUTHOR);
  });
});

describe('authorName', () => {
  it('should strip email and URL parts', () => {
    assert.equal(authorName('Jane Doe <jane@example.com> (https://example.com)'), 'Jane Doe');
    assert.equal(authorName('Jane Doe (https://example.com)'), 'Jane Doe');
    assert.equal(authorName('Jane Doe'), 'Jane Doe');
  });

  it('should keep the input when there is no name part', () => {
    assert.equal(authorName('<jane@example.com>'), '<jane@example.com>');
  });
});
