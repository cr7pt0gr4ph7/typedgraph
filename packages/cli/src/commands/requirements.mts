import { command, register, TRACEABILITY_GROUP } from '../cli.mjs';
import { context } from './context.mjs';
import { drift } from './drift.mjs';
import { impact } from './impact.mjs';
import { review } from './review.mjs';
import { trace } from './trace.mjs';

/**
 * `tg requirements`: groups the commands that trace between code and requirements. Each sub-command keeps its
 * former top-level name as a global alias (`tg trace` for `tg requirements trace`).
 */
// @tg: implements:: [[openspec:tg-cli#Grouped commands]]
export const requirements = command({
  name: 'requirements',
  aliases: ['requirement', 'req'],
  group: TRACEABILITY_GROUP,
  summary: 'Trace requirements to code and tests, and show what a change touches or lets drift',
  subCommands: { context, drift, impact, review, trace },
});

register(requirements);
