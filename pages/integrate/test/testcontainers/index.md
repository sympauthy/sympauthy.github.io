# Testcontainers

`testcontainers-sympauthy` is a [Testcontainers](https://testcontainers.com) module that runs a
real SympAuthy server inside a Docker container so it can be driven from JVM unit and integration
tests. Instead of mocking an OAuth 2.1 / OpenID Connect provider, your tests point at a genuine
SympAuthy instance — issuer, discovery document, token endpoint and all — started fresh per test.

It also ships a **browser-free driver for SympAuthy's
[interactive flow](/concepts/authentication/interactive_flow#what-is-an-interactive-flow)**: sign-up, sign-in,
claim collection, confirmation and TOTP multi-factor steps can be scripted from test code to obtain
real authorization codes and tokens end-to-end, without a headless browser.

It is a test-only dependency published to GitHub Packages — see
[Getting started](/integrate/test/testcontainers/getting_started) to install it.

## Minimal by default

Out of the box the container is **minimal**: it runs SympAuthy's `default`
[Micronaut environment](/reference/configuration/environments) against an in-memory H2 database and
pins the issuer to a host-reachable `http://localhost:<port>`. Password authentication, claims, the
`admin` environment, mail, clients, providers and MFA are all **opt-in** — you enable exactly what a
test needs. The [`auth.issuer`](/reference/configuration/authorization#auth) and
[`urls.root`](/reference/configuration/#urls) settings are always pinned by the container, whatever
a test sets, so the issuer stays reachable from test code running outside the container.

The container also writes [`server.ssl.termination`](/reference/configuration/server#server-ssl)
`none` in a config file of its own: TLS ends nowhere, so the server answers plain HTTP and accepts
the `http` issuer and root URL the container pins. Without a value, the server would answer as
though it served HTTPS itself. Unlike the issuer and root URL, `none` is a default: a test's own
config file or property override can name another value, though an environment cannot, as
[Precedence](/integrate/test/testcontainers/configuration#precedence) explains. The container starts
only with `none`, however: under any other value the server refuses its `http` issuer and root URL.

## Requirements

| Requirement       | Minimum version                                                                        |
|-------------------|----------------------------------------------------------------------------------------|
| Java (JDK)        | 17 or newer                                                                             |
| Testcontainers    | 2.0.0 or newer (2.x line)                                                               |
| JUnit             | 5 (Jupiter) — optional; the container can also be driven with a manual lifecycle       |
| Container runtime | Docker, or a Testcontainers-supported alternative (Podman, Colima, Rancher Desktop, …) |

- **Java 17** is the module's compilation target — the lowest JVM supported by the Testcontainers
  2.x line, chosen for the widest compatibility on that line.
- **Testcontainers 2.x** is required: the 2.0 release relocated packages
  (`org.testcontainers.containers.*` → `org.testcontainers.<module>.*`) and dropped JUnit 4, so the
  module is not compatible with the 1.x line.
- A running **Docker** (or compatible) engine must be available on the machine executing the tests.

## Documentation pages

- [Getting started](/integrate/test/testcontainers/getting_started) — install the library and start your first container.
- [Configuration](/integrate/test/testcontainers/configuration) — property overrides, environments, config files, and datasource.
- [Interactive Flow](/integrate/test/testcontainers/interactive_flow) — drive the login flow to a code and tokens without a browser.
- [Clients](/integrate/test/testcontainers/clients) — declare the public or confidential client a flow runs against.
- [Multi-factor Authentication](/integrate/test/testcontainers/mfa) — enable TOTP MFA and answer confirm and challenge steps.
- [Invitation](/integrate/test/testcontainers/invitation) — read and redeem bootstrap invitation tokens.
- [Admin API](/integrate/test/testcontainers/admin) — enable the Admin API and call it with an admin-scoped token.
- [Server-initiated Flows](/integrate/test/testcontainers/server_initiated_flows) — drive confirm/MFA flows started by a client or an administrator.
