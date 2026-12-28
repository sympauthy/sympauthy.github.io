# Receiver

This section declares the [receivers](/concepts/clients/client#receivers): the servers SympAuthy calls about a client — the
client's own backend, or a [risk platform](/concepts/clients/client#risk-platforms) watching its users. A receiver is declared once and referenced by id from the
[`receivers`](/reference/configuration/client#clients-id) of every client whose callbacks it receives, directly or
through the client's template. A receiver that no client references is refused at startup.

## ```receivers.<id>```

| Key             | Type            | Description                                                                                                                                                                                                                                                                                                              | Required<br>Default |
|-----------------|-----------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```<id>```                 | string          | Unique identifier of the receiver, referenced from a client's `receivers`. [`/health`](/deploy/run/monitoring/conditions#on-health), which anybody may read, lists a receiver by it while the receiver is failing. Refused at startup when it is `impact`, a key `/health` publishes beside the receivers it lists.                                                                                                                                                  | **YES**             |
| ```backchannel-logout```   | object          | Where the `backchannel-logout` callback is posted. See [`receivers.<id>.backchannel-logout`](#receivers-id-backchannel-logout). Required while `callbacks` lists `backchannel-logout`, and refused otherwise.                                                                                                                              | Conditional         |
| ```callbacks```            | array of string | The callbacks this receiver receives, for every client referencing it. Supported values: `authorization`, the [authorization webhook](/integrate/beyond_sign_in/authorization_webhook); `backchannel-logout`, the [logout token](/reference/security#backchannel-logout) posted when a grant of the client is revoked; and `shared-signals`, the [Shared Signals events](/reference/security#shared-signals) pushed to the client's risk platform. At least one, each listed once.     | **YES**             |
| ```secret```               | string          | Key the body of each `authorization` callback is signed with, using HMAC-SHA256; the signature is sent in the `X-SympAuthy-Signature` header. Every client referencing the receiver shares it. Use a random string of at least 32 characters. Required while `callbacks` lists `authorization`, and refused otherwise.                       | Conditional         |
| ```shared-signals```       | object          | Where the `shared-signals` callback is pushed, and which events. See [`receivers.<id>.shared-signals`](#receivers-id-shared-signals). Required while `callbacks` lists `shared-signals`, and refused otherwise. Declaring the callback requires [`auth.issuer`](/reference/configuration/authorization#auth) to be an `https` URL naming a host with no path, query or fragment, a lone trailing `/` aside, and [`urls.root`](/reference/configuration/#urls) to be `https`: the configuration is refused at startup otherwise. | Conditional         |
| ```url```                  | string          | The URL the `authorization` callback is POSTed to. Must be an absolute `http` or `https` URL naming a host. Accepts `${urls.root}`, the root URL of the authorization server, but no `${client.uris.<key>}`: a receiver belongs to no single client. Required while `callbacks` lists `authorization`, and refused otherwise.                                                        | Conditional         |

## ```receivers.<id>.backchannel-logout```

| Key        | Type   | Description                                                                                                                                                                                                                                                           | Required<br>Default |
|------------|--------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```uri```  | string | The endpoint each logout token is POSTed to, for every client referencing the receiver — `uri`, as the specification names it, not `url`. Must be an absolute `https` URL naming a host, with no fragment; `http` is refused, `localhost` included. Accepts `${urls.root}`, but no `${client.uris.<key>}`. | **YES**             |

## ```receivers.<id>.shared-signals```

| Key                          | Type            | Description                                                                                                                                                                                                                                                           | Required<br>Default |
|------------------------------|-----------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```authorization-header```   | string          | Value of the `Authorization` header sent with every event pushed to `endpoint`, for every client referencing the receiver — such as `Bearer <token>`, for a token the risk platform issued; sent as written. The [Admin API](/reference/api/admin) never returns it. When absent, events are pushed without the header. | NO                  |
| ```endpoint```               | string          | The endpoint each event is POSTed to, for every client referencing the receiver: the risk platform's push endpoint, not the receiver's `url`. Must be an absolute `https` URL naming a host, with no fragment; `http` is refused, `localhost` included. Accepts `${urls.root}`, but no `${client.uris.<key>}`. | **YES**             |
| ```events```                 | array of string | The event types pushed, each by its URI: `https://schemas.openid.net/secevent/caep/event-type/session-revoked` and `https://schemas.openid.net/secevent/caep/event-type/credential-change`; any other, the verification event's included, is refused. At least one. `session-revoked`, listed or included by default, is refused at startup unless at least one client referencing the receiver is allowed [`authorization_code`](/reference/configuration/client#clients-id-allowed-grant-types): a receiver referenced only by service accounts lists `credential-change` alone. | NO<br>every event type |

## Example

```yaml
receivers:
  orders-backend:
    url: https://orders.example.com/sympauthy/authorize
    secret: "a3f1b9c7e2d84f6a9b0c1d2e3f4a5b6c"
    callbacks:
      - authorization

clients:
  orders-web:
    receivers:
      - orders-backend
  orders-mobile:
    receivers:
      - orders-backend
```

One backend receiving both `authorization` and `backchannel-logout` declares the keys of each. A logout token needs no `secret`: it is signed with
SympAuthy's own key, which the backend checks against the keys the discovery document publishes — see
[Sign your users out](/integrate/beyond_sign_in/sign_out#check-it-and-end-the-session).

```yaml
receivers:
  orders-backend:
    url: https://orders.example.com/sympauthy/authorize
    secret: "a3f1b9c7e2d84f6a9b0c1d2e3f4a5b6c"
    backchannel-logout:
      uri: https://orders.example.com/sympauthy/backchannel-logout
    callbacks:
      - authorization
      - backchannel-logout
```

Every callback of one receiver shares its [condition](/deploy/run/monitoring/conditions) and its
[circuit breaker](/reference/configuration/advanced#advanced-circuit-breakers), so a logout or risk platform endpoint
that keeps failing also stops the authorization webhook calls. Declaring the logout endpoint as a receiver of its own keeps them apart:

```yaml
receivers:
  orders-logout:
    backchannel-logout:
      uri: https://orders.example.com/sympauthy/backchannel-logout
    callbacks:
      - backchannel-logout

clients:
  orders-web:
    receivers:
      - orders-backend
      - orders-logout
```

A risk platform is best declared as a receiver of its own, for the same reason: a platform refusing events would
otherwise stop the webhook calls of the backend it shares a receiver with. Each event names the client it is about as
its `aud`, so one receiver serves every client referencing it — see
[Pushing Shared Signals events](/reference/security#shared-signals). `orders-backend` is the receiver declared above.

```yaml
receivers:
  risk-platform:
    shared-signals:
      endpoint: https://risk.example.com/ssf/events
      authorization-header: "Bearer 5f2c8e1a9b7d4c3e8f6a0b1c2d3e4f5a"
      events:
        - https://schemas.openid.net/secevent/caep/event-type/credential-change
    callbacks:
      - shared-signals

clients:
  orders-web:
    receivers:
      - orders-backend
      - risk-platform
```
