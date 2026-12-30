# Prepare the database

SympAuthy keeps everything it knows in a database: accounts, grants, and the keys it signs tokens with. This guide
says what that database must be, connects SympAuthy to it over TLS, and says how many connections to expect and what
to back up. The keys it sets are listed on the [database configuration](/reference/configuration/database) page.

The commands and the URL of each database SympAuthy runs on in production are on a page of its own:

- [Prepare PostgreSQL](/deploy/database/postgresql).

## Before you start

You need:

- a database server SympAuthy runs on, your own or one your cloud provider runs, and a way to create a role and a
  database on it;
- a password for SympAuthy's role, generated rather than chosen, such as the output of `openssl rand -hex 32`.

[Deploy with Docker Compose](/deploy/platforms/docker_compose#_2-connect-the-configuration-to-the-compose-database)
can run the database beside SympAuthy; that guide says which of the steps below it does for you.

## 1. Create the role and its database

Create the role SympAuthy connects as, with the generated password, and a database it owns. Your database's page
gives the commands.

**The role owns its database, and needs nothing else.** SympAuthy creates its tables the first time it starts, and
updates them at every start after, and owning the database is what lets the role create them. Give it no other
database and no administrator right.

**The database must exist before SympAuthy starts.** The server creates the tables, not the database.

## 2. Require TLS

Unless the database runs on the same machine or the same private network as SympAuthy, require TLS in the connection's
URL, with the option your database's page gives. A certificate file you mount into the container must be readable by
user `65532`, which the server runs as.

## 3. Set the connection

```yaml
r2dbc:
  datasources:
    default:
      url: <the URL your database's page gives>
      username: sympauthy
      password: ${DATABASE_PASSWORD}
```

[`r2dbc.datasources.default`](/reference/configuration/database) takes the URL, the role and its password. The
password is read from the `DATABASE_PASSWORD` environment variable, as [Keep secrets out of the
configuration](/deploy/secrets) explains.

## 4. Count the connections

**SympAuthy opens a connection for each statement it sends the database, or for each transaction, and closes it
after.** It keeps no connection open between them, so the number it holds follows the requests it is answering and
the jobs it is running at that moment, not a size you set.

Every instance of SympAuthy, and everything else using the same database server, has to fit within the connections
the server accepts, a limit your database's page names. A connection the database refuses fails the request that
needed it with a server error, and counts as a failure of the database, which degrades it on `/health` once failures
follow each other, as [Conditions](/deploy/run/monitoring/conditions#what-counts-as-a-failure) describes.

## 5. Back it up

**Back up the database as you would any production database**, with your database server's own tools or your cloud
provider's. It is the whole of SympAuthy's state: losing it loses every account, and every token already issued stops
being valid, since the keys that signed them are lost with it.

**Protect the backups as you protect the database.** They hold the private keys the server signs tokens with: anyone
holding a copy can sign tokens your applications accept.

## 6. Check the connection

Once SympAuthy is deployed, [with Docker Compose](/deploy/platforms/docker_compose) or [on
Kubernetes](/deploy/platforms/kubernetes), with this connection, its log says, on its first start against the new
database, that it created its tables; your database's page shows the line. Then ask it whether it reaches the database:

```sh
curl https://auth.example.com/health
```

It answers with `"database":{"name":"sympauthy","status":"UP", …}`. On Kubernetes, read `/health` as [Deploy on
Kubernetes](/deploy/platforms/kubernetes#reading-health) says.
