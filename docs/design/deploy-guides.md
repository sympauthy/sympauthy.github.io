# The Deploy & Operate guides

The Deploy & Operate section, under `pages/deploy/`, takes the operator from a SympAuthy they have
never run to one serving their users in production, and then keeps it running. This document says
which guides the section holds, the order they come in, and what each one carries and leaves to
Reference. How a guide is written is [the guides standard](../standards/guides-standard.md)'s; the
monitoring pages under `pages/deploy/run/monitoring/` are reference pages, held to [the reference
standard](../standards/reference-standard.md), and this document does not shape them.

## The order of the section

**The guides follow a deployment's own order: what it is made of, what production asks of it,
deploying it on a platform, running it.** What production asks is the production checklist, the
secrets guide, and the database, reverse proxy and TLS at the server groups. Each sidebar group is a
folder — `database/`, `reverse_proxy/`, `tls/`, `platforms/`, `run/` — and the section starts and
ends in production: running SympAuthy to try it is [Get
started](../../pages/getting-started/run_locally.md)'s, as [the guides
standard](../standards/guides-standard.md#what-a-sections-guides-cover) holds.

**[What a deployment is made of](../../pages/deploy/components.md) comes first, and gathers the
values the later guides ask for.** The configuration of a deployment is spread over many Reference
pages, and an operator meeting a value for the first time halfway through a guide stops there to
go and get it. Gathering the public URL, the database and the proxy up front lets the production
and deploy guides be followed straight through. It also carries what every platform needs to know
of the server: the image and the version to deploy, the port, how the configuration reaches it,
and that it keeps nothing on its own disk.

**Going to production prepares, and deploying puts it together.** The production guides write the
configuration and prepare the parts around the server for any platform. A deploy guide then
starts the server on its platform with what they prepared, so the operator writes one
configuration and deploys it once, rather than installing a server and changing it afterwards.
Where each production guide's check sits is [the guides
standard](../standards/guides-standard.md#what-a-guide-does)'s; the deploy guide ends with the
checklist's checks, then sends the reader to the check of each other production guide.

## What each group carries

**Deploy holds one guide per platform SympAuthy runs on in production.** [Deploy with Docker
Compose](../../pages/deploy/platforms/docker_compose.md) runs it with PostgreSQL on one machine,
behind the proxy, and [Deploy on Kubernetes](../../pages/deploy/platforms/kubernetes.md) installs it
with its Helm chart; another platform gets a guide of its own beside them, never a variant inside
one.

**Every guide deploys the latest release from `ghcr.io/sympauthy/sympauthy`, pinned to its
version.** A release's version tags stay where it published them, while `latest` moves to each new
release, so a deployment pinned to the version runs what its operator chose until they upgrade.
The Kubernetes guide pins the chart's version, which names the server release it installs. The
nightly build is for trying what is not released yet: its builds are deleted and its migrations
edited in place, so [What a deployment is made of](../../pages/deploy/components.md) names it in one
paragraph, with the copy into a registry of the operator's that running it takes, and no guide
deploys it.

**A platform's guide carries what the production guides ask of that platform.** The production
guides are written for any platform, as [the pages
standard](../standards/pages-standard.md#a-technology-beside-sympauthy) holds, so the database
Compose creates, how a proxy reaches the Compose service and how Compose passes a secret are in
[Deploy with Docker Compose](../../pages/deploy/platforms/docker_compose.md), and the production
guides link there. An operator on one platform then finds all of it on that platform's page.

**[The production checklist](../../pages/deploy/checklist.md) is the one page naming
every key a production deployment sets, in the order to set it.** Each step names its keys and links
their Reference, and sends the reader to the guide covering the step where one exists. It is checked
against the server's code, not against the Reference pages: a key it lists as required is one a
server missing it reports itself unready for.

**Each other production guide covers one part a deployment adds around the server**: the
[database](../../pages/deploy/database/index.md), the [reverse
proxy](../../pages/deploy/reverse_proxy/index.md) and the
[secrets](../../pages/deploy/secrets.md). Each says what the operator does outside
SympAuthy — creating a role, writing a proxy's configuration, storing a
secret — which no Reference page says, and links Reference for the keys it sets.

**A guide says what any technology of its kind must do, and the configuration of one is a page
under it.** The generic guide is its folder's `index.md`, and the page of each technology sits
beside it, as [Put nginx in front](../../pages/deploy/reverse_proxy/nginx.md) does under
the reverse proxy guide: the operator reads what their proxy must do, then copies their proxy's
configuration.

**The database and the reverse proxy are each a group of their own, because each gains a page per
technology.** A proxy, such as Traefik, and a database the server comes to support, or one
compatible with PostgreSQL, each get a page beside the guide, which does not change for them. So
the database guide says what any database must be, and [Prepare
PostgreSQL](../../pages/deploy/database/postgresql.md) gives PostgreSQL's commands and URL, even
while PostgreSQL is the one database a production deployment runs on.

**Run opens with [signing in as the first
administrator](../../pages/deploy/run/first_administrator.md)**, the first thing an operator does
with a deployed server, whatever its platform.

**The reverse proxy guide has the operator choose where TLS ends, and says what protects the hop
past it.** Every deployment writes `server.ssl.termination`, and the server ships no value for it,
so the guide is where `proxy` and `server` are set against each other: at the proxy, everything a
user proves crosses the hop to the server in the clear, and [RFC 9700
§4.13](https://www.rfc-editor.org/rfc/rfc9700.html#section-4.13) accepts that only while the hop is
protected against eavesdropping, injection and replay. So the guide keeps `proxy` to the same
machine, a private network nothing else joins, or a hop a tunnel or a service mesh encrypts, and
sends every other deployment to TLS at the server, re-encrypted or passed through, rather than
assuming a network only the two of them share. A tunnel or a mesh is the operator's to run, so the
guide names it and leaves its setup to the tool's own documentation.
A Kubernetes cluster is where that assumption fails: every pod reaches every other by default, and
a NetworkPolicy does nothing without a network plugin enforcing it. The value each guide writes is
shown where it writes it, and the [production checklist](../../pages/deploy/checklist.md) names
it among every other key.

**TLS at the server is a group of its own, beside the reverse proxy**, because it is the server's
part, whichever proxy is in front: [Serve HTTPS from SympAuthy](../../pages/deploy/tls/index.md)
says what any deployment ending TLS at the server writes, mounts and checks, and what the server
does with a renewal it cannot serve. The tool that issues and renews the certificate is a
technology, so its configuration is a page beside the guide, as [Serve a cert-manager
certificate](../../pages/deploy/tls/cert_manager.md) is for cert-manager on Kubernetes: it shows the
values that have the chart render the `Certificate`, says what cert-manager decides for it — the key,
the lifetime and the renewal — and checks that a renewal is served, and links cert-manager's own
documentation for its issuers. A proxy's half of re-encryption, checking the server's certificate,
is on that proxy's page, as nginx's is; on Kubernetes, the gateway's half is the Kubernetes guide's,
since the chart renders it from the values that guide writes.

## The Kubernetes guide documents the Helm chart

**The Kubernetes guide installs the released chart, `sympauthy/sympauthy`, and shows no manifest of
SympAuthy's own objects.** The chart is the one way they are installed, and its own checks render
its examples on every release; a manifest on the page would be a second copy no chart release
updates, and a variant inside a platform's guide. The guide shows the values it sets, and links the
chart's `values.yaml` and examples at the tag of the chart version it pins, as the reference of each
value: the [guides standard](../standards/guides-standard.md#what-a-guide-does) has a guide link
Reference rather than restate a key's table, and the chart's reference is its own.

**Its steps follow the chart's main path**: a Gateway API implementation re-encrypting to the server,
which answers HTTPS with a certificate cert-manager issues, checked against a private authority a
trust-manager bundle writes, and a NetworkPolicy admitting only the gateway's pods. That is where the
reverse proxy guide sends a cluster. An Ingress controller and a service mesh are named outside the
steps, the Ingress by a link to the chart's example, since a controller's configuration belongs on a
page about that controller.

**The secrets reach the server as a Secret of the operator's, named by `existingSecret`**, the
second configuration file of the secrets guide. The chart lets a deployment set no environment
variable of its own on the server, so the secret keys move out of the configuration file rather
than stay behind as placeholders. Rendering them from the values instead would put them in a values file and in the
Helm release, beside the configuration the secrets guide keeps them apart from.

**On Kubernetes, `/health` is read on the chart's management port.** The chart moves the server's
management endpoints to a port in plain HTTP that its Service does not publish, so `/health` is not
answered through the public URL. The Kubernetes guide says once how to read it, through a port
forward; every sentence of Deploy & Operate that has `/health` answered on the server's port, or
through the public URL, gains one line sending a Kubernetes operator there. That line names no key:
the server does not promise the one the chart moves the endpoints with.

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

- **The chart version the Kubernetes guide pins.** It is written on the page, not in
  `pages/.vitepress/versions.ts`, which holds the server's release alone, so a chart release moves
  it by hand.
- **A page per Gateway API implementation or ingress controller**, each written when one is asked
  for; the Kubernetes guide leaves the gateway's own configuration to its documentation.
- **A monitor reading `/health` inside the cluster**, which the chart's NetworkPolicy keeps out
  until [sympauthy-helm#7](https://github.com/sympauthy/sympauthy-helm/issues/7) admits one.
- **Passing TLS through with nginx**, which takes its `stream` module rather than the server
  block its page gives. Its page shows re-encryption alone.
- **Upgrading** from one release to the next, in
  [#162](https://github.com/sympauthy/sympauthy.github.io/issues/162); until then What a deployment
  is made of says that moving to a newer release is an upgrade, and says no more.
- **Data retention and troubleshooting**, each its own page under `pages/deploy/run/`, and its own
  issue.
- **The PostgreSQL versions SympAuthy supports.** Its page names the version the server is tested
  against; the range it supports is the server's to declare, in
  [sympauthy/sympauthy#940](https://github.com/sympauthy/sympauthy/issues/940).
- **PostgreSQL-compatible databases**, such as Amazon Aurora PostgreSQL, in
  [#181](https://github.com/sympauthy/sympauthy.github.io/issues/181).
- **Sizing the database's connections.** The database guide counts them as the server opens them
  today, one per statement or transaction; how a pool is sized is written once the server pools its
  connections.

---

← [How it works](index.md)
