import { command, register, SEARCH_GROUP } from '../cli.mjs';
import { expand, locate, refs, section } from './read.mjs';
import { link } from './link.mjs';
import { record } from './record.mjs';
import { reindex, search } from './search.mjs';

/**
 * `tg sections`: groups the commands that find, read and write the sections of `lat.md/`. Each sub-command keeps
 * its former top-level name as a global alias (`tg section` for `tg sections show`, `tg record` for
 * `tg sections add`).
 */
// @tg: implements:: [[openspec:tg-cli#Grouped commands]]
export const sections = command({
  name: 'sections',
  aliases: ['sec'],
  group: SEARCH_GROUP,
  summary: 'Find, read, add and link the sections of the graph',
  subCommands: { show: section, expand, locate, refs, reindex, search, add: record, link },
});

register(sections);
