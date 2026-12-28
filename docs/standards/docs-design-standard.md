---
description: How a design document in `docs/design/` is written — what it answers about the part of
  the repository it names, and what it leaves to the code and to the FAQ.
paths:
  - "docs/design/**"
---

# Design documentation standard

How a design document is written — one of the design documentation in `docs/design/`, saying how one
part of the repository works. The design index, `docs/design/index.md`, names every one of them and
says what each covers. What holds of every document in `docs/` is [the documentation
standard](docs-standard.md), and this is read on top of it; [the standards
standard](docs-standards-standard.md) holds another kind, the rules a change is held to.

This standard reaches an agent reading anything under `docs/design/`, including a document there
that describes no part; the closing section names what it leaves alone.

<!-- local: intro -->
In this repository a part is a set of pages of the site, such as the backend integration guides:
what it does is what its pages carry and in which order, and what implements it is the pages, the
sidebar in `pages/.vitepress/config.ts` and the standards its pages are written to.

<!-- /local: intro -->

## What a design document answers

**A design document answers two questions about its part: what it does, and what implements it.**
Write the functional half first — what the part takes in, what it gives back, what it is for — and
the technical half as the types a reader has to open to change it.

**The technical half names where a change starts, not everything it touches.** The base class, the
engine, the enum, the table: two or three names a reader opens next, rather than a map of the
package.

**The authority is named and deferred to.** Where a type already states something — an enum's
comment, an interface's contract — name it as the authority and write only the part the type cannot
say.

**A design document says why, where the why would otherwise be re-decided.** A reader who can see
what the code does and not why it does it is the one who undoes it.

## Shape of a design document

**A design document is named for the part it describes, and carries no suffix** — `release.md`, not
`release-design.md`. It opens no frontmatter either: only a standard carries one.

**It opens by saying what the part is and what the document covers**, in a paragraph or two under
the heading, and links the document that owns what it leaves out.

**A section is one question about the part, and its heading is that question or its answer.** A
subsection answers one case of it, because [a heading's depth is how general it
is](docs-standard.md#mechanics) here as in a standard.

**A claim leads in bold, and the sentences under it argue it.** Two to five: a design document
carries the reasoning that a standard compresses into a rule.

**The sections run from function to technical, and the functional half is readable by somebody
entering the project.** What the part takes in, what it gives back and what it refuses come first,
and nothing there asks the reader to have opened a class; the sections naming the types, the tables
and the configuration properties come after. A reader who stops halfway is left with what the part
is for rather than with how it is spelled, and the [two questions](#what-a-design-document-answers)
are answered in the order they are asked.

**The [closing section](docs-standard.md#shape-of-a-document) is headed
*What this document does not settle*.** Spell it that way in every design document, so that a
reader checking whether a subject was left open on purpose has one heading to search for.

## What a design document leaves out

**The options that lost.** A design document states the decision; what was considered against it
and why it was rejected is an entry in the design FAQ, `docs/design/design-faq.md`, linked from the
sentence that states the decision. The first such entry creates the FAQ.

**The cost, the measurement and the migration path.** Name a consequence in a clause and send the
argument elsewhere. Writing it out is what turns a paragraph a reader skims into one they skip.

**A signature, a field list or a call sequence.** Write what a reader cannot get from the file in
front of them.

**A code listing.** A fenced block holds a shape the prose cannot draw — a map of the surfaces, a
directory tree — and nothing that would go stale with a rename.

<!-- local: rules -->
<!-- /local: rules -->

## What this standard does not cover

**The standards.** [The standards standard](docs-standards-standard.md) holds how a rule is written
and what a standard states in place of code.

**What every kind shares.** [The documentation standard](docs-standard.md) holds the naming, the
mechanics and the rule that a document is edited in place; a rule stated there is not restated here.

**The design FAQ.** Its own preamble, written with its first entry, says what belongs in it and
what an entry carries, and that is the authority.

**A document in `docs/design/` that describes no part.** A guide to running or releasing the
project is kept there in some repositories; nothing here governs it.

**How long a design document may be.** Nothing says which length is right for a part.

<!-- local: deferrals -->
<!-- /local: deferrals -->

---

← [How the code is written](index.md)
