---
description: How a standard in `docs/standards/` is written — the shape of a rule, what a standard
  states in place of code, and which part of it every repository shares.
paths:
  - "docs/standards/**"
  - ".claude/rules/**"
---

# Standards standard

How a standard in `docs/standards/` is written — a document named `<subject>-standard.md`, holding
the rules a change is held to. [The standards index](index.md) names every one of them and says what
each covers. What holds of every document in `docs/` is [the documentation
standard](docs-standard.md), and this is read on top of it.

<!-- local: intro -->
<!-- /local: intro -->

## Shape of a standard

**A standard is named `<subject>-standard.md` and holds one subject's rules.** Link to the standard
that owns a neighbouring rule.

**A rule leads in bold, and at most two sentences follow it.** Those sentences carry further
directive — what to write, what to name, what to do next.

**A rule is written as what to do.** State the form the reader has to produce.

**An example shows a compliant case, in five lines or fewer.** Add one where showing the form is
shorter than stating it.

**Enumerable rules go in a table.** Keep a cell to a value or a short phrase, and write anything
longer as a paragraph.

## Frontmatter

**A standard opens with frontmatter.** The block carries `description` and, where a file loads it,
`paths`; the heading under it names the standard.

```yaml
---
description: <what the standard governs, in one line>
paths:
  - "<a glob from the repository root>"
---
```

**`description` says what the standard governs, in one line.** Write it so that it stays true when a
rule inside changes. Continue it on an indented line past 100 columns.

**`paths` lists quoted globs, and it is what loads the standard.** A standard reaches an agent when
a file one of its globs matches is read. Keep every glob matching something, and move a glob when
the package it names moves.

**The key is spelled `paths`, the way the tooling that reads it spells it.** Rename it here when
what reads it renames it.

**A standard carrying `paths` is symlinked into `.claude/rules/` in the same commit that writes
it.** The symlink is what a file read resolves, and it carries the frontmatter with it.

**A standard governing what lives outside the tree carries `description` alone.** No file read loads
it, so it is not symlinked, and `CLAUDE.md` names it beside the task it governs.

## What every repository shares

**A shared standard is changed only where it is shared from.** This standard, [the documentation
standard](docs-standard.md) and [the design documentation standard](docs-design-standard.md) are
the sdlc plugin's, and its `bootstrap` skill copies them in; the standards index names the source of
any other standard the repository shares.

**A repository changes only its `paths` and what sits between its local markers.** Each slot opens
with `<!-- local: <slot> -->` and closes with `<!-- /local: <slot> -->`: `intro` under the opening
paragraphs, `rules` before the closing section, `deferrals` at the end of it.

**A local slot holds what is about the repository's own system.** Its modules, its deployables, its
vocabulary, its design documents and any link outside `docs/standards/` go there; the shared text
says *a repository*, *a module*, *a deployable*, and links only to a standard every repository
holding it holds too, naming any other without a link.

**A local rule never contradicts a shared one.** A repository that disagrees with a shared rule
proposes the change where the standard is shared from, and so does one holding a local rule every
repository would.

**A standard whose rules are its repository's alone is local in whole, and carries no markers**,
even where another repository holds one on the same subject. Its source holds no file of its name,
so the sync leaves it as it is.

## What a standard names

**A shape carries the rule.** Write the pattern a name, a path or a key must match — a class
suffix, a method prefix, a file name with its parts in braces. The shape is the whole instruction.

**A name that is itself the rule is written as it is.** The exception type a layer must throw, the
annotation a class must carry and the interface a data repository must extend are named directly.

## What a standard sends elsewhere

**A rule the code breaks is still written as the rule.** File the breach as an issue and leave the
standard unqualified.

**A follow-up is filed once the tracker has been searched for one that covers it.** Broaden an
existing issue where it is too narrow.

**A departure is documented where it departs.** The class that breaks a pattern carries the reason
in its own comment. A carve-out belongs in a standard when a second case would also fall under it.

**A fact about one class is documented in that class**, as a comment. A standard carries what has a
shape.

<!-- local: rules -->
<!-- /local: rules -->

## What this standard does not cover

**The design documentation.** [Its own standard](docs-design-standard.md) holds it. The two kinds
are split rather than written together because they are read at different moments — a rule by
somebody about to break it, a design document by somebody about to change the part it describes.

**What every kind shares.** [The documentation standard](docs-standard.md) holds the naming, the
mechanics and the rule that a document is edited in place; a rule stated there is not restated here.

**How the shared text reaches a repository.** The sync that copies a standard in and keeps its local
slots is the authority — the sdlc plugin's `bootstrap` skill for the three documentation standards.

**How long a standard may be.** Nothing says which length is right for a subject.

<!-- local: deferrals -->
<!-- /local: deferrals -->

---

← [How the code is written](index.md)
