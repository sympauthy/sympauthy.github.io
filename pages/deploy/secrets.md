# Keep secrets out of the configuration

SympAuthy's configuration file is meant to be kept with the rest of your infrastructure's code, reviewed and
versioned. The passwords and secrets it needs are not. This guide lists which values are secrets, and passes them to
the server from your platform's secret store, so the file holds none.

## Before you start

You need:

- your configuration file, and the secrets [What a deployment is made of](/deploy/components#_7-write-down-your-values)
  listed;
- a way to give the container environment variables or a file without writing them where the configuration is kept:
  your platform's secret store, or a file only its administrators read.

## 1. Find the secrets in your configuration

These keys hold a secret, when your configuration has them:

| Key                                                                                    | Holds                                                                        |
|----------------------------------------------------------------------------------------|------------------------------------------------------------------------------|
| [`r2dbc.datasources.default.password`](/reference/configuration/database)              | the password of the database role                                           |
| [`clients.<id>.secret`](/reference/configuration/client#clients-id)                    | the secret a confidential client authenticates with                         |
| [`providers.<id>.oidc.client-secret`](/reference/configuration/provider#oidc-keys), [`providers.<id>.oauth2.client-secret`](/reference/configuration/provider#oauth2-keys) | the secret a third-party provider gave SympAuthy |
| [`receivers.<id>.secret`](/reference/configuration/receiver#receivers-id)              | the key the calls to an application's server are signed with                |
| [`javamail.authentication.password`](/reference/configuration/mail#javamail-authentication) | the password of the SMTP server                                          |
| [`otel.exporter.otlp.headers`](/deploy/run/monitoring/#turning-telemetry-on)          | the key a hosted telemetry backend asks every export to carry, read by the [OpenTelemetry SDK](https://opentelemetry.io/docs/languages/java/configuration/) |

**The keys the server signs tokens with are not among them.** The server generates them itself and keeps them in its
database, which is why the database and its backups are protected like secrets, as [Prepare the
database](/deploy/database/#_5-back-it-up) says.

## 2. Replace each secret with a placeholder

Write `${NAME}` in place of each value. The server replaces it, as it starts, with the environment variable of that
name:

```yaml
r2dbc:
  datasources:
    default:
      password: ${DATABASE_PASSWORD}

clients:
  billing:
    secret: ${BILLING_CLIENT_SECRET}
```

The key stays written in the file, where it is reviewed with the rest of the configuration, and the value is not.

**A placeholder whose variable is not set stops the server at startup**, with
`Could not resolve placeholder ${DATABASE_PASSWORD}` in its log, rather than starting with an empty secret.

## 3. Pass the values to the container

Set each variable of step 2 in the container's environment, from your platform's secret store, under the name its
placeholder gives: `DATABASE_PASSWORD`, `BILLING_CLIENT_SECRET`. [Deploy with Docker
Compose](/deploy/platforms/docker_compose#_1-create-a-directory-and-the-secrets-file) says how a Compose deployment
passes them, and [Deploy on Kubernetes](/deploy/platforms/kubernetes#_3-put-the-secrets-in-a-secret) how a Kubernetes
deployment passes them as the second file below.

**A platform that hands secrets over as files can hand a configuration file instead.** Write the secret keys in a
second YAML file, kept in your secret store, mount it, and list it after the first in `MICRONAUT_CONFIG_FILES`,
separated by a comma:

```
MICRONAUT_CONFIG_FILES=/etc/sympauthy/application.yml,/run/secrets/sympauthy.yml
```

```yaml
# /run/secrets/sympauthy.yml
r2dbc:
  datasources:
    default:
      password: <the database password>
```

The server reads both and merges them. The file must be readable by user `65532`, which the server runs as.

**Prefer a placeholder to setting the key itself as an environment variable.** The server also reads a key from the
variable its name turns into, such as `R2DBC_DATASOURCES_DEFAULT_PASSWORD`, but a misspelt variable is ignored in
silence. A misspelt key in a file is [reported](/reference/configuration/#a-key-that-binds-to-nothing) when it sits
under one of SympAuthy's own prefixes, such as `clients`, `providers` or `receivers`; one under `r2dbc`, `javamail`
or `otel` belongs to the framework and is not checked either way, so spell those with care.

## 4. Check that the file holds no secret

Search the file for every secret you passed, and find none: each key of step 1 holds a `${…}` placeholder, or is in
the second file. Then, once the server is deployed with them, [with Docker Compose](/deploy/platforms/docker_compose)
or [on Kubernetes](/deploy/platforms/kubernetes), check that it started:

- **The log's banner says the server is ready.** A variable that is not set stops the server before it, with
  `Could not resolve placeholder` and the variable's name. A wrong database password stops it too, at the start,
  before it answers anything.
- **`/health` answers `"database"` `UP`:**

  ```sh
  curl https://auth.example.com/health
  ```

  On Kubernetes, read `/health` as [Deploy on Kubernetes](/deploy/platforms/kubernetes#reading-health) says.

- **A client authenticates with its secret**, the first time its application asks for a token, and a mail arrives
  the first time the server sends one: neither secret is tried before it is used.
