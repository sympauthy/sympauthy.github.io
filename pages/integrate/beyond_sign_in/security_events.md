# Security Events

SympAuthy can tell your application when something happens to the accounts of its users: a session ended, a password
reset, a second factor enrolled or removed. It pushes each change as a signed **Security Event Token**, as a
transmitter of [OpenID Shared Signals](https://openid.net/specs/openid-sharedsignals-framework-1_0.html), to an
endpoint you build — in your application's backend, or in the [risk platform](/concepts/clients/client#risk-platforms)
watching its users. Everything pushed about one client is that client's **stream**, which your application can also
read, and ask to test.

This guide takes you through building the endpoint that receives the events, acting on each one, and checking that
they reach it. What each event carries, and every answer SympAuthy gives, are in
[Pushing Shared Signals events](/reference/security#shared-signals) and
[Reading a Shared Signals stream](/reference/security#shared-signals-stream).

## Before you start

You need:

- an application registered with SympAuthy, as [Plan your integration](/integrate/plan) describes, and its **client
  id**: it names the stream, and is the `aud` of every event on it;
- an `https` URL that SympAuthy's server can reach, to serve the endpoint at. SympAuthy refuses to push to an `http`
  URL, `localhost` included;
- a SympAuthy server whose issuer is an `https` URL naming a host with no path, and whose root URL is `https` too: a
  server refuses at startup a receiver of the events otherwise, as
  [`shared-signals`](/reference/configuration/receiver#receivers-id-shared-signals) says. The server
  [run locally](/getting-started/run_locally) serves `http`, so it cannot push to you;
- a library that verifies a JWT against a JSON Web Key Set fetched from a URL, such as
  [`jose`](https://github.com/panva/jose) for Node.js, which the samples below use, or
  [Nimbus JOSE + JWT](https://connect2id.com/products/nimbus-jose-jwt) for the JVM.

The samples below serve the endpoint with [Express](https://expressjs.com/), and were checked with Node.js 24,
Express 5.3 and `jose` 6.3.

## 1. Ask the operator for the receiver

The events are pushed to a [receiver](/concepts/clients/client#receivers), which the operator declares in the
server's configuration and your client references. Generate a random value of at least 32 characters, the token your
endpoint expects in the `Authorization` header of each push, and send the operator:

- the URL of your endpoint;
- the `Authorization` value, `Bearer <the token>`, by a channel that keeps it secret;
- the events you want, each by its URI, or every one SympAuthy pushes:
  - `https://schemas.openid.net/secevent/caep/event-type/session-revoked`, when a
    [grant](/concepts/grants/grant) that issued your client an ID token is revoked: your application ends the session
    it opened from those tokens. A client that signs no user in opens no session: ask for `credential-change` alone;
  - `https://schemas.openid.net/secevent/caep/event-type/credential-change`, when one of your users resets their
    password, or enrolls or removes a second factor;
- to check delivery at [step 5](#_5-check-it-works), your client itself
  [confidential](/reference/configuration/client#clients-id) and allowed the `client_credentials`
  [grant type](/reference/configuration/client#clients-id-allowed-grant-types), with the
  [client scope](/concepts/authorization/scope#client-scope) `ssf:stream:read` in its
  [`allowed-scopes`](/reference/configuration/client#clients-id) where it sets them, and granted to it by a
  [client scope granting rule](/concepts/authorization/client_authorization#scope-granting-rules): none grants it out
  of the box. SympAuthy answers a client about its own stream alone, so no other client can check yours, and a public
  client — a single-page or native application — cannot check its stream.

The operator declares them as a receiver of the `shared-signals` callback, with its
[`shared-signals`](/reference/configuration/receiver#receivers-id-shared-signals) settings, and adds it to your
client's [`receivers`](/reference/configuration/client#clients-id):

```yaml
receivers:
  orders-events:
    shared-signals:
      endpoint: https://orders.example.com/sympauthy/events
      authorization-header: "Bearer 5f2c8e1a9b7d4c3e8f6a0b1c2d3e4f5a"
    callbacks:
      - shared-signals

clients:
  orders-web:
    receivers:
      - orders-events
```

`events` is left out: the receiver is pushed every event SympAuthy sends, and is pushed new ones as SympAuthy comes to
send them. A receiver referenced by several clients pushes the stream of each to the same endpoint, and each event
names its client in `aud`. Ask back for the **issuer** of the server, and the client id of each client whose stream
reaches your endpoint.

## 2. Verify each event

SympAuthy POSTs each event at your endpoint shortly after the change — within five seconds by default — with the
token itself as the body:

```http
POST /sympauthy/events HTTP/1.1
Host: orders.example.com
Content-Type: application/secevent+jwt
Accept: application/json
Authorization: Bearer 5f2c8e1a9b7d4c3e8f6a0b1c2d3e4f5a

eyJ...
```

Your endpoint checks, in order:

1. **The `Authorization` header** is the value you gave the operator. It is how you know the push is one you agreed to
   take: the token's signature proves it comes from SympAuthy, not that it was meant for you.
2. **The signature**, against the keys at the `jwks_uri` of `<issuer>/.well-known/openid-configuration`.
3. **The header `typ`** is `secevent+jwt`, **`iss`** is the issuer, and **`aud`** is one of your client ids.

A Security Event Token carries no `exp` and no `sub`: a library requiring either refuses every event, so turn that off.

```typescript
import express from "express";
import { timingSafeEqual } from "node:crypto";
import { createRemoteJWKSet, errors, jwtVerify, type JWTPayload } from "jose";

const issuer = "https://auth.example.com";
const jwksUri = "https://auth.example.com/.well-known/public.jwk"; // copied from the discovery document
const clientIds = ["orders-web"];

// The tokens accepted, comma-separated: the current one, and the next one while it is being changed.
const tokens = (process.env.SYMPAUTHY_EVENTS_TOKENS ?? "").split(",").filter((token) => token !== "");
if (tokens.length === 0) {
  throw new Error("SYMPAUTHY_EVENTS_TOKENS is not set");
}
const expectedAuthorizations = tokens.map((token) => Buffer.from(`Bearer ${token}`));
const keys = createRemoteJWKSet(new URL(jwksUri));

function isAuthorized(authorization: string | undefined): boolean {
  const received = Buffer.from(authorization ?? "");
  return expectedAuthorizations.some(
    (expected) => received.length === expected.length && timingSafeEqual(received, expected),
  );
}

// The errors that say the token itself is wrong. Any other, such as the keys failing to load, is thrown.
const refusals = [
  errors.JWSInvalid, errors.JWTInvalid, errors.JOSEAlgNotAllowed,
  errors.JWSSignatureVerificationFailed, errors.JWTClaimValidationFailed,
];

async function verify(token: string): Promise<JWTPayload | null> {
  try {
    const { payload } = await jwtVerify(token, keys, { issuer, audience: clientIds, typ: "secevent+jwt" });
    return payload;
  } catch (error) {
    if (refusals.some((refusal) => error instanceof refusal)) {
      return null;
    }
    throw error;
  }
}
```

## 3. Answer SympAuthy

Your endpoint answers `202` to every event it could verify, whatever it does with it, and once it has stored it.
SympAuthy reads the answer this way, as [What its answer does](/reference/security#shared-signals-answer) details:

| Your endpoint                                                              | The event                                  |
|----------------------------------------------------------------------------|--------------------------------------------|
| answers `2xx`                                                              | delivered                                  |
| answers `408`, `429` or `5xx`, does not answer in time, or is down         | sent again later, under the same `jti`     |
| answers a redirect, or any other `4xx`                                     | given up: SympAuthy never sends it again   |

So:

- **Answer `401` to a push whose `Authorization` header is wrong, and `400` to a token that fails verification.** Each
  gives the event up for good.
- **Answer `5xx` when your endpoint cannot verify for a cause of its own**, such as SympAuthy's keys failing to load:
  the event is sent again. Express answers `500` to the error the sample throws.
- **Accept the old and the new `Authorization` value while it changes.** Add the new one to your endpoint, send it to
  the operator, and remove the old one once their server pushes with the new: the events waiting when their server
  restarts go out with the new value at once, and a value your endpoint refuses loses them.
- **Add a client id to `clientIds` before the operator adds that client to the receiver.** An event whose `aud` your
  endpoint does not know fails verification, is answered `400`, and is lost.
- **Answer `202` to an event about a user or a session you do not know**, and to an event of a type you do not
  handle: a receiver left to its default is pushed every event SympAuthy comes to send.
- **Treat a `jti` you have already stored as received, and answer `202` again.** An event is sent until it is
  delivered, so the same one can arrive twice, as when your answer was lost on the way back.
- **Store the event and answer, then act on it.** An answer that takes longer than
  [`advanced.client-events.timeout`](/reference/configuration/advanced#advanced-client-events), five seconds by
  default, is a failure, and an endpoint that keeps failing shows the receiver as failing on the operator's
  [`/health`](/deploy/run/monitoring/conditions#on-health). Keep the stored events as your work queue, each marked
  once your application has acted on it, so that an event stored before a crash is still acted on after it.

```typescript
const app = express();

app.post("/sympauthy/events", express.text({ type: "application/secevent+jwt" }), async (req, res) => {
  if (!isAuthorized(req.header("authorization"))) {
    res.status(401).end();
    return;
  }
  const event = await verify(req.body);
  if (event === null) {
    res.status(400).end();
    return;
  }
  await storeIfNew(event); // one record per jti, marked to handle when it is new
  res.status(202).end();
});

// Elsewhere, a worker acts on each record marked to handle, then marks it handled.
```

## 4. Act on each event

`events` holds one member, keyed by the event's URI, and `sub_id` says whom the event is about. Read both, and ignore
an event whose URI you do not handle. Every event one change sends, to whichever client, carries the same `txn`, and
`initiating_entity` says who made the change: `user` for the end-user's own act, `admin` for an administrator's,
`policy` for SympAuthy enforcing a rule.

### A session revoked

```json
{
  "iss": "https://auth.example.com",
  "aud": "orders-web",
  "iat": 1798459200,
  "jti": "3c0d6c1a-0f6e-4a8e-9d3b-6f1c2e7a8b90",
  "txn": "a8d2f1e4-5b6c-4d7e-8f90-1a2b3c4d5e6f",
  "sub_id": {
    "format": "complex",
    "user": { "format": "iss_sub", "iss": "https://auth.example.com", "sub": "550e8400-e29b-41d4-a716-446655440000" },
    "session": { "format": "opaque", "id": "7a1e5b2c-9d3f-4e8a-b6c0-2f4d8e1a3b5c" }
  },
  "events": {
    "https://schemas.openid.net/secevent/caep/event-type/session-revoked": {
      "event_timestamp": 1798459199,
      "initiating_entity": "user"
    }
  }
}
```

`sub_id.user.sub` is the user, as the `sub` of your ID tokens names them, and `sub_id.session.id` is the `sid` of the
ID tokens of the grant revoked. End every session your application opened from ID tokens carrying that `sid`: it
would otherwise last until a refresh is refused. A client whose receivers also take the [logout token](/integrate/beyond_sign_in/sign_out#_4-end-the-session-when-sympauthy-tells-you) is sent both for
one revocation: ending a session already ended does nothing.

### A credential changed

```json
{
  "iss": "https://auth.example.com",
  "aud": "orders-web",
  "iat": 1798459200,
  "jti": "9e4b2a7c-1d5f-4c3e-8a6b-0f2d4e6a8c1b",
  "txn": "b4c6d8e0-2f1a-4b3c-9d5e-7f8a0b1c2d3e",
  "sub_id": { "format": "iss_sub", "iss": "https://auth.example.com", "sub": "550e8400-e29b-41d4-a716-446655440000" },
  "events": {
    "https://schemas.openid.net/secevent/caep/event-type/credential-change": {
      "event_timestamp": 1798459199,
      "initiating_entity": "admin",
      "change_type": "delete",
      "credential_type": "fido2-platform"
    }
  }
}
```

`sub_id.sub` is the user. `change_type` and `credential_type` say what changed: `update` of a `password` for a reset,
`create` or `delete` of a second factor — `app` for an authenticator application, `fido2-roaming` for a passkey on a
security key or a phone, `fido2-platform` for any other passkey. Your application decides what follows: tell the user
by a channel of its own, so they hear of a change they did not make, or ask them to sign in again before what it
guards. Every client acting under a [consent](/concepts/authorization/consent) the user holds is sent the event, so
it reaches your client whether or not the user signed in to it recently.

## 5. Check it works

SympAuthy pushes a **verification event** to your stream when your application asks for one. Obtain a token for your
client with the client credentials grant, as the [Client API](/reference/api/client#obtaining-an-access-token)
describes, asking for `ssf:stream:read`:

```http
POST /api/oauth2/token HTTP/1.1
Host: auth.example.com
Content-Type: application/x-www-form-urlencoded

grant_type=client_credentials&client_id=orders-web&client_secret=YOUR_CLIENT_SECRET&scope=ssf%3Astream%3Aread
```

Read your stream with it, under its id, which is your client id:

```http
GET /api/ssf/stream?stream_id=orders-web HTTP/1.1
Host: auth.example.com
Authorization: Bearer <access_token>
```

```json
{
  "stream_id": "orders-web",
  "iss": "https://auth.example.com",
  "aud": "orders-web",
  "events_supported": [
    "https://schemas.openid.net/secevent/caep/event-type/session-revoked",
    "https://schemas.openid.net/secevent/caep/event-type/credential-change"
  ],
  "events_requested": [
    "https://schemas.openid.net/secevent/caep/event-type/session-revoked",
    "https://schemas.openid.net/secevent/caep/event-type/credential-change"
  ],
  "events_delivered": [
    "https://schemas.openid.net/secevent/caep/event-type/session-revoked",
    "https://schemas.openid.net/secevent/caep/event-type/credential-change"
  ],
  "delivery": {
    "method": "urn:ietf:rfc:8935",
    "endpoint_url": "https://orders.example.com/sympauthy/events"
  },
  "min_verification_interval": 60
}
```

Check that `delivery.endpoint_url` is your endpoint, and `events_delivered` the events you asked for. Then ask for a
verification event, with a `state` of your choice:

```http
POST /api/ssf/verify HTTP/1.1
Host: auth.example.com
Authorization: Bearer <access_token>
Content-Type: application/json

{"stream_id": "orders-web", "state": "check-2026-12-28T10:00"}
```

SympAuthy answers `204`, and within a few seconds your endpoint receives:

```json
{
  "iss": "https://auth.example.com",
  "aud": "orders-web",
  "iat": 1798459260,
  "jti": "5d7f9b1c-3e2a-4c6b-8d0f-1a3c5e7b9d2f",
  "sub_id": { "format": "opaque", "id": "orders-web" },
  "events": {
    "https://schemas.openid.net/secevent/ssf/event-type/verification": {
      "state": "check-2026-12-28T10:00"
    }
  }
}
```

When your endpoint stores an event carrying the `state` you sent and answers `202`, the events of your stream reach
it. SympAuthy accepts one verification request per stream every 60 seconds.

| You see                                                        | What to do                                                                                                                                                                                       |
|----------------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `error: invalid_scope` from the token endpoint                 | your client is not allowed `ssf:stream:read`: ask the operator to add it to the client's `allowed-scopes`, as in [step 1](#_1-ask-the-operator-for-the-receiver)                                |
| `error: invalid_dpop_proof` from the token endpoint            | the server requires [DPoP](/reference/security#dpop-demonstrating-proof-of-possession): send a proof with the token request and each call, under the `DPoP` scheme rather than `Bearer`                  |
| `403` `forbidden` from `/api/ssf`                              | the token lacks `ssf:stream:read`: ask for it in the token request, and ask the operator for a rule granting it                                                                                   |
| `404` `not_found` from `/api/ssf`                              | your client has no stream, or `stream_id` is not your client id: check with the operator that your client references the receiver                                                              |
| `429` `ssf.verification.too_early`                             | wait the seconds the `Retry-After` header gives                                                                                                                                                  |
| `delivery.endpoint_url` is not your endpoint                   | ask the operator to correct the receiver's `endpoint`                                                                                                                                            |
| no event arrives                                               | check that SympAuthy's server can reach your URL, and that your URL's certificate is one SympAuthy's server trusts, such as one a public certificate authority issued; SympAuthy tries again for ten minutes, then gives the verification event up                    |
| your endpoint answered `401` or `400`                          | the event is given up: check the `Authorization` value with the operator, or the issuer and client ids your endpoint verifies against, then ask for another verification event                    |
