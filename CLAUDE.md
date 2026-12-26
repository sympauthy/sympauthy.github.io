# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Documentation site for SympAuthy, an open-source authentication & authorization server. Built with VitePress (v2 alpha).

## Commands

- `npm run docs:dev` — Start dev server with hot-reload (default: http://localhost:5173)
- `npm run docs:build` — Build for production (output: `docs/.vitepress/dist`)
- `npm run docs:preview` — Preview production build locally

Requires Node.js 24 LTS (see `.nvmrc`). Use `nvm install && nvm use` if using nvm.

## Architecture

This is a pure documentation site — no application code, no tests. All content is Markdown processed by VitePress.

- `docs/.vitepress/config.ts` — VitePress configuration: site metadata, nav bar, sidebar structure. **When adding a new page, you must add it to the sidebar config here.**
- `docs/.vitepress/redirects.ts` — The old path → new path of every page moved by the split into sections, applied from the 404 page. A page moved again gets an entry here.
- `docs/` — All documentation pages as `.md` files, organized into five sections, each with its own sidebar:
  - `getting-started/` — Get started: the `index.md` sends each reader to their path; `run_locally.md` runs SympAuthy with Docker; `how_it_works.md` introduces the parties involved
  - `concepts/` — What SympAuthy does (authentication, tokens, scopes, claims, consent, etc.)
  - `deploy/` — Deploy & Operate: guides for the operator who runs SympAuthy
    - `deploy/monitoring/` — Health, telemetry, logs, metrics and traces
  - `integrate/` — Integrate: guides for the developer of an application that signs its users in through SympAuthy
    - `integrate/authorization_webhook.md` — The webhook an application's backend answers to grant scopes
    - `integrate/testcontainers/` — The testcontainers module integrators use to test against SympAuthy
  - `reference/` — What is looked up rather than read through (APIs, configuration, expressions, security, OAuth2 compatibility)
    - `reference/configuration/` — Configuration documentation, split by concern (database, mail, client, authorization, etc.). Each page covers one topic; the `index.md` is the overview with links to sub-pages.

## Writing Conventions

The writing rules live in `.claude/rules/`, one file per scope, each loaded for the pages its `paths` cover:

- `.claude/rules/documentation.md` — every page under `docs/`
- `.claude/rules/reference.md` — `docs/reference/`, `docs/deploy/monitoring/` and `docs/integrate/authorization_webhook.md`
- `.claude/rules/concepts.md` — `docs/concepts/` and `docs/getting-started/how_it_works.md`
- `.claude/rules/guides.md` — the guides and section overviews: `docs/getting-started/index.md`, `docs/getting-started/run_locally.md`, `docs/deploy/*.md` and `docs/integrate/*.md`

Verify the build succeeds (`npm run docs:build`) after making changes.

## Reviewing the Documentation

What a documentation review, such as `sdlc:review-docs`, needs to know about this project is in
`.claude/sdlc/review-docs.md`, the file that skill reads: where the server's code is, the readers a review reads the
documentation as — a SympAuthy developer, two operators and an integrator, each with the section they read first —
and the findings it drops.

## Merging a Pull Request

Merge with **squash**, and clean up afterwards:

```sh
gh pr merge <number> --squash --delete-branch   # deletes the remote and local branch
git checkout main
git pull
```

`--delete-branch` removes the local branch too, so the only step left is returning to `main` and
pulling the squashed commit. Do not leave the merged branch behind on the remote.
