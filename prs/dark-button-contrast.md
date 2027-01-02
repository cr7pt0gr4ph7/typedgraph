---
title: "fix(site): make the primary buttons readable in dark mode"
head: claude/fix-dark-button-contrast
base: main
pr: 121
---
In dark mode, the filled purple button on pages such as [Obsidian](https://typedgraph.org/obsidian.html) had a white label on a light purple, which was hard to read. The label is now nearly black there, which raises the contrast from 3.0:1 to 6.3:1. WCAG AA asks for at least 4.5:1.

- **Every primary button** on the website gets the new color, and so do the other places with white text on the accent color: the numbers of steps and of the five-step overview, and the *Run* button of the live demo.
- **Nothing else changes:** light mode, the outlined buttons and the page for missing addresses look as before.

## Checks

Type checks, the full test suite, including the website build, `tg check`, `lat check` and `tg ontology check` pass. A new test checks the contrast of text on the accent color in every theme.
