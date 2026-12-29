# Configuration

SympAuthy is heavily [configuration-driven](/reference/configuration/). The container exposes its
full surface through a few generic escape hatches mapping onto three of the mechanisms the server
understands: program-argument property overrides, `MICRONAUT_ENVIRONMENTS` profiles, and bulk
`MICRONAUT_CONFIG_FILES`.

## Property overrides

For targeted scalar overrides, passed as Micronaut program arguments:

```java
new SympauthyContainer()
    .withProperty("auth.by-password.enabled", "true")
    .withProperties(Map.of("claims.email.enabled", "true"));
```

## Environment profiles

Select which [Micronaut environments](/reference/configuration/environments) SympAuthy runs with
(sets `MICRONAUT_ENVIRONMENTS`):

```java
new SympauthyContainer()
    .withEnvironments("default", "admin"); // replaces the set; here: baseline + Admin API/UI
```

Common profiles: `default` (baseline), `mail` (email/password auth; it sends mail, so a test names
an SMTP server reachable from inside the container with the [`javamail`](/reference/configuration/mail)
keys), `admin` (Admin API + UI and a pre-provisioned admin client), and well-known providers such as
`google`. Include `default` whenever you replace the set — it supplies the baseline configuration.

## Config files

For nested configuration — lists and nested objects such as
[`rules`](/reference/configuration/authorization#rules), [providers](/reference/configuration/provider)
or [clients](/reference/configuration/client), which program arguments spell out one key at a time
(`rules.user[0].scopes[0]`) — mount or inline a YAML/JSON file via `MICRONAUT_CONFIG_FILES`:

```java
new SympauthyContainer()
    // a nested map, serialized to a JSON file:
    .withConfig(Map.of(
        "auth", Map.of(
            "by-password", Map.of("enabled", true),
            "identifier-claims", List.of("email")),
        "claims", Map.of("email", Map.of("enabled", true))))
    .withConfigFile(MountableFile.forClasspathResource("sympauthy.yml")) // mount an existing file
    .withYamlConfig("""
        auth:
          by-password:
            enabled: true
        """)                                                             // or inline content
    .withJsonConfig("{\"claims\":{\"email\":{\"enabled\":true}}}");
```

Each call mounts one more file after those before it, so this example mounts four, and a later one
overrides an earlier one on any key both name. A test usually needs one.

## Datasource

Point the container at an external database, by its
[R2DBC URL](/reference/configuration/database#r2dbc-datasources-default), instead of the default
[in-memory H2](/reference/configuration/database#h2-in-memory-for-development-only):

```java
new SympauthyContainer()
    .withDatasource("r2dbc:postgresql://db:5432/sympauthy", "user", "pass");
```

The H2 default and `withDatasource` are both property overrides, so a datasource named in a config
file is ignored: name it with `withDatasource`.

::: tip
The referenced database must be reachable from inside the container. For a companion PostgreSQL
container, put both on the same
[`Network`](https://java.testcontainers.org/features/networking/#advanced-networking) and use its
network alias as the host.
:::

## Precedence

Highest wins:

1. The container-managed issuer / root URL (`auth.issuer` and `urls.root` are always pinned so the
   issuer stays reachable from host-side test code).
2. Property overrides (`withProperty` / `withProperties`, and the helpers built on them, such as
   `withDatasource` and `withMfa`).
3. Environment variables a test sets with `withEnv`.
4. Config files, mounted or inline (`withConfig`, `withConfigFile`, `withConfigContent`,
   `withYamlConfig`, `withJsonConfig`, and the helpers built on them, such as `withAdminClient`); a
   later file overrides an earlier one. The container's own file, which sets
   [`server.ssl.termination`](/reference/configuration/server#server-ssl) to `none`, is mounted first,
   so a test's file that names that key overrides it. The container starts only with `none`,
   though: under any other value the server refuses the `http` issuer and root URL it pins.
5. `MICRONAUT_ENVIRONMENTS` profiles (`withEnvironments`, `withAdmin`); a later one overrides an
   earlier one, so list `default` first. No profile overrides a key a config file names.
6. The image's `application.yml`, read whichever profiles are active.
