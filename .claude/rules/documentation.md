---
paths:
  - "pages/**/*.md"
---

# Writing rules for the whole documentation

- Internal links use root-relative paths without `.md` extension: `/reference/configuration`
- A page's folder follows its place in the sidebar. A page in a sidebar group lives in a folder of its own for that
  group, given a short snake_case name for it (`concepts/claims/`, `deploy/run/`, `integrate/beyond_sign_in/`), and
  a page outside any group sits at its section's root. A group led by a page of the same name has that page as the
  folder's `index.md` (`/concepts/claims/`), and the folder's other pages don't repeat the group's name
  (`claims/kinds.md`, not `claims/claim_kinds.md`). A section's `index.md` is its overview, never one of its guides.
- A new page goes at the path the Architecture section of CLAUDE.md lists for it, and into its group in the sidebar
  in `pages/.vitepress/config.ts`. A page CLAUDE.md does not list yet is added there too, in the same change.
- A moved page gets an entry in `pages/.vitepress/redirects.ts` from its old path to its new one, and the entries that
  pointed to its old path are changed to point to the new one, so an old URL is redirected once, straight to where
  the page is now.
- YAML examples should only illustrate the feature they document — do not inject unrelated config keys into existing
  examples. An example is about its own feature, not a complete reference of the object it configures: a new key
  goes into an example only when the example is about it, or into a new example of its own.
- Don't count a set that can grow: write "the doors a token comes through", not "the four token doors", and list
  the members when they matter. A number goes stale the day a member is added, and nothing points at it. Counting a
  set that is closed — the removed keys of a migration, the conditions of one example — is fine.
- A term a newcomer to SympAuthy would not understand — one this project coined, like a claim ACL's *door* — links to
  its definition on the [concept page that owns it](concepts.md) on its first use on every other page.
- A change that only breaks a nightly is not documented as a change. While SympAuthy ships nightly builds only, a
  renamed or removed key, a changed default or a changed behaviour gets no "Upgrading an existing deployment"
  warning, no before/after table and no note that a file still writing the old key is refused: the page states
  what is true now, and the rename goes in the PR description.
- A new section is no longer than the sections around it on the same page. Material with no natural home — log
  lines an operator must act on, with no operations page — is compressed into a small table rather than quoted as
  prose blocks.
- A page states what a reader can observe or configure — a key, a value, a refusal, what the API answers, what
  the exported signals and the log hold — not how the server is built inside. The proxies, listeners and beans
  that produce a behaviour, and work the server does that nothing outside it can see (a span opened but never
  recorded), stay in the server's design documents, even when the code confirms them.
