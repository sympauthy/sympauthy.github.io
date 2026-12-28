# Install with Docker Compose

This guide runs SympAuthy and its PostgreSQL database on one machine with Docker Compose, from three files you copy:
the configuration, a file holding the database password, and the Compose file. At the end, the server answers on
`http://localhost:8080`. The [Go to production](/deploy/production/checklist) guides then put it behind its public URL.

## Before you start

You need:

- Docker with its Compose plugin: `docker compose version` answers with a version. The
  [Run SympAuthy locally](/getting-started/run_locally#requirements) guide says how to install Docker on each system;
- port `8080` free on the machine.

## 1. Create a directory and the database password

Every file of this guide goes into one directory, whose name Compose uses for the containers and the volume:

```sh
mkdir sympauthy && cd sympauthy
```

Write a random password for the database into a `.env` file. Compose reads that file, and passes the value both to
PostgreSQL and to SympAuthy:

```sh
echo "POSTGRES_PASSWORD=$(openssl rand -hex 32)" > .env
chmod 600 .env
```

## 2. Write the configuration

Create `application.yml`:

```yaml
urls:
  root: http://localhost:8080

auth:
  issuer: http://localhost:8080
  identifier-claims:
    - email
  by-password:
    enabled: true

claims:
  email:
    enabled: true

r2dbc:
  datasources:
    default:
      url: r2dbc:postgresql://postgres:5432/sympauthy
      username: sympauthy
      password: ${DATABASE_PASSWORD}
```

It sets:

- [`urls.root`](/reference/configuration/#urls) and [`auth.issuer`](/reference/configuration/authorization#auth): the
  address the server is reached at, here the machine itself;
- [`auth.identifier-claims`](/reference/configuration/authorization#auth),
  [`auth.by-password.enabled`](/reference/configuration/authorization#auth-by-password) and
  [`claims.email.enabled`](/reference/configuration/claim): users sign up and sign in with their email address and a
  password;
- [`r2dbc.datasources.default`](/reference/configuration/database): the database, reached at the `postgres` service
  of the Compose file. `${DATABASE_PASSWORD}` is read from the environment variable of that name, so the password is
  not written in this file.

## 3. Write the Compose file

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
    image: ghcr.io/sympauthy/sympauthy-nightly:latest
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
  `postgres-data` volume. SympAuthy creates its tables in that database when it starts. The health check asks over
  TCP, as SympAuthy connects, so SympAuthy does not start while PostgreSQL still sets itself up.
- **`sympauthy`** starts once PostgreSQL accepts connections. `MICRONAUT_ENVIRONMENTS` turns on the ready-made
  [environments](/reference/configuration/environments) `default`, which gives every other key a safe value, and
  `admin`, the admin console. `MICRONAUT_CONFIG_FILES` names the configuration file mounted beside it. Its port is
  published on the machine's loopback address only, `127.0.0.1`: the server answers plain HTTP, and nothing but the
  machine itself, and later the reverse proxy you run on it, should reach it. The image is
  the latest nightly build: [Run the container image](/deploy/install/container_image#_1-pick-the-image) says how to
  keep the build you tested.

## 4. Start it

```sh
docker compose up -d
```

## 5. Check that the server answers

Read the server's log:

```sh
docker compose logs sympauthy
```

Once it has started, the log holds the line:

```
INFO  c.s.ApplicationReadinessStatusPrinter - SympAuthy vX.Y.Z is ready and has found the following elements in its configuration:
```

followed by the address of the admin console, and the line of the invitation that creates its first administrator,
which [Sign in as the first administrator](/deploy/production/first_administrator) uses. A configuration error is
listed in the banner instead, with the key it concerns.

Then ask the server whether it is healthy:

```sh
curl http://localhost:8080/health
```

It answers `"status":"UP"`, with `"database"` among its entries. The discovery document applications read names the
issuer you configured:

```sh
curl http://localhost:8080/.well-known/openid-configuration
```

```json
{"issuer":"http://localhost:8080","authorization_endpoint":"http://localhost:8080/api/oauth2/authorize", …}
```

## Stopping, and where the data is

`docker compose down` stops and removes both containers, and keeps the `postgres-data` volume: `docker compose up -d`
starts again with every account and every key as they were. `docker compose down -v` deletes the volume too, and
with it every account and the keys the server signs tokens with.

## Next steps

The server answers on `localhost`, over plain HTTP. To serve it to your users, go through the
[production checklist](/deploy/production/checklist): it changes the URL to your public one,
[puts a reverse proxy in front](/deploy/production/reverse_proxy), and [registers your
applications](/reference/configuration/client).
