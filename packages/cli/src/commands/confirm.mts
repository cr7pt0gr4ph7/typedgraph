import { command, EDIT_GROUP, EXIT_ERROR, EXIT_FINDINGS, EXIT_OK, jsonFlag, register } from '../cli.mjs';
import { st } from '../cli/styling.mjs';
import { planConfirm } from '../write.mjs';
import { writeCommand } from './write-output.mjs';

// @tg: implements:: [[openspec:tg-write#Confirm command]]
export const confirm = command({
  name: 'confirm',
  group: EDIT_GROUP,
  summary: st`Record that a part of the docs was re-read and still describes its requirement: a diff first, written with ${st.flag('--write')}`,
  seeAlso: [{ type: 'command', target: ['drift'] }],
  args: [
    { name: 'section', kind: 'string', required: true, complete: ['section', 'file'], description: st`the section or note with the ${st.edge('describes')} edge, as ${st.cmd('tg drift')} prints it` },
    { name: 'requirement', kind: 'string', complete: 'section', description: 'one requirement the section describes; all of them when left out' },
  ],
  flags: {
    json: jsonFlag('pretty'),
    'requirement-only': { kind: 'bool', description: 'follow only the text of the requirement, not the code that implements it' },
    change: { kind: 'string', placeholder: 'name', description: 'confirm against the text this unarchived OpenSpec change gives the requirement' },
    write: { kind: 'bool', description: 'write the change; without it nothing is written' },
    base: { kind: 'string', placeholder: 'hash', description: st`with ${st.flag('--write')}, refuse when the file changed since the dry run that printed this base` },
    'no-decided-by': { kind: 'bool', description: st`accepted like in the other write commands; a confirmation never writes ${st.edge('decided_by')}` },
  },
  exitCodes: {
    [EXIT_OK]: 'confirmed, previewed, or already confirmed',
    [EXIT_FINDINGS]: 'not written: the edit would add findings, or the file changed since the dry run',
    [EXIT_ERROR]: st`usage error, no such section, no ${st.edge('describes')} edge, no such requirement, or no such change`,
  },
  run(ctx, args, flags) {
    if (args.length < 1 || args.length > 2) {
      ctx.err('tg confirm needs a section, and takes one requirement\n');
      return EXIT_ERROR;
    }
    return writeCommand(ctx, (project) => planConfirm(project, { source: args[0]!, target: args[1], requirementOnly: flags.get('requirement-only') === true, change: flags.get('change') }), {
      write: flags.get('write') === true,
      base: flags.get('base'),
    });
  },
});

register(confirm);
