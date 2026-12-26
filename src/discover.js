import fs from "node:fs/promises";
import path from "node:path";

export const IGNORED_DIRS = new Set([
  ".git",
  "node_modules",
  "dist",
  "build",
  "out",
  "coverage",
  ".next",
  ".nuxt",
  ".svelte-kit",
  ".turbo",
  ".cache",
  "target",
  "vendor",
  "__pycache__",
  ".venv",
  "venv",
]);

const EXACT_FILENAMES = new Set([
  "AGENTS.md",
  "AGENTS.override.md",
  "CLAUDE.md",
  "CLAUDE.local.md",
  "GEMINI.md",
  ".cursorrules",
  ".windsurfrules",
  ".clinerules",
]);

export function classifyInstructionFile(relPosix) {
  const base = path.posix.basename(relPosix);
  if (EXACT_FILENAMES.has(base)) {
    if (base.startsWith("AGENTS")) return "agents-md";
    if (base.startsWith("CLAUDE")) return "claude-md";
    if (base === "GEMINI.md") return "gemini-md";
    if (base === ".cursorrules") return "cursor-legacy";
    if (base === ".windsurfrules") return "windsurf";
    if (base === ".clinerules") return "cline";
  }

  if (relPosix === ".github/copilot-instructions.md") {
    return "copilot";
  }
  if (
    relPosix.startsWith(".github/instructions/") &&
    relPosix.endsWith(".instructions.md")
  ) {
    return "copilot-scoped";
  }
  if (
    (relPosix.startsWith(".cursor/rules/") || relPosix.includes("/.cursor/rules/")) &&
    (relPosix.endsWith(".mdc") || relPosix.endsWith(".md"))
  ) {
    return "cursor-rule";
  }
  return null;
}

export async function discoverFiles(rootDir) {
  const resolvedRoot = path.resolve(rootDir);
  const found = [];
  const allPaths = [];

  async function walk(currentDir, relPrefix) {
    let entries;
    try {
      entries = await fs.readdir(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const relPosix = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      const fullPath = path.join(currentDir, entry.name);
      allPaths.push(`/${relPosix}`);

      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name)) continue;
        await walk(fullPath, relPosix);
      } else if (entry.isFile()) {
        const kind = classifyInstructionFile(relPosix);
        if (kind) {
          found.push({ path: fullPath, relativePath: relPosix, kind });
        }
      }
    }
  }

  await walk(resolvedRoot, "");
  return { files: found, allPaths };
}
