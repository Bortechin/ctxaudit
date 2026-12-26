import fs from "node:fs/promises";
import path from "node:path";
import { discoverFiles } from "./discover.js";
import { estimateTokens } from "./tokens.js";
import { parseAndValidateFrontmatter } from "./frontmatter.js";
import { checkReferences } from "./references.js";
import { detectConflicts } from "./conflicts.js";

async function loadPackageScripts(rootDir) {
  try {
    const raw = await fs.readFile(path.join(rootDir, "package.json"), "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.scripts === "object" && parsed.scripts !== null) {
      return new Set(Object.keys(parsed.scripts));
    }
    return new Set();
  } catch {
    return null;
  }
}

export async function auditDirectory(rootDir, options = {}) {
  const resolvedRoot = path.resolve(rootDir);
  const stats = await fs.stat(resolvedRoot).catch(() => null);
  if (!stats?.isDirectory()) {
    throw new Error(`Not a directory: ${resolvedRoot}`);
  }

  const maxTokens = options.maxTokens ?? null;
  const maxFileTokens = options.maxFileTokens ?? null;

  const [{ files: discovered, allPaths }, packageScripts] = await Promise.all([
    discoverFiles(resolvedRoot),
    loadPackageScripts(resolvedRoot),
  ]);

  const files = [];
  const findings = [];
  let totalTokens = 0;
  let totalLines = 0;

  for (const item of discovered) {
    const content = await fs.readFile(item.path, "utf8");
    const lines = content.length === 0 ? 0 : content.replace(/\r\n/g, "\n").split("\n").length;
    const tokens = estimateTokens(content);
    totalTokens += tokens;
    totalLines += lines;

    const fileFindings = [];

    if (content.trim().length === 0) {
      fileFindings.push({
        severity: "warning",
        rule: "empty-file",
        message: "Instruction file is empty.",
        line: 1,
      });
    }

    if (maxFileTokens !== null && tokens > maxFileTokens) {
      fileFindings.push({
        severity: "error",
        rule: "file-token-budget",
        message: `File uses ~${tokens} tokens, exceeding --max-file-tokens limit of ${maxFileTokens}.`,
      });
    }

    const fm = parseAndValidateFrontmatter(content, item.kind);
    fileFindings.push(...fm.findings);

    const refFindings = await checkReferences(
      resolvedRoot,
      item.relativePath,
      content,
      packageScripts,
      allPaths
    );
    fileFindings.push(...refFindings);

    for (const f of fileFindings) {
      findings.push({ ...f, file: item.relativePath });
    }

    files.push({
      relativePath: item.relativePath,
      kind: item.kind,
      lines,
      bytes: Buffer.byteLength(content, "utf8"),
      tokens,
      content,
    });
  }

  if (maxTokens !== null && totalTokens > maxTokens) {
    findings.push({
      severity: "error",
      rule: "total-token-budget",
      file: null,
      message: `Total instruction footprint is ~${totalTokens} tokens, exceeding --max-tokens limit of ${maxTokens}.`,
    });
  }

  const conflictFindings = detectConflicts(files);
  findings.push(...conflictFindings);

  const errorCount = findings.filter((f) => f.severity === "error").length;
  const warningCount = findings.filter((f) => f.severity === "warning").length;

  return {
    root: resolvedRoot,
    files: files.map(({ content: _content, ...meta }) => meta),
    findings,
    summary: {
      fileCount: files.length,
      totalLines,
      totalTokens,
      errors: errorCount,
      warnings: warningCount,
    },
  };
}
