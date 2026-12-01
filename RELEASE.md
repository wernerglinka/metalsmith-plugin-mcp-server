# Release Process Documentation

## Overview

This document explains the automated release process for Metalsmith plugins and the MCP server, including the issues we encountered and how they were resolved.

## The Problem We Solved

### Initial Issues

When attempting to create releases, we encountered these problems:

1. **GitHub releases weren't being created** - Only git tags were pushed
2. **release-it showed warnings** - "Environment variable GITHUB_TOKEN is required"
3. **Only generated web URLs** - Instead of creating actual GitHub releases
4. **Token export didn't work** - Setting `export GITHUB_TOKEN=$(gh auth token)` in hooks failed

### Root Cause

The fundamental issue was that **environment variables set in release-it hooks don't persist to the main release-it process**. Each hook runs in its own subprocess, so when we tried:

```json
{
  "hooks": {
    "before:github:release": "export GITHUB_TOKEN=$(gh auth token)"
  }
}
```

The `GITHUB_TOKEN` was only available within that specific hook's subprocess, not to release-it itself.

## The Solution

### Key Insight

Environment variables must be set at the **process level** when release-it starts, not in hooks.

### Implementation

#### 1. Package.json Scripts

Use a secure shell script to handle token management:

```json
{
  "scripts": {
    "release:patch": "./scripts/release.sh patch --ci",
    "release:minor": "./scripts/release.sh minor --ci",
    "release:major": "./scripts/release.sh major --ci"
  }
}
```

#### 2. Secure Shell Script (scripts/release.sh)

The shell script handles the GitHub token without exposing it in package.json. Its essential steps (see [scripts/release.sh](scripts/release.sh) for the full script):

```bash
#!/bin/bash
set -e

RELEASE_TYPE=$1   # patch, minor or major; validated by the script
shift

# Check GitHub CLI authentication
if ! gh auth status >/dev/null 2>&1; then
    echo "Error: GitHub CLI not authenticated. Run: gh auth login"
    exit 1
fi

# Rebase onto the remote first, so the final push cannot be rejected
git pull --rebase origin "$(git rev-parse --abbrev-ref HEAD)"

# Set the GitHub token for this process only
unset GITHUB_TOKEN
export GH_TOKEN="$(gh auth token)"

# Run release-it; every remaining argument (--ci, --dry-run) is passed through
npx release-it "$RELEASE_TYPE" "$@"
```

Scaffolded plugins get the same script.

#### 3. Release-it Configuration (.release-it.json)

```json
{
  "hooks": {
    "before:init": ["npm run lint", "npm test", "npm run check:lockfile"],
    "after:bump": "npx auto-changelog -p --commit-limit false --ignore-commit-pattern '^((dev|chore|ci):|Release)' && git add CHANGELOG.md",
    "after:release": "echo Successfully released ${name} v${version} to ${repo.repository}."
  },
  "git": {
    "commitMessage": "Release ${version}",
    "tagAnnotation": "Release ${version}"
  },
  "npm": {
    "publish": false
  },
  "github": {
    "release": true,
    "releaseName": "${name} ${version}",
    "tokenRef": "GH_TOKEN",
    "autoGenerate": true
  }
}
```

`"npm": { "publish": false }` is deliberate. The release creates the commit, the tag and the GitHub release; publishing to npm stays a manual `npm publish` afterwards.

In this repository `releaseName` spells out the package name. The scaffold's version uses release-it's `${name}` variable, so the same file works unchanged in every plugin.

## How It Works

### Step-by-Step Process

1. **User runs release command**

   ```bash
   npm run release:patch
   ```

2. **Script execution begins**
   - The secure shell script checks GitHub CLI authentication
   - Retrieves the token from GitHub CLI's secure storage internally
   - Sets the token as `GH_TOKEN` environment variable within the script's process

3. **release-it starts with token available**
   - release-it reads `GH_TOKEN` via `"tokenRef": "GH_TOKEN"`
   - The token is available throughout the entire release-it execution

