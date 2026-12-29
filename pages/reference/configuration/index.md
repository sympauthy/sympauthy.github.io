# Configuration

A key concept of SympAuthy is to allow you to deploy a fully configured instance of it without requiring you
to connect to an interface. Therefore, all the configurations of SympAuthy must be text-based and deployed alongside it.

For this matter, SympAuthy relies on the configuration mechanism
of [Micronaut](https://docs.micronaut.io/latest/guide/#config).

Everything is configurable through the use of:

- YAML or JSON configuration files, whose paths the `MICRONAUT_CONFIG_FILES` environment variable lists, separated
  by commas.
- environment variables.
- parameters passed to the binary.

**Example**: configuring the server port using each method:

::: code-group

```yaml [application.yml]
micronaut:
  server:
    port: 9090
```

```sh [Environment variable]
export MICRONAUT_SERVER_PORT=9090
```

```sh [Command-line argument]
/sympauthy '-micronaut.server.port=9090'
```

:::

## Reading the reference tables

The **Required<br>Default** column of each table says whether the server needs a value for the key, and the value the
[`default` environment](/reference/configuration/environments) gives it. A key marked **YES** with a default needs no
line in your file while `default` is active; a deployment that does not activate `default` writes it itself. A required
key inside a section marked **NO** is filled by `default` the same way, so the section can still be left out.

## Micronaut

Since SympAuthy is constructed using the [Micronaut framework](https://micronaut.io/), it shares the configuration keys
of all Micronaut-based applications to configure some basic features.
The table below provides examples of commonly used keys:

| Key                         | Type | Description                               | Required<br>Default |
|-----------------------------|------|-------------------------------------------|---------------------|
| ```micronaut.server.port``` | int  | TCP port the server will be listening to. It answers one scheme there, whichever [`server.ssl.termination`](/reference/configuration/server#server-ssl) names: HTTPS under `server`, plain HTTP under `proxy` and `none`, never both. | NO<br>```8080```    |

The full list is available in
the [Micronaut documentation](https://docs.micronaut.io/latest/guide/configurationreference.html).

## A key that binds to nothing

Every key written under one of SympAuthy's own prefixes — `advanced`, `auth`, `claims`, `clients`,
`rules`, `scopes`, `templates`, `ui` and the rest — has to bind to a property the server reads. A key
that binds to nothing is an **error**, not a warning: the server starts, reports itself unready, and
refuses to be treated as healthy until that key is corrected or removed.

Each one is named in the startup banner beside every other configuration error, and under `config` in
`/health`, which answers `DOWN`. Both say the key has no effect and name the file it was read from — so
the fix is to correct the key there or delete it, and restart.

The message names the nearest key the server knows when it has one to offer — `templates.clients.default.flow`
is answered with `templates.clients.default.authorization-flow` — and otherwise asks for the spelling to be
corrected or the key removed. The key offered is your own with one segment replaced by the one or more the
server declares in its place, offered only where that replacement makes the key bind. A key carrying more
than one mistake is named alone.

A misspelt *section* is caught the same way: writing `scope:` where the key is `scopes:` reports every
key under it with its correction.

Three limits are worth knowing:

- **Only SympAuthy's own prefixes.** A key under `micronaut`, `endpoints`, `flyway`, `netty`,
  `javamail` or `r2dbc` belongs to the framework and is not checked. `micronaut.server.prot: 9090` is
  still accepted in silence.
- **Only what is in a file.** Environment variables and system properties are not checked — they
  share a namespace with the whole machine.
- **A prefix resembling none of SympAuthy's is left alone**, so a deployment may keep a top-level key
  of its own to interpolate out of, such as `${my-vars.issuer}`.

## ```urls```

SympAuthy needs to know its own public URL so it can build correct redirect URIs and the endpoints its OpenID Connect discovery document lists. The `iss` claim of its tokens is [`auth.issuer`](/reference/configuration/authorization#auth), set apart from it. This URL must be the address that end-users and client applications use to reach the server.

| Key        | Type         | Description                                                           | Required<br>Default |
|------------|--------------|-----------------------------------------------------------------------|---------------------|
| ```root``` | absolute url | The url at which the end-user can access the root of the application. Must be an `https` URL unless [`server.ssl.termination`](/reference/configuration/server#server-ssl) is `none`, whatever its host. Must be `https` even then while a [receiver](/reference/configuration/receiver) declares the `shared-signals` callback, since every endpoint a [Shared Signals](/reference/security#shared-signals) transmitter publishes is reached over TLS. | **YES**             |

**Example**:

```yaml
urls:
  root: https://auth.example.com
```

## Configuration pages

- [Environments](/reference/configuration/environments) — Micronaut environments for out-of-the-box configurations.
- [Database](/reference/configuration/database) — Database connection (PostgreSQL, H2).
- [Mail](/reference/configuration/mail) — Email / SMTP configuration.
- [Admin](/reference/configuration/admin) — Admin API, integrated UI, and admin audience binding.
- [UI](/reference/configuration/ui) — The name, images and colours of the sign-in pages and the admin.
- [Client](/reference/configuration/client) — OAuth client definitions.
- [Audience](/reference/configuration/audience) — Audience grouping and token audience configuration.
- [Authorization](/reference/configuration/authorization) — Authentication, authorization flows, MFA, and rules.
- [Invitation](/reference/configuration/invitation) — Bootstrap invitations declared in configuration.
- [Provider](/reference/configuration/provider) — Third-party authentication provider configuration (OIDC, OAuth2).
- [Receiver](/reference/configuration/receiver) — The servers SympAuthy calls about a client, such as its authorization webhook.
- [Claim](/reference/configuration/claim) — Claim collection configuration.
- [Scope](/reference/configuration/scope) — Scope configuration.
- [CORS](/reference/configuration/cors) — Cross-origin request policy and configurable allowed headers.
- [Server](/reference/configuration/server) — Where TLS ends, and the certificate the server answers HTTPS with.
- [Security Context](/reference/configuration/security-context) — Which proxy the address, user agent and location of a request are read from.
- [Advanced](/reference/configuration/advanced) — JWT, hashing, pagination bounds, and other advanced settings.
