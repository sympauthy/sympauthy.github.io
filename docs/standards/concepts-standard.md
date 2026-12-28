---
description: How a concept page is written — the order it explains its notion in, and where a term
  SympAuthy coined is defined.
paths:
  - "pages/concepts/**/*.md"
  - "pages/getting-started/how_it_works.md"
---

# Concepts standard

How a concept page is written — a page of `pages/concepts/`, or
`pages/getting-started/how_it_works.md`, explaining what SympAuthy does to a reader who wants to
understand it. What holds of every page is [the pages standard](pages-standard.md), and this is
read on top of it.

## How a concept page opens

**The first paragraph lets a reader decide whether the page is the one they need.** It explains the
notion at a high level, in words a newcomer to SympAuthy understands, and ends with a short list
of the subjects the page covers.

## The order a concept page goes in

**A concept page goes from high level to low level.** What the notion is and why it exists come
first, then how it behaves, and the edge cases, exceptions and configuration last.

**A section opens with what the reader needs at its level, and puts the detail under a deeper
heading** — a `###` under its `##`, a `####` under its `###`. The depth tells the reader they are
digging deeper, so one who has what they came for skips to the next heading of the same level.

## Terms

**A term a newcomer to SympAuthy would not understand is defined on the concept page that owns the
notion, under a heading of its own.** It is a term this project coined, like a claim ACL's
*door*, and other pages link to that heading.

**A term is defined plainly by what it is before it is used to explain anything.**

## What this standard does not cover

**Which notions get a page of their own.** The Concepts tree in `CLAUDE.md` lists the pages there
are; nothing here says when a notion earns one.

---

← [How the code is written](index.md)
