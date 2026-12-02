import { realpathSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { getDb, getPool } from '@/db';
import {
  importLegacyFiles,
  LegacyImportError,
  type LegacyImporterDb,
  type LegacyImportResult,
} from '@/lib/legacy/importer';

export interface LegacyImportCliArgs {
  inputs: string[];
  manifestPath?: string;
  baseDir?: string;
  dryRun: boolean;
  json: boolean;
  help: boolean;
}

const USAGE_TEXT = [
  'Usage: npm run legacy:import -- [options]',
  '',
  'Options:',
  '  --input <file|dir>   Path to a legacy HTML result file or directory (repeatable)',
  '  --manifest <json>    Path to a JSON manifest describing legacy result batches',
  '  --dry-run            Parse, validate, and preview counts without writing to PostgreSQL',
  '  --base-dir <dir>     Allowed root directory boundary for input files (default: cwd)',
  '  --json               Print structured JSON summary output',
  '  -h, --help           Show this help message',
].join('\n');

export function parseLegacyImportCliArgs(
  argv: readonly string[],
): LegacyImportCliArgs {
  const args: LegacyImportCliArgs = {
    inputs: [],
    dryRun: false,
    json: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];

    if (token === '-h' || token === '--help') {
      args.help = true;
      continue;
    }
    if (token === '--dry-run') {
      args.dryRun = true;
      continue;
    }
    if (token === '--json') {
      args.json = true;
      continue;
    }

    if (token === '--input') {
      const value = argv[i + 1];
      if (!value || value.startsWith('-')) {
        throw new LegacyImportError(
          'INVALID_ARGS',
          'Flag --input requires a file or directory path.',
        );
      }
      args.inputs.push(value);
      i += 1;
      continue;
    }
    if (token.startsWith('--input=')) {
      const value = token.slice('--input='.length);
      if (!value) {
        throw new LegacyImportError(
          'INVALID_ARGS',
          'Flag --input requires a non-empty path.',
        );
      }
      args.inputs.push(value);
      continue;
    }

    if (token === '--manifest') {
      if (args.manifestPath !== undefined) {
        throw new LegacyImportError(
          'INVALID_ARGS',
          'Flag --manifest may only be specified once.',
        );
      }
      const value = argv[i + 1];
      if (!value || value.startsWith('-')) {
        throw new LegacyImportError(
          'INVALID_ARGS',
          'Flag --manifest requires a JSON file path.',
        );
      }
      args.manifestPath = value;
      i += 1;
      continue;
    }
    if (token.startsWith('--manifest=')) {
      if (args.manifestPath !== undefined) {
        throw new LegacyImportError(
          'INVALID_ARGS',
          'Flag --manifest may only be specified once.',
        );
      }
      const value = token.slice('--manifest='.length);
      if (!value) {
        throw new LegacyImportError(
          'INVALID_ARGS',
          'Flag --manifest requires a non-empty JSON file path.',
        );
      }
      args.manifestPath = value;
      continue;
    }

    if (token === '--base-dir') {
      if (args.baseDir !== undefined) {
        throw new LegacyImportError(
          'INVALID_ARGS',
          'Flag --base-dir may only be specified once.',
        );
      }
      const value = argv[i + 1];
      if (!value || value.startsWith('-')) {
        throw new LegacyImportError(
          'INVALID_ARGS',
          'Flag --base-dir requires a directory path.',
        );
      }
      args.baseDir = value;
      i += 1;
      continue;
    }
    if (token.startsWith('--base-dir=')) {
      if (args.baseDir !== undefined) {
        throw new LegacyImportError(
          'INVALID_ARGS',
          'Flag --base-dir may only be specified once.',
        );
      }
      const value = token.slice('--base-dir='.length);
      if (!value) {
        throw new LegacyImportError(
          'INVALID_ARGS',
          'Flag --base-dir requires a non-empty directory path.',
        );
      }
      args.baseDir = value;
      continue;
    }

    throw new LegacyImportError('INVALID_ARGS', `Unknown CLI argument: "${token}".`);
  }

  return args;
}

