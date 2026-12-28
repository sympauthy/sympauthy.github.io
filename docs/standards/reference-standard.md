---
description: How a reference page is written — the shape of a configuration page, what a key's
  description says, and how a log line is described.
paths:
  - "pages/reference/**/*.md"
  - "pages/deploy/run/monitoring/**/*.md"
  - "pages/integrate/beyond_sign_in/authorization_webhook.md"
---

# Reference standard

How a reference page is written — a page a reader looks a value up in rather than reads through:
the pages of `pages/reference/`, the monitoring pages under `pages/deploy/run/monitoring/`, and
`pages/integrate/beyond_sign_in/authorization_webhook.md`. What holds of every page is [the pages
standard](pages-standard.md), and this is read on top of it.

## Configuration pages

The pages of `pages/reference/configuration/` are quick-reference pages: an operator scans the
table for the key they need.

**A configuration page is an H1, a short intro, a `## section` table per configuration prefix and
an `## Example`.**

**Context that matters to every key goes in the intro under the title**, such as *these headers
are always allowed and cannot be removed*. It never goes in a `:::details` or another collapsible
block.

**A table lists its keys in alphabetical order.**

**A key's behaviour goes in its row's Description cell** — caveats such as replace-not-extend,
validation rules, defaults — rather than in a `### key` prose subsection of its own.

**A Description cell says what the key sets, not what the behaviour costs.** What an end-user
observes, what a request is refused with and what happens to existing state when the value
changes belong on the concept page for the notion and on `pages/reference/security.md`, even when
accurate and wanted.

**That a key is required is said by the `Required` column, and what a valid value is by a short
constraint in its Description**, such as *must be greater than zero*. No prose says a key is
required with no fallback, that a deployment missing it gets `config.missing`, or which
`config.*` code a bad value is refused with.

**A log line is described by what it means and what to do about it**, with today's cases as
examples rather than a list. It is never quoted in the server's wording, which evolves and gains
cases.

## What this standard does not cover

**The shape of the other reference pages.** Only a configuration page has a set shape here; the
API, expression and monitoring pages, and the authorization webhook's, have none beyond the pages
standard's.

---

← [How the code is written](index.md)
