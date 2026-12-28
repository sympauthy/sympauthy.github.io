# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Documentation site for SympAuthy, an open-source authentication & authorization server. Built with VitePress (v2 alpha).

## Commands

- `npm run docs:dev` — Start dev server with hot-reload (default: http://localhost:5173)
- `npm run docs:build` — Build for production (output: `pages/.vitepress/dist`)
- `npm run docs:preview` — Preview production build locally

Requires Node.js 24 LTS (see `.nvmrc`). Use `nvm install && nvm use` if using nvm.

## Architecture

This is a pure documentation site — no application code, no tests. All content is Markdown processed by VitePress.

- `pages/.vitepress/config.ts` — VitePress configuration: site metadata, nav bar, sidebar structure. **When adding a new page, you must add it to the sidebar config here.**
- `pages/.vitepress/redirects.ts` — The old path → new path of every page moved since the split into sections, applied from the 404 page. A page moved again gets an entry here, and the entries that pointed to its old path point to its new one.
- `pages/` — All documentation pages as `.md` files, in five sections, each with its own sidebar and an `index.md` that is
  its overview. **A sidebar group is a folder**, as `.claude/rules/documentation.md` sets out. A group shows in the
  sidebar once it holds a page. The tree below is the full target; a page marked *(planned)* does not exist yet, and
  goes at the path shown here when it is written.
  - `getting-started/` — Get started
    - `index.md` — Pick your path: sends the operator to Deploy & Operate and the developer to Integrate
    - `run_locally.md` — Runs SympAuthy and PostgreSQL with Docker
    - `first_app.md` — Signs a user in from a first application *(planned)*
    - `how_it_works.md` — The parties involved and what happens when a user signs in
  - `concepts/` — Concepts: what SympAuthy does
    - `clients/` — Clients & Audiences: `audience.md`, `client.md`
    - `authentication/` — Authentication: `index.md`, `interactive_flow.md`
    - `accounts/` — User Accounts: `invitation.md`, `end-user_management.md`
    - `authorization/` — Authorization: `scope.md`, `consent.md`, `user_authorization.md`, `client_authorization.md`,
      `delegation.md`
    - `claims/` — Claims: `index.md`, `kinds.md`, `access.md`
    - `grants/` — Grants & Tokens: `grant.md`, `tokens.md`
    - `branding.md` — Branding
  - `deploy/` — Deploy & Operate: guides for the operator who runs SympAuthy
    - `components.md` — What a deployment is made of *(planned)*
    - `install/` — Install *(planned)*: `docker_compose.md`, `container_image.md`, and `kubernetes.md` once the
      Kubernetes deployment pattern is settled and the Helm chart updated to it
    - `production/` — Go to production *(planned)*: `checklist.md`, `database.md`, `reverse_proxy.md`, `secrets.md`,
      `first_administrator.md`
    - `run/` — Run
      - `monitoring/` — Health, telemetry, logs, metrics and traces
      - `retention.md`, `upgrading.md`, `troubleshooting.md` *(planned)*
  - `integrate/` — Integrate: guides for the developer of an application that signs its users in through SympAuthy
    - `plan.md` — Plan your integration: what to ask the operator for
    - `applications/` — By kind of application *(planned)*: `web_app.md`, `single_page_app.md`, `native_app.md`,
      `machine_to_machine.md`, `api.md` (protecting an API)
    - `libraries/` — Libraries: `index.md`, the settings any OpenID Connect library needs; `micronaut_security.md`,
      its configuration for Micronaut Security; `oidc_client_ts.md` *(planned)*. SympAuthy has no SDK of its own: a
      library page covers a standard OpenID Connect library, and one is added when someone asks for it.
    - `beyond_sign_in/` — Beyond sign-in: `authorization_webhook.md`, the webhook an application's backend answers to
      grant scopes; `sign_out.md`, `client_api.md`, `security_events.md`, `custom_ui.md` *(planned)*
    - `test/` — Test: `testcontainers/`, the module integrators use to test against SympAuthy
  - `reference/` — Reference: what is looked up rather than read through
    - `configuration/` — Configuration, split by concern (database, mail, client, authorization, etc.). Each page covers
      one topic; the `index.md` is the overview with links to sub-pages.
    - `api/` — The Flow, Client and Admin APIs, and their collections
    - `expressions/` — The expression language and its functions
    - `oauth2_compatibility.md`, `security.md`, `branding_assets.md`, `well-known_providers.md`

## Design

`docs/design/` holds the repository's own design documents: how a set of pages is organized and why, read before
writing one of those pages. `docs/` is not built into the site.

- `docs/design/integration-guides.md` — the roles a backend plays against SympAuthy, the order every backend
  integration guide gives them in, and what a library page and a guide by kind of application each carry

## Writing Conventions

The writing rules live in `.claude/rules/`, one file per scope, each loaded for the pages its `paths` cover:

- `.claude/rules/documentation.md` — every page under `pages/`
- `.claude/rules/reference.md` — `pages/reference/`, `pages/deploy/run/monitoring/` and
  `pages/integrate/beyond_sign_in/authorization_webhook.md`
- `.claude/rules/concepts.md` — `pages/concepts/` and `pages/getting-started/how_it_works.md`
- `.claude/rules/guides.md` — the guides and section overviews: `pages/getting-started/index.md`,
  `pages/getting-started/run_locally.md`, and the pages of `pages/deploy/` and `pages/integrate/` outside
  `run/monitoring/` and `test/`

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
