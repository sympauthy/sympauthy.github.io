# Put nginx in front

This page gives the nginx configuration of [Put a reverse proxy in front](/deploy/reverse_proxy/): the
server block that terminates TLS and forwards to SympAuthy, and the name SympAuthy knows nginx by. That guide says
what each part does, sets the public URL, and closes the server to everything but the proxy; follow it, and take the
configuration of its steps 2 and 4 from here.

## Before you start

You need:

- nginx, and the address it will reach SympAuthy at once it is deployed, which the [deploy
  guide](/deploy/platforms/docker_compose#_4-write-the-compose-file) of your platform gives;
- a host name for SympAuthy, such as `auth.example.com`, pointing to nginx, and a TLS certificate for it.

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
  your platform gives, such as `127.0.0.1:8080` for an nginx installed on the machine Docker Compose runs SympAuthy on.
- **`proxy_pass http://`** forwards over plain HTTP, the only protocol the server answers. Passwords, codes and tokens
  cross that hop in the clear, so nginx reaches SympAuthy only over a hop [step
  2](/deploy/reverse_proxy/#_2-terminate-tls-at-the-proxy) of the guide says is protected: the same machine, a private
  network nothing else joins, or an encrypted one.
- **`proxy_set_header X-Real-IP $remote_addr;`** writes the address nginx received the request from in the header
  SympAuthy reads it from. nginx does not set it by itself: without this line, no user's address is recorded.
- **The second `server`** redirects every request on port `80` to `https`.

## 2. Name nginx to SympAuthy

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

## 3. Check it through your public URL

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
