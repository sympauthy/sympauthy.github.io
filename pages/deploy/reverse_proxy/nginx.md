# Put nginx in front

This page gives the nginx configuration of [Put a reverse proxy in front](/deploy/reverse_proxy/): the
server block that terminates TLS and forwards to SympAuthy, over plain HTTP or re-encrypted, and the name SympAuthy
knows nginx by. That guide says what each part does, where TLS ends, sets the public URL, and closes the server to
everything but the proxy; follow it, and take the configuration of its steps 2 and 4 from here.

## Before you start

You need:

- nginx, and the address it will reach SympAuthy at once it is deployed, which the [deploy
  guide](/deploy/platforms/docker_compose#_3-write-the-compose-file) of your platform gives;
- a host name for SympAuthy, such as `auth.example.com`, pointing to nginx, and a TLS certificate for it;
- when TLS ends at SympAuthy, the root certificate of the authority that issued SympAuthy's, in PEM, and the name it
  is issued for, as [Serve HTTPS from SympAuthy](/deploy/tls/#before-you-start) gets them.

## 1. Write the server block

```nginx
server {
    listen 443 ssl;
    server_name auth.example.com;

    ssl_certificate     /etc/nginx/certs/auth.example.com.crt;
    ssl_certificate_key /etc/nginx/certs/auth.example.com.key;

    location / {
        proxy_pass http://<the address of SympAuthy>;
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

- **`location /`** forwards every path of the host, as [step
  1](/deploy/reverse_proxy/#_1-forward-every-path-of-a-host-of-its-own) of the guide asks, to the address
  the deploy guide of your platform gives.
- **`proxy_pass http://`** forwards over plain HTTP, which the server answers when
  [`server.ssl.termination`](/reference/configuration/server#server-ssl) is `proxy`. Passwords, codes and tokens
  cross that hop in the clear, so nginx reaches SympAuthy this way only over a hop [step
  2](/deploy/reverse_proxy/#_2-choose-where-tls-ends) of the guide says plain HTTP is enough for: the same machine, a
  private network nothing else joins, or a hop a tunnel or a service mesh encrypts. Elsewhere, re-encrypt, as step 2
  below does.
- **`proxy_set_header X-Real-IP $remote_addr;`** writes the address nginx received the request from in the header
  SympAuthy reads it from. nginx does not set it by itself: without this line, no user's address is recorded.
- **The second `server`** redirects every request on port `80` to `https`.

## 2. Re-encrypt to SympAuthy, if TLS ends at it

When TLS ends at the server, as [Serve HTTPS from SympAuthy](/deploy/tls/) sets it up, replace the `location` of step
1 with:

```nginx
    location / {
        proxy_pass https://<the address of SympAuthy>;
        proxy_ssl_verify on;
        proxy_ssl_trusted_certificate /etc/nginx/certs/sympauthy-ca.crt;
        proxy_ssl_verify_depth 2;
        proxy_ssl_name <the name SympAuthy's certificate is issued for>;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
```

- **`proxy_pass https://`** opens a TLS connection of nginx's own to the server.
- **`proxy_ssl_verify on`** checks the server's certificate. nginx checks none unless told to, and would then send
  every request to whatever answers at that address, the certificate the server signs itself while it is unready
  included.
- **`proxy_ssl_trusted_certificate`** is the root certificate of the server's chain, in PEM. An intermediate
  certificate is not enough: nginx checks the chain up to its root.
- **`proxy_ssl_verify_depth`** is the most intermediate certificates nginx follows up the chain, one unless you write
  it: `2` covers a chain with one or two, and a longer chain needs its count.
- **`proxy_ssl_name`** is the name the certificate is checked against, such as `sympauthy.internal`. Without it,
  nginx checks the host of `proxy_pass`.

nginx then answers `502` for a server whose certificate it cannot check, and writes `upstream SSL certificate` in its
error log, with the reason.

## 3. Name nginx to SympAuthy

```yaml
advanced:
  security-context:
    ip:
      provider: nginx
```

[`advanced.security-context.ip`](/reference/configuration/advanced#advanced-security-context-ip) set to `nginx` reads
each user's address from `X-Real-IP`, as the [Security Context](/reference/configuration/security-context#the-edges)
page lists. Only nginx may reach the server once it is named, as [step
5](/deploy/reverse_proxy/#_5-close-the-server-to-everything-but-the-proxy) of the guide says.

## 4. Check it through your public URL

Reload nginx and, once SympAuthy is [deployed](/deploy/platforms/docker_compose) with this configuration, ask for the
discovery document through nginx:

```sh
curl https://auth.example.com/.well-known/openid-configuration
```

It names your public URL as the issuer, once [step 3](/deploy/reverse_proxy/#_3-set-the-public-url) of the
guide has set it:

```json
{"issuer":"https://auth.example.com","authorization_endpoint":"https://auth.example.com/api/oauth2/authorize", …}
```
