---
description: How every page of the documentation site under `pages/` is written — where it sits,
  how it links, and what it states.
paths:
  - "pages/**/*.md"
---

# Pages standard

How every page of the SympAuthy documentation site is written — the Markdown under `pages/` that
VitePress builds, whichever section it is in. A concept page, a reference page and a guide each
have a standard of their own, read on top of this one: [the concepts
standard](concepts-standard.md), [the reference standard](reference-standard.md) and [the guides
standard](guides-standard.md). The documents of `docs/` are held to [the documentation
standard](docs-standard.md) instead.

## Where a page sits

**A page's folder follows its place in the sidebar.** A page in a sidebar group lives in a folder
of its own for that group, given a short snake_case name (`concepts/claims/`, `deploy/run/`,
`integrate/beyond_sign_in/`); a page outside any group sits at its section's root.

**A group led by a page of the same name has that page as its folder's `index.md`**
(`/concepts/claims/`). The folder's other pages don't repeat the group's name: `claims/kinds.md`,
not `claims/claim_kinds.md`.

**A section's `index.md` is its overview, never one of its guides.**

**A new page goes at the path the Architecture section of `CLAUDE.md` lists for it, and into its
group in the sidebar in `pages/.vitepress/config.ts`.** A page `CLAUDE.md` does not list yet is
added there too, in the same change.

**A moved page gets an entry in `pages/.vitepress/redirects.ts` from its old path to its new one.**
The entries that pointed to its old path are changed to point to the new one, so an old URL is
redirected once, straight to where the page is now.

## How a page links

**An internal link is root-relative, without the `.md` extension**: `/reference/configuration`.

**A term SympAuthy coined links to its definition on its first use on every page but the one
defining it.** The definition is on the concept page that owns the notion, as [the concepts
standard](concepts-standard.md#terms) holds.

## What a page states

**A page states what a reader can observe or configure** — a key, a value, a refusal, what the API
answers, what the exported signals and the log hold. How the server is built inside — the
proxies, listeners and beans behind a behaviour, and work nothing outside it can see, such as a
span opened but never recorded — stays in the server's design documents, even when the code
confirms it.

**A page says SympAuthy grants scopes, and leaves what a scope allows to the application that
checks it.** SympAuthy decides permissions only for its own administration, through the scopes its
Admin and Client APIs check: a page about an application's own API names the scopes its tokens
hold, never a permission SympAuthy enforces there.

**A page states what the version its branch documents does, and a change between releases is not
documented as a change on the page.** That version is the one
[publishing](../design/publishing.md#what-each-branch-documents) gives its branch; a renamed or
removed key, a changed default or a changed behaviour gets no *Upgrading an existing deployment*
warning, no before/after table and no note that a file still writing the old key is refused. The
rename goes in the pull request's description, and what changed between two releases in the
server's [release notes](https://github.com/sympauthy/sympauthy/tree/main/docs/release-notes).

**A page names the latest release's version as `%sympauthy.version%`**, in its prose, its commands,
its files and the log lines where the server logs its own release, and in its body alone, never its
frontmatter or a snippet it imports; `pages/.vitepress/versions.ts` holds the value. On a version
branch it stays the latest release's until the branch's last commit, as
[publishing](../design/publishing.md#releasing-a-versions-pages) says; a log line holding another
version, such as a schema's or a nightly build's, keeps its placeholder `vX.Y.Z`.

**A set that can grow is not counted.** Write *the doors a token comes through*, not *the four
token doors*, and list the members where they matter; a closed set — the removed keys of a
migration, the conditions of one example — may be counted.

## A technology beside SympAuthy

**How SympAuthy works with one technology beside it — a client library, a container platform, a
reverse proxy, a secret store, a database — is written only on a page about that technology.**
Every other page states what holds whichever one the reader runs, in the terms of SympAuthy and of
the standards, so that it can be carried out with any. A reverse proxy guide says what the proxy
must do — forward the host, terminate TLS, set the address header — and the nginx configuration
that does it is on nginx's page.

**A database's page states the versions of it SympAuthy runs on**: the lowest it supports, and those
the server is tested against, both read from the server's code and tests. State them under the
page's prerequisites, before its first step.

**A page about a technology names it in its title, and links to the generic page it applies**:
*Deploy with Docker Compose*, *Micronaut Security*. The generic page links to each technology page
written for it, and shows none of their configuration, commands or files, not even as an example.

**A Reference page names a technology where it is a value a key accepts.** The proxies
`advanced.security-context.ip` takes are listed, each with what it must do, on the page of that
key.

**The framework the server is built on is not a technology beside it.** A key or variable the
server reads through it, such as `MICRONAUT_CONFIG_FILES` or `r2dbc`, is SympAuthy's own
configuration, and is written wherever a page needs it.

## Examples and sections

**A YAML example illustrates only the feature it documents.** It is not a complete reference of
the object it configures: a new key goes into an example only when the example is about it, or
into a new example of its own.

**A new section is no longer than the sections around it on the same page.** Material with no
natural home, such as log lines an operator must act on with no operations page to hold them, is
compressed into a small table rather than quoted as prose blocks.

## What this standard does not cover

**The pages no other standard governs.** The homepage, `pages/index.md`, and the Testcontainers
pages under `pages/integrate/test/` are held to this standard alone.

**The site's configuration and theme.** Nothing here governs `pages/.vitepress/` beyond the
sidebar entry and the redirect a page's place calls for.

---

← [How the code is written](index.md)
