import { formatContextShare } from "./tokens.js";

function makeColor(enabled) {
  if (!enabled) {
    return {
      bold: (s) => s,
      dim: (s) => s,
      red: (s) => s,
      yellow: (s) => s,
      green: (s) => s,
      cyan: (s) => s,
    };
  }
  return {
    bold: (s) => `\x1b[1m${s}\x1b[0m`,
    dim: (s) => `\x1b[2m${s}\x1b[0m`,
    red: (s) => `\x1b[31m${s}\x1b[0m`,
    yellow: (s) => `\x1b[33m${s}\x1b[0m`,
    green: (s) => `\x1b[32m${s}\x1b[0m`,
    cyan: (s) => `\x1b[36m${s}\x1b[0m`,
  };
}

export function formatReport(result, options = {}) {
  const format = options.format ?? "text";

  if (format === "json") {
    return JSON.stringify(result, null, 2);
  }

  if (format === "markdown") {
    return formatMarkdown(result);
  }

  return formatText(result, Boolean(options.color));
}

function formatText(result, colorEnabled) {
  const c = makeColor(colorEnabled);
  const lines = [];

  lines.push(c.bold("ctxaudit") + " " + c.dim(result.root));
  lines.push("");

  if (result.files.length === 0) {
    lines.push(c.dim("No AI instruction files found (AGENTS.md, CLAUDE.md, .cursor/rules, etc.)."));
    return lines.join("\n");
  }

  lines.push(c.bold("Instruction Files"));
  const maxPathLen = Math.max(...result.files.map((f) => f.relativePath.length), 12);
  for (const file of result.files) {
    const padded = file.relativePath.padEnd(maxPathLen + 2);
    const tokStr = `~${file.tokens.toLocaleString("en-US")} tok`.padStart(11);
    const share = formatContextShare(file.tokens, 128000).padStart(7);
    lines.push(
      `  ${c.cyan(padded)} ${tokStr}  ${c.dim(share + " of 128k")}  ${c.dim(`(${file.lines} lines, ${file.kind})`)}`
    );
  }

  lines.push("");
  lines.push(
    `${c.bold("Total:")} ${result.summary.fileCount} file(s), ${result.summary.totalLines} lines, ~${result.summary.totalTokens.toLocaleString("en-US")} tokens (${formatContextShare(result.summary.totalTokens, 128000)} of 128k window)`
  );

  if (result.findings.length > 0) {
    lines.push("");
    lines.push(c.bold("Findings"));
    for (const f of result.findings) {
      const badge = f.severity === "error" ? c.red("ERROR") : c.yellow("WARN ");
      const loc = f.file ? (f.line ? `${f.file}:${f.line}` : f.file) : "repository";
      lines.push(`  ${badge} ${c.bold(loc)} ${c.dim(`[${f.rule}]`)} ${f.message}`);
    }
  }

  lines.push("");
  if (result.summary.errors === 0 && result.summary.warnings === 0) {
    lines.push(c.green("All checks passed with 0 errors and 0 warnings."));
  } else {
    const errPart =
      result.summary.errors > 0
        ? c.red(`${result.summary.errors} error(s)`)
        : `${result.summary.errors} error(s)`;
    const warnPart =
      result.summary.warnings > 0
        ? c.yellow(`${result.summary.warnings} warning(s)`)
        : `${result.summary.warnings} warning(s)`;
    lines.push(`Summary: ${errPart}, ${warnPart}`);
  }

  return lines.join("\n");
}

function formatMarkdown(result) {
  const lines = [];
  lines.push("## ctxaudit Report");
  lines.push("");

  if (result.files.length === 0) {
    lines.push("No AI instruction files found.");
    return lines.join("\n");
  }

  lines.push("| File | Type | Lines | Est. Tokens | % of 128k |");
  lines.push("| --- | --- | ---: | ---: | ---: |");
  for (const file of result.files) {
    lines.push(
      `| \`${file.relativePath}\` | ${file.kind} | ${file.lines} | ~${file.tokens} | ${formatContextShare(file.tokens, 128000)} |`
    );
  }
  lines.push("");
  lines.push(
    `**Total:** ${result.summary.fileCount} file(s), ~${result.summary.totalTokens} tokens (${formatContextShare(result.summary.totalTokens, 128000)} of 128k window) — **${result.summary.errors} error(s), ${result.summary.warnings} warning(s)**.`
  );

  if (result.findings.length > 0) {
    lines.push("");
    lines.push("### Findings");
    lines.push("");
    for (const f of result.findings) {
      const loc = f.file ? (f.line ? `\`${f.file}:${f.line}\`` : `\`${f.file}\``) : "repository";
      lines.push(`- **${f.severity.toUpperCase()}** (${loc}) [\`${f.rule}\`]: ${f.message}`);
    }
  }

  return lines.join("\n");
}
