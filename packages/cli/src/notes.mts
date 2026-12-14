import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Graph, isSourceTarget, noteFrontmatter, parseAsciidoc, pathResolver, type Finding, type LatFinding } from '@typedgraph/core';
import { parseYaml } from '@typedgraph/node-vault';
import type { Project } from './project.mjs';

/** Diagnostic codes of AsciiDoc notes that fail `tg check`; every other code is a warning. */
const ERROR_CODES = new Set(['ambiguous-link', 'adoc-include', 'frontmatter-yaml', 'edge-syntax']);

export interface NoteCheck {
  findings: LatFinding[];
  warnings: Finding[];
}

/**
 * Check the AsciiDoc notes matched by the `notes` globs: broken includes and cross references, ambiguous links,
 * source links that name a missing file or symbol, and unreadable property blocks are errors; edge syntax that
 * would render, property conflicts, and `.adoc` files inside the docs folder are warnings. The notes are never
 * scanned for code annotations.
 */
// @tg: implements:: [[openspec:asciidoc-notes#Hosts index AsciiDoc notes]]
// @tg: implements:: [[openspec:asciidoc-notes#lat.md folder stays Markdown-only]]
export function checkNotes(project: Project): NoteCheck {
  const findings: LatFinding[] = [];
  const warnings: Finding[] = [];
  const link = (path: string, line: number | null, message: string, target?: string): LatFinding => ({ code: 'link', severity: 'error', file: path, line, ...(target === undefined ? {} : { target }), message });
  const { error } = project.config();
  if (error) findings.push(link('.tg/config.json', null, error));
  for (const file of project.latAdocFiles()) {
    warnings.push({ file: file, line: null, code: 'adoc-in-lat', severity: 'warning', message: `${project.latDirName}/ holds only Markdown; ${file} is not read as lat.md sections` });
  }

  const paths = project.noteFiles();
  const graph = new Graph(pathResolver(() => paths), undefined, { linkEdges: true, parseYaml });
  for (const path of paths) {
    const text = project.text(path) ?? '';
    graph.upsertNote({ path, text, frontmatter: noteFrontmatter(path, text, parseYaml).frontmatter });
  }
  for (const d of graph.diagnostics()) {
    if (ERROR_CODES.has(d.code)) findings.push(link(d.file ?? '', d.line, d.message));
    else warnings.push({ ...d, severity: 'warning' });
  }

  for (const path of paths) {
    for (const e of parseAsciidoc(project.text(path) ?? '', path, { linkEdges: true }).edges) {
      const line = e.line + 1;
      if (e.type === 'includes' || (e.type === 'links_to' && /\.adoc$/i.test(e.target))) {
        if (!existsSync(join(project.root, e.target))) {
          findings.push(link(path, line, `${e.type === 'includes' ? 'include' : 'cross reference'} target "${e.target}" not found`, e.target));
        }
      } else if (isSourceTarget(e.target)) {
        const err = project.checkSourceLink(e.target, e.subpath);
        if (err) findings.push(link(path, line, `broken link [[${e.target}${e.subpath ? `#${e.subpath}` : ''}]] — ${err}`, e.target));
      }
    }
  }
  return { findings, warnings };
}
