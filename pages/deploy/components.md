# What a deployment is made of

A SympAuthy deployment is the server, a PostgreSQL database, and the public URL your users and applications reach it
at. A mail server joins them when SympAuthy sends mail, and a telemetry collector when you watch it. This guide goes
through each part, says what it asks of you, and ends with the values the production and deploy guides ask for, so
that you gather them once.

## Before you start

You need:

- a machine or a platform that runs Linux containers, on `amd64` or `arm64`;
- a domain name for SympAuthy, such as `auth.example.com`, and a way to obtain a TLS certificate for it.

## 1. The server

SympAuthy is one container image, `ghcr.io/sympauthy/sympauthy:%sympauthy.version%`, the latest release, for
`linux/amd64` and `linux/arm64`; the tags `%sympauthy.version%-linux-x64` and `%sympauthy.version%-linux-arm64` name
the build of one platform alone. It listens on port `8080`, which
[`micronaut.server.port`](/reference/configuration/#micronaut) changes, and the image declares no port, so your
platform maps it. It serves everything from that one port, in HTTPS or in plain HTTP as the public URL's part below
says: the OAuth 2.1 and OpenID Connect endpoints, its own APIs, the sign-in pages and the admin console.

**A release before 1.0 is a pre-production version, not meant for production use**, as [the server's release
notes](https://github.com/sympauthy/sympauthy/blob/main/docs/release-notes/0.5.0.md#before-you-rely-on-it) say.

**Deploy the version, not `latest`.** A release's version tags stay where it published them, and `latest` moves to
each new release; moving to a newer release is an upgrade, which this documentation does not cover yet.

**The nightly build, `ghcr.io/sympauthy/sympauthy-nightly`, is for trying what is not released yet, not for
production.** Its tag `latest` moves with every nightly build, and the build it leaves behind is deleted. The
migrations of a version not yet released are edited in place, so a database a nightly build created may fail
validation on a later one, or on the release, until its schema is dropped. To run one all the same, copy the build
you deploy into a registry you control, every platform it is published for included, and deploy it from there.

**The server keeps nothing on its own disk.** Everything it holds, the keys it signs tokens with included, is in its
database, so a container can be replaced or restarted without losing anything, and several instances can share one
database. Give the container no volume but the files it reads: its configuration, and the certificate or the
secrets file a production guide has you mount. How much memory to give it is in [Sizing an instance's
memory](/deploy/run/monitoring/#sizing-an-instance-s-memory).

**It is configured with text**: a YAML file, whose path the `MICRONAUT_CONFIG_FILES` environment variable names,
environment variables, and arguments passed to it, written `-<key>=<value>`; a value set in a later one replaces the
same key in an earlier one, as the [configuration reference](/reference/configuration/) describes. The server runs as
user `65532`, so the file must be readable by that user. Nothing has to be set through an interface before it runs.

**The image holds the server and nothing else**, no shell and no `curl`: a health check asks
[`/health`](/deploy/run/monitoring/conditions#on-health) from outside the container.

## 2. The database

SympAuthy stores its data in PostgreSQL. You create the database and the role it connects as; SympAuthy creates its
tables in it, and brings them up to date, every time it starts.

The database holds every account, every grant and the server's signing keys: it is what you back up, and what you
protect like a secret. [Prepare the database](/deploy/database/) takes you through it.

## 3. The public URL

The public URL is the address your users' browsers and your applications reach SympAuthy at, such as
`https://auth.example.com`. SympAuthy writes it into every token it issues, as their issuer, and into every link it
sends a browser to, so you set it in its configuration, and every application you connect is configured with it.

**Choose it before your first application connects.** Changing it later means reconfiguring every application, and
the tokens already issued name the old one.

A reverse proxy in front of the server receives each request at the public URL and forwards it to the server, as
[Put a reverse proxy in front](/deploy/reverse_proxy/) shows. **Where TLS ends is yours to choose and to write down**:
at the proxy, which holds the certificate of the public URL and forwards plain HTTP over a hop nothing else can reach
or read, or at the server, which answers HTTPS from a certificate of its own, as [Serve HTTPS from
SympAuthy](/deploy/tls/) sets up. A proxy passing TLS through leaves the certificate of the public URL to the server.

## 4. A mail server, if SympAuthy sends mail

SympAuthy sends mail when it validates the email address a user gives, or sends the code that resets a forgotten
password. Both need an SMTP server SympAuthy can reach, and its credentials, set as the
[mail configuration](/reference/configuration/mail) describes. A deployment that does neither needs no mail server.

## 5. The sign-in pages and the admin console

**Both come with the server.** The pages a user signs in, signs up and consents through are served under `/flow`, and
the admin console under `/admin` once you turn it on. You give them your name, logo and colours with the
[UI configuration](/reference/configuration/ui), and need nothing else to run them.

Your users reach the sign-in pages through your applications, which send them there. You reach the console yourself,
once you have [signed in as the first administrator](/deploy/run/first_administrator).

## 6. A telemetry collector, if you watch the server

SympAuthy reports its health on `/health` with nothing else running. To collect its metrics, its traces and its log
records, it sends them to an OpenTelemetry collector you run, as [Monitoring](/deploy/run/monitoring/) explains. It
ships with telemetry off.

## 7. Write down your values

Fill in this table before you go to production. Each value goes into the configuration that the guide in the last column
writes, and a value marked secret goes where [Keep secrets out of the configuration](/deploy/secrets) says.

| Value                              | Example                      | Secret       | Asked for by                                                                 |
|------------------------------------|------------------------------|--------------|------------------------------------------------------------------------------|
| The public URL                     | `https://auth.example.com`   | no           | [Production checklist](/deploy/checklist)                                    |
| The database's host, port and name | `db.internal:5432/sympauthy` | no           | [Prepare the database](/deploy/database/)                                    |
| The database role                  | `sympauthy`                  | no           | [Prepare the database](/deploy/database/)                                    |
| The database role's password       |                              | yes          | [Prepare the database](/deploy/database/)                                    |
| The reverse proxy you put in front | nginx                        | no           | [Put a reverse proxy in front](/deploy/reverse_proxy/)                       |
| Where TLS ends                     | at the proxy                 | no           | [Put a reverse proxy in front](/deploy/reverse_proxy/#_2-choose-where-tls-ends) |
| The SMTP server, user and password | `smtp.example.com`           | the password | [Mail configuration](/reference/configuration/mail), if SympAuthy sends mail |

## 8. Check your values

Ask your DNS for the public URL's host name:

```sh
dig +short auth.example.com
```

It answers with the address of the machine your reverse proxy will run on. Every other row of the table holds a value,
or is a mail server you do not need: you have what the next guides ask for. Go through the [production
checklist](/deploy/checklist), then deploy [with Docker Compose](/deploy/platforms/docker_compose) or [on
Kubernetes](/deploy/platforms/kubernetes).
