import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { auditDirectory } from "./audit.js";
import { formatReport } from "./format.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const HELP_TEXT = `ctxaudit - Audit AI coding instruction files for token bloat, stale paths, and conflicts

Usage:
  ctxaudit [directory] [options]

Options:
  --max-tokens <n>       Fail if total estimated tokens exceed <n>
  --max-file-tokens <n>  Fail if any single file exceeds <n> tokens
  --strict               Exit with code 1 on warnings as well as errors
  --json                 Output machine-readable JSON
  --markdown             Output a Markdown report (useful for CI/PR comments)
  --no-color             Disable ANSI color output
  -h, --help             Show this help message
  -v, --version          Show version number
`;

function parsePositiveInt(flag, value) {
  if (value === undefined || !/^\d+$/.test(value)) {
    throw new Error(`Flag ${flag} requires a positive integer.`);
  }
  return Number.parseInt(value, 10);
}

export function parseArgs(argv) {
  const opts = {
    dir: ".",
    maxTokens: null,
    maxFileTokens: null,
    strict: false,
    format: "text",
    color: !process.env.NO_COLOR && Boolean(process.stdout.isTTY),
    help: false,
    version: false,
  };

  let positionalSet = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else if (arg === "-v" || arg === "--version") {
      opts.version = true;
    } else if (arg === "--strict") {
      opts.strict = true;
    } else if (arg === "--json") {
      opts.format = "json";
    } else if (arg === "--markdown") {
      opts.format = "markdown";
    } else if (arg === "--no-color") {
      opts.color = false;
    } else if (arg === "--max-tokens") {
      opts.maxTokens = parsePositiveInt("--max-tokens", argv[++i]);
    } else if (arg === "--max-file-tokens") {
      opts.maxFileTokens = parsePositiveInt("--max-file-tokens", argv[++i]);
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (!positionalSet) {
      opts.dir = arg;
      positionalSet = true;
    } else {
      throw new Error(`Unexpected argument: ${arg}`);
    }
  }

  return opts;
}

export async function runCli(argv, io = {}) {
  const out = io.stdout ?? ((s) => process.stdout.write(s + "\n"));
  const err = io.stderr ?? ((s) => process.stderr.write(s + "\n"));

  let opts;
  try {
    opts = parseArgs(argv);
  } catch (e) {
    err(`Error: ${e.message}\nRun "ctxaudit --help" for usage.`);
    return 2;
  }

  if (opts.help) {
    out(HELP_TEXT.trimEnd());
    return 0;
  }

  if (opts.version) {
    const pkgRaw = await fs.readFile(path.join(__dirname, "..", "package.json"), "utf8");
    const pkg = JSON.parse(pkgRaw);
    out(pkg.version);
    return 0;
  }

  let result;
  try {
    result = await auditDirectory(opts.dir, {
      maxTokens: opts.maxTokens,
      maxFileTokens: opts.maxFileTokens,
    });
  } catch (e) {
    err(`Error: ${e.message}`);
    return 2;
  }

  out(formatReport(result, { format: opts.format, color: opts.color }));

  if (result.summary.errors > 0) return 1;
  if (opts.strict && result.summary.warnings > 0) return 1;
  return 0;
}
