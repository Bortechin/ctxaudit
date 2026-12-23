export function parseAndValidateFrontmatter(content, kind) {
  const findings = [];
  const normalized = content.replace(/\r\n/g, "\n");
  const expectsFrontmatter = kind === "cursor-rule" || kind === "copilot-scoped";

  if (!normalized.startsWith("---\n") && normalized !== "---") {
    if (expectsFrontmatter) {
      findings.push({
        severity: "warning",
        rule: "frontmatter-missing",
        message: "Scoped rule file is missing YAML frontmatter (--- ... ---).",
        line: 1,
      });
    }
    return { data: null, body: normalized, findings };
  }

  const lines = normalized.split("\n");
  let closingIndex = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === "---") {
      closingIndex = i;
      break;
    }
  }

  if (closingIndex === -1) {
    findings.push({
      severity: "error",
      rule: "frontmatter-unclosed",
      message: "Frontmatter starts with '---' on line 1 but has no closing '---'.",
      line: 1,
    });
    return { data: null, body: normalized, findings };
  }

  const data = {};
  for (let i = 1; i < closingIndex; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("- ")) continue;

    const colonIdx = trimmed.indexOf(":");
    if (colonIdx === -1) {
      findings.push({
        severity: "error",
        rule: "frontmatter-syntax",
        message: `Invalid frontmatter line: "${trimmed}" (expected key: value).`,
        line: i + 1,
      });
      continue;
    }

    const key = trimmed.slice(0, colonIdx).trim();
    const value = trimmed.slice(colonIdx + 1).trim();
    data[key] = value;

    if (key === "alwaysApply" && value !== "true" && value !== "false") {
      findings.push({
        severity: "error",
        rule: "frontmatter-always-apply",
        message: `Invalid alwaysApply value "${value}" (must be true or false).`,
        line: i + 1,
      });
    }
  }

  if (kind === "cursor-rule") {
    const hasDesc = Boolean(data.description && data.description.replace(/^["']|["']$/g, "").trim());
    const hasGlobs = Boolean(data.globs && data.globs.replace(/^["']|["']$/g, "").trim());
    const isAlways = data.alwaysApply === "true";

    if (!hasDesc && !hasGlobs && !isAlways) {
      findings.push({
        severity: "warning",
        rule: "cursor-rule-unreachable",
        message:
          "Cursor rule has no description, no globs, and alwaysApply is not true; it may never be applied.",
        line: 1,
      });
    }
  }

  if (kind === "copilot-scoped") {
    const hasApplyTo = Boolean(data.applyTo && data.applyTo.replace(/^["']|["']$/g, "").trim());
    if (!hasApplyTo) {
      findings.push({
        severity: "warning",
        rule: "copilot-missing-apply-to",
        message: "Copilot scoped instructions file is missing an 'applyTo' glob pattern.",
        line: 1,
      });
    }
  }

  const body = lines.slice(closingIndex + 1).join("\n");
  return { data, body, findings };
}
