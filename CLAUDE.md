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

- `pages/.vitepress/config.ts` — VitePress configuration: site metadata, nav bar, sidebar structure.
- `pages/.vitepress/redirects.ts` — The old path → new path of every page moved since the split into sections, applied from the 404 page, and the old anchor → new anchor of a page whose steps were renumbered, applied from that page.
- `pages/.vitepress/versions.ts` — The version of the server's latest release, which a page names as `%sympauthy.version%`.
- `pages/` — All documentation pages as `.md` files, in five sections, each with its own sidebar and an `index.md` that is
  its overview. A sidebar group is a folder, as `docs/standards/pages-standard.md` sets out. A group shows in the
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
    - `components.md` — What a deployment is made of
    - `checklist.md` — Production checklist: every key a production deployment sets
    - `secrets.md` — Keep secrets out of the configuration
    - `database/` — Database: `index.md`, what any database must be; `postgresql.md`, its commands and URL for
      PostgreSQL. A PostgreSQL-compatible database, or another the server comes to support, gets a page beside it
    - `reverse_proxy/` — Reverse proxy: `index.md`, what any proxy must do; `nginx.md`, its configuration for nginx.
      Another proxy, such as Traefik, gets a page beside it
    - `tls/` — TLS at the server: `index.md`, serving HTTPS from the server's own certificate and picking up its
      renewals; `cert_manager.md`, the Kubernetes configuration for a certificate cert-manager issues. Another tool
      that issues and renews a certificate gets a page beside it
    - `platforms/` — Deploy: `docker_compose.md`, and `kubernetes.md` *(planned)* once the Kubernetes deployment
      pattern is settled and the Helm chart updated to it
    - `run/` — Run
      - `first_administrator.md` — Sign in as the first administrator
      - `monitoring/` — Health, telemetry, logs, metrics and traces
      - `retention.md`, `upgrading.md`, `troubleshooting.md` *(planned)*
  - `integrate/` — Integrate: guides for the developer of an application that signs its users in through SympAuthy
    - `plan.md` — Plan your integration: what to ask the operator for
    - `applications/` — By kind of application: `api.md`, protecting an API with the access tokens SympAuthy issues;
      `web_app.md`, `single_page_app.md`, `native_app.md`, `machine_to_machine.md` *(planned)*
    - `libraries/` — Libraries: `index.md`, the settings any OpenID Connect library needs; `micronaut_security.md`,
      its configuration for Micronaut Security; `oidc_client_ts.md`, its configuration for oidc-client-ts in a browser
      application. SympAuthy has no SDK of its own: a library page covers a standard OpenID Connect library, and one
      is added when someone asks for it.
    - `beyond_sign_in/` — Beyond sign-in: `authorization_webhook.md`, the webhook an application's backend answers to
      grant scopes; `security_events.md`, the endpoint that receives the Shared Signals events SympAuthy pushes, and
      reading its stream; `client_api.md`, the guide to reading and updating users through the Client API;
      `sign_out.md`, signing a user out and receiving back-channel logout; `custom_ui.md` *(planned)*
    - `test/` — Test: `testcontainers/`, the module integrators use to test against SympAuthy
  - `reference/` — Reference: what is looked up rather than read through
    - `configuration/` — Configuration, split by concern (database, mail, client, authorization, etc.). Each page covers
      one topic; the `index.md` is the overview with links to sub-pages.
    - `api/` — The Flow, Client and Admin APIs, and their collections
    - `expressions/` — The expression language and its functions
    - `oauth2_compatibility.md`, `security.md`, `branding_assets.md`, `well-known_providers.md`

## Documentation of this repository

`docs/` is the authority on how the site is built, and is not built into it; start at `docs/index.md`. It holds two
kinds: *How it works* in `docs/design/`, a design document per set of pages saying how it is organized and why, and
*How the code is written* in `docs/standards/`, a standard per subject holding the rules a page or a document of
`docs/` is written to. Read the document governing a change before the pages it governs. Each standard reaches an
agent through its symlink in `.claude/rules/`, loaded when a file its `paths` match is read, so a rule one of them
states is not repeated here.

Verify the build succeeds (`npm run docs:build`) after making changes.

## Checking an External Link

**An external link keeps its anchor.** On a long page the anchor is what takes the reader to the part of the
documentation that answers them, so an anchor that cannot be confirmed from the terminal is not dropped as if it did
not exist. Open the page in a browser and read the `id` of its headings; drop or change the anchor only when the
page has no such section.

## Reviewing the Documentation

What a documentation review, such as `sdlc:review-docs`, needs to know about this project is in
`.claude/sdlc/review-docs.md`, the file that skill reads: where the server's code is, the readers a review reads the
documentation as — a SympAuthy developer, two operators and an integrator, each with the section they read first —
and the findings it drops.

## Which Branch a Change Targets

**`main` documents the latest released version of each project, and is deployed on every push.** A
change documenting a version not yet released targets that version's branch, `<project>/X.Y.Z` —
`sympauthy/0.6.0`, `testcontainers/0.11.0` — named like its issue's milestone; start the working
branch from it, and create it from `main` if it does not exist yet. Every other change targets `main`:
a correction to what is released, the site itself, `docs/`. After a merge into `main`, merge `main`
into each open version branch. How each step is done, and how a version's branch reaches `main` at its
release, is `docs/design/publishing.md`.

## Merging a Pull Request

Merge a pull request into `main` or into a version branch with **squash**, and clean up afterwards:

```sh
gh pr merge <number> --squash --delete-branch   # deletes the remote and local branch
git checkout main
git pull
```

`--delete-branch` removes the local branch too, so the only step left is returning to `main` and
pulling the squashed commit. Do not leave the merged branch behind on the remote.

A version branch merged into `main` at its release is the exception: it is merged with `--merge`, not
squashed, as `docs/design/publishing.md` says.
