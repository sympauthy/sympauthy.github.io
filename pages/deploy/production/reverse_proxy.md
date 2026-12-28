# Put a reverse proxy in front

The SympAuthy server answers plain HTTP. A reverse proxy in front of it holds the TLS certificate of your public URL,
and forwards every request to the server. This guide sets one up with nginx, tells SympAuthy which proxy it is behind,
and checks the result through your public URL. Any reverse proxy works the same way; the
[Security Context](/reference/configuration/security-context#the-edges) page lists what each one SympAuthy knows needs.

## Before you start

You need:

- SympAuthy running, reachable from the proxy; this guide reaches it at `http://sympauthy:8080`;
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

The proxy listens on port `443` with your certificate, and forwards to the server over plain HTTP, on a network only
the two of them share. With nginx:

```nginx
server {
    listen 443 ssl;
    server_name auth.example.com;

    ssl_certificate     /etc/nginx/certs/auth.example.com.crt;
    ssl_certificate_key /etc/nginx/certs/auth.example.com.key;

    location / {
        proxy_pass http://sympauthy:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}

server {
    listen 80;
    server_name auth.example.com;
    return 301 https://$host$request_uri;
}
```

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
      provider: nginx
```

[`advanced.security-context.ip`](/reference/configuration/advanced#advanced-security-context-ip) takes the proxy's
name; the [Security Context](/reference/configuration/security-context#the-edges) page lists the names it accepts, the
header each one is read from, and what each proxy must do to set it. nginx must write `X-Real-IP` itself, which the
`proxy_set_header X-Real-IP $remote_addr;` line of step 2 does.

## 5. Close the server to everything but the proxy

**Naming a proxy promises that every request comes through it.** The server cannot tell a request the proxy forwarded
from one sent to it directly with a forged `X-Real-IP`, so only the proxy may reach its port:

- with Docker Compose, keep the port published on `127.0.0.1` only, as [Install with Docker
  Compose](/deploy/install/docker_compose#_3-write-the-compose-file) does, and run the proxy on the same machine: a
  proxy running as a service of the same Compose file reaches the server at `sympauthy:8080`, and one installed on
  the machine at `127.0.0.1:8080`;
- on any other platform, a firewall rule or a private network that lets the proxy alone reach port `8080`.

[Naming a proxy is a promise](/reference/configuration/security-context#naming-a-proxy-is-a-promise) says what is at
stake. A deployment that cannot close the server names no proxy: it then records the proxy's address for every user.

## 6. Check it through your public URL

Restart SympAuthy with its new configuration, then ask for the discovery document through the proxy:

```sh
curl https://auth.example.com/.well-known/openid-configuration
```

It names your public URL as the issuer, and in every endpoint:

```json
{"issuer":"https://auth.example.com","authorization_endpoint":"https://auth.example.com/api/oauth2/authorize", …}
```

Then open `https://auth.example.com/admin` in a browser: the console shows with its logo, which says `/branding` is
forwarded too.
