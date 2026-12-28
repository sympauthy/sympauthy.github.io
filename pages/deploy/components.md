# What a deployment is made of

A SympAuthy deployment is the server, a PostgreSQL database, and the public URL your users and applications reach it
at. A mail server joins them when SympAuthy sends mail, and a telemetry collector when you watch it. This guide goes
through each part, says what it asks of you, and ends with the values the install and production guides ask for, so
that you gather them once.

## Before you start

You need:

- a machine or a platform that runs Linux containers, on `amd64` or `arm64`;
- a domain name for SympAuthy, such as `auth.example.com`, and a way to obtain a TLS certificate for it.

## 1. The server

SympAuthy is one container image, `ghcr.io/sympauthy/sympauthy-nightly`. It answers plain HTTP on port `8080`, and
serves everything from that one port: the OAuth 2.1 and OpenID Connect endpoints, its own APIs, the sign-in pages and
the admin console.

**The server keeps nothing on its own disk.** Everything it holds, the keys it signs tokens with included, is in its
database, so a container can be replaced or restarted without losing anything, and several instances can share one
database.

**It is configured with text**: a YAML file, environment variables, or arguments passed to it, as the
[configuration reference](/reference/configuration/) describes. Nothing has to be set through an interface before it
runs.

[Run the container image](/deploy/install/container_image) says what any platform needs to run it, and
[Install with Docker Compose](/deploy/install/docker_compose) runs it with its database on one machine.

## 2. The database

SympAuthy stores its data in PostgreSQL. You create the database and the role it connects as; SympAuthy creates its
tables in it, and brings them up to date, every time it starts.

The database holds every account, every grant and the server's signing keys: it is what you back up, and what you
protect like a secret. [Prepare the database](/deploy/production/database) takes you through it.

## 3. The public URL

The public URL is the address your users' browsers and your applications reach SympAuthy at, such as
`https://auth.example.com`. SympAuthy writes it into every token it issues, as their issuer, and into every link it
sends a browser to, so you set it in its configuration, and every application you connect is configured with it.

**Choose it before your first application connects.** Changing it later means reconfiguring every application, and
the tokens already issued name the old one.

The server does not speak HTTPS itself: a reverse proxy in front of it holds the certificate and forwards each request
to it. [Put a reverse proxy in front](/deploy/production/reverse_proxy) shows how.

## 4. A mail server, if SympAuthy sends mail

SympAuthy sends mail when it validates the email address a user gives, or sends the code that resets a forgotten
password. Both need an SMTP server SympAuthy can reach, and its credentials, set as the
[mail configuration](/reference/configuration/mail) describes. A deployment that does neither needs no mail server.

## 5. The sign-in pages and the admin console

**Both come with the server.** The pages a user signs in, signs up and consents through are served under `/flow`, and
the admin console under `/admin` once you turn it on. You give them your name, logo and colours with the
[UI configuration](/reference/configuration/ui), and need nothing else to run them.

Your users reach the sign-in pages through your applications, which send them there. You reach the console yourself,
once you have [signed in as the first administrator](/deploy/production/first_administrator).

## 6. A telemetry collector, if you watch the server

SympAuthy reports its health on `/health` with nothing else running. To collect its metrics, its traces and its log
records, it sends them to an OpenTelemetry collector you run, as [Monitoring](/deploy/run/monitoring/) explains. It
ships with telemetry off.

## 7. Write down your values

Fill in this table before you install. Each value goes into the configuration that the guide in the last column
writes, and a value marked secret goes where [Keep secrets out of the configuration](/deploy/production/secrets) says.

| Value                                    | Example                    | Secret | Asked for by                                                                         |
|------------------------------------------|----------------------------|--------|--------------------------------------------------------------------------------------|
| The public URL                           | `https://auth.example.com` | no     | [Production checklist](/deploy/production/checklist)                                  |
| The database's host, port and name       | `db.internal:5432/sympauthy` | no   | [Prepare the database](/deploy/production/database)                                   |
| The database role                        | `sympauthy`                | no     | [Prepare the database](/deploy/production/database)                                   |
| The database role's password             |                            | yes    | [Prepare the database](/deploy/production/database)                                   |
| The reverse proxy you put in front       | nginx                      | no     | [Put a reverse proxy in front](/deploy/production/reverse_proxy)                      |
| The SMTP server, user and password       | `smtp.example.com`         | the password | [Mail configuration](/reference/configuration/mail), if SympAuthy sends mail     |

## 8. Check your values

Ask your DNS for the public URL's host name:

```sh
dig +short auth.example.com
```

It answers with the address of the machine your reverse proxy will run on. Every other row of the table holds a value,
or is a mail server you do not need: you have what the next guides ask for. Install SympAuthy [with Docker
Compose](/deploy/install/docker_compose) or [from the container image](/deploy/install/container_image), then go
through the [production checklist](/deploy/production/checklist).
