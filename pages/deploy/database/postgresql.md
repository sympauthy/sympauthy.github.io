# Prepare PostgreSQL

This page gives the PostgreSQL commands and URL of [Prepare the database](/deploy/database/): the SQL creating the
role and its database, the URL requiring TLS, and the limit its connections fit within. That guide says what each
step does, sets the connection, and says what to back up; follow it, and take the configuration of its steps 1 to 4
from here.

## Before you start

You need:

- a PostgreSQL server, your own or one your cloud provider runs, and a way to run SQL on it as a role allowed to
  create roles and databases, such as `psql` as `postgres`;
- the password for SympAuthy's role the guide has you generate.

SympAuthy is tested against PostgreSQL 17.

## 1. Create the role and its database

```sql
CREATE ROLE sympauthy LOGIN PASSWORD '<the generated password>';
CREATE DATABASE sympauthy OWNER sympauthy;
```

SympAuthy creates its tables in the database's `public` schema, which owning the database lets the role create in,
as [step 1](/deploy/database/#_1-create-the-role-and-its-database) of the guide asks. Give it no superuser right.

## 2. Write the URL

```
r2dbc:postgresql://db.internal:5432/sympauthy?sslMode=require
```

This is the URL of [step 3](/deploy/database/#_3-set-the-connection) of the guide. `sslMode=require` requires TLS, as
[step 2](/deploy/database/#_2-require-tls) asks: it encrypts the connection, and a database that offers no TLS stops
the server at startup. Leave `sslMode` out only when the database runs on the same machine or the same private network
as SympAuthy.

The URL is read by the [R2DBC PostgreSQL driver](https://github.com/pgjdbc/r2dbc-postgresql#getting-started), whose
documentation lists its other options, such as `verify-full`, which also checks the server's certificate against one
you give it.

**The server refuses a URL reaching the database through several hosts, such as the driver's `failover` protocol, or
through a Unix `socket`.** It stops at startup, since it cannot migrate the database through either.

## 3. Fit within `max_connections`

The connections of every instance of SympAuthy, and of everything else using the same PostgreSQL server, have to fit
within the server's `max_connections`, `100` unless it was changed, as [step
4](/deploy/database/#_4-count-the-connections) of the guide counts them.

## 4. Check the connection

Once SympAuthy is deployed, [with Docker Compose](/deploy/platforms/docker_compose) or [on
Kubernetes](/deploy/platforms/kubernetes), with this connection, its log says, on its first start against the new
database, that it created its tables:

```
INFO  o.f.core.internal.command.DbMigrate - Successfully applied N migrations to schema "public", now at version vX.Y.Z
```

Then check it reaches the database, as [step 6](/deploy/database/#_6-check-the-connection) of the guide does.
