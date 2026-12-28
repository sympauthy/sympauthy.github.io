# Deploy with Docker Compose

This guide deploys SympAuthy and its PostgreSQL database on one machine with Docker Compose, from the configuration the
[production checklist](/deploy/checklist) and the guides it sends you to had you write. At the end, the server serves
your users at its public URL, through the reverse proxy you put in front of it.

## Before you start

You need:

- a Linux machine with Docker and its Compose plugin: `docker compose version` answers with a version;
- port `8080` free on the machine's loopback address, where the server is published for the proxy;
- a container registry you control, that you can push to and the machine can pull from: `docker login` to it succeeds
  on both;
- the configuration file the [production checklist](/deploy/checklist) has you write, `application.yml`,
  with its secrets replaced by placeholders as [Keep secrets out of the configuration](/deploy/secrets)
  says, and the value of each secret;
- the reverse proxy of [Put a reverse proxy in front](/deploy/reverse_proxy/), on the same machine.

## 1. Create a directory and the secrets file

Every file of this guide goes into one directory, whose name Compose uses for the containers and the volume:

```sh
mkdir sympauthy && cd sympauthy
```

Write the secrets into a `.env` file, which Compose reads and only the machine's administrators may. Start with two
random passwords, one for PostgreSQL's administrator and one for the role SympAuthy connects as:

```sh
{
  echo "POSTGRES_PASSWORD=$(openssl rand -hex 32)"
  echo "DATABASE_PASSWORD=$(openssl rand -hex 32)"
} > .env
chmod 600 .env
```

Then add a line for each other secret your configuration holds a placeholder for, its value between single quotes,
such as `BILLING_CLIENT_SECRET='<the secret>'`, and each `'` inside the value written `\'`: unquoted, Compose
replaces a `$` in the value with a variable, and drops what follows a ` #`, so a secret holding either would reach the
server changed. Keep `.env` out of what you version.

## 2. Connect the configuration to the Compose database

Copy your `application.yml` into the directory. The Compose file of step 4 runs PostgreSQL as its `postgres` service,
which creates SympAuthy's role and its database itself; set the
[connection](/reference/configuration/database) to it:

```yaml
r2dbc:
  datasources:
    default:
      url: r2dbc:postgresql://postgres:5432/sympauthy
      username: sympauthy
      password: ${DATABASE_PASSWORD}
```

Then write the SQL that creates the role and its database, as [Prepare PostgreSQL](/deploy/database/postgresql)
gives it, into `initdb/sympauthy.sql`; it reads the role's password from `DATABASE_PASSWORD`:

```sh
mkdir initdb
cat > initdb/sympauthy.sql <<'EOF'
\getenv password DATABASE_PASSWORD
CREATE ROLE sympauthy LOGIN PASSWORD :'password';
CREATE DATABASE sympauthy OWNER sympauthy;
EOF
```

Of [Prepare the database](/deploy/database/), steps 1 to 3 are then done, and the steps from
[step 4](/deploy/database/#_4-count-the-connections) on are yours. SympAuthy connects as `sympauthy`, which owns its
database and holds no other right; `postgres`, the administrator `POSTGRES_PASSWORD` is the password of, stays yours.
The connection asks for no TLS, which that PostgreSQL does not offer, and the two containers share a network of their
own.

To use a PostgreSQL you run elsewhere, keep the connection that guide and [Prepare
PostgreSQL](/deploy/database/postgresql#_2-write-the-url) gave you instead, write no `initdb/`, and leave the
`postgres` service, the `depends_on` waiting for it and the `postgres-data` volume out of the Compose file.
`DATABASE_PASSWORD` in `.env` then holds the password of the role that guide created, and `POSTGRES_PASSWORD` is not
needed.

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
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?set POSTGRES_PASSWORD in .env}
      DATABASE_PASSWORD: ${DATABASE_PASSWORD:?set DATABASE_PASSWORD in .env}
    volumes:
      - postgres-data:/var/lib/postgresql
      - ./initdb:/docker-entrypoint-initdb.d:ro
    healthcheck:
      test: [ "CMD", "pg_isready", "-h", "127.0.0.1", "-U", "postgres", "-d", "sympauthy" ]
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
      DATABASE_PASSWORD: ${DATABASE_PASSWORD:?set DATABASE_PASSWORD in .env}
    volumes:
      - ./application.yml:/etc/sympauthy/application.yml:ro
    ports:
      - "127.0.0.1:8080:8080"
    restart: unless-stopped

volumes:
  postgres-data:
```

- **`postgres`** runs `initdb/sympauthy.sql` on its first start, when its `postgres-data` volume is still empty, and
  keeps its data in that volume. The health check asks over TCP, as SympAuthy connects, so SympAuthy does not start
  while PostgreSQL still sets itself up.
- **`sympauthy`** starts once PostgreSQL accepts connections, with the configuration file mounted read-only where
  [`MICRONAUT_CONFIG_FILES`](/reference/configuration/) names it.
- **`MICRONAUT_ENVIRONMENTS`** lists the [environments](/reference/configuration/environments) of [step
  1](/deploy/checklist#_1-turn-on-the-environments) of the checklist. Add every other one the checklist had you turn
  on, separated by commas, such as `default,admin,mail,google`: an environment left out of this line is off.
- **Each secret** is passed from `.env` under the name of its placeholder. Add a line to `environment` for each one
  step 1 added, such as `BILLING_CLIENT_SECRET: ${BILLING_CLIENT_SECRET:?set BILLING_CLIENT_SECRET in .env}`: the
  `:?` stops Compose before it starts anything when the secret is missing from `.env`.
- **The port is published on the machine's loopback address only**, `127.0.0.1`, which closes the server to everything
  but the machine, as [Put a reverse proxy
  in front](/deploy/reverse_proxy/#_5-close-the-server-to-everything-but-the-proxy) asks. A proxy installed on the
  machine reaches the server at `127.0.0.1:8080`. A proxy running in a container reaches it at `sympauthy:8080`,
  once on the network Compose creates for this directory: add it as a service of this Compose file, or connect its
  container with `docker network connect sympauthy_default <the proxy's container>`, again after each
  `docker compose down`, which removes that network.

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
