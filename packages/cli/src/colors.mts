import { WriteStream } from "node:tty";
import type { MessagePart, MessageRole } from "@obsigraph/core";
import { InspectColor, styleText } from "node:util";

/**
 * Whether tg colors its output. `--no-color` turns it off whatever the environment says. Otherwise
 * this mirrors node:util `styleText` for stdout, through Node's own color-depth logic: a `FORCE_COLOR` that is
 * present decides alone (`''`, `1`, `true`, `2`, `3` color, `0` and `false` do not), even over `NO_COLOR`; without
 * it, any `NO_COLOR` (empty included) turns color off, and stdout must be an interactive terminal whose environment
 * supports color (`TERM` not `dumb`, no `NODE_DISABLE_COLORS`).
 */
// @tg: implements:: [[openspec:tg-cli#Color opt-out]]
// @tg: implements:: [[openspec:tg-cli#Color by default]]
export function shouldColorize(noColorFlag: boolean, isTTY: boolean, env: Record<string, string | undefined>): boolean {
  if (noColorFlag) return false;
  const forced = env.FORCE_COLOR !== undefined;
  // With FORCE_COLOR present Node ignores NO_COLOR anyway; dropping it spares the warning Node prints about that.
  const { NO_COLOR, ...rest } = env;
  const depth = (WriteStream.prototype.getColorDepth as (env: Record<string, string | undefined>) => number).call(undefined, forced ? rest : env);
  return (forced || isTTY) && depth > 2;
}

export type TextStyle = string;

const GENERIC_STYLE_KEYS = {
  /** Generic: A file path, or a location within a file. */
  location: {},
  /** Generic: A wikilink. */
  wikiLink: {},
  /** Generic: A numeric value that should be highlighted. */
  number: {},
  /** Generic: A block of instructions for the user. */
  instructions: {},
  /** Generic: A summary message, like `Scanned 5 files in 230 ms`. */
  summary: {},
  /** Generic: A diagnostic code. */
  diagnosticCode: {},
  /** Status/Success: A success message, a successful test or similar. */
  success: {},
  /** Status/Error: An error message, a failed test, or similar. */
  error: {},
  /** Status/Warning: A warning message. */
  warning: {},
  /** Status/Muted: A skipped or disabled test. */
  muted: {},
} as const;

const TRACE_STYLE_KEYS = {
  /** Generic: A heading text. */
  heading: {},
} as const;

const ONTOLOGY_STYLE_KEYS = {
  /** Ontology: The `Types` and `Edge types` headers. */
  header: {},
  /** Ontology: The `properties:`, `elements:` etc. sub-headers. */
  subHeader: {},
  /** Ontology: The description of an element, node type, edge type, property or section. */
  description: {},

  /** Ontology: The `elements:` heading in an ontology. */
  elementHeading: {},
  /** Ontology: The name of an element at its declaration site */
  elementName: {},
  /** Ontology: A reference to an element */
  elementNameRef: {},

  /** Ontology: The `Types` heading in an ontology. */
  nodeTypeHeading: {},
  /** Ontology: The name of a node type at its declaration site */
  nodeType: {},
  /** Ontology: A reference to a node type */
  nodeTypeRef: {},
  /** Ontology: A keyword representing `any` node type. */
  nodeTypeAny: {},

  /** Ontology: The `Edge types` heading in an ontology. */
  edgeTypeHeading: {},
  /** The `edges:` heading in an ontology. */
  edgeHeading: {},
  /** Ontology: The name of an edge type at its declaration site */
  edgeType: {},
  /** Ontology: A reference to an edge type */
  edgeTypeRef: {},

  /** The `properties:` heading in an ontology. */
  propertyHeading: {},
  /** The `attributes:` heading in an ontology. */
  attributeHeading: {},
  /** Ontology: The name of a property. */
  propertyName: {},
  /** Ontology: The type of a property. */
  propertyType: {},
  /** Ontology: A value of a property. */
  propertyValue: {},
  /** Ontology: Keyword marking that a property is required. */
  propertyRequired: {},

  /** Ontology: The `sections:` heading in an ontology. */
  sectionHeading: {},
  /** Ontology: The prefix for a section (i.e. `##`). */
  sectionPrefix: {},
  /** Ontology: The heading for a section. */
  sectionName: {},
} as const;

