# The Deploy & Operate guides

The Deploy & Operate section, under `pages/deploy/`, takes the operator from a SympAuthy they have
never run to one serving their users in production, and then keeps it running. This document says
which guides the section holds, the order they come in, and what each one carries and leaves to
Reference. How a guide is written is [the guides standard](../standards/guides-standard.md)'s; the
monitoring pages under `pages/deploy/run/monitoring/` are reference pages, held to [the reference
standard](../standards/reference-standard.md), and this document does not shape them.

## The order of the section

**The guides follow a deployment's own order: what it is made of, installing it, going to
production, running it.** Each sidebar group is a folder — `install/`, `production/`, `run/` —
and a reader who stops at the end of a group holds a server that works at that stage: installed, it
answers on `localhost`; through production, it serves users at its public URL.

**[What a deployment is made of](../../pages/deploy/components.md) comes first, and gathers the
values the later guides ask for.** The configuration of a deployment is spread over many Reference
pages, and an operator meeting a value for the first time halfway through an install stops there to
go and get it. Gathering the public URL, the database and the proxy up front lets the install and
production guides be followed straight through.

**Installing gives a server on one machine, and going to production changes it in place.** [Install
with Docker Compose](../../pages/deploy/install/docker_compose.md) is the one guide whose files are
copied as-is, and it runs on `http://localhost:8080`, so it can be checked before anything public
exists. The production guides then change that same configuration — the public URL, the proxy, the
secrets — rather than starting another one, so the operator never has two setups to reconcile.

## What each group carries

**Install says how SympAuthy runs, not how it is configured.** [Run the container
image](../../pages/deploy/install/container_image.md) carries what every container platform
needs — the image and how to keep the build tested, the port, how the configuration reaches the
server, what to keep — and Docker Compose is one platform put together from it. A platform of its
own, such as Kubernetes, gets a guide of its own beside them, never a variant inside one.

**[The production checklist](../../pages/deploy/production/checklist.md) is the one page naming
every key a production deployment sets, in the order to set it.** Each step names its keys and links
their Reference, and sends the reader to the guide covering the step where one exists. It is checked
against the server's code, not against the Reference pages: a key it lists as required is one a
server missing it reports itself unready for.

**Each other production guide covers one part a deployment adds around the server**: the
[database](../../pages/deploy/production/database.md), the [reverse
proxy](../../pages/deploy/production/reverse_proxy.md), the
[secrets](../../pages/deploy/production/secrets.md) and the [first
administrator](../../pages/deploy/production/first_administrator.md). Each says what the
operator does outside SympAuthy — creating a role, writing a proxy's configuration, storing a
secret — which no Reference page says, and links Reference for the keys it sets.

**Every value a guide states was observed on a running server.** A guide is followed by someone
with no way to tell a wrong command from their own mistake, so its example configurations, log lines
and answers come from running them against the published image, and a statement about what the
server does is checked against its code.

## What implements it

**The pages under `pages/deploy/`, and the `/deploy/` sidebar in `pages/.vitepress/config.ts`,
which gives the groups in the order above.** A new guide goes into the folder of its group and into
that group of the sidebar, at the path the Architecture section of `CLAUDE.md` lists for it, and the
section's overview, `pages/deploy/index.md`, lists it.

## What this document does not settle

- **Kubernetes.** Its guide waits for the deployment pattern to be settled and the Helm chart,
  `sympauthy-helm`, updated to it; the page then documents that chart.
- **Upgrading.** Written once releases replace nightly builds; until then the container image guide
  keeps the build tested and says no more.
- **Data retention and troubleshooting**, each its own page under `pages/deploy/run/`, and its own
  issue.
- **Sizing the database's connections.** The database guide counts them as the server opens them
  today, one per statement or transaction; how a pool is sized is written once the server pools its
  connections.

---

← [How it works](index.md)
