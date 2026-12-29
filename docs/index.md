# SympAuthy documentation

This repository holds the documentation of SympAuthy, an open-source authentication and
authorization server: the VitePress site whose pages are under `pages/`, read by the operators who
deploy SympAuthy and by the developers who integrate their applications with it. `docs/` holds the
documents about the site itself — how its pages are organized and how they are written — for
whoever writes or reviews a page, and is not built into the site.

These documents are the authority on how the site is built. Read the one governing a page before
writing it, and write a new decision here before, or alongside, the change that implements it.

## The kinds of document

**How it works**, in [`design/`](design/index.md). A design document says how a set of pages is
organized and why — which pages it holds, what each carries and in which order — and is read
before writing one of those pages. How the site is published — which branch documents which
version, and which branch a change targets — is there too, in [Publishing](design/publishing.md).

**How the code is written**, in [`standards/`](standards/index.md). A standard holds the rules a
change is held to, one subject each: how a page of the site is written, and how a document of
`docs/` is. A standard reaches an agent through its symlink in `.claude/rules/`, loaded when a file
its `paths` match is read.

**The pages themselves** are under `pages/`, outside `docs/`, and what a documentation review
reads them as is in `.claude/sdlc/review-docs.md`.

## Goals

- **Each reader starts where their task is.** An operator reads Deploy & Operate and a developer
  Integrate, and neither has to read the other's section to finish their task.
- **The documentation says what the server does.** Every key, default, value and refusal a page
  states is checked against the server's code, which is the authority where the two disagree.
- **A page states what a reader can observe or configure.** How the server is built inside stays
  in the server's design documents, so a page does not go stale when the code is refactored.
- **An application integrates through the standards.** SympAuthy has no SDK: the documentation
  shows a standard OpenID Connect library configured against it, so an integrator keeps the tools
  they know.