const DIFF_STYLE_KEYS = {
  /** Diff: The header for a diff */
  diffHeader: {},
  /** Diff: A line added in a diff */
  diffAdded: {},
  /** Diff: The line removed in a diff */
  diffRemoved: {},
  /** Diff: An unchanged context line in a diff; plain unless a theme styles it */
  diffUnchanged: {},
  /** Diff: The header for a diff hunk */
  diffHunk: {}
} as const;

export const STYLE_KEYS = {
  ...GENERIC_STYLE_KEYS,
  ...ONTOLOGY_STYLE_KEYS,
  ...TRACE_STYLE_KEYS,
  ...DIFF_STYLE_KEYS,
} as const;

export type StyleKeys = typeof STYLE_KEYS;

export type StyleKey = keyof typeof STYLE_KEYS;

export type StyleOptions = { [Key in keyof typeof STYLE_KEYS]: TextStyle | TextStyle[] | keyof typeof STYLE_KEYS };

export const EMPTY_STYLE_OPTIONS: StyleOptions = Object.fromEntries(
  Object.keys(STYLE_KEYS).map((key) => [key, []])
) as {} as StyleOptions;

export const BASE_STYLE_OPTIONS: StyleOptions = {
  ...EMPTY_STYLE_OPTIONS,
  nodeTypeHeading: 'header',
  edgeTypeHeading: 'header',
  elementHeading: 'subHeader',
  edgeHeading: 'subHeader',
  propertyHeading: 'subHeader',
  attributeHeading: 'subHeader',
  sectionHeading: 'subHeader',
  diffAdded: 'success',
  diffRemoved: 'error',
};

export const DEFAULT_STYLE_OPTIONS: StyleOptions = {
  ...BASE_STYLE_OPTIONS,
  instructions: ['white'],
  number: ['blue'],
  location: ['gray'],
  wikiLink: ['cyan'],
  success: ['green'],
  error: ['red'],
  warning: ['yellow'],
  muted: ['gray'],
  summary: ['gray'],
  heading: ['bold'],
  diagnosticCode: ['gray'],
  header: ['bold', 'white', 'underline'],
  subHeader: ['gray'],
  description: ['white', 'italic'],
  elementHeading: 'subHeader',
  elementName: ['magenta'],
  elementNameRef: ['magenta'],
  nodeTypeHeading: 'header',
  nodeType: ['bold', 'red'],
  nodeTypeRef: ['red'],
  nodeTypeAny: ['gray'],
  edgeType: ['bold', 'yellow'],
  edgeTypeRef: ['yellow'],
  propertyName: ['blue'],
  propertyType: ['cyan'],
  propertyValue: ['gray'],
  propertyRequired: ['blue'],
  sectionPrefix: ['gray'],
  sectionName: ['white'],
  diffHeader: ['bold', 'white'],
  diffAdded: ['green'],
  diffRemoved: ['red'],
  diffUnchanged: ['dim'],
  diffHunk: ['cyan'],
};

const MONOCHROME_STYLE_OPTIONS: StyleOptions = {
  ...BASE_STYLE_OPTIONS,
  header: ['bold', 'underline'],
  subHeader: ['dim'],
  number: ['bold'],
  nodeType: ['bold'],
  nodeTypeRef: ['underline'],
  nodeTypeAny: ['dim'],
  edgeType: ['bold', 'italic'],
  edgeTypeRef: ['italic', 'underline'],
  elementName: ['bold'],
  elementNameRef: ['underline'],
  propertyName: [],
  propertyType: ['dim'],
  propertyValue: ['italic'],
  propertyRequired: ['bold'],
  sectionPrefix: ['dim'],
  sectionHeading: ['bold'],
  description: [],
  instructions: ['dim'],
  location: ['dim'],
  wikiLink: [],
  success: [],
  error: ['bold'],
  warning: ['bold'],
  summary: ['dim'],
  diagnosticCode: ['dim'],
  heading: ['bold'],
  muted: ['dim'],
  diffHeader: ['bold'],
  diffAdded: ['italic'],
  diffRemoved: ['strikethrough'],
  diffUnchanged: ['dim'],
  diffHunk: ['bold'],
};


