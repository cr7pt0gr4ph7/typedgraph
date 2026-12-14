import { z } from 'zod';

/**
 * The `--json` and MCP shape of one finding, the core `Diagnostic` without its styled message parts: every command
 * that reports findings publishes its own on top of this one, narrowing `code` and `severity` and adding its fields.
 */
export const diagnosticShape = {
  code: z.string(),
  severity: z.enum(['error', 'warning', 'info']),
  /** Root-relative path, or null for a finding about the settings or with no file. */
  file: z.string().nullable(),
  /** 1-based line, or null for a finding about a whole file. */
  line: z.number().nullable(),
  /** 1-based column, when the finding points into the line. */
  column: z.number().optional(),
  message: z.string(),
};
