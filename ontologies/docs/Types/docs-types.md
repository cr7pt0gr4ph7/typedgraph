---
tgs: "0.4"
schemas:
  Section:
    description: Any part of the docs or specs, whatever its own type.
    properties:
      docs: {values: [required, omit], description: "Whether a requirement needs documentation for readers: tg drift and tg trace --strict report one marked required that nothing describes, and tg trace --undocumented leaves out one marked omit."}
edgeTypes:
  describes:
    description: This part of the documentation describes the requirement to its readers. The counterpart of implements, for text instead of code.
    from: [Section, Element]
    to: Requirement
    properties:
      confidence: {values: [full, partial], description: partial when only part of the requirement is described.}
      note: {kind: text, description: What a maintainer of the text should know about the relation.}
      reviewed: {kind: text, description: "Fingerprint (fp: and 12 hex digits) of the requirement the text was last confirmed against, written by tg confirm; tg drift reports the text when the requirement changes."}
      reviewed_code: {kind: text, description: "Fingerprint of the code that implemented the requirement then; tg drift reports the text when that code changes. Left out when the text follows the requirement alone."}
---
The docs ontology: documentation for readers, linked to the requirements it describes.

Write `describes` in the section that describes a requirement, one edge per line: `- describes:: [[openspec:auth#Token expiry]]`. The type is about text that readers of the product see; a decision or a concept that only relates to a requirement keeps using the edge types of the code ontology. It builds on the code ontology (`code-types.md`), which declares `Requirement`; in a project set up with `tg init` you copy only this note.
