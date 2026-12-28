# Run the container image

This guide is for a platform that runs containers its own way, such as a container service of your cloud provider,
Nomad, or a `systemd` unit running Docker. It says what any of them needs to run SympAuthy: the image, the port, how
the configuration reaches the server, and what to keep. To run SympAuthy and its database on one machine,
[Install with Docker Compose](/deploy/install/docker_compose) does all of it for you.

## Before you start

You need:

- a PostgreSQL database the container can reach, prepared as [Prepare the database](/deploy/production/database)
  says;
- the public URL SympAuthy will be reached at, as [What a deployment is made of](/deploy/components#_3-the-public-url)
  explains.

## 1. Pick the image

SympAuthy publishes nightly builds, built every night from its main branch:

```
ghcr.io/sympauthy/sympauthy-nightly:latest
```

The image runs on `linux/amd64` and `linux/arm64`; `latest-linux-x64` and `latest-linux-arm64` name each one alone.

**`latest` moves every night, and the build it leaves behind is deleted.** A tag or a digest pointing at
`sympauthy-nightly` therefore runs another build than the one you tested the next time your platform pulls it, or
fails to pull at all. To keep the build you tested, copy it into a registry you control, both platforms included, and
run it from there:

```sh
docker buildx imagetools create \
  -t registry.example.com/sympauthy:2026-12-28 \
  ghcr.io/sympauthy/sympauthy-nightly:latest
```

Use `registry.example.com/sympauthy:2026-12-28`, or the digest the command prints, as the image your platform runs.
Moving to a newer build is an upgrade, which this documentation does not cover yet.

## 2. Open the port

The server answers plain HTTP on port `8080`; the image declares no port, so map it yourself. The
[`micronaut.server.port`](/reference/configuration/#micronaut) key changes it.

Expose it to your reverse proxy only, never to the internet: the proxy holds the TLS certificate, as [Put a reverse
proxy in front](/deploy/production/reverse_proxy) explains.

## 3. Pass the configuration

The server reads its configuration from three places, and a value set in a later one replaces the same key in an
earlier one:

1. a YAML file, whose path you give in the `MICRONAUT_CONFIG_FILES` environment variable;
2. environment variables;
3. arguments passed to the container, written `-<key>=<value>`.

Mount your configuration file into the container read-only, at a path of your choice, and name it in
`MICRONAUT_CONFIG_FILES`. The server runs as user `65532`, so the file must be readable by that user. Several files
can be listed, separated by commas, which [Keep secrets out of the configuration](/deploy/production/secrets) makes use
of.

Set `MICRONAUT_ENVIRONMENTS` to `default,admin`. [Environments](/reference/configuration/environments) are ready-made
configurations the server ships: `default` gives every key a value that is safe to run with, and `admin` turns on the
admin console you [sign in to as the first administrator](/deploy/production/first_administrator).

Put together, with Docker as the platform:

```sh
docker run -d --name sympauthy \
  -p 127.0.0.1:8080:8080 \
  -e MICRONAUT_ENVIRONMENTS=default,admin \
  -e MICRONAUT_CONFIG_FILES=/etc/sympauthy/application.yml \
  -e DATABASE_PASSWORD \
  -v /etc/sympauthy/application.yml:/etc/sympauthy/application.yml:ro \
  registry.example.com/sympauthy:2026-12-28
```

The keys the file must hold are the [production checklist](/deploy/production/checklist)'s. `DATABASE_PASSWORD` is
the database password, passed from the environment the command runs in and read by the file, as
[Keep secrets out of the configuration](/deploy/production/secrets) shows.

## 4. Keep the database, not the container

The container holds nothing to keep: every account, grant and signing key is in the database. Give the container no
volume but its configuration, and replace or restart it freely. Back up the database instead, as [Prepare the
database](/deploy/production/database#_5-back-it-up) says.

How much memory to give each instance is in [Sizing an instance's
memory](/deploy/run/monitoring/#sizing-an-instance-s-memory).

## 5. Check that it started

The server logs a banner once it has read its configuration. It reads:

```
INFO  c.s.ApplicationReadinessStatusPrinter - SympAuthy vX.Y.Z is ready and has found the following elements in its configuration:
```

**A server whose configuration has errors keeps running, and reports itself unready.** The banner then lists every
error in SympAuthy's own keys instead, each with the key it concerns, and `/health` answers `DOWN`. Correct the keys
it names and restart.

**A server that cannot start stops instead**, with an error in its log and no banner: a `${…}` placeholder whose
environment variable is not set, or a database it cannot connect to, wrong password and refused TLS included. A
platform that restarts it shows it restarting over and over.

Then ask the server whether it is healthy, from the machine it runs on:

```sh
curl http://localhost:8080/health
```

It answers `"status":"UP"`, with an entry per dependency, as [Conditions](/deploy/run/monitoring/conditions#on-health)
describes. Point your platform's health check at the same URL: the image holds the server and nothing else, no shell
and no `curl`, so a check has to come from outside the container.