export const BRIGHT_STYLE_OPTIONS: StyleOptions = {
  ...BASE_STYLE_OPTIONS,
  instructions: ['white'],
  number: ['blue'],
  location: ['gray'],
  wikiLink: ['cyan'],
  success: ['green'],
  error: ['red'],
  warning: ['yellow'],
  muted: ['gray'],
  summary: ['gray'],
  heading: ['bold'],
  diagnosticCode: ['gray'],
  header: ['bold', 'white', 'underline'],
  subHeader: ['gray'],
  description: ['white', 'italic'],
  elementHeading: 'subHeader',
  elementName: ['magenta'],
  elementNameRef: ['magenta'],
  nodeTypeHeading: 'header',
  nodeType: ['bold', 'red'],
  nodeTypeRef: ['red'],
  nodeTypeAny: ['gray'],
  edgeType: ['bold', 'yellow'],
  edgeTypeRef: ['yellow'],
  propertyName: ['blue'],
  propertyType: ['cyan'],
  propertyValue: ['gray'],
  propertyRequired: ['blue'],
  sectionPrefix: ['gray'],
  sectionName: ['white'],
  diffHeader: ['bold', 'white'],
  diffAdded: ['green'],
  diffRemoved: ['red'],
  diffUnchanged: ['dim'],
  diffHunk: ['cyan'],
};

const NOCTURNE_STYLE_OPTIONS: StyleOptions = {
  location: ['#737aa2'],
  wikiLink: ['underline', '#2ac3de'],
  number: ['#ff9e64'],
  instructions: ['#737aa2'],
  summary: ['#737aa2'],
  diagnosticCode: ['#545c7e'],
  success: ['#9ece6a'],
  error: ['#f7768e'],
  warning: ['#e0af68'],
  muted: ['#737aa2'],
  heading: ['bold'],
  header: ['bold', 'underline'],
  subHeader: ['#828bb8'],
  description: [],
  elementHeading: 'subHeader',
  elementName: ['bold', '#e0af68'],
  elementNameRef: ['#e0af68'],
  nodeTypeHeading: 'header',
  nodeType: ['bold', '#7dcfff'],
  nodeTypeRef: ['#7dcfff'],
  nodeTypeAny: ['italic', '#737aa2'],
  edgeTypeHeading: 'header',
  edgeHeading: 'subHeader',
  edgeType: ['bold', '#bb9af7'],
  edgeTypeRef: ['#bb9af7'],
  propertyHeading: 'subHeader',
  attributeHeading: 'subHeader',
  propertyName: ['#7aa2f7'],
  propertyType: ['#737aa2'],
  propertyValue: ['#9ece6a'],
  propertyRequired: ['bold', '#ff9e64'],
  sectionHeading: 'subHeader',
  sectionPrefix: ['#545c7e'],
  sectionName: ['bold', '#73daca'],
  diffHeader: ['bold'],
  diffAdded: 'success',
  diffRemoved: 'error',
  diffUnchanged: ['#737aa2'],
  diffHunk: ['#2ac3de'],
};

const DAYLIGHT_STYLE_OPTIONS: StyleOptions = {
  location: ['#6e7781'],
  wikiLink: ['underline', '#0550ae'],
  number: ['#bc4c00'],
  instructions: ['#6e7781'],
  summary: ['#6e7781'],
  diagnosticCode: ['#8c959f'],
  success: ['#1a7f37'],
  error: ['#cf222e'],
  warning: ['#9a6700'],
  muted: ['#6e7781'],
  heading: ['bold'],
  header: ['bold', 'underline'],
  subHeader: ['#57606a'],
  description: [],
  elementHeading: 'subHeader',
  elementName: ['bold', '#9a6700'],
  elementNameRef: ['#9a6700'],
  nodeTypeHeading: 'header',
  nodeType: ['bold', '#0e7490'],
  nodeTypeRef: ['#0e7490'],
  nodeTypeAny: ['italic', '#6e7781'],
  edgeTypeHeading: 'header',
  edgeHeading: 'subHeader',
  edgeType: ['bold', '#8250df'],
  edgeTypeRef: ['#8250df'],
  propertyHeading: 'subHeader',
  attributeHeading: 'subHeader',
  propertyName: ['#0969da'],
  propertyType: ['#6e7781'],
  propertyValue: ['#1a7f37'],
  propertyRequired: ['bold', '#bc4c00'],
  sectionHeading: 'subHeader',
  sectionPrefix: ['#8c959f'],
  sectionName: ['bold', '#bf3989'],
  diffHeader: ['bold'],
  diffAdded: 'success',
  diffRemoved: 'error',
  diffUnchanged: ['#6e7781'],
  diffHunk: ['#0550ae'],
};