4. **Automated release process**
   - Runs tests and linting
   - Updates version in package.json
   - Generates changelog
   - Creates git commit and tag
   - Pushes to GitHub
   - **Creates GitHub release automatically** (this is what was failing before)

5. **Publish to npm by hand**

   ```bash
   npm publish
   ```

### Why GH_TOKEN Instead of GITHUB_TOKEN?

- GitHub CLI prefers `GH_TOKEN` over `GITHUB_TOKEN`
- Using `GH_TOKEN` avoids conflicts with other tools that might set `GITHUB_TOKEN`
- It's the recommended approach for GitHub CLI integration

## Prerequisites

### 1. Install GitHub CLI

**macOS:**

```bash
brew install gh
```

**Ubuntu/Debian:**

```bash
curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg | sudo dd of=/usr/share/keyrings/githubcli-archive-keyring.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" | sudo tee /etc/apt/sources.list.d/github-cli.list > /dev/null
sudo apt update
sudo apt install gh
```

**Windows:**

```bash
choco install gh
```

### 2. Authenticate GitHub CLI

```bash
# Interactive authentication
gh auth login

# Follow prompts:
# - Choose GitHub.com
# - Choose HTTPS
# - Authenticate via web browser
# - Approve access

# Verify authentication
gh auth status
```

## Common Issues and Solutions

### Issue: "GITHUB_TOKEN not found" warning

**Solution**: Make sure you're using the secure shell script approach with `./scripts/release.sh`.

### Issue: GitHub release still not created

**Check these:**

1. Is GitHub CLI authenticated? Run `gh auth status`
2. Is a token available? `gh auth status` should report a logged-in account
3. Check .release-it.json has `"github": { "release": true, "tokenRef": "GH_TOKEN" }`

### Issue: Permission denied when creating release

**Solution**: Ensure your GitHub CLI has the necessary scopes:

```bash
gh auth refresh -s repo,write:packages
```

### Issue: Works on macOS but not on Windows

**Solution**: The shell script requires a bash-compatible environment. On Windows, use Git Bash or WSL:

```bash
# In Git Bash or WSL
./scripts/release.sh patch --ci
```

## Testing the Release Process

### Dry Run

Test without actually creating a release:

```bash
./scripts/release.sh patch --dry-run
```

### Verify Token is Available

```bash
# Reports the account and scopes without printing the token
gh auth status
```

## What Happens During a Release

1. **Pre-checks**
   - The script checks GitHub CLI authentication and rebases onto the remote
   - `before:init` runs linting, tests and `npm run check:lockfile`, which confirms that npm 10 (the version bundled with Node 22) can install from the lockfile

2. **Version bump**
   - Updates version in package.json
   - Generates changelog entry for this version

3. **Git operations**
   - Creates commit: "Release X.Y.Z"
   - Creates tag with annotation: "Release X.Y.Z"
   - Pushes commit and tag to GitHub

4. **GitHub release creation**
   - Uses the GH_TOKEN to authenticate
   - Creates a GitHub release with:
     - Title: "plugin-name X.Y.Z"
     - Body: Auto-generated from commits since last tag
     - Attached to the git tag

5. **Success message**
   - Confirms the release was created

## Troubleshooting

### Enable Debug Mode

See what's happening under the hood:

```bash
DEBUG=release-it:* ./scripts/release.sh patch
```

### Check Token Manually

```bash
# Test GitHub API access with the stored token, without printing it
gh api user --jq .login
```

### Reset GitHub CLI Authentication

If things aren't working:

```bash
# Logout
gh auth logout

# Login again
gh auth login
```

## Summary

The key to making automated GitHub releases work is:

1. **Use a secure shell script** to handle token management
2. **Use `"tokenRef": "GH_TOKEN"`** in .release-it.json
3. **Enable `"release": true`** in the github section
4. **Ensure GitHub CLI is authenticated** before releasing

This approach ensures the token is available to the entire release-it process, allowing it to create GitHub releases automatically without manual intervention.