export function formatImportReport(result: LegacyImportResult): string {
  const mode = result.dryRun ? 'DRY-RUN' : 'APPLIED';
  const lines = [
    `[legacy:import] Mode: ${mode} | Batches: ${result.batchesProcessed} | Students: ${result.totalStudents}`,
    `  classes:     inserted=${result.totals.classes.inserted} updated=${result.totals.classes.updated} skipped=${result.totals.classes.skipped}`,
    `  assignments: inserted=${result.totals.assignments.inserted} updated=${result.totals.assignments.updated} skipped=${result.totals.assignments.skipped}`,
    `  users:       inserted=${result.totals.users.inserted} updated=${result.totals.users.updated} skipped=${result.totals.users.skipped}`,
    `  enrollments: inserted=${result.totals.enrollments.inserted} updated=${result.totals.enrollments.updated} skipped=${result.totals.enrollments.skipped}`,
    `  submissions: inserted=${result.totals.submissions.inserted} updated=${result.totals.submissions.updated} skipped=${result.totals.submissions.skipped}`,
    `  grades:      inserted=${result.totals.grades.inserted} updated=${result.totals.grades.updated} skipped=${result.totals.grades.skipped}`,
  ];

  for (const batch of result.batches) {
    lines.push(
      `  - ${batch.legacyRef} (${batch.classCode}, ${batch.courseSlug}, ${batch.rubricCode}): ${batch.studentCount} students`,
    );
  }

  return lines.join('\n');
}

export async function runLegacyImportCli(
  argv: readonly string[],
  io: {
    db?: LegacyImporterDb | null;
    stdout?: (line: string) => void;
    stderr?: (line: string) => void;
    cwd?: string;
    now?: Date;
  } = {},
): Promise<number> {
  const stdout = io.stdout ?? ((line: string) => console.log(line));
  const stderr = io.stderr ?? ((line: string) => console.error(line));

  let parsedArgs: LegacyImportCliArgs;
  try {
    parsedArgs = parseLegacyImportCliArgs(argv);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    stderr(`[legacy:import] ${message}`);
    stderr(USAGE_TEXT);
    return 1;
  }

  if (parsedArgs.help) {
    stdout(USAGE_TEXT);
    return 0;
  }

  if (parsedArgs.inputs.length === 0 && !parsedArgs.manifestPath) {
    stderr('[legacy:import] Provide at least one --input <file|dir> or --manifest <json>.');
    stderr(USAGE_TEXT);
    return 1;
  }

  const cwd = io.cwd ?? process.cwd();
  const allowedBaseDir = parsedArgs.baseDir
    ? path.resolve(cwd, parsedArgs.baseDir)
    : cwd;

  let initializedPool = false;
  let db: LegacyImporterDb | null;
  if (io.db !== undefined) {
    db = io.db;
  } else if (parsedArgs.dryRun) {
    db = null;
  } else {
    db = getDb();
    initializedPool = db !== null;
  }

  try {
    const result = await importLegacyFiles({
      inputs: parsedArgs.inputs,
      manifestPath: parsedArgs.manifestPath,
      allowedBaseDir,
      resolveFromDir: cwd,
      dryRun: parsedArgs.dryRun,
      db,
      now: io.now,
    });

    if (parsedArgs.json) {
      stdout(JSON.stringify(result, null, 2));
    } else {
      stdout(formatImportReport(result));
    }
    return 0;
  } catch (error) {
    if (error instanceof LegacyImportError) {
      stderr(`[legacy:import] Error (${error.code}): ${error.message}`);
      for (const issue of error.issues) {
        stderr(`  - [${issue.code}] ${issue.path}: ${issue.message}`);
      }
      return 1;
    }
    stderr(
      `[legacy:import] Unexpected error: ${error instanceof Error ? error.message : String(error)}`,
    );
    return 1;
  } finally {
    if (initializedPool) {
      await getPool()?.end().catch(() => {});
    }
  }
}

function isExecutedAsCli(): boolean {
  if (typeof process === 'undefined' || !Array.isArray(process.argv)) {
    return false;
  }
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  try {
    return import.meta.url === pathToFileURL(realpathSync(entry)).href;
  } catch {
    return import.meta.url === pathToFileURL(entry).href;
  }
}

async function main() {
  try {
    process.loadEnvFile?.();
  } catch {}

  const exitCode = await runLegacyImportCli(process.argv.slice(2));
  process.exitCode = exitCode;
}

if (isExecutedAsCli()) {
  void main();
}
