---
description: How every document in `docs/` is written — what it names, how it is kept true, and the
  mechanics every kind shares.
paths:
  - "docs/**"
---

# Documentation standard

What holds of every document in `docs/`, whichever kind it is. A kind may then have a standard of
its own, read on top of this one: [the standards standard](docs-standards-standard.md) for a rule in
`docs/standards/`, and [the design documentation standard](docs-design-standard.md) for a document
describing a part of the repository in `docs/design/`. None of them restates what is here.

<!-- local: intro -->
In this repository `docs/` holds the documents about the documentation site, and is not built into
it. The site's pages are under `pages/` and are held to [the pages standard](pages-standard.md) and
the standards it names, not to this one.

<!-- /local: intro -->

## What a document names

**A place the reader is sent to is named in full.** Spell out the file, the class or the directory
the change is unfinished without.

**A set that will grow is described by its criterion**, with the source of truth named as
authoritative: the sealed type, the enum and its comment, the configuration. Name a member as an
illustration of the criterion.

**A set that will grow is never counted.** A rule saying *both*, *twice* or *the second copy* is
false the day another tool, provider or consumer arrives, so write it at any size — *once per
tool*, *a copy per consumer* — and let the criterion say what the members are.

**A thing has one name in every document.** Once a word is fixed for it, here or in the glossary
this standard points to, write that word wherever the thing is meant, and keep the code's own
spelling for what the code names.

## A document says what is true now

**A document describes the design as it stands.** Write what is built today.

**A document is edited in place.** Rewrite the sentence that stopped being true, so that one
question has one answer.

**The history stays in git and in the tracker.** Both hold the previous version beside the change
that caused it and the discussion that settled it.

**A new document joins its kind's index in the same commit**, the `index.md` of the directory it
sits in, with a one-line summary of what it covers.

## Each fact and each rule is written once

**A fact about how a part works is written once, in the design document of that part.** Another
design document or a standard that needs it links that section, and states none of it.

**A rule a change is held to is written once, in the standard that owns its subject.** A design
document or another standard that needs it links that standard, and states none of it.

**A fact belongs to the part whose code decides it.** Where two parts meet, the document a reader
would open to change the behaviour holds it, and the other links there.

**A fact another repository's code decides is written in that repository's documents.** Link the
section there with an absolute URL, and state none of it here.

**A link names the subject, and its home states the value.** Write *the [currency a cost is booked
in](…)*, never *euros*, so the sentence stays true when the home changes.

**A second copy is cut to a link in the commit that finds it.** Where the two disagree, settle
which one is true before cutting either: a home the code has outgrown is rewritten, and code that
breaks its home is a bug.

**A guide repeats the values its reader types, and links the section that settles each.** A guide
that only linked could not be followed, so a value such as a path or a secret's name is written in
both, the document that settles it stays its authority, and a change to it edits both in the same
commit.

## Shape of a document

**What a document deliberately leaves open is written down in a closing section.** Name the subject
and say that it is open, so that an absence reads as a decision rather than as an oversight.

**A document ends with a horizontal rule and a link back to its kind's index.**

## Mechanics

**Wrap at 100 columns and write headings in sentence case.** A table row and a link too long to
break are left on one line.

**A heading's depth is how general it is.** A `##` section asks one question about the subject and a
`###` or `####` under it answers one case of that question, so a reader going down the headings
meets the general answer before any particular one.

**Write plain Markdown.** Keep to what GitHub and an IDE both render.

**Link between documents relatively, keeping the `.md`.** Link to anything outside the repository
with an absolute URL.

<!-- local: rules -->
<!-- /local: rules -->

## What this standard does not cover

**What a rule looks like.** [The standards standard](docs-standards-standard.md) holds the shape of
one, the frontmatter that loads it, what a standard states in place of code, and which part of a
standard every repository shares.

**What a design document answers.** [The design documentation
standard](docs-design-standard.md) holds it, along with what one argues and what it leaves to the
code and to the FAQ.

**How a guide is written.** A guide to setting the project up, running it or releasing it describes
no part and holds no rule, and no standard of its own governs one until the guides show what they
share.

**What a comment in the code carries.** A standard on comments says it where the repository holds
one; nothing here does.

**The design FAQ's decision line.** An entry states what was decided, and nothing here says
whether that line stays or becomes a link to the design document holding the decision now.

**The indexes.** The one at the top of `docs/` names the kinds and presents the repository, and
each kind's own lists what is in it; nothing here shapes them beyond the mechanics above.

**Diagrams.** No document draws one, and no format is set for the first that does.

**Checking.** Nothing verifies a link, a glob or an anchor; each is kept true by whoever moves what
it names.

<!-- local: deferrals -->
<!-- /local: deferrals -->

---

← [How the code is written](index.md)
