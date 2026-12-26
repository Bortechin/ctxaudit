import fs from "node:fs/promises";
import path from "node:path";
import { IGNORED_DIRS } from "./discover.js";

const KNOWN_EXTENSIONS = new Set([
  "ts", "tsx", "js", "jsx", "mjs", "cjs", "mts", "cts",
  "json", "yaml", "yml", "toml", "md", "mdx", "mdc",
  "py", "go", "rs", "rb", "java", "kt", "cs", "cpp", "c", "h",
  "sh", "bash", "zsh", "sql", "graphql", "gql",
  "html", "css", "scss", "sass", "less", "vue", "svelte",
  "env", "example", "lock", "txt", "xml", "svg",
]);

const BUILTIN_PM_COMMANDS = new Set([
  "install", "i", "ci", "add", "remove", "rm", "uninstall", "update", "up",
  "upgrade", "outdated", "audit", "init", "publish", "pack", "link", "unlink",
  "login", "logout", "whoami", "version", "help", "exec", "dlx", "create",
  "cache", "config", "prune", "dedupe", "list", "ls", "why", "info", "view",
  "search", "run", "x",
]);

function linesOutsideCodeFences(content) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let inFence = false;
  for (const line of lines) {
    if (/^\s*```/.test(line) || /^\s*~~~/.test(line)) {
      inFence = !inFence;
      out.push("");
      continue;
    }
    out.push(inFence ? "" : line);
  }
  return out;
}

function extractCandidatePath(token) {
  const trimmed = token.trim();
  if (!trimmed || trimmed.length > 160) return null;
  if (/\s/.test(trimmed)) return null;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("mailto:")) return null;

  if (/[*?<>{}$|"'()\[\]]/.test(trimmed)) return null;
  if (trimmed.startsWith("-") || trimmed.startsWith("@")) return null;
  if (trimmed.startsWith("/")) return null;
  if (!trimmed.includes("/")) return null;

  const cleaned = trimmed.replace(/^\.\//, "").replace(/\/$/, "");
  if (!cleaned || cleaned.startsWith("..")) return null;

  const segments = cleaned.split("/");
  if (segments.some((s) => !s || s === "." || s === "..")) return null;
  if (IGNORED_DIRS.has(segments[0])) return null;

  const last = segments[segments.length - 1];
  const dotIdx = last.lastIndexOf(".");
  if (dotIdx > 0) {
    const ext = last.slice(dotIdx + 1).toLowerCase();
    if (KNOWN_EXTENSIONS.has(ext)) return cleaned;
  }

  if (trimmed.startsWith("./") || trimmed.endsWith("/")) {
    return cleaned;
  }

  return null;
}

function extractScriptInvocations(token) {
  const results = [];
  const trimmed = token.trim();
  if (!trimmed || /[<>{}*$]/.test(trimmed)) return results;

  const parts = trimmed.split(/\s*(?:&&|\|\||;)\s*/);
  for (const part of parts) {
    const mRun = part.match(/^(npm|pnpm|yarn|bun)\s+run\s+([A-Za-z0-9:_-]+)/);
    if (mRun) {
      results.push({ runner: mRun[1], script: mRun[2] });
      continue;
    }

    const mShort = part.match(/^(npm|pnpm|yarn|bun)\s+(test|start)(?:\s|$)/);
    if (mShort) {
      results.push({ runner: mShort[1], script: mShort[2] });
      continue;
    }

    const mDirect = part.match(/^(pnpm|yarn)\s+([A-Za-z0-9:_-]+)(?:\s|$)/);
    if (mDirect && !BUILTIN_PM_COMMANDS.has(mDirect[2])) {
      results.push({ runner: mDirect[1], script: mDirect[2] });
    }
  }
  return results;
}

export async function checkReferences(rootDir, fileRelPath, content, packageScripts, allPaths = []) {
  const findings = [];
  const lines = linesOutsideCodeFences(content);
  const fileDir = path.dirname(path.join(rootDir, fileRelPath));
  const seenMissingPaths = new Set();
  const seenMissingScripts = new Set();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.includes("`")) continue;

    const matches = line.matchAll(/`([^`]+)`/g);
    for (const match of matches) {
      const token = match[1];

      const candidatePath = extractCandidatePath(token);
      if (candidatePath && !seenMissingPaths.has(candidatePath)) {
        const fromRoot = path.join(rootDir, candidatePath);
        const fromFileDir = path.join(fileDir, candidatePath);
        const exists =
          (await pathExists(fromRoot)) ||
          (await pathExists(fromFileDir)) ||
          allPaths.some((p) => p.endsWith(`/${candidatePath}`));
        if (!exists) {
          seenMissingPaths.add(candidatePath);
          findings.push({
            severity: "error",
            rule: "stale-path",
            message: `Referenced path "${candidatePath}" does not exist in the repository.`,
            line: i + 1,
          });
        }
      }

      if (packageScripts) {
        const invocations = extractScriptInvocations(token);
        for (const { runner, script } of invocations) {
          if (!packageScripts.has(script) && !seenMissingScripts.has(script)) {
            seenMissingScripts.add(script);
            findings.push({
              severity: "error",
              rule: "missing-script",
              message: `Referenced command "${runner} ${script}" is not defined in package.json scripts.`,
              line: i + 1,
            });
          }
        }
      }
    }
  }

  return findings;
}

async function pathExists(target) {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}
