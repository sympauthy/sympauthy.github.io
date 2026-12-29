# How it works

A design document says how a set of pages of the site is organized and why: which pages it holds,
what each carries, in which order, and what it leaves to other pages. It is read before writing one
of those pages, and written to [the design documentation
standard](../standards/docs-design-standard.md). The rules every page is held to are in [How the
code is written](../standards/index.md).

- **[The Deploy & Operate guides](deploy-guides.md)** — the order the operator's guides come in,
  from what a deployment is made of to running it in production, and what each group carries.
- **[The backend integration guides](integration-guides.md)** — the roles a backend plays against
  SympAuthy, the order every backend integration guide gives them in, and what a library page, a
  guide by kind of application, the Client API guide and the sign-out guide each carry.
- **[The browser integration guides](browser-integration-guides.md)** — what the oidc-client-ts
  page carries for an application whose code runs in the browser, and the client it configures.

The site as a whole has one document of its own, which describes no set of pages:

- **[Publishing](publishing.md)** — which branch documents which version of the server and of the
  Testcontainers module, the branch a pull request targets, and when the site is deployed.

---

← [Documentation](../index.md)
