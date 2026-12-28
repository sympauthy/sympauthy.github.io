# How the code is written

A standard holds the rules a change is held to, one subject each, and is written to [the standards
standard](docs-standards-standard.md). Here the code is the pages of the site and the documents of
`docs/`. A standard reaches an agent through its symlink in `.claude/rules/`, loaded when a file its
`paths` match is read. How a set of pages is organized is in [How it works](../design/index.md).

## The pages of the site

These are this repository's own.

- **[Pages standard](pages-standard.md)** — what holds of every page under `pages/`: where it sits,
  how it links, and what it states.
- **[Concepts standard](concepts-standard.md)** — the order a concept page explains its notion in,
  and where a term SympAuthy coined is defined.
- **[Guides standard](guides-standard.md)** — how a guide takes its reader through a task, and what
  a section's overview says.
- **[Reference standard](reference-standard.md)** — the shape of a configuration page, what a key's
  description says, and how a log line is described.

## The documents of `docs/`

The text of these three is the sdlc plugin's, synced by its `bootstrap` skill: this repository
writes only their `paths` and what sits between their local markers.

- **[Documentation standard](docs-standard.md)** — what holds of every document in `docs/`: what it
  names, how it is kept true, and the mechanics every kind shares.
- **[Design documentation standard](docs-design-standard.md)** — what a design document answers
  about its part, and what it leaves to the code and to the FAQ.
- **[Standards standard](docs-standards-standard.md)** — the shape of a rule, what a standard
  states in place of code, and which part of it every repository shares.

---

← [Documentation](../index.md)
