# Put a reverse proxy in front

The SympAuthy server answers plain HTTP. A reverse proxy in front of it holds the TLS certificate of your public URL,
and forwards every request to the server. This guide says what your proxy must do, tells SympAuthy which proxy it is
behind, and checks the result through your public URL. Any reverse proxy works; the [Security
Context](/reference/configuration/security-context#the-edges) page lists those SympAuthy knows, and what each one
needs.

The configuration of one proxy is on a page of its own:

- [Put nginx in front](/deploy/reverse_proxy/nginx).

## Before you start

You need:

- the address the proxy will reach SympAuthy at once it is deployed, which the [deploy
  guide](/deploy/platforms/docker_compose#_4-write-the-compose-file) of your platform gives;
- a host name for SympAuthy, such as `auth.example.com`, pointing to the proxy, and a TLS certificate for it.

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

Forwarding the whole host keeps a path the server adds later working. A proxy forwarding only some paths breaks
whatever it leaves out: without `/branding`, the sign-in pages and the console lose their logo and colours.

## 2. Terminate TLS at the proxy

The proxy:

- listens on port `443` with your certificate, and answers a request on port `80` with a redirect to the same URL
  over `https`;
- forwards each request to the server over plain HTTP, on a hop nothing else can read or write;
- writes the address it received the request from in the header SympAuthy reads for that proxy, which the [Security
  Context](/reference/configuration/security-context#the-edges) page lists for each proxy step 4 can name.

**Everything a user proves crosses the hop from the proxy to the server in the clear.** Passwords, authorization codes
and tokens travel it over plain HTTP, and the [OAuth security best current
practice](https://www.rfc-editor.org/rfc/rfc9700.html#section-4.13) requires that hop to be protected against
eavesdropping, injection and replay. Leave it as it is only where nothing but the proxy and the server can reach it:
the same machine, or a private network nothing else joins. On a network other machines or workloads share, such as a
cluster where every workload reaches every other by default, encrypt the hop, with a tunnel between the proxy and the
server or a service mesh that refuses plain HTTP to the server.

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
your public URL, as the browser and your applications reach it through the proxy.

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

## 5. Close the server to everything but the proxy

**Naming a proxy promises that every request comes through it.** The server cannot tell a request the proxy forwarded
from one sent to it directly with a forged address header, so only the proxy may reach its port: a firewall rule or a
private network lets the proxy alone reach port `8080`. A rule counts only once something enforces it: a platform that
accepts a network policy without applying it leaves the port open to everything. [Deploy with Docker
Compose](/deploy/platforms/docker_compose#_4-write-the-compose-file) says how a Compose deployment does it.

[Naming a proxy is a promise](/reference/configuration/security-context#naming-a-proxy-is-a-promise) says what is at
stake. A deployment that cannot close the server names no proxy: it then records the proxy's address for every user.

## 6. Check it through your public URL

Once SympAuthy is [deployed](/deploy/platforms/docker_compose) with this configuration, ask for the discovery
document through the proxy:

```sh
curl https://auth.example.com/.well-known/openid-configuration
```

It names your public URL as the issuer, and in every endpoint:

```json
{"issuer":"https://auth.example.com","authorization_endpoint":"https://auth.example.com/api/oauth2/authorize", …}
```

Then open `https://auth.example.com/admin` in a browser: the console shows with its logo, which says `/branding` is
forwarded too.
