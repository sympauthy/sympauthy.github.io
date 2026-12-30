# Put a reverse proxy in front

A reverse proxy in front of the SympAuthy server receives every request at your public URL, and forwards it to the
server. This guide says what your proxy must do, where TLS ends between the two, tells SympAuthy which proxy it is
behind, and checks the result through your public URL. Any reverse proxy works; the [Security
Context](/reference/configuration/security-context#the-edges) page lists those SympAuthy knows, and what each one
needs.

The configuration of one proxy is on a page of its own:

- [Put nginx in front](/deploy/reverse_proxy/nginx).

## Before you start

You need:

- the address the proxy will reach SympAuthy at once it is deployed, which the deploy guide of your platform gives,
  such as [Deploy with Docker Compose](/deploy/platforms/docker_compose#_3-write-the-compose-file). On Kubernetes, it is
  the Service of the Helm chart, which the route the chart renders names itself, as [Deploy on
  Kubernetes](/deploy/platforms/kubernetes) sets it up;
- a host name for SympAuthy, such as `auth.example.com`, pointing to the proxy, and a TLS certificate for it, which
  the proxy holds unless it passes TLS through to the server, as step 2 describes.

## 1. Forward every path of a host of its own

Give SympAuthy a host name of its own, and forward every path under it. The server answers at the root of that host,
and each part of it lives under a path of its own:

| Path                          | What it serves                                                                 |
|-------------------------------|--------------------------------------------------------------------------------|
| `/.well-known/`               | the discovery document and the keys applications check tokens with           |
| `/api/`                       | the OAuth 2.1 and OpenID Connect endpoints, and SympAuthy's APIs              |
| `/flow/`                      | the sign-in pages                                                              |
| `/admin/`                     | the admin console                                                              |
| `/branding/`                  | the logo, icon and colours of the sign-in pages and the console               |
| `/health`                     | the server's [health](/deploy/run/monitoring/conditions#on-health)             |
| `/swagger-ui/`, `/openapi.yml` | the documentation of the APIs                                                 |

On Kubernetes, the Helm chart moves `/health` off this port, and it is read as [Deploy on
Kubernetes](/deploy/platforms/kubernetes#reading-health) says.

Forwarding the whole host keeps a path the server adds later working. A proxy forwarding only some paths breaks
whatever it leaves out: without `/branding`, the sign-in pages and the console lose their logo and colours.

## 2. Choose where TLS ends

The proxy listens on port `443`, and answers a request on port `80` with a redirect to the same URL over `https`. How
it then reaches the server is where TLS ends, which you write in
[`server.ssl.termination`](/reference/configuration/server#server-ssl):

```yaml
server:
  ssl:
    termination: proxy
```

**`proxy`: TLS ends at the proxy**, which holds the certificate of your public URL and forwards each request to the
server over plain HTTP, the only scheme the server then answers. Everything a user proves crosses that hop in the
clear: passwords, authorization codes and tokens. The [OAuth security best current
practice](https://www.rfc-editor.org/rfc/rfc9700.html#section-4.13) requires the hop to be protected against
eavesdropping, injection and replay, so write `proxy` only where nothing but the proxy and the server can reach it, the
same machine or a private network nothing else joins, as [Deploy with Docker Compose](/deploy/platforms/docker_compose)
does, or where something else encrypts the hop: a tunnel between the proxy and the server, or a service mesh that
refuses plain HTTP to the server.

**`server`: TLS ends at the server**, which answers HTTPS itself, from a certificate of its own that [Serve HTTPS from
SympAuthy](/deploy/tls/) sets up. Write it wherever other machines or workloads share the network between the proxy
and the server, such as a cluster where every workload reaches every other by default, and nothing else encrypts the
hop. The proxy reaches the server in one of two ways:

- **It re-encrypts**: it ends the user's TLS with the certificate of your public URL, and opens a TLS connection of its
  own to the server, checking the server's certificate against the root certificate of its chain and the name it was
  issued for. It sets the address header of step 4 as under `proxy`.
- **It passes TLS through**: it forwards the connection untouched, and the server's certificate is the one the browser
  checks, so it is issued for your public URL. The proxy cannot read the request, so it sets no header: step 4 then
  names no proxy, and the server records the proxy's address for every user, unless an edge further out, such as a
  CDN, ends TLS and sets a header of its own.

`none`, the third value, is for a server nobody reaches over TLS, such as the one [Run SympAuthy
locally](/getting-started/run_locally) starts: under `proxy` and `server`, the server refuses an `http` public URL.

Unless it passes TLS through, the proxy writes the address it received each request from in the header SympAuthy reads
for that proxy, which the [Security Context](/reference/configuration/security-context#the-edges) page lists for each
proxy step 4 can name.

**The server builds every URL it hands out from its configuration, never from the request.** It reads no
`X-Forwarded-Proto` nor `X-Forwarded-Host`: the public URL of the next step is all it needs to know about your proxy's
address.

## 3. Set the public URL

```yaml
urls:
  root: https://auth.example.com

auth:
  issuer: https://auth.example.com
```

[`urls.root`](/reference/configuration/#urls) and [`auth.issuer`](/reference/configuration/authorization#auth) are
your public URL, as the browser and your applications reach it through the proxy. Both are `https`: under `proxy`
and `server`, the server refuses an `http` one, and reports itself unready.

## 4. Tell SympAuthy which proxy it is behind

Behind a proxy, every request reaches the server from the proxy's address. To record where each user signs in from,
the server reads the address the proxy received the request from in a header, and only from the proxy you name:

```yaml
advanced:
  security-context:
    ip:
      provider: <the name of your proxy>
```

[`advanced.security-context.ip`](/reference/configuration/advanced#advanced-security-context-ip) takes the proxy's
name; the [Security Context](/reference/configuration/security-context#the-edges) page lists the names it accepts, the
header each one is read from, and what each proxy must do to set it.

A proxy passing TLS through, as step 2 describes, reads no request and sets no header: name it, and the server reads a
header the caller wrote. Leave `provider` out, or name the edge further out that ends TLS before it.

## 5. Close the server to everything but the proxy

**Naming a proxy promises that every request comes through it.** The server cannot tell a request the proxy forwarded
from one sent to it directly with a forged address header, so only the proxy may reach its port: a firewall rule or a
private network lets the proxy alone reach port `8080`. A rule counts only once something enforces it: a platform that
accepts a network policy without applying it leaves the port open to everything. [Deploy with Docker
Compose](/deploy/platforms/docker_compose#_3-write-the-compose-file) says how a Compose deployment does it, and [Deploy
on Kubernetes](/deploy/platforms/kubernetes#_4-write-the-values-file) how a Kubernetes deployment does.

[Naming a proxy is a promise](/reference/configuration/security-context#naming-a-proxy-is-a-promise) says what is at
stake. A deployment that cannot close the server names no proxy: it then records the proxy's address for every user.

## 6. Check it through your public URL

Once SympAuthy is deployed, [with Docker Compose](/deploy/platforms/docker_compose) or [on
Kubernetes](/deploy/platforms/kubernetes), with this configuration, ask for the discovery document through the proxy:

```sh
curl https://auth.example.com/.well-known/openid-configuration
```

It names your public URL as the issuer, and in every endpoint:

```json
{"issuer":"https://auth.example.com","authorization_endpoint":"https://auth.example.com/api/oauth2/authorize", …}
```

Then open `https://auth.example.com/admin` in a browser: the console shows with its logo, which says `/branding` is
forwarded too.
