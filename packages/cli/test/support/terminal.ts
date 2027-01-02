import type { TgContext } from './tg.js';

/** What the person at the terminal does; what is absent keeps the default of each prompt. */
export interface Script {
  /** Ids to leave ticked, per checklist title. Other checklists keep what is ticked. */
  pick?: Record<string, string[]>;
  /** Ids to flip in every checklist that `pick` does not name. */
  toggle?: string[];
  /** Id to pick, per title of a choice, or a function that gives it. Without one, the first item is picked. */
  picked?: Record<string, string> | ((title: string, ids: string[]) => string | undefined);
  /** Answers to the questions, in order; empty ones once they run out. */
  answers?: string[];
}

export interface Shown {
  id: string;
  label: string;
  /** Whether a checklist offered it ticked; false in a choice. */
  checked: boolean;
}

/**
 * A person at a terminal who answers the prompts of `tg` as scripted: pass `ctx` to `tg`. `shown` collects the items of
 * each checklist and choice by its title, and `asked` the titles of the choices, in order.
 */
export function terminal({ pick, toggle = [], picked, answers = [] }: Script = {}): { ctx: TgContext; shown: Record<string, Shown[]>; asked: string[] } {
  const shown: Record<string, Shown[]> = {};
  const asked: string[] = [];
  const left = [...answers];
  const ctx: TgContext = {
    interactive: true,
    choose: async (title, items) => {
      shown[title] = items.map(({ id, label, checked }) => ({ id, label, checked }));
      return pick?.[title] ?? items.filter((i) => i.checked !== toggle.includes(i.id)).map((i) => i.id);
    },
    select: async (title, items) => {
      shown[title] = items.map(({ id, label }) => ({ id, label, checked: false }));
      asked.push(title);
      const id = typeof picked === 'function' ? picked(title, items.map((i) => i.id)) : picked?.[title];
      return id ?? items[0]!.id;
    },
    ask: async () => left.shift() ?? '',
  };
  return { ctx, shown, asked };
}
