# Deploy with Docker Compose

This guide deploys SympAuthy and its PostgreSQL database on one machine with Docker Compose, from the configuration the
[production checklist](/deploy/checklist) and the guides it sends you to had you write. At the end, the server serves
your users at its public URL, through the reverse proxy you put in front of it.

## Before you start

You need:

- a Linux machine with Docker and its Compose plugin: `docker compose version` answers with a version;
- port `8080` free on the machine's loopback address, where the server is published for the proxy;
- the configuration file the [production checklist](/deploy/checklist) has you write, `application.yml`,
  with its secrets replaced by placeholders as [Keep secrets out of the configuration](/deploy/secrets)
  says, and the value of each secret;
- the reverse proxy of [Put a reverse proxy in front](/deploy/reverse_proxy/), on the same machine.

## 1. Create a directory and the secrets file

Every file of this guide goes into one directory, whose name Compose uses for the containers and the volume:

```sh
mkdir sympauthy && cd sympauthy
```

Write the secrets into a `.env` file, which Compose reads and only the machine's administrators may. Start with a
random password for the database:

```sh
echo "POSTGRES_PASSWORD=$(openssl rand -hex 32)" > .env
chmod 600 .env
```

Then add a line for each other secret your configuration holds a placeholder for, its value between single quotes,
such as `BILLING_CLIENT_SECRET='<the client's secret>'`: unquoted, Compose replaces a `$` in the value with a variable,
and drops what follows a ` #`, so a secret holding either would reach the server changed. Keep `.env` out of what you
version.

## 2. Connect the configuration to the Compose database

Copy your `application.yml` into the directory. The Compose file of step 4 runs PostgreSQL as its `postgres` service,
which creates the database and its role itself; set the connection to it:

```yaml
r2dbc:
  datasources:
    default:
      url: r2dbc:postgresql://postgres:5432/sympauthy
      username: sympauthy
      password: ${DATABASE_PASSWORD}
```

Of [Prepare the database](/deploy/database/), steps 1 to 3 are then done, and the steps from
[step 4](/deploy/database/#_4-count-the-connections) on are yours. The connection asks for no TLS, which
that PostgreSQL does not offer, and the two containers share a network of their own. The role Compose creates from
`POSTGRES_USER` is a PostgreSQL superuser, not the role that guide creates: to hold SympAuthy to its own database,
create that role in the Compose PostgreSQL, with the SQL of [Prepare PostgreSQL](/deploy/database/postgresql), and
connect as it.

To use a PostgreSQL you run elsewhere, keep the connection that guide and [Prepare
PostgreSQL](/deploy/database/postgresql#_2-write-the-url) gave you instead, and leave the `postgres`
service, the `depends_on` waiting for it and the `postgres-data` volume out of the Compose file. `POSTGRES_PASSWORD`
in `.env` then holds the password of the role that guide created, rather than the one step 1 generated: the Compose
file passes it to SympAuthy as `DATABASE_PASSWORD`.

## 3. Copy the build you deploy

The nightly build `latest` names changes every night, and the one it leaves behind is deleted, as [What a deployment
is made of](/deploy/components#_1-the-server) says. Copy the build you deploy into a registry you control, every
platform it is published for included:

```sh
docker buildx imagetools create \
  -t registry.example.com/sympauthy:2026-12-28 \
  ghcr.io/sympauthy/sympauthy-nightly:latest
```

The Compose file runs `registry.example.com/sympauthy:2026-12-28`; the digest the command prints names the same build.

## 4. Write the Compose file

Create `docker-compose.yml`:

```yaml
services:
  postgres:
    image: postgres:18
    environment:
      POSTGRES_USER: sympauthy
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?set POSTGRES_PASSWORD in .env}
      POSTGRES_DB: sympauthy
    volumes:
      - postgres-data:/var/lib/postgresql
    healthcheck:
      test: [ "CMD", "pg_isready", "-h", "127.0.0.1", "-U", "sympauthy", "-d", "sympauthy" ]
      interval: 5s
      timeout: 5s
      retries: 10
    restart: unless-stopped

  sympauthy:
    image: registry.example.com/sympauthy:2026-12-28
    depends_on:
      postgres:
        condition: service_healthy
    environment:
      MICRONAUT_ENVIRONMENTS: default,admin
      MICRONAUT_CONFIG_FILES: /etc/sympauthy/application.yml
      DATABASE_PASSWORD: ${POSTGRES_PASSWORD:?set POSTGRES_PASSWORD in .env}
    volumes:
      - ./application.yml:/etc/sympauthy/application.yml:ro
    ports:
      - "127.0.0.1:8080:8080"
    restart: unless-stopped

volumes:
  postgres-data:
```

- **`postgres`** creates the `sympauthy` database and its role on its first start, and keeps its data in the
  `postgres-data` volume. The health check asks over TCP, as SympAuthy connects, so SympAuthy does not start while
  PostgreSQL still sets itself up.
- **`sympauthy`** starts once PostgreSQL accepts connections, with the [environments the
  checklist](/deploy/checklist#_1-turn-on-the-environments) turns on, and the configuration file mounted
  read-only where `MICRONAUT_CONFIG_FILES` names it.
- **Each secret** is passed from `.env` under the name of its placeholder. Add a line to `environment` for each one
  step 1 added, such as `BILLING_CLIENT_SECRET: ${BILLING_CLIENT_SECRET:?set BILLING_CLIENT_SECRET in .env}`: the
  `:?` stops Compose before it starts anything when the secret is missing from `.env`.
- **The port is published on the machine's loopback address only**, `127.0.0.1`, which closes the server to everything
  but the machine, as [Put a reverse proxy
  in front](/deploy/reverse_proxy/#_5-close-the-server-to-everything-but-the-proxy) asks. A proxy running
  as a service of this Compose file reaches the server at `sympauthy:8080`, and one installed on the machine at
  `127.0.0.1:8080`.

## 5. Start it

```sh
docker compose up -d
```

## 6. Check the deployment

Read the server's log:

```sh
docker compose logs sympauthy
```

Once it has started, the log holds the line:

```
INFO  c.s.ApplicationReadinessStatusPrinter - SympAuthy vX.Y.Z is ready and has found the following elements in its configuration:
```

followed by the address of the admin console, and the line of the invitation that creates its first administrator,
which [Sign in as the first administrator](/deploy/run/first_administrator) uses. A configuration error is listed in
the banner instead, with the key it concerns.

Then go through the [checks of the production checklist](/deploy/checklist#_9-check-the-deployment),
through your public URL:

```sh
curl https://auth.example.com/health
```

It answers `"status":"UP"`, with `"config"` and `"database"` among its entries.

Finish with the last step of each other guide you followed, which checks its part on the deployed server: [the
database's](/deploy/database/#_6-check-the-connection), [the reverse
proxy's](/deploy/reverse_proxy/#_6-check-it-through-your-public-url) and [the
secrets'](/deploy/secrets#_4-check-that-the-file-holds-no-secret).

## Stopping, and where the data is

`docker compose down` stops and removes both containers, and keeps the `postgres-data` volume: `docker compose up -d`
starts again with every account and every key as they were. `docker compose down -v` deletes the volume too, and
with it every account and the keys the server signs tokens with.

## Next steps

The server serves your users. [Sign in as the first administrator](/deploy/run/first_administrator) to open its admin
console, then turn on [monitoring](/deploy/run/monitoring/) to watch it.
