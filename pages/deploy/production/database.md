# Prepare the PostgreSQL database

SympAuthy keeps everything it knows in a PostgreSQL database: accounts, grants, and the keys it signs tokens with.
PostgreSQL is the one database a production deployment runs on. This guide creates that database and the role
SympAuthy connects as, connects SympAuthy to it over TLS, and says how many connections to expect and what to back up.
The keys it sets are listed on the [database configuration](/reference/configuration/database) page.

## Before you start

You need:

- a PostgreSQL server, your own or one your cloud provider runs, and a way to run SQL on it as a role allowed to
  create roles and databases, such as `psql` as `postgres`;
- a password for SympAuthy's role, generated rather than chosen, such as the output of `openssl rand -hex 32`.

[Deploy with Docker Compose](/deploy/platforms/docker_compose#_2-connect-the-configuration-to-the-compose-database)
can run PostgreSQL beside SympAuthy; that guide says which of the steps below it does for you.

## 1. Create the role and its database

```sql
CREATE ROLE sympauthy LOGIN PASSWORD '<the generated password>';
CREATE DATABASE sympauthy OWNER sympauthy;
```

**The role owns its database, and needs nothing else.** SympAuthy creates its tables in the database's `public`
schema the first time it starts, and updates them at every start after, and owning the database is what lets the role
create there. Give it no other database and no superuser right.

**The database must exist before SympAuthy starts.** The server creates the tables, not the database.

## 2. Require TLS

Unless the database runs on the same machine or the same private network as SympAuthy, ask for TLS by adding
`sslMode` to the URL:

```
r2dbc:postgresql://db.internal:5432/sympauthy?sslMode=require
```

`require` encrypts the connection, and refuses to start without TLS: a database that offers none stops the server at
startup. The URL is read by the [R2DBC PostgreSQL driver](https://github.com/pgjdbc/r2dbc-postgresql#getting-started),
whose documentation lists its other options, such as `verify-full`, which also checks the server's certificate against
one you give it. A certificate file you mount into the container must be readable by user `65532`, which the server
runs as.

## 3. Set the connection

```yaml
r2dbc:
  datasources:
    default:
      url: r2dbc:postgresql://db.internal:5432/sympauthy?sslMode=require
      username: sympauthy
      password: ${DATABASE_PASSWORD}
```

[`r2dbc.datasources.default`](/reference/configuration/database) takes the URL, the role and its password. The
password is read from the `DATABASE_PASSWORD` environment variable, as [Keep secrets out of the
configuration](/deploy/production/secrets) explains.

## 4. Count the connections

**SympAuthy opens a connection for each statement it sends the database, or for each transaction, and closes it
after.** It keeps no connection open between them, so the number it holds follows the requests it is answering and
the jobs it is running at that moment, not a size you set.

Every instance of SympAuthy, and everything else using the same PostgreSQL server, has to fit within the server's
`max_connections`, `100` unless it was changed. A connection PostgreSQL refuses fails the request that needed it with
a server error, and counts as a failure of the database, which degrades it on `/health` once failures follow each
other, as [Conditions](/deploy/run/monitoring/conditions#what-counts-as-a-failure) describes.

## 5. Back it up

**Back up the database as you would any production database**, with your PostgreSQL server's own tools or your cloud
provider's. It is the whole of SympAuthy's state: losing it loses every account, and every token already issued stops
being valid, since the keys that signed them are lost with it.

**Protect the backups as you protect the database.** They hold the private keys the server signs tokens with: anyone
holding a copy can sign tokens your applications accept.

## 6. Check the connection

Once SympAuthy is [deployed](/deploy/platforms/docker_compose) with this connection, its log says, on its first start
against the new database, that it created its tables:

```
INFO  o.f.core.internal.command.DbMigrate - Successfully applied N migrations to schema "public", now at version vX.Y.Z
```

Then ask it whether it reaches the database:

```sh
curl https://auth.example.com/health
```

It answers with `"database":{"name":"sympauthy","status":"UP", …}`.
