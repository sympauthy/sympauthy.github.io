# Production checklist

This checklist lists what a production deployment sets before it serves its first user, in the order to set it. Each
step names its keys, which link to the Reference page saying everything they accept, and the guide that walks through
it where there is one. You write them into the configuration file you then deploy SympAuthy with, [with Docker
Compose](/deploy/platforms/docker_compose) or [on Kubernetes](/deploy/platforms/kubernetes), all but the environments
of step 1, which are an environment variable you set where you deploy it.

## Before you start

You need:

- the values listed by [What a deployment is made of](/deploy/components#_7-write-down-your-values);
- a configuration file to write the keys into, `application.yml`.

## 1. Turn on the environments

Set the `MICRONAUT_ENVIRONMENTS` environment variable to `default,admin`, and add to it, separated by commas, each
environment a later step has you choose: a [well-known provider](/reference/well-known_providers)'s in step 5, `mail`
in step 8.

- **`default`** gives every key the [Reference](/reference/configuration/#reading-the-reference-tables) marks with a
  default its value. Without it, you write each of those keys yourself.
- **`admin`** turns on the admin console and the invitation that creates its first administrator. Without it, the
  server reports itself unready until you write [`admin.enabled`](/reference/configuration/admin),
  `admin.integrated-ui` and `admin.audience` yourself, even to turn the console off.

[Environments](/reference/configuration/environments) lists the others, such as `mail`. On Kubernetes, the Helm chart
sets the variable from its `environments` value, as [Deploy on
Kubernetes](/deploy/platforms/kubernetes#_4-write-the-values-file) says.

## 2. Set the public URL

```yaml
urls:
  root: https://auth.example.com

auth:
  issuer: https://auth.example.com
```

[`urls.root`](/reference/configuration/#urls) is the address browsers are sent to, and
[`auth.issuer`](/reference/configuration/authorization#auth) the issuer written into every token. Both are your public
URL, over `https`, and **both are required**: a server missing either reports itself unready, naming the key.

## 3. Say where TLS ends

```yaml
server:
  ssl:
    termination: proxy
```

[`server.ssl.termination`](/reference/configuration/server#server-ssl) is `proxy` when your reverse proxy ends TLS and
forwards plain HTTP to the server, and `server` when TLS reaches the server, which then answers HTTPS from a
certificate of its own. [Put a reverse proxy in front](/deploy/reverse_proxy/#_2-choose-where-tls-ends) says which
your deployment writes; under `server`, [Serve HTTPS from SympAuthy](/deploy/tls/) sets the certificate's keys. **It is
required**, and neither value accepts an `http` public URL in step 2.

## 4. Connect the database

[`r2dbc.datasources.default`](/reference/configuration/database)'s `url`, `username` and `password`. [Prepare the
database](/deploy/database/) creates the database, and the page of your database, such as [Prepare
PostgreSQL](/deploy/database/postgresql), gives the URL.

## 5. Give your users a way to sign in

The server starts without one, and nobody can then sign up or sign in. Choose at least one:

- **a password**: [`auth.by-password.enabled`](/reference/configuration/authorization#auth-by-password), with the
  [claims](/reference/configuration/claim) a user signs in with listed in
  [`auth.identifier-claims`](/reference/configuration/authorization#auth) and enabled, such as `email`;
- **a third-party provider**, such as Google: [`providers.<id>`](/reference/configuration/provider), or a
  [well-known provider](/reference/well-known_providers)'s environment.

## 6. Register your applications

Each application that signs its users in, or calls an API, is a [client](/concepts/clients/client):
[`clients.<id>`](/reference/configuration/client), with its redirect URIs and the scopes it may ask for. The
developer of the application knows what it needs: [Plan your integration](/integrate/plan) is the list of what they
ask you for.

A client's users sign in through the pages the server serves under `/flow`, unless you name pages of your own with
[`flows.<id>`](/reference/configuration/authorization#flows-id). A deployment using the bundled pages sets no flow.

## 7. Name the reverse proxy in front

[`advanced.security-context.ip`](/reference/configuration/advanced#advanced-security-context-ip), so the server reads
each user's address from your proxy rather than seeing the proxy's own.
[Put a reverse proxy in front](/deploy/reverse_proxy/) sets it with the proxy. A proxy that passes TLS through to the
server reads no request and sets no header, so is not named: leave the key out, or name an edge further out that ends
TLS before it, as [step 4](/deploy/reverse_proxy/#_4-tell-sympauthy-which-proxy-it-is-behind) of that guide says.

## 8. Connect a mail server, if SympAuthy sends mail

[`javamail`](/reference/configuration/mail), when the server validates email addresses or emails the code that resets a
forgotten password. Setting `javamail` connects the mail server and turns nothing else on.

The `mail` environment, added to `MICRONAUT_ENVIRONMENTS` as step 1 says, does more than send mail: it turns on
password sign-in with the email address as the identifier, email validation and account merging, as
[Environments](/reference/configuration/environments) lists. Add it when you want those, not to connect a mail
server.

## 9. Move the secrets out of the file

The database password, each client's secret and every other secret: [Keep secrets out of the
configuration](/deploy/secrets) lists them and says how to pass them.

## 10. Check the deployment

Once the server is deployed, [with Docker Compose](/deploy/platforms/docker_compose) or [on
Kubernetes](/deploy/platforms/kubernetes), with the configuration complete:

1. **The log's banner says the server is ready**, and lists no error: `SympAuthy v%sympauthy.version% is ready and has
   found the following elements in its configuration:`, followed by the issuer you set, where TLS ends, and the counts
   of clients, scopes and claims it found. A server whose configuration has errors keeps running and reports itself
   unready, `/health` answering `DOWN` with a `503`: the banner lists every error in SympAuthy's own keys instead, each
   with the key it concerns. A server that cannot start stops, with an error in its log and no banner: a `${…}`
   placeholder whose variable is not set, or a database it cannot connect to. A platform that restarts a stopped
   container shows it restarting over and over.
2. **`/health` answers `UP`**, through your public URL:

   ```sh
   curl https://auth.example.com/health
   ```

   with `"config"` and `"database"` both `UP`. On Kubernetes, read `/health` as [Deploy on
   Kubernetes](/deploy/platforms/kubernetes#reading-health) says.
3. **The discovery document names your public URL** as its `issuer`:

   ```sh
   curl https://auth.example.com/.well-known/openid-configuration
   ```

4. **Someone signs in.** [Sign in as the first administrator](/deploy/run/first_administrator) is the first
   sign-in of most deployments; signing in to one of your applications checks its client too.