const PASTEL_STYLE_OPTIONS: StyleOptions = {
  location: ['#9399b2'],
  wikiLink: ['underline', '#94e2d5'],
  number: ['#f9e2af'],
  instructions: ['#9399b2'],
  summary: ['#9399b2'],
  diagnosticCode: ['#6c7086'],
  success: ['#a6e3a1'],
  error: ['#f38ba8'],
  warning: ['#f9e2af'],
  muted: ['#9399b2'],
  heading: ['bold'],
  header: ['bold', 'underline'],
  subHeader: ['#a6adc8'],
  description: [],
  elementHeading: 'subHeader',
  elementName: ['bold', '#fab387'],
  elementNameRef: ['#fab387'],
  nodeTypeHeading: 'header',
  nodeType: ['bold', '#89dceb'],
  nodeTypeRef: ['#89dceb'],
  nodeTypeAny: ['italic', '#9399b2'],
  edgeTypeHeading: 'header',
  edgeHeading: 'subHeader',
  edgeType: ['bold', '#cba6f7'],
  edgeTypeRef: ['#cba6f7'],
  propertyHeading: 'subHeader',
  attributeHeading: 'subHeader',
  propertyName: ['#89b4fa'],
  propertyType: ['#9399b2'],
  propertyValue: ['#a6e3a1'],
  propertyRequired: ['bold', '#f9e2af'],
  sectionHeading: 'subHeader',
  sectionPrefix: ['#6c7086'],
  sectionName: ['bold', '#f5c2e7'],
  diffHeader: ['bold'],
  diffAdded: 'success',
  diffRemoved: 'error',
  diffUnchanged: ['#9399b2'],
  diffHunk: ['#94e2d5'],
};

const SIGNAL_STYLE_OPTIONS: StyleOptions = {
  location: ['gray'],
  wikiLink: ['underline', 'cyanBright'],
  number: ['yellowBright'],
  instructions: ['gray'],
  summary: ['gray'],
  diagnosticCode: ['gray'],
  success: ['green'],
  error: ['red'],
  warning: ['yellow'],
  muted: ['gray'],
  heading: ['bold'],
  header: ['bold', 'underline'],
  subHeader: ['gray'],
  description: [],
  elementHeading: 'subHeader',
  elementName: ['bold', 'yellow'],
  elementNameRef: ['yellow'],
  nodeTypeHeading: 'header',
  nodeType: ['bold', 'cyan'],
  nodeTypeRef: ['cyan'],
  nodeTypeAny: ['italic', 'gray'],
  edgeTypeHeading: 'header',
  edgeHeading: 'subHeader',
  edgeType: ['bold', 'magenta'],
  edgeTypeRef: ['magenta'],
  propertyHeading: 'subHeader',
  attributeHeading: 'subHeader',
  propertyName: ['blue'],
  propertyType: ['gray'],
  propertyValue: ['green'],
  propertyRequired: ['bold', 'yellowBright'],
  sectionHeading: 'subHeader',
  sectionPrefix: ['gray'],
  sectionName: ['bold', 'blueBright'],
  diffHeader: ['bold'],
  diffAdded: 'success',
  diffRemoved: 'error',
  diffUnchanged: ['gray'],
  diffHunk: ['cyanBright'],
};

export interface ThemeInfo {
  key: string;
  styles: StyleOptions;
  name?: string;
  description?: string;
}

const DEFAULT_THEMES: Record<string, Omit<ThemeInfo, "key">> = {
  default: { styles: DEFAULT_STYLE_OPTIONS, name: "Default", description: "The default theme" },
  monochrome: { styles: MONOCHROME_STYLE_OPTIONS, name: "Monochrome", description: "any terminal, no colors; robust on any palette and for color-blind readers." },
  bright: { styles: BRIGHT_STYLE_OPTIONS, name: "Bright", description: "dark terminals, bright colors for high contrast; the colors follow the terminal's own palette" },
  nocturne: { styles: NOCTURNE_STYLE_OPTIONS, name: "Nocturne", description: "dark terminals, cool saturated colors" },
  daylight: { styles: DAYLIGHT_STYLE_OPTIONS, name: "Daylight", description: "light terminals, deep high-contrast colors that stay readable on white" },
  pastel: { styles: PASTEL_STYLE_OPTIONS, name: "Pastel", description: "dark terminals, softer colors with lower contrast for long reading" },
  signal: { styles: SIGNAL_STYLE_OPTIONS, name: "Signal", description: "any terminal and any Node version; the colors follow the terminal's own palette" },
};

/** The names `--theme` accepts, in the order help and errors list them. */
export const THEME_NAMES = Object.keys(DEFAULT_THEMES) as readonly string[];

/** Returns an array of all predefined themes. */
export function themes(): ThemeInfo[] {
  return Object.entries(DEFAULT_THEMES).map(([key, value]) => ({ key, ...value }));
}

