# Contributing to Liora

Thank you for considering contributing to Liora. This document provides guidelines and instructions for contributing to the project.

---

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [Getting Started](#getting-started)
- [Development Setup](#development-setup)
- [How to Contribute](#how-to-contribute)
- [Coding Standards](#coding-standards)
- [Commit Guidelines](#commit-guidelines)
- [Pull Request Process](#pull-request-process)
- [Testing](#testing)
- [Documentation](#documentation)

---

## Code of Conduct

This project adheres to the [GitHub Community Code of Conduct](https://docs.github.com/en/site-policy/github-terms/github-community-code-of-conduct). By participating, you are expected to uphold this code.

### Expected Behavior

- Be respectful and inclusive
- Welcome newcomers and help them learn
- Focus on constructive feedback
- Acknowledge different viewpoints
- Prioritize community well-being

### Unacceptable Behavior

- Harassment or discriminatory language
- Personal attacks or trolling
- Publishing private information
- Spamming or off-topic content
- Any conduct that could reasonably be considered inappropriate

### Reporting

Report violations to: liora.bot.official@gmail.com

All reports will be reviewed promptly and confidentially.

---

## Getting Started

### Prerequisites

- Git
- Node.js `>=22.24.0`
- Yarn
- FFmpeg for media and conversion testing
- Text editor or IDE
- Basic understanding of JavaScript ES modules
- Familiarity with WhatsApp bot concepts

### Fork and Clone

1. **Fork the repository** on GitHub

2. **Clone your fork**:

    ```bash
    git clone https://github.com/YOUR-USERNAME/liora.git
    cd liora
    ```

3. **Add upstream remote**:

    ```bash
    git remote add upstream https://github.com/naruyaizumi/liora.git
    ```

4. **Verify remotes**:
    ```bash
    git remote -v
    ```

---

## Development Setup

### Install Dependencies

```bash
yarn install
```

### Configuration

```bash
# Copy example environment file
cp .env.example .env

# Edit configuration
nano .env
```

Required environment variables:

- `PAIRING_NUMBER`: WhatsApp number for pairing
- `PAIRING_CODE`: Code for authentication
- `OWNERS`: Array of owner numbers

### Running Development Server

```bash
yarn start
```

There is no separate development server or hot-reload script. The `start`
script runs `src/main.js` with source maps and the heap snapshot signal enabled.

### Project Structure

```
liora/
├── src/
│   ├── main.js          # Application entry point
│   ├── handler.js       # Message and command routing
│   ├── plugins/          # Bot plugins/commands
│   ├── lib/              # Shared utilities
│   └── database/         # SQLite session and store data
└── .env                  # Configuration (git-ignored)
```

---

## How to Contribute

### Reporting Bugs

Before creating a bug report:

1. Check existing issues to avoid duplicates
2. Verify the issue exists in the latest version
3. Collect relevant information

**Bug Report Template**:

```markdown
**Description**
Clear description of the bug

**Steps to Reproduce**

1. Step one
2. Step two
3. Expected vs actual behavior

**Environment**

- OS: [e.g., Ubuntu 24.04]
- Node.js version: [e.g., 26.15.1]
- Liora version: [e.g., 10.0.0]

**Additional Context**
Logs, screenshots, or other relevant information
```

### Suggesting Features

Feature suggestions are welcome! Please provide:

- Clear description of the feature
- Use cases and benefits
- Potential implementation approach
- Any relevant examples from other projects

**Feature Request Template**:

```markdown
**Feature Description**
What feature would you like to see?

**Problem Statement**
What problem does this solve?

**Proposed Solution**
How should this feature work?

**Alternatives Considered**
Other approaches you've thought about
```

### First Contribution

Look for issues labeled:

- `good first issue` - Beginner-friendly tasks
- `help wanted` - Tasks needing assistance
- `documentation` - Documentation improvements

---

## Coding Standards

### JavaScript

**Style Guidelines**:

- Use ESM (ES Modules) syntax
- Prefer `const` over `let`, avoid `var`
- Use meaningful variable names
- Keep functions small and focused
- Keep existing file headers and add JSDoc for complex functions
- Use async/await over promises
- Use four-space indentation, double quotes, and semicolons

**Example**:

```javascript
/**
 * Downloads media from a WhatsApp message
 * @param {Object} message - WhatsApp message object
 * @returns {Promise<Buffer>} Downloaded media buffer
 */
async function downloadMedia(message) {
    if (!message.message) {
        throw new Error("Invalid message object");
    }

    // Implementation
    const buffer = await downloadMediaMessage(message);
    return buffer;
}
```

### Code Formatting

Follow the existing four-space, double-quote style. Do not introduce a separate
formatter configuration unless the repository adopts a formatter for the whole
project.

### Linting

The CI workflow uses ESLint. Install the lint dependencies locally, then run
the repository configuration:

```bash
yarn add -D @eslint/js globals eslint
yarn eslint . --config ./.github/eslint.config.js
```

---

## Commit Guidelines

We follow [Conventional Commits](https://www.conventionalcommits.org/) specification.

### Commit Message Format

```
<type>(<scope>): <subject>

<body>

<footer>
```

### Types

| Type       | Description      | Example                              |
| ---------- | ---------------- | ------------------------------------ |
| `feat`     | New feature      | `feat(api): add TikTok downloader`   |
| `fix`      | Bug fix          | `fix(auth): resolve session timeout` |
| `docs`     | Documentation    | `docs(readme): update installation`  |
| `style`    | Code style       | `style: align plugin formatting`     |
| `refactor` | Code refactoring | `refactor(db): simplify query logic` |
| `perf`     | Performance      | `perf(cache): optimize lookup`       |
| `test`     | Tests            | `test(api): add unit tests`          |
| `build`    | Build system     | `build: update dependencies`         |
| `ci`       | CI/CD            | `ci: add GitHub Actions workflow`    |
| `chore`    | Maintenance      | `chore: update .gitignore`           |

### Scope

Common scopes:

- `api` - API integrations
- `auth` - Authentication
- `db` - Database
- `cli` - Command-line interface
- `plugin` - Plugin system
- `deps` - Dependencies
- `config` - Configuration

### Examples

```bash
# Feature
feat(plugin): add image generation command

Add new plugin for AI image generation using DALL-E API.
Includes error handling and rate limiting.

Closes #123

# Bug fix
fix(db): prevent duplicate message processing

Check message ID before processing to avoid duplicates.
Add unique constraint to messages table.

Fixes #456

# Breaking change
feat(auth)!: change authentication flow

BREAKING CHANGE: Sessions now expire after 7 days instead of 30.
Users will need to re-authenticate after updating.

Closes #789
```

---

## Pull Request Process

### Before Submitting

1. **Update your fork**:

    ```bash
    git fetch upstream
    git checkout main
    git merge upstream/main
    ```

2. **Create feature branch**:

    ```bash
    git checkout -b feature/your-feature-name
    ```

3. **Make changes and commit**:

    ```bash
    git add .
    git commit -m "feat(scope): description"
    ```

4. **Run the available validation**:

    ```bash
    find src -name '*.js' -print0 | xargs -0 -n1 node --check
    yarn eslint . --config ./.github/eslint.config.js
    ```

5. **Push to your fork**:
    ```bash
    git push origin feature/your-feature-name
    ```

### Submitting PR

1. **Create Pull Request** on GitHub
2. **Fill in the PR template** completely
3. **Link related issues** using keywords (Closes #123)
4. **Request review** from maintainers
5. **Respond to feedback** promptly

### PR Checklist

- [ ] Code follows project style guidelines
- [ ] Self-review completed
- [ ] Comments added for complex logic
- [ ] Documentation updated
- [ ] Tests added/updated
- [ ] All tests passing
- [ ] No new warnings or errors
- [ ] Commit messages follow conventions
- [ ] PR description is clear and complete

### Review Process

1. **Automated checks** run on PR submission
2. **Maintainer review** within 3-5 business days
3. **Address feedback** through new commits
4. **Final approval** by maintainer
5. **Merge** using squash and merge strategy

---

## Testing

### Running Tests

The repository does not currently contain an automated test suite or linter
dependency. Do not claim that `yarn test` or `node --test` is available.

Use the required validation below:

```bash
find src -name '*.js' -print0 | xargs -0 -n1 node --check
```

`node --check` validates syntax only. Import or execute the changed code as
appropriate. Use a throwaway database and stubbed WhatsApp socket; do not test
against live `src/database/` files. Live testing on a real account requires
human approval and should use a spare account.

---

## Documentation

### Code Documentation

- Add JSDoc comments to all exported functions
- Document complex algorithms or business logic
- Include usage examples for public APIs

### Project Documentation

When updating features, also update:

- README.md
- API documentation (if applicable)
- Configuration examples
- Migration guides (for breaking changes)

### Documentation Style

- Use clear, concise language
- Include code examples
- Provide context and rationale
- Keep it up-to-date

---

## Recognition

Contributors are recognized through:

- Listed in CONTRIBUTORS.md
- Mentioned in release notes
- GitHub contributor badge
- Special thanks in major releases

---

## Questions?

- **GitHub Issues**: Report bugs with `question` label
- **Email**: liora.bot.official@gmail.com

---

## License

By contributing to Liora, you agree that your contributions will be licensed under the Apache License 2.0.

You retain copyright to your contributions but grant Liora and users the rights specified in the Apache License 2.0.

---

**Thank you for contributing to Liora!**

Made with dedication by the Liora community.
