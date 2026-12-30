---
description: How a guide is written — a page that takes one reader through one task — and what a
  section's overview says.
paths:
  - "pages/getting-started/index.md"
  - "pages/getting-started/run_locally.md"
  - "pages/deploy/*.md"
  - "pages/deploy/database/*.md"
  - "pages/deploy/reverse_proxy/*.md"
  - "pages/deploy/platforms/*.md"
  - "pages/deploy/tls/*.md"
  - "pages/deploy/run/*.md"
  - "pages/integrate/*.md"
  - "pages/integrate/applications/*.md"
  - "pages/integrate/libraries/*.md"
  - "pages/integrate/beyond_sign_in/*.md"
---

# Guides standard

How a guide is written — a page taking one reader through one task: running SympAuthy locally in
Get started, the operator deploying it in Deploy & Operate, the developer of an application
integrating it in Integrate. What a section's overview says is here too. What holds of every page
is [the pages standard](pages-standard.md), and this is read on top of it.

## What a guide does

**A guide states its prerequisites first**: what the reader must have installed, running or
decided before step one.

**A guide goes in numbered steps, each doable with what the steps before it gave.**

**A guide ends with a step that checks it worked**: what the reader runs or opens, and what they
see when it did.

**A guide preparing a part of a production deployment before any server runs, such as its database,
ends with the check its part passes once the server is deployed**, and
links the Deploy guides for the server it needs. It prepares a part before any server runs, so its
check is the one step that waits on a later guide.

**A guide links to Reference for every key it sets, rather than restating the key's table.** It
shows the value the task needs, and the reference page says what else the key accepts.

## What a section's guides cover

**A Deploy & Operate guide takes SympAuthy to production.** Running it on one machine to try it,
or a bare container serving no users, is Get started's: Deploy & Operate links to [Run SympAuthy
locally](../../pages/getting-started/run_locally.md) rather than repeating it.

**A platform has a deploy guide only when it is a way to run SympAuthy in production.** Docker
Compose on one machine behind a proxy is one, and so is Kubernetes with the Helm chart; running the
image by hand with Docker is not, and gets no guide.

## A section's overview

**A section's `index.md` says what the section holds today and what is still to be written.** It
describes no page that does not exist as if it did.

## A page among the guides that is looked up

**`pages/integrate/beyond_sign_in/authorization_webhook.md` is held to [the reference
standard](reference-standard.md) rather than to this one.** It sits among the guides, but a
reader looks it up rather than follows it.

## What this standard does not cover

**What a backend integration guide carries.** The roles it gives and their order are [the backend
integration guides](../design/integration-guides.md)' design document's.

**What a browser integration guide carries.** What the oidc-client-ts page carries is [the browser
integration guides](../design/browser-integration-guides.md)' design document's.

**What the other guides by kind of application carry.** No design document says yet what a guide
to a single-page or a native application carries beyond these rules.

---

← [How the code is written](index.md)