/** The style options of a predefined theme; throws on a name that is not in `THEME_NAMES`. */
// @tg: implements:: [[openspec:tg-cli#Color themes]]
export function resolveTheme(theme: string): StyleOptions {
  if (Object.hasOwn(DEFAULT_THEMES, theme)) {
    return DEFAULT_THEMES[theme as keyof typeof DEFAULT_THEMES]!.styles;
  }
  throw new Error(`Unknown theme: ${theme}`);
}

export function resolveStyleOption(styleOptions: StyleOptions, key: StyleKey): TextStyle[] {
  const recursionLimit = 10;
  for (let i = 0; i < recursionLimit; i++) {
    const value = styleOptions[key];
    if (typeof value === "string" && value in styleOptions) {
      key = value as StyleKey;
      continue;
    } else if (typeof value === "string") {
      return [value];
    } else if (Array.isArray(value)) {
      return value;
    }
    throw new Error(`Invalid style for key '${key}': ${JSON.stringify(styleOptions[key])}`);
  }
  throw new Error(`Failed to resolve style for key '${key}' within recursion limit`);
}

export function resolveStyleOptions(styleOptions: StyleOptions): Record<StyleKey, TextStyle[]> {
  const resolved: Record<StyleKey, TextStyle[]> = {} as Record<StyleKey, TextStyle[]>;
  for (const key in styleOptions) {
    const resolvedValue = resolveStyleOption(styleOptions, key as StyleKey);
    resolved[key as StyleKey] = resolvedValue;
  }
  return resolved;
}

export type Formatter<Options extends Record<string, TextStyle | TextStyle[]>> = {
  -readonly [Key in keyof Options]: {
    (text: string): string;
    (text: string | null): string | null;
  };
};

export function createFormatter(styleOptions: StyleOptions, color: boolean): Formatter<StyleOptions> {
  const resolved = resolveStyleOptions(styleOptions as StyleOptions);
  const formatter: Partial<Formatter<StyleOptions>> = {};
  for (const key in resolved) {
    const styles = resolved[key as StyleKey];
    formatter[key as keyof StyleOptions] = (styles.length == 0 || !color ? (text: string | null) => text : (text: string | null) => {
      return text ? styleText(styles as InspectColor[], text) : text;
    }) as {
      (text: string): string;
      (text: string | null): string | null;
    };
  }
  return formatter as Formatter<StyleOptions>;
}

/** Highlights every `[[wiki link]]` in a line of a message, so a broken target stands out. */
export function highlightLinks(fmt: Formatter<StyleOptions>, text: string): string {
  return text.replace(/\[\[[^\]\n]*\]\]/g, (link) => fmt.wikiLink(link));
}

/** `file:line` in the location style; the line is left out when it is null or undefined. */
export function formatLocation(fmt: Formatter<StyleOptions>, file: string, line?: number | null): string {
  return fmt.location(`${file}${line == null ? '' : `:${line}`}`);
}

/** The style of each kind of name a message marks (see `msg` in core). */
const ROLE_STYLES: Record<MessageRole, StyleKey> = {
  edge: 'edgeTypeRef',
  type: 'nodeTypeRef',
  property: 'propertyName',
  value: 'propertyValue',
  path: 'location',
  element: 'elementNameRef',
  section: 'sectionName',
};

/**
 * A finding's message: its marked names in their styles when the finding has `messageParts`, `[[links]]` highlighted
 * in the plain runs. Falls back to the plain message when the parts are absent or do not spell it.
 */
export function formatMessage(fmt: Formatter<StyleOptions>, message: string, parts?: readonly MessagePart[]): string {
  if (!parts || parts.map((p) => (typeof p === 'string' ? p : p.text)).join('') !== message) return highlightLinks(fmt, message);
  return parts.map((p) => (typeof p === 'string' ? highlightLinks(fmt, p) : fmt[ROLE_STYLES[p.role]](p.text))).join('');
}

/**
 * The `file:line: message` core that `check`, `ontology check`, `okf check` and `validate` share; each command adds
 * its own bullet or severity around it. Only pieces are wrapped, so without color the text is exactly the plain one.
 */
// @tg: implements:: [[openspec:tg-cli#Colored findings]]
export function formatFinding(fmt: Formatter<StyleOptions>, file: string, line: number | null | undefined, message: string, parts?: readonly MessagePart[]): string {
  return `${formatLocation(fmt, file, line)}: ${formatMessage(fmt, message, parts)}`;
}
