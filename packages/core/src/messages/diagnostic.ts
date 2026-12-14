import type { StyledPart } from './styling.js';

/** How bad a diagnostic is: an `error` fails the command that reports it, a `warning` only with `--strict`, an `info` never. */
export type Severity = 'error' | 'warning' | 'info';

/**
 * A problem found in a note, a source file, a schema or the settings: the one shape every parser, check and command
 * reports, and that `--json` output and SARIF serialize. A command adds the fields of its own (the link `target` of
 * `tg check`, the `source` and `target` of `tg drift`) beside these.
 */
export interface Diagnostic<Code extends string = string> {
  /** Stable code such as `edge-syntax`, `link` or `stale-doc`; `tg help diagnostics` lists them per command. */
  code: Code;
  /** Absent where the command that reports the diagnostic decides it, as `tg validate` does through `severityOf`. */
  severity?: Severity;
  /** Root-relative path of the file (a folder for an index finding), or null for one about the settings. */
  file: string | null;
  /** 1-based line, or null for a diagnostic about the whole file. */
  line: number | null;
  /** 1-based column, when the diagnostic points into the line. */
  column?: number;
  message: string;
  /** `message` as styled pieces, for colored output; absent for plain messages. Never serialized by the CLI. */
  messageParts?: StyledPart[];
}

/** A diagnostic whose reporter has decided its severity. */
export type Finding<Code extends string = string> = Diagnostic<Code> & { severity: Severity };

/** Orders diagnostics by file, line, code and message, the order every command reports them in. */
export function compareDiagnostics(a: Diagnostic, b: Diagnostic): number {
  return (a.file ?? '').localeCompare(b.file ?? '') || (a.line ?? 0) - (b.line ?? 0) || a.code.localeCompare(b.code) || a.message.localeCompare(b.message);
}
