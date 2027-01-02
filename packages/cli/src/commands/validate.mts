import { existsSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { isSchemaPath, validateVault, type VaultFinding, type NoteInput } from '@typedgraph/core';
import { parseYaml, readNote } from '@typedgraph/node-vault';
import { command, EXIT_ERROR, EXIT_FINDINGS, EXIT_OK, flags, formatFlag, register, type Ctx, type ParsedFlags, outputFormat, toJson, VALIDATION_GROUP, jsonFlag } from '../cli.mjs';
import { formatLocation, type Formatter, type StyleOptions, formatMessage } from '../colors.mjs';
import { sarifLog } from '../sarif.mjs';
import { CONFIG_FILE, configFindingMessage, FRONTMATTER_EDGES_FLAG, readConfig, resolveFrontmatterEdges, resolveSchemaFolder, SCHEMA_FOLDER_FLAG, VAULT_FLAG } from '../config.mjs';
import { VALIDATE_DIAGNOSTICS } from '../diagnostics.mjs';
import { targetFolder } from '../root.mjs';
import { st } from '../cli/styling.mjs';
import { codeFilter, hiddenOntologyWarning, IGNORE_FLAG, ONLY_FLAG } from '../finding-flags.mjs';
import { MISSING_ONTOLOGY } from '../schema-folder.mjs';
import { EXCLUDE_FILE_FLAG, EXCLUDE_FLAG, EXCLUDE_GITIGNORE_FLAG, INCLUDE_FILE_FLAG, INCLUDE_FLAG, selectNotes } from '../note-selection.mjs';


const str = (flags: Map<string, string | true>, k: string) => (typeof flags.get(k) === 'string' ? (flags.get(k) as string) : undefined);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The given notes of the vault, read-only, with parsed frontmatter. */
// @tg: implements:: [[openspec:tg-validate#Validate a vault]]
async function readNotes(vault: string, paths: readonly string[]): Promise<NoteInput[]> {
  return Promise.all(paths.map(async (p) => (await readNote(vault, p)).note));
}

function text(findings: VaultFinding[], notes: number, fmt: Formatter<StyleOptions>): string {
  // Errors red and warnings yellow, so the two stand apart at a glance; the rest is the plain line.
  const severity = (f: VaultFinding) => (f.severity === 'error' ? fmt.error(f.severity) : fmt.warning(f.severity));
  const lines = findings.map((f) => `${formatLocation(fmt, f.path ?? '(settings)', f.line)}: ${severity(f)} ${fmt.diagnosticCode(f.code)}: ${formatMessage(fmt, f.message, f.messageParts)}`);
  const errors = findings.filter((f) => f.severity === 'error').length;
  const counts = `${plural(errors, 'error')} and ${plural(findings.length - errors, 'warning')} in ${plural(notes, 'note')}.`;
  const summary = findings.length === 0 ? fmt.success(`No findings in ${plural(notes, 'note')}.`) : errors ? fmt.error(counts) : fmt.warning(counts);
  return `${[...lines, ...(lines.length ? [''] : []), summary].join('\n')}\n`;
}

/** SARIF 2.1.0 for GitHub code scanning; locations are relative to the working directory. */
// @tg: implements:: [[openspec:tg-validate#Output formats]]
function sarif(findings: VaultFinding[], vault: string, cwd: string): string {
  const uri = (p: string) => relative(cwd, join(vault, p)).split(sep).join('/');
  return sarifLog(findings.map((f) => ({ code: f.code, severity: f.severity, message: f.message, uri: f.path === null ? null : uri(f.path), line: f.line })), VALIDATE_DIAGNOSTICS);
}

// @tg: implements:: [[cli#Vault validation]] {since: "2026-10-09", reviewed: "fp:2686e9f55926"}
// @lat: [[cli#Vault validation]]
// @tg: implements:: [[openspec:tg-validate#Exit codes and strictness]] {reviewed: "fp:2686e9f55926"}
// @tg: implements:: [[openspec:tg-validate#Selecting findings]] {reviewed: "fp:2686e9f55926"}
// @tg: implements:: [[openspec:tg-validate#Output formats]] {reviewed: "fp:2686e9f55926"}
// @tg: implements:: [[openspec:tg-validate#Missing ontology]] {reviewed: "fp:2686e9f55926"}
async function runValidate(ctx: Ctx, flags: ParsedFlags<typeof VALIDATE_FLAGS>): Promise<number> {
  const started = Date.now();
  const [format, jsonFormat] = outputFormat(ctx, flags.get('format'), 'text');
  const filter = codeFilter(flags.get('only'), flags.get('ignore'), VALIDATE_DIAGNOSTICS);
  const vault = targetFolder(ctx, flags.get('vault'));
  if (!existsSync(vault) || !statSync(vault).isDirectory()) {
    ctx.err(`${vault} is not a directory\n`);
    return EXIT_ERROR;
  }
  const schema = resolveSchemaFolder(vault, flags.get('schema-folder'));
  if (schema.error) {
    ctx.err(`${schema.error}\n`);
    return EXIT_ERROR;
  }
  const selection = await selectNotes(ctx, vault, {
    include: flags.get('include'),
    exclude: flags.get('exclude'),
    includeFile: flags.get('include-file'),
    excludeFile: flags.get('exclude-file'),
    excludeGitignore: flags.get('exclude-gitignore') ?? false,
  });
  const notes = await readNotes(vault, selection.paths);
  // A broken config falls back to the defaults, so other folders and edges may have been checked than it asks for.
  const { error: configError } = readConfig(vault);
  const broken: VaultFinding[] = configError ? [{ code: 'invalid-config', severity: 'error', path: CONFIG_FILE, line: null, message: configFindingMessage(configError) }] : [];
  const all = [...broken, ...validateVault(notes, {
    schemaFolder: schema.folder,
    schemaOnly: flags.get('schema-only'),
    frontmatterEdges: resolveFrontmatterEdges(vault, flags.get('frontmatter-edges')),
    parseYaml,
  })];
  const findings = all.filter((f) => filter.keeps(f.code));
  const missing = all.find((f) => f.code === MISSING_ONTOLOGY);
  const hidden = missing ? hiddenOntologyWarning(filter, missing.message, ctx.fmt) : null;
  if (hidden) ctx.err(hidden);
  // The finding says that the folder has no schema notes, which is not why when the options left them out.
  const unread = missing && !filter.ignore.has(MISSING_ONTOLOGY) ? selection.leftOut.filter((p) => isSchemaPath(p, schema.folder)).length : 0;
  if (unread) ctx.err(`${ctx.fmt.warning('warning')} the options that choose files left out ${plural(unread, 'note')} in the schema folder ${schema.folder}; select them too, or pass --ignore ${MISSING_ONTOLOGY} to validate without schemas\n`);
  const errors = findings.filter((f) => f.severity === 'error').length;
  const warnings = findings.length - errors;
  const failed = errors > 0 || (flags.get('strict') && warnings > 0);

  if (format === 'json') ctx.out(`${toJson({ ok: !failed, notes: notes.length, counts: { error: errors, warning: warnings }, findings }, jsonFormat)}\n`);
  else if (format === 'sarif') ctx.out(sarif(findings, vault, ctx.cwd));
  else ctx.out(text(findings, notes.length, ctx.fmt));
  if (ctx.verbose) ctx.err(`validated ${plural(notes.length, 'note')} in ${Date.now() - started} ms\n`);
  return failed ? EXIT_FINDINGS : EXIT_OK;
}

const VALIDATE_FLAGS = flags({
  json: jsonFlag('pretty'),
  vault: VAULT_FLAG,
  'schema-folder': { ...SCHEMA_FOLDER_FLAG, description: st`folder of the schema notes (else ${st.value('schemaFolder')} in the vault's ${st.loc('.tg/config.json')}, else ${st.loc('Types/')})` },
  only: ONLY_FLAG,
  ignore: IGNORE_FLAG,
  include: INCLUDE_FLAG,
  exclude: EXCLUDE_FLAG,
  'include-file': INCLUDE_FILE_FLAG,
  'exclude-file': EXCLUDE_FILE_FLAG,
  'exclude-gitignore': EXCLUDE_GITIGNORE_FLAG,
  'schema-only': { kind: 'bool', description: 'check only the schema notes\' declarations' },
  'frontmatter-edges': FRONTMATTER_EDGES_FLAG,
  strict: { kind: 'bool', description: st`exit ${st.value('1')} on warnings too` },
  format: formatFlag(['text', 'json', 'sarif'], st`output format (default: ${st.default('text')}, ${st.value('json')} with ${st.flag('--json')})`),
});

export const validate = command({
  name: 'validate',
  group: VALIDATION_GROUP,
  summary: 'Validate a vault against its schema notes: edge syntax, schema, style and embed findings',
  seeAlso: [{ type: 'topic', target: ['diagnostics'] }],
  flags: VALIDATE_FLAGS,
  noProject: true,
  exitCodes: {
    [EXIT_OK]: st`no errors (and, with ${st.flag('--strict')}, no warnings)`,
    [EXIT_FINDINGS]: st`errors found, or warnings with ${st.flag('--strict')}`,
    [EXIT_ERROR]: 'usage error, the vault is not a directory, the schema folder is bad, a glob file cannot be read or no note matches the includes',
  },
  run(ctx, _args, flags) {
    return runValidate(ctx, flags);
  },
});

register(validate);
