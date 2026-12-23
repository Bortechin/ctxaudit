# ctxaudit

A zero-dependency CLI to audit AI coding instruction files (`AGENTS.md`, `CLAUDE.md`, `.cursor/rules/*.mdc`, `.github/copilot-instructions.md`, `GEMINI.md`, `.windsurfrules`) before they quietly rot or bloat your context window.

## Why?

Most repositories now carry several instruction files for different coding assistants. Over time, three things go wrong:

1. **Stale references:** Files get renamed or deleted, npm scripts change, and instruction files keep pointing assistants at paths that no longer exist.
2. **Context bloat:** Nested `AGENTS.md` and rule files accumulate thousands of tokens that get loaded on every session.
3. **Cross-file drift:** `AGENTS.md` says `pnpm` while `CLAUDE.md` says `npm`, or `.cursor/rules/*.mdc` files ship with broken frontmatter.

`ctxaudit` catches all of these locally and in CI with zero runtime dependencies.

## Quick Start

Requires Node.js 20+.

```bash
npx ctxaudit
```

Or run it against a specific directory:

```bash
npx ctxaudit ./my-repo --max-tokens 4000
```

## Example Output

```text
ctxaudit /path/to/repo

Instruction Files
  .cursor/rules/api.mdc       ~49 tok    0.04% of 128k  (8 lines, cursor-rule)
  AGENTS.md                   ~98 tok    0.08% of 128k  (13 lines, agents-md)
  CLAUDE.md                   ~39 tok    0.03% of 128k  (6 lines, claude-md)

Total: 3 file(s), 27 lines, ~186 tokens (0.15% of 128k window)

Findings
  ERROR .cursor/rules/api.mdc:4 [frontmatter-always-apply] Invalid alwaysApply value "maybe" (must be true or false).
  ERROR AGENTS.md:8 [stale-path] Referenced path "src/auth/legacy.ts" does not exist in the repository.
  ERROR AGENTS.md:12 [missing-script] Referenced command "pnpm lint" is not defined in package.json scripts.
  WARN  repository [conflict-package-manager] Conflicting package manager instructions across files: pnpm (AGENTS.md) vs npm (CLAUDE.md).

Summary: 3 error(s), 1 warning(s)
```

## What It Checks

- **Supported files:** `AGENTS.md`, `AGENTS.override.md`, `CLAUDE.md`, `CLAUDE.local.md`, `GEMINI.md`, `.cursorrules`, `.cursor/rules/*.mdc`, `.github/copilot-instructions.md`, `.github/instructions/*.instructions.md`, `.windsurfrules`, and `.clinerules` (root and nested, ignoring `node_modules`, `dist`, `.git`, etc.).
- **Token budget:** Estimates per-file and total token usage with share of a 128k context window, and enforces `--max-tokens` and `--max-file-tokens` limits.
- **Stale file paths:** Verifies inline backticked repo paths (e.g. `src/api/auth.ts`, `./scripts/deploy.sh`) exist on disk while ignoring URLs, globs, template placeholders, and fenced code blocks.
- **Missing package scripts:** Checks backticked `npm`, `pnpm`, `yarn`, and `bun` script invocations against root `package.json`.
- **Frontmatter validation:** Validates YAML frontmatter in `.cursor/rules/*.mdc` and `.github/instructions/*.instructions.md` (unclosed delimiters, invalid `alwaysApply` values, unreachable rules, missing `applyTo`).
- **Cross-file conflicts & duplication:** Flags contradictory package manager or indentation directives and duplicated instruction blocks across files.

## CLI Options

```text
ctxaudit [directory] [options]

Options:
  --max-tokens <n>       Fail if total estimated tokens exceed <n>
  --max-file-tokens <n>  Fail if any single file exceeds <n> tokens
  --strict               Exit with code 1 on warnings as well as errors
  --json                 Output machine-readable JSON
  --markdown             Output a Markdown report (useful for CI/PR comments)
  --no-color             Disable ANSI color output
  -h, --help             Show help
  -v, --version          Show version
```

Exit codes: `0` on pass, `1` on errors (or warnings with `--strict`), `2` on invalid CLI arguments.

## GitHub Actions

```yaml
name: Context Audit

on: [pull_request]

jobs:
  ctxaudit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npx ctxaudit --max-tokens 6000 --strict
```

## Programmatic API

```js
import { auditDirectory, formatReport } from "ctxaudit";

const result = await auditDirectory(".", { maxTokens: 6000 });
console.log(formatReport(result, { format: "markdown" }));
```

## License

MIT
