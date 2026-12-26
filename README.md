# ctxaudit

**English** · [Türkçe](README.tr.md)

[![CI](https://github.com/Bortechin/ctxaudit/actions/workflows/ci.yml/badge.svg)](https://github.com/Bortechin/ctxaudit/actions/workflows/ci.yml)

Your `CLAUDE.md`, `AGENTS.md` and Cursor rules get old without telling you. ctxaudit finds the files that no longer exist, the commands that no longer work and the rules that contradict each other.

<p align="center">
  <img src="docs/report.svg" width="860" alt="ctxaudit report for a sample project: one missing file, one missing script, one broken setting and two files that disagree about the package manager.">
</p>

## Try it

You need [Node.js](https://nodejs.org) 20 or newer and Git. Open a terminal in your project:

```bash
npx -y github:Bortechin/ctxaudit
```

It only reads files. Nothing is changed and nothing leaves your computer.

> npm 12 blocks packages that come straight from GitHub. If you see `EALLOWGIT`, write `npx -y --allow-git=all github:Bortechin/ctxaudit`.

## What it checks

| Check | Example |
| :--- | :--- |
| Missing files | `src/auth/legacy.ts` is mentioned but was deleted |
| Missing commands | `pnpm lint` is mentioned but `package.json` has no `lint` |
| Contradictions | One file says pnpm, another says npm. One says tabs, another says spaces |
| Repeated text | The same paragraph is loaded from two files |
| Broken rule headers | A Cursor or Copilot rule that will never be applied |
| Size | An estimate of how many tokens these files use in every session |

Files it knows: `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.cursorrules`, `.cursor/rules`, `.github/copilot-instructions.md`, `.github/instructions`, `.windsurfrules`, `.clinerules`, also inside subfolders.

## Options

| Option | What it does |
| :--- | :--- |
| `ctxaudit <folder>` | Checks another folder |
| `--max-tokens 6000` | Fails when all files together are larger than this |
| `--max-file-tokens 3000` | Fails when one file is larger than this |
| `--strict` | Fails on warnings too |
| `--markdown`, `--json` | Report for a pull request or another tool |

Exit codes: `0` fine, `1` problems found, `2` wrong option or folder. Token counts are estimates, each model counts a little differently.

## GitHub Actions

```yaml
name: ctxaudit

on: [pull_request]

jobs:
  ctxaudit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
      - run: npx -y github:Bortechin/ctxaudit --max-tokens 6000
```

[Report a problem](https://github.com/Bortechin/ctxaudit/issues) · [MIT license](LICENSE)
