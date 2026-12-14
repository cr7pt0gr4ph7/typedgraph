import { plainText, type Diagnostic, type Severity, type StyledText } from '@typedgraph/core';
import { VERSION } from './cli.mjs';

/** Where a SARIF result points, and its identity across runs, so code scanning keeps one alert while the finding stays. */
export interface SarifOptions<F extends Diagnostic> {
  /** The URI of a finding's file, relative to the directory code scanning reads from. */
  uri(file: string): string;
  fingerprint?(finding: F): string;
}

/** SARIF levels by severity; SARIF calls an info a note. */
const LEVELS: Record<Severity, string> = { error: 'error', warning: 'warning', info: 'note' };

/** SARIF 2.1.0 for GitHub code scanning, shared by `tg validate` and `tg drift`; rules are the codes in use. */
// @tg: implements:: [[openspec:tg-validate#Output formats]]
// @tg: implements:: [[openspec:tg-drift#Drift command]]
export function sarifLog<F extends Diagnostic>(findings: readonly F[], rules: Record<string, StyledText>, options: SarifOptions<F>): string {
  const results = findings.map((f) => ({ code: f.code, severity: f.severity ?? 'warning', message: f.message, uri: f.file === null ? null : options.uri(f.file), line: f.line, fingerprint: options.fingerprint?.(f) }));
  const used = [...new Set(results.map((r) => r.code))].sort();
  const log = {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: 'tg',
            version: VERSION,
            informationUri: 'https://typedgraph.org',
            rules: used.map((id) => ({ id, shortDescription: { text: plainText(rules[id] ?? id) } })),
          },
        },
        results: results.map((r) => ({
          ruleId: r.code,
          level: LEVELS[r.severity],
          message: { text: r.message },
          locations: r.uri === null ? [] : [{ physicalLocation: { artifactLocation: { uri: r.uri }, region: { startLine: r.line ?? 1 } } }],
          ...(r.fingerprint ? { partialFingerprints: { 'tgFinding/v1': r.fingerprint } } : {}),
        })),
      },
    ],
  };
  return `${JSON.stringify(log, null, 2)}\n`;
}
