import { Project } from '../typedgraph/packages/cli/src/project.mts';
import { traceRequirements } from '../typedgraph/packages/core/src/openspec/trace.ts';
const p: any = new (Project as any)(process.argv[2]);
const ix = p.specIndex();
const rows = new Map(traceRequirements(ix, p.annotations().annotations, []).map((r: any) => [r.requirement.id, r]));
const clean = (o: any) => Object.fromEntries(Object.entries(o).filter(([k, v]: any) => k !== 'id' && v !== null && v !== '' && !(Array.isArray(v) && !v.length) && !(typeof v === 'object' && !Object.keys(v).length)));
const src = (id: string) => ix.source(id)?.lines.map((l: any) => l.text);
console.log(JSON.stringify([...rows.values()].map((r: any) => { const q = r.requirement; return { id: q.id, ...clean({ ...q, scenarios: q.scenarios.map((s: any) => ({ id: s.id, ...clean(s), source: src(s.id) })) }), source: src(q.id), traced: { implemented: r.implemented, verified: r.verified } }; }), null, 2));
