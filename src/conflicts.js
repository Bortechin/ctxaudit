export function detectConflicts(files) {
  const findings = [];
  if (files.length < 2) return findings;

  const pmByFile = new Map();
  const pmDirectiveRegex =
    /\b(?:use|prefer|run\s+with|always\s+use)\s+`?(npm|pnpm|yarn|bun)`?\b/gi;

  for (const file of files) {
    const found = new Set();
    for (const match of file.content.matchAll(pmDirectiveRegex)) {
      found.add(match[1].toLowerCase());
    }
    if (found.size > 0) {
      pmByFile.set(file.relativePath, found);
    }
  }

  const allManagers = new Map();
  for (const [relPath, managers] of pmByFile.entries()) {
    for (const pm of managers) {
      if (!allManagers.has(pm)) allManagers.set(pm, []);
      allManagers.get(pm).push(relPath);
    }
  }

  if (allManagers.size > 1) {
    const summary = [...allManagers.entries()]
      .map(([pm, list]) => `${pm} (${list.join(", ")})`)
      .join(" vs ");
    findings.push({
      severity: "warning",
      rule: "conflict-package-manager",
      file: null,
      message: `Conflicting package manager instructions across files: ${summary}.`,
    });
  }

  const tabFiles = [];
  const spaceFiles = [];
  for (const file of files) {
    if (/\b(?:use|indent\s+with|prefer)\s+tabs\b/i.test(file.content)) {
      tabFiles.push(file.relativePath);
    }
    if (/\b(?:use|indent\s+with|prefer)\s+(?:\d+\s+)?spaces\b/i.test(file.content)) {
      spaceFiles.push(file.relativePath);
    }
  }

  if (tabFiles.length > 0 && spaceFiles.length > 0) {
    findings.push({
      severity: "warning",
      rule: "conflict-indentation",
      file: null,
      message: `Conflicting indentation instructions: tabs (${tabFiles.join(", ")}) vs spaces (${spaceFiles.join(", ")}).`,
    });
  }

  const paragraphOwners = new Map();
  for (const file of files) {
    const paragraphs = file.content
      .replace(/\r\n/g, "\n")
      .split(/\n{2,}/)
      .map((p) => p.trim().replace(/\s+/g, " "))
      .filter((p) => p.length >= 120 && !p.startsWith("```"));

    const seenInFile = new Set();
    for (const p of paragraphs) {
      if (seenInFile.has(p)) continue;
      seenInFile.add(p);
      if (!paragraphOwners.has(p)) paragraphOwners.set(p, []);
      paragraphOwners.get(p).push(file.relativePath);
    }
  }

  const reportedPairs = new Set();
  for (const [para, owners] of paragraphOwners.entries()) {
    if (owners.length < 2) continue;
    const key = owners.join("|");
    if (reportedPairs.has(key)) continue;
    reportedPairs.add(key);
    const preview = para.length > 72 ? `${para.slice(0, 72)}...` : para;
    findings.push({
      severity: "warning",
      rule: "duplicate-instructions",
      file: null,
      message: `Duplicated instruction block across ${owners.join(" and ")}: "${preview}"`,
    });
  }

  return findings;
}
