import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { auditDirectory, estimateTokens, runCli } from "../src/index.js";

async function createTempRepo(tree) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ctxaudit-test-"));
  for (const [rel, content] of Object.entries(tree)) {
    const full = path.join(dir, rel);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, content, "utf8");
  }
  return dir;
}

test("estimateTokens scales sensibly with text length", () => {
  assert.equal(estimateTokens(""), 0);
  const shortCount = estimateTokens("Use pnpm to run tests.");
  const longCount = estimateTokens("Use pnpm to run tests. ".repeat(40));
  assert.ok(shortCount >= 4 && shortCount <= 12, `unexpected shortCount: ${shortCount}`);
  assert.ok(longCount > shortCount * 20, `expected longCount (${longCount}) >> shortCount (${shortCount})`);
});

test("clean repository passes with zero errors and zero warnings", async () => {
  const dir = await createTempRepo({
    "package.json": JSON.stringify({ scripts: { test: "node --test", build: "tsc" } }),
    "src/index.ts": "export const ok = true;\n",
    "AGENTS.md": "# Guide\n\nUse `pnpm` here. Main code is in `src/index.ts`. Run `pnpm test` and `pnpm run build`.\n",
    ".cursor/rules/style.mdc": "---\ndescription: Style guide\nglobs: src/**/*.ts\nalwaysApply: false\n---\n\nPrefer small pure functions.\n",
  });

  try {
    const res = await auditDirectory(dir);
    assert.equal(res.summary.fileCount, 2);
    assert.equal(res.summary.errors, 0);
    assert.equal(res.summary.warnings, 0);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("detects stale file paths and ignores URLs, globs, and fenced code blocks", async () => {
  const dir = await createTempRepo({
    "src/real.ts": "export {};\n",
    "AGENTS.md": [
      "# Paths",
      "",
      "- Valid: `src/real.ts`",
      "- Missing: `src/deleted/old.ts`",
      "- Ignored glob: `src/**/*.ts`",
      "- Ignored URL: `https://example.com/foo/bar.ts`",
      "- Ignored scoped pkg: `@scope/pkg/index.js`",
      "",
      "```ts",
      "// `src/inside-code-fence.ts` should not trigger",
      "```",
    ].join("\n"),
  });

  try {
    const res = await auditDirectory(dir);
    const stale = res.findings.filter((f) => f.rule === "stale-path");
    assert.equal(stale.length, 1);
    assert.match(stale[0].message, /src\/deleted\/old\.ts/);
    assert.equal(stale[0].line, 4);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("detects missing package.json scripts", async () => {
  const dir = await createTempRepo({
    "package.json": JSON.stringify({ scripts: { test: "vitest" } }),
    "CLAUDE.md": "Run `npm test`, `npm run typecheck`, and `pnpm lint` before committing.\n",
  });

  try {
    const res = await auditDirectory(dir);
    const missing = res.findings.filter((f) => f.rule === "missing-script");
    assert.equal(missing.length, 2);
    const messages = missing.map((m) => m.message).join(" ");
    assert.match(messages, /typecheck/);
    assert.match(messages, /lint/);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("validates .cursor/rules frontmatter", async () => {
  const dir = await createTempRepo({
    ".cursor/rules/broken.mdc": "---\ndescription: Broken\nalwaysApply: yes\n---\nBody\n",
    ".cursor/rules/unclosed.mdc": "---\ndescription: Unclosed\nBody without end\n",
    ".cursor/rules/unreachable.mdc": "---\nalwaysApply: false\n---\nBody\n",
  });

  try {
    const res = await auditDirectory(dir);
    const rules = new Set(res.findings.map((f) => f.rule));
    assert.ok(rules.has("frontmatter-always-apply"));
    assert.ok(rules.has("frontmatter-unclosed"));
    assert.ok(rules.has("cursor-rule-unreachable"));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("detects cross-file package manager and indentation conflicts", async () => {
  const dir = await createTempRepo({
    "AGENTS.md": "Always use pnpm for scripts. Indent with 2 spaces.\n",
    "CLAUDE.md": "Always use npm for scripts. Prefer tabs over spaces.\n",
  });

  try {
    const res = await auditDirectory(dir);
    const rules = new Set(res.findings.map((f) => f.rule));
    assert.ok(rules.has("conflict-package-manager"));
    assert.ok(rules.has("conflict-indentation"));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("enforces --max-tokens and --max-file-tokens budgets", async () => {
  const dir = await createTempRepo({
    "AGENTS.md": "Keep modules small and focused. ".repeat(30),
  });

  try {
    const res = await auditDirectory(dir, { maxTokens: 20, maxFileTokens: 20 });
    const rules = new Set(res.findings.map((f) => f.rule));
    assert.ok(rules.has("total-token-budget"));
    assert.ok(rules.has("file-token-budget"));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("ignores instruction files inside node_modules", async () => {
  const dir = await createTempRepo({
    "AGENTS.md": "# Root\n",
    "node_modules/some-pkg/AGENTS.md": "# Should be ignored\n",
  });

  try {
    const res = await auditDirectory(dir);
    assert.equal(res.summary.fileCount, 1);
    assert.equal(res.files[0].relativePath, "AGENTS.md");
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("CLI supports --json, --markdown, --strict, and returns proper exit codes", async () => {
  const dir = await createTempRepo({
    "AGENTS.md": "Always use pnpm.\n",
    "CLAUDE.md": "Always use npm.\n",
  });

  try {
    const stdoutLines = [];
    const codeNormal = await runCli([dir, "--json"], {
      stdout: (s) => stdoutLines.push(s),
      stderr: () => {},
    });
    assert.equal(codeNormal, 0);
    const parsed = JSON.parse(stdoutLines.join("\n"));
    assert.equal(parsed.summary.warnings, 1);

    const codeStrict = await runCli([dir, "--strict", "--markdown"], {
      stdout: () => {},
      stderr: () => {},
    });
    assert.equal(codeStrict, 1);

    const codeBadArg = await runCli(["--unknown-flag"], {
      stdout: () => {},
      stderr: () => {},
    });
    assert.equal(codeBadArg, 2);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("does not flag build output or folders mentioned by their short name", async () => {
  const dir = await createTempRepo({
    "apps/shop/screens/cart.ts": "export {};\n",
    "AGENTS.md":
      "Screens live in `screens/`, the cart is `screens/cart.ts`. Output goes to `dist/index.js`. Old: `screens/old.ts`.\n",
  });

  try {
    const res = await auditDirectory(dir);
    assert.deepEqual(
      res.findings.map((f) => f.message),
      ['Referenced path "screens/old.ts" does not exist in the repository.']
    );
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("a folder that does not exist is an error, not a clean report", async () => {
  const messages = [];
  const code = await runCli([path.join(os.tmpdir(), "ctxaudit-no-such-folder")], {
    stdout: () => {},
    stderr: (s) => messages.push(s),
  });
  assert.equal(code, 2);
  assert.match(messages.join(), /Not a directory/);
});
