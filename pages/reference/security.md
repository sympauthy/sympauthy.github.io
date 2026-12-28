# Security

SympAuthy is designed with security as a first-class concern. This article describes the technical security measures
built into SympAuthy, covering password storage, token signing, OAuth 2.1 flow protections, sender-constrained tokens,
CORS restriction, and default safe configurations.

## Secure defaults

The `default` [Micronaut environment](/reference/configuration/environments) enables only features considered safe.
Potentially risky options — such as automatically granting unhandled scopes — are explicitly disabled unless an operator
turns them on.

Configuration keys that have security implications are documented with warnings in the [Configuration](/reference/configuration/)
reference.

## What the server knows about a request

SympAuthy reads the address a request came from, the user agent it declares, and the location the
deployment's edge attributes to that address, and keeps where a signed-in person is seen from as a
[place](/concepts/grants/grant#the-places-a-grant-is-used-from) on the grant they were seen under. By default it
trusts nothing: the address is the peer of the socket the request arrived on, no forwarded header is read, and
no location is recorded.

A header is consulted only because an operator named the proxy that sets it, under
[`advanced.security-context`](/reference/configuration/security-context). Naming one promises the server is only
reachable through it — there is no proxy allow-list, and nothing checks that a request carrying
`CF-Connecting-IP` came from Cloudflare. **If the origin is reachable directly while a proxy is named,
anyone can set that header and choose what gets recorded about them.** A deployment that cannot close its
origin names none — and keeps a record naming its own ingress rather than anybody's whereabouts, since the
socket peer behind a proxy is that proxy's own address, the same one for every end-user.

The address and the location are configured apart, and only the location may be detected. Only the proxy
nearest the server knows the address, as the peer it accepted a connection from rather than a value it was
handed, so exactly one is named and none is guessed: an edge reading an entry of `X-Forwarded-For` reads it
at a position only its own hop count explains, and guessing wrong reaches an entry the caller wrote — a
forgery travelling through a *legitimate* proxy, which a closed origin does not stop. A location is
published by each edge under a header of its own, never at a position in a shared header, so several may be
read and `auto-detect` is safe; a wrong answer there is a wrong location on a record, not a request
attributed to whoever asked for it.

No anomaly is derived from any of this: no device fingerprint, no impossible-travel check, no risk score,
and no geolocation from an IP database. Only what an edge said. The server records where a person signs in
from and draws no conclusion from it.

## Password hashing

SympAuthy never stores passwords in plaintext. Every password is hashed using **scrypt** — a memory-hard function that
makes brute-force and dictionary attacks computationally expensive — before being persisted to the database.

A random salt of configurable length is generated for each password, ensuring that two users sharing the same password
produce different hash outputs.

The scrypt parameters are configurable under `advanced.hash`:

| Key                         | Description                                                                                            | Default |
|-----------------------------|--------------------------------------------------------------------------------------------------------|---------|
| `cost-parameter`            | CPU and memory cost of the algorithm. A higher value slows hashing and raises the cost of brute-force. | `16384` |
| `block-size`                | Block size, affecting memory usage.                                                                    | `8`     |
| `parallelization-parameter` | Degree of parallelism.                                                                                 | `1`     |
| `key-length`                | Number of bytes produced as output.                                                                    | `32`    |
| `salt-length`               | Length of the random salt, in bits: a multiple of 8, greater than zero.                                | `256`   |

> Raising `cost-parameter` hardens the server against brute-force but increases the CPU cost of every login. Tune it to
> match the performance characteristics of your deployment.

## Password rules

A password a person [chooses](/concepts/authentication/#choosing-a-password), at sign-up or in a
[password reset](#password-reset), is held to a length, following
[NIST SP 800-63B](https://pages.nist.gov/800-63-4/sp800-63b.html) (rev. 4, §3.1.1.2):

- **A minimum of 15 by default**: the length NIST asks of a password that is the only factor proving an account, set by
  [`auth.by-password.min-length`](/reference/configuration/authorization#auth-by-password). SympAuthy accepts any
  minimum of 1 or more; NIST allows 8 when every account must present a second factor, that is with
  [`mfa.required`](/reference/configuration/authorization#mfa) `true`.
- **No maximum by default**: a password is then bounded only by the size of the request carrying it, Micronaut's
  `micronaut.server.max-request-size` (10 MB unless set), past which the request is answered **413**
  `body.too_large`. A maximum set with `max-length` refuses a longer password rather than cut it, so nobody is signed
  up with a password other than the one they typed; NIST asks that one, if any, be at least 64. It holds where a
  password is chosen only: a sign-in password is hashed whatever its length, up to the request size.
- **No composition rules**: no digit, capital or symbol is asked for.
- **Not checked at sign-in**: a password already set keeps working after the rules are tightened, until its user
  replaces it.
- **Put into Unicode NFC** before it is checked, hashed or compared, at sign-in too, as §3.1.1.2 asks, so an accented
  letter typed as one character on one device and as a letter and a mark on another is one password. NFKC is not used,
  since it would merge characters a person may have chosen as distinct. A password holding a code point the server's
  Unicode version leaves unassigned, or more than 30 combining marks in a row — the stream-safe limit of
  [UAX #15](https://www.unicode.org/reports/tr15/), past which normalising costs time growing with the square of the
  run — is refused where it is chosen, and matches nothing at sign-in.

SympAuthy departs from NIST in two places:

- A password is not checked against lists of breached or common passwords, which NIST also asks for, and nothing in
  SympAuthy stands in for that check. Requiring a second factor is what limits the harm of a leaked password.
- A password made only of whitespace is refused, whatever its length, though NIST asks a verifier to accept spaces:
  sign-in refuses one, so the account could never be signed in to.

An application choosing a password through the [Flow API](/reference/api/flow#password-rules) is given the rules as
`password_rules`, and a password breaking one is refused with `flow.password.too_short` or `flow.password.too_long`;
one NFC refuses, with `flow.password.unassigned_code_point` or `flow.password.too_many_combining_marks`.

## Token signing

SympAuthy issues [tokens](/concepts/grants/tokens) as JSON Web Tokens (JWTs). Each token is cryptographically signed so
that its integrity can be verified by any party holding the corresponding public key.

Two categories of keys are used:

- **Public-key tokens** — issued to external parties (clients, providers). The algorithm must be asymmetric so that a
  recipient can verify the signature with the public key alone, without being able to forge tokens. Configured with
  [`advanced.jwt.public-alg`](/reference/configuration/advanced) (default: `es256`), and
  `advanced.jwt.access-alg` (default: `es256`) for the access token's own key.
- **Private-key tokens** — used for internal operations. Configured with
  [`advanced.jwt.private-alg`](/reference/configuration/advanced) (default: `hs256`).

`id_token_signing_alg_values_supported` on the discovery document lists exactly the configured `public-alg` and
nothing else — `RS256` is **not** advertised unless it is what you configured. A client library that assumes `RS256`
must either read the discovery document or be given a deployment that sets `advanced.jwt.public-alg: rs256`.

Access tokens and ID tokens are signed with **separate keys** as recommended
by [RFC 9068](https://datatracker.ietf.org/doc/html/rfc9068). This prevents a token intended for one purpose from being
accepted as the other. The access token key uses the `kid` value `access`, while the ID token key uses a distinct `kid`.

Both public keys are exposed through the OpenID Connect discovery endpoint (`/.well-known/openid-configuration`),
allowing clients to verify tokens without a round-trip to SympAuthy.

## Lifetimes

What SympAuthy issues is intentionally short-lived. If a token or a code is intercepted, it becomes useless once it
expires. Each lifetime is configured in the section of the thing it belongs to; this table gathers them. Every one of
them must be greater than zero: given zero or less, the server starts unready and names the key.

| Lifetime                  | What it bounds                                                                     | Default                    | Configuration key                                                                                                    |
|---------------------------|------------------------------------------------------------------------------------|----------------------------|----------------------------------------------------------------------------------------------------------------------|
| Interactive flow          | The time a person has to get through a whole flow, from when it starts             | 30 minutes                 | [`auth.interactive-flow.expiration`](/reference/configuration/authorization#auth-interactive-flow)                   |
| Authorization code        | How long a code can be exchanged, from when it is handed to the client             | 1 minute                   | [`auth.authorization-code.expiration`](/reference/configuration/authorization#auth-authorization-code)               |
| Access token              | How long an access token is accepted, from when it is issued                       | 1 hour                     | [`auth.token.access-expiration`](/reference/configuration/authorization#auth-token)                                  |
| ID token                  | How long an ID token is valid, from when it is issued                              | The access token's         | [`auth.token.id-expiration`](/reference/configuration/authorization#auth-token)                                      |
| Refresh token             | How long a refresh token can be used, from when it is issued                       | 30 days                    | [`auth.token.refresh-expiration`](/reference/configuration/authorization#auth-token)                                 |
| Grant                     | Everything issued under a [grant](/concepts/grants/grant), from when it is opened       | None                       | [`auth.grant.expiration`](/reference/configuration/authorization#auth-grant)                                         |
| Validation code           | How long an email validation or password reset code is accepted, from when it is sent | 10 minutes              | [`advanced.validation-code.expiration`](/reference/configuration/advanced#advanced-validation-code)                  |
| Invitation                | How long an [invitation](/concepts/accounts/invitation) can be accepted                   | 7 days, capped at 30 days  | [`advanced.invitation.default-expiration` and `max-expiration`](/reference/configuration/advanced#advanced-invitation) |
| Known place of sign-in    | How long a place a person signs in from is remembered, from when they were last seen there; it goes earlier with its [grant](/concepts/grants/grant) | 180 days           | [`advanced.security-context.known-user-retention`](/reference/configuration/advanced#advanced-security-context)      |

The defaults above are the ones the [`default` environment](/reference/configuration/environments) sets. A deployment
that does not activate it, or that overrides `auth.token.refresh-expiration` with no value, issues refresh tokens that
never expire — and a compromised one then stays valid indefinitely, which is why a production deployment sets a
duration rather than clearing the key.

`auth.grant.expiration` is the one lifetime a refresh does not extend. It bounds the whole
[grant](/concepts/grants/grant) — once it has passed, the refresh is refused with `invalid_grant` and `grant.expired`
however long the refresh token itself had left, and the end-user signs in again. **No token outlives the grant it was
issued under**: an access token issued a minute before its grant ends states that minute as its `exp`, so a resource
server that is not SympAuthy stops honouring it when the grant stops — and so that no access token is ever refused for
its grant's lifetime, only for its own expiry.

For more detail on the purpose and lifecycle of each token, see the [Tokens](/concepts/grants/tokens) documentation, and on
the record they are issued under, the [Grant](/concepts/grants/grant) documentation.

## Revocation {#token-revocation}

SympAuthy implements
the [OAuth 2.0 Token Revocation specification (RFC 7009)](https://datatracker.ietf.org/doc/html/rfc7009) at
`/api/oauth2/revoke`. Clients can proactively revoke — for example, when a user signs out — so that what they hold is
rejected immediately rather than waiting for expiration.

**What a revocation takes out of service is the [grant](/concepts/grants/grant), never a single token.** The endpoint
revokes the grant the token it is given was issued under, whichever kind that token is: an access token takes the
refresh token beside it, and every other token the same authorization produced, down with it.
[RFC 7009 section 2.1](https://datatracker.ietf.org/doc/html/rfc7009#section-2.1) allows a server to revoke the refresh
token when it is handed an access token, and a client revoking either is almost always signing the end-user out. The
rare client that revokes an access token to discard it while keeping its refresh token loses both, and signs the
end-user in again.

A confidential client authenticates as it does elsewhere (Client Secret Basic or Client Secret Post), and a
[public client](/concepts/clients/client#confidential-and-public-clients) sends its `client_id` alone, as RFC 7009 section
2.1 has it. Either way only a grant opened for the client asking is revoked. The `token_type_hint` parameter is
accepted and **ignored**: the server reads the type off the token itself, so a hint naming the wrong type does not
hide it.

::: warning
A public client is authenticated by its `client_id` alone, and the endpoint reads no DPoP proof, so **whoever holds one
of its access tokens can revoke the grant that token stands under** — a resource server it was presented to, a log it
was written to, or a thief holding a token bound to a key nothing else honours. What that buys them is signing the
end-user out of that client: the endpoint reveals nothing and acts as nobody, and a refresh token of the same public
client in the same hands would cost the end-user as much.
:::

A revocation only touches a grant still live: one not revoked already, not past its own lifetime, and holding either a
token that has not expired or an authorization code still to be exchanged. Anything else is left exactly as it was — a
grant already revoked keeps the record of its first revocation, and one that lapsed on its own is not recorded as
revoked afterwards — so a count of what a revocation took out of service counts only the grants it ended.

Revoking a grant also revokes the grants opened by exchanging its tokens: a client revoking the token it presented to a
[token exchange](/concepts/authorization/delegation) takes every delegated token obtained from it out of service too.

**A grant does not outlive its client.** When a deployment removes a client from its configuration, every unexpired
token of every grant opened for that client is refused with **401** `grant.client_disabled` on every surface. The
grants are refused rather than revoked — nothing is written to them — so re-declaring the same client id serves their
unexpired tokens again until they expire. Moving a client to another audience ends what it was granted in the old one:
every token of a grant opened for the old audience is refused with **401** `grant.mismatching_audience` on every
surface and answered as inactive at introspection, and its refresh answers `invalid_grant` with the same code, so the
end-user signs in again. Everything such a grant stands for — the `aud` of its tokens, the claims they carry, the
consent they rest on — belongs to an audience the client has left. See
[removing a client](/reference/configuration/client#removing-a-client).

## Signing out of a client {#logout}

SympAuthy implements [OpenID Connect RP-Initiated Logout 1.0](https://openid.net/specs/openid-connect-rpinitiated-1_0.html)
at `/api/openid/logout`, published as `end_session_endpoint` in the discovery document. A client signing a person out
sends their browser there, by `GET` with the parameters in the query or by a form `POST`, which keeps the ID token out
of the URL:

| Parameter                  | Required | What it does                                                                                                                                                              |
|----------------------------|----------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `id_token_hint`            | Yes      | An ID token this server issued to the client. The grant it was issued under, which it names as `sid`, is revoked. An expired one is accepted.                             |
| `post_logout_redirect_uri` | Yes      | Where the browser is sent once the grant is revoked: one of the client's [`allowed-post-logout-redirect-uris`](/reference/configuration/client), matched as a redirect URI is. |
| `state`                    | No       | Returned unchanged as `state` on `post_logout_redirect_uri`. At most 512 characters.                                                                                      |
| `client_id`                | No       | Must be the client the ID token was issued to when sent.                                                                                                                  |

The browser is answered **303** to `post_logout_redirect_uri`, also when the grant was already revoked or has lapsed.
A request refused is answered **400** `invalid_request` in the OAuth 2 error body, never redirected, and revokes
nothing: a missing ID token, one this server did not sign or issued to a client no longer configured, a `client_id`
naming another client, a URL the client does not list, a `state` too long. An ID token issued before SympAuthy
claimed `sid` names no grant and is refused too; the next one the client is issued, at a refresh or a sign-in,
carries it. `logout_hint` and `ui_locales` are accepted and not read.

A logout is a [revocation](#token-revocation) of that one grant, listed with `revoked_by` set to `logout`. SympAuthy
keeps no session of its own between authorizations, so there is nothing else to end: the person's other grants, on
this client or another, stay live. They are never asked to confirm, since whoever holds an ID token of the grant may
sign them out of it, and no page of SympAuthy's is shown — the specification's own logout page, and front-channel
logout, are not served. A client one of whose receivers declares the `backchannel-logout` callback is told through
[back-channel logout](#backchannel-logout), and one whose receiver of `shared-signals` lists `session-revoked`
through [Shared Signals](#shared-signals), as it is of every other revocation.

## Telling a client a grant was revoked {#backchannel-logout}

SympAuthy implements [OpenID Connect Back-Channel Logout 1.0](https://openid.net/specs/openid-connect-backchannel-1_0.html).
A client whose application keeps a session of its own with the end-user — the cookie it set after the sign-in — would
otherwise keep it until a refresh is refused, however soon its tokens stop working. When a grant that issued the client
an ID token is taken out of service, SympAuthy posts a **logout token** to each of the client's
[receivers](/concepts/clients/client#receivers) declaring the `backchannel-logout` callback, at its
[`backchannel-logout.uri`](/reference/configuration/receiver#receivers-id-backchannel-logout). Every
[revocation](/concepts/grants/grant#what-takes-a-grant-out-of-service) sends one: an administrator's, a consent revoked, a
password reset, a passkey removed, a replayed authorization code, a [logout](#logout), and the client's own call to the
[revocation endpoint](#token-revocation).

No token is sent for a grant that issued no ID token: one whose authorization did not ask for
[`openid`](/concepts/authorization/scope#grantable-scope), a `client_credentials` grant, an
[act-as grant](/concepts/grants/grant#act-as-grants), or a grant revoked before its code was exchanged. Nor for a grant
already revoked, expired or lapsed, nor for a grant that stops being served without being revoked — past
`auth.grant.expiration`, or whose client was removed or moved to another audience, as
[above](#token-revocation): the application still handles a refused refresh for those.

**Where this departs from the specification**: `sid` names the grant, a session between one client and the end-user,
not a session SympAuthy keeps across clients, so a revocation reaches only the client whose grant it was. And a `4xx`,
`400` included, counts as the receiver failing (below).

### What the endpoint receives

The token is POSTed form-encoded as `logout_token`, at the next poll of the [queue](/reference/configuration/advanced#advanced-queue)
after the revocation is saved — within five seconds by default. It is a JWT signed with the key ID tokens are signed
with, under the header `typ` `logout+jwt`, and carries:

| Claim        | Value                                                                                         |
|--------------|-----------------------------------------------------------------------------------------------|
| `iss`        | the issuer, as in an ID token                                                                 |
| `aud`        | the client's `client_id`: a receiver shared by several clients tells them apart by it         |
| `sub`        | the end-user, as the ID tokens of the grant name them                                         |
| `sid`        | the grant, as the ID tokens issued under it name it: the client ends the session they started |
| `iat`, `exp` | when the token was signed, and two minutes after                                              |
| `jti`        | a new identifier at each attempt                                                              |
| `events`     | `{"http://schemas.openid.net/event/backchannel-logout": {}}`                                  |

The endpoint checks the signature against the public keys the discovery document publishes (see
[Token signing](#token-signing)), then `typ`, `iss`, `aud`, `exp` and `events`, ends the session matching `sid`, and
answers **`2xx` to every token it can read** — one naming a session it no longer holds, or never opened, included.
Each attempt signs a new token with a new `jti`, so a token received twice is a logout of a session already ended.

### What its answer does

| The endpoint                                                                                              | The token              |
|-----------------------------------------------------------------------------------------------------------|------------------------|
| answers `2xx`                                                                                             | delivered              |
| answers `408`, `429` or `5xx`, does not answer within [`advanced.client-events.timeout`](/reference/configuration/advanced#advanced-client-events), or cannot be reached | retried                |
| answers a redirect (`3xx`)                                                                                | given up, not followed |
| answers any other `4xx`, `400` included                                                                   | given up               |

Every answer but a `2xx` degrades the receiver's [condition](/deploy/run/monitoring/conditions) and counts toward its
[circuit breaker](/reference/configuration/advanced#advanced-circuit-breakers), which a receiver's authorization
webhook shares: a logout endpoint answering `400`, as the specification has an endpoint answer a token it could not
process, can stop the webhook calls of every client on that receiver.

A token is retried on the [queue's schedule](/reference/configuration/advanced#advanced-queue-retry) until the grant would
have lapsed on its own: the latest expiry among its tokens and authorization codes when it was revoked, and no later
than its lifetime. A grant holding a refresh token with no expiry (no `refresh-expiration`), and with no lifetime of its
own (no `auth.grant.expiration`), sends a token retried until it is delivered or given up. A token whose receiver, callback or
client the configuration no longer holds, or whose client no longer references the receiver, is given up; one still
waiting when the deployment restarts with a new `backchannel-logout.uri` goes to the new one. The discovery document
advertises `backchannel_logout_supported` and `backchannel_logout_session_supported`, both `true`.

## Pushing Shared Signals events to a risk platform {#shared-signals}

A [risk platform](/concepts/clients/client#risk-platforms) needs to hear when something happens to an account it watches.
SympAuthy tells it as a transmitter of [OpenID Shared Signals Framework 1.0](https://openid.net/specs/openid-sharedsignals-framework-1_0.html):
shortly after the change, it POSTs a signed **Security Event Token** ([RFC 8417](https://www.rfc-editor.org/rfc/rfc8417))
carrying a [CAEP](https://openid.net/specs/openid-caep-1_0.html) event to the platform's endpoint, as
[RFC 8935](https://www.rfc-editor.org/rfc/rfc8935) push delivery has it. The platform is declared as a
[receiver](/concepts/clients/client#receivers) declaring the `shared-signals` callback, at its
[`shared-signals.endpoint`](/reference/configuration/receiver#receivers-id-shared-signals). The platform is what the
specification calls the *Receiver*; on this page, a receiver is SympAuthy's configuration entry. SympAuthy only
transmits, and only by push: it neither receives events nor delivers them by poll ([RFC 8936](https://www.rfc-editor.org/rfc/rfc8936)).

What is pushed about one client is its **stream**. A client has at most one, carried by the one receiver it references
that declares `shared-signals`: its `stream_id`, and the `aud` of every event on it, is the client's id. A receiver
referenced by several clients carries one stream for each. A receiver is pushed the event types its `events` lists,
every one by default:

| Event                                                                     | Sent when                                                                                                                                                          | To the stream of                                                                    |
|---------------------------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------|-------------------------------------------------------------------------------------|
| `https://schemas.openid.net/secevent/caep/event-type/session-revoked`     | a grant that issued the client an ID token is revoked: on exactly the revocations a [logout token](#backchannel-logout) is sent on, beside it where the client has both | the client of the grant, and no other                                               |
| `https://schemas.openid.net/secevent/caep/event-type/credential-change`   | a [password reset](#password-reset) replaces a password, or a [second factor](/concepts/authentication/#multi-factor-authentication-mfa) is enrolled or [revoked](/reference/api/admin#revoke-mfa-method) | every client acting under a [consent](/concepts/authorization/consent#who-shares-a-consent) the end-user holds — each first-party client of an [audience](/concepts/clients/audience) they consented to, and each third-party client they consented to — a consent written by the sign-in that enrolled the factor or completed the reset included |
| `https://schemas.openid.net/secevent/ssf/event-type/verification`         | the client asks for one to check that delivery works, [below](#shared-signals-stream); never listed in `events`                                                    | the client asking                                                                   |

To connect a platform, declare the URL it takes events at and the `Authorization` value it expects on a receiver the
client references ([example](/reference/configuration/receiver#example)), and give the platform the issuer: it finds
the rest at `<issuer>/.well-known/ssf-configuration`. [Reading the stream](#shared-signals-stream) is optional.
[Security Events](/integrate/beyond_sign_in/security_events) takes the developer of the endpoint through building it.

### What the endpoint receives {#shared-signals-receives}

Each event is POSTed at the next poll of the [queue](/reference/configuration/advanced#advanced-queue) — within five
seconds by default — as the body itself, `Content-Type: application/secevent+jwt`, with the receiver's
[`authorization-header`](/reference/configuration/receiver#receivers-id-shared-signals) as `Authorization` when it
declares one. It is a JWT under the header `typ` `secevent+jwt`, signed with the key ID tokens are signed with:

| Claim     | Value                                                                                                                                                                            |
|-----------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `iss`     | the issuer, [`auth.issuer`](/reference/configuration/authorization#auth)                                                                                                         |
| `aud`     | the client's `client_id`: a platform watching several clients tells their streams apart by it                                                                                    |
| `iat`     | when the event was written                                                                                                                                                       |
| `jti`     | the event's identifier, the same at every attempt                                                                                                                                |
| `txn`     | on a CAEP event, the change it reports: every event one change sends, to whichever client, carries the same                                                                      |
| `sub_id`  | on a `credential-change`, `{"format": "iss_sub", "iss": …, "sub": …}` with the `sub` of the client's ID tokens; on a `session-revoked`, `{"format": "complex", "user": …, "session": {"format": "opaque", "id": …}}`, the end-user as above and the `sid` of the grant's ID tokens; on a verification event, `{"format": "opaque", "id": …}` with the `stream_id` |
| `events`  | the event's URI, holding the `state` the client sent on a verification event, if any, and on a CAEP event `event_timestamp` and `initiating_entity`: `admin` for an administrator's change; `user` for the end-user's own — a password reset, a factor they enrolled, a logout, the client's call to the revocation endpoint, a consent they revoked; `policy` for SympAuthy enforcing a rule — a replayed code, or a revocation nobody is recorded for. A `credential-change` adds `change_type` — `update` for a password, `create` and `delete` for a second factor — and `credential_type`: `password`, `app` for a TOTP authenticator, `fido2-roaming` for a passkey on a security key or a phone apart from the device, `fido2-platform` for any other passkey |

The platform checks the signature against `jwks_uri`, then `typ`, `iss` and `aud`; there is no `exp` and no `sub`. It
answers `2xx` — RFC 8935's `202` — to every event it can read, and treats a `jti` it has seen as handled.

### What its answer does {#shared-signals-answer}

The answer is read [as a logout endpoint's is](#what-its-answer-does): a `2xx` delivers the event; a `408`, `429`,
`5xx`, a timeout past [`advanced.client-events.timeout`](/reference/configuration/advanced#advanced-client-events) or an
endpoint out of reach retries it; a redirect, never followed, or any other `4xx` gives it up — a `400`, which RFC 8935
has the platform answer for an event it cannot accept, and a `401` or `403`, which the same header would get again.
Every answer but a `2xx` degrades the receiver's [condition](/deploy/run/monitoring/conditions) and counts toward the
breaker every callback of the receiver shares.

An event is retried until it is delivered or given up, for as long as its type allows: a `session-revoked` as long as
the logout token of its grant, a verification event ten minutes, and a `credential-change` without end — once retries
have slowed, every [`retry.max-delay`](/reference/configuration/advanced#advanced-queue-retry). An event given up is
never sent again, and cannot be fetched: when the platform changes the `Authorization` value it accepts, change
`authorization-header` first, and watch the receiver's condition on [`/health`](/deploy/run/monitoring/conditions#on-health).
An event whose receiver, callback, client or reference the configuration no longer holds, or whose receiver no longer
lists its type, is given up at its next attempt; one waiting when the deployment restarts with a new endpoint or header
goes to the new one.

## Reading a Shared Signals stream {#shared-signals-stream}

While some client has a [stream](#shared-signals), SympAuthy publishes its transmitter metadata at
`/.well-known/ssf-configuration`, and answers `404` there otherwise: `spec_version` `1_0`, `issuer`, `jwks_uri`,
`delivery_methods_supported` `["urn:ietf:rfc:8935"]`, `configuration_endpoint`, `status_endpoint` and
`verification_endpoint` — the three paths below —, `default_subjects` `ALL`, and `authorization_schemes`
`[{"spec_urn": "urn:ietf:rfc:6749"}]`.

The stream endpoints answer the client itself, about its own stream alone. Whoever calls them — the client's backend,
or the platform given the client's credentials — authenticates as the client, where the specification has the platform
present a credential of its own. The client needs:

- to be confidential and allowed [`client_credentials`](/reference/configuration/client#clients-id-allowed-grant-types),
  through which it [obtains its token](/reference/api/client#obtaining-an-access-token);
- the [client scope](/concepts/authorization/scope#client-scope) `ssf:stream:read`, granted by a
  [client scope granting rule](/concepts/authorization/client_authorization#scope-granting-rules) — none grants it out of the box.

A token refused, or lacking the scope, is answered [as by the Client API](/reference/api/client#authorization). To a
token it accepts, each endpoint answers `404` `not_found` while no client has a stream:

| Request                                       | Answer                                                                                                                                                                                                                                                                                   |
|-----------------------------------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `GET /api/ssf/stream`                         | a list holding the client's stream, empty where it has none; with `?stream_id=`, that stream: `stream_id`, `iss`, `aud`, `events_supported` (every event type SympAuthy pushes), `events_requested` and `events_delivered` (the receiver's `events`), `delivery` with `method` `urn:ietf:rfc:8935` and `endpoint_url`, and `min_verification_interval` `60`. Never the header |
| `GET /api/ssf/status?stream_id=`              | `{"stream_id": …, "status": "enabled"}`: a stream is never paused nor disabled                                                                                                                                                                                                           |
| `POST /api/ssf/verify`                        | `204`, a verification event queued. One per stream every 60 seconds, whichever instance is asked: earlier is `429` `ssf.verification.too_early` with the seconds left in `Retry-After`                                                                                                   |
| `POST`, `PUT`, `PATCH`, `DELETE /api/ssf/stream`, `POST /api/ssf/status` | `403` `ssf.stream.read_only`: a stream is the configuration's, and the platform neither creates, changes nor pauses one                                                                                                                                      |

The verification request sends a JSON body, `{"stream_id": "orders-web", "state": "…"}`, whose `state`, at most 512
characters (`400` `ssf.verification.state_too_long`), comes back in the event; a body too large is answered `413`. A `stream_id` naming another client's
stream, or sent by a client with no stream, is answered `404` `not_found`, and a status read or verification request
naming none `400` `ssf.stream_id.missing`. Every refusal is the Client API's [JSON error
object](/reference/api/client#error-format), with `status`, `error_code` and `description`. The endpoints a platform
would use to choose which end-users it hears about are neither published nor served: a stream reports every end-user
holding the consent its client acts under — its audience's for a first-party client, its own for a third-party
client.

## Token introspection

SympAuthy implements
the [OAuth 2.0 Token Introspection specification (RFC 7662)](https://datatracker.ietf.org/doc/html/rfc7662) at
`/api/oauth2/introspect`. A client submits a token it was issued to this endpoint to determine whether it is still
active and to retrieve metadata about it. The endpoint requires client authentication (Client Secret Basic or Client
Secret Post). A token issued to another client, or under a grant opened for another audience than the one the client
belongs to now, is answered as inactive, as is one that does not validate, has expired or was revoked. As at the revocation endpoint, `token_type_hint` is accepted and ignored — the type is
read off the token.

The response reports `auth_time`, [when the end-user authenticated](/concepts/grants/tokens#when-the-user-authenticated),
where [RFC 9470 section 6.2](https://www.rfc-editor.org/rfc/rfc9470#section-6.2) puts it — so a resource server that
validates by asking rather than by verifying a signature can decide how recent the authentication is. It is absent for a
token no end-user authentication is behind: a `client_credentials` token, or one obtained through
[token exchange](/concepts/authorization/delegation). An absent value means no end-user authenticated, not that one just did.

Beside the members RFC 7662 names, the response carries the [claims](/concepts/claims/) a deployment
[exposes](/concepts/claims/#where-a-claim-is-exposed) in the introspection response, each as a top-level
member under the claim's own identifier. What the introspecting client may be told is still the claim's
[ACL](/reference/configuration/claim#claims-id-acl) decision, and a claim named after one of RFC 7662's
own members is left out rather than written over it.

## Authorization code security

The authorization code is a short-lived, single-use credential. SympAuthy enforces the following protections:

- **Short lifetime**: A code can be exchanged for
  [`auth.authorization-code.expiration`](/reference/configuration/authorization#auth-authorization-code) — a minute by
  default — from when it is handed to the client, however long the interactive flow that issued it had left. A client
  exchanges it as soon as the end-user is redirected back, so a code that leaked has little time to be used. A code
  presented after that is refused with `invalid_grant`, and revokes nothing even if it was already exchanged.
- **One-time use**: Each authorization code is spent by the exchange that is issued tokens. A second exchange of the
  same code is refused with `invalid_grant` and, where it passes client authentication and the PKCE verifier, **revokes
  the [grant](/concepts/grants/grant) the code was issued under** — and with it the first exchange's access and refresh
  tokens, and every token refreshed from them. The end-user must sign in again, which is what
  [RFC 6749 section 4.1.2](https://datatracker.ietf.org/doc/html/rfc6749#section-4.1.2) asks of a server that detects a
  replay. A client that retries an exchange whose response it lost therefore signs the end-user out: retry the
  authorization, not the exchange. A replay failing client authentication or the PKCE verifier is refused and revokes
  nothing.
- **A code is reached by a revocation like any token**: the code names the grant its authorization opened, so an
  end-user signed out, or a consent revoked, between the sign-in and the exchange leaves the code unspendable. The
  exchange is refused with `invalid_grant` and `grant.revoked`.
- **State parameter required**: The `state` parameter is mandatory on every authorization request, protecting against
  cross-site request forgery (CSRF)
  attacks ([RFC 6749 section 10.12](https://datatracker.ietf.org/doc/html/rfc6749#section-10.12)).
- **Nonce support**: The `nonce` parameter is supported in OpenID Connect flows. Clients can use it to bind a token to a
  specific authentication session and detect replay attacks.

## PKCE (Proof Key for Code Exchange)

SympAuthy implements [PKCE (RFC 7636)](https://www.rfc-editor.org/rfc/rfc7636) to protect the authorization code
exchange
against interception attacks — particularly for [public clients](/concepts/clients/client#confidential-and-public-clients)
that cannot store a client secret.

The mechanism works as follows:

1. Before starting the authorization flow, the client generates a random string called the `code_verifier`.
2. The client computes a challenge: `code_challenge = BASE64URL(SHA256(code_verifier))`.
3. The client sends the `code_challenge` and `code_challenge_method=S256` as parameters to the authorization endpoint.
4. SympAuthy stores the challenge alongside the interactive flow session.
5. At token exchange, the client sends the original `code_verifier`.
6. SympAuthy recomputes the challenge from the verifier and compares it to the stored value. If they do not match, the
   request is rejected with `invalid_grant`.

Only the `S256` challenge method is supported. The `plain` method is deliberately not implemented because it does not
protect against interception — [RFC 7636 section 7.2](https://www.rfc-editor.org/rfc/rfc7636#section-7.2) recommends
`S256` for all deployments.

OAuth 2.1 requires PKCE for all clients using the authorization code flow. SympAuthy enforces this — any authorization
request that omits the `code_challenge` parameter is rejected, regardless of whether the client is public or
confidential.

## DPoP (Demonstrating Proof of Possession)

SympAuthy implements [DPoP (RFC 9449)](https://datatracker.ietf.org/doc/html/rfc9449) to bind access tokens to the
client that requested them. Unlike bearer tokens — which can be used by anyone who possesses them — a DPoP-bound token
is only usable by a client that can prove ownership of the private key used during issuance. This mitigates token theft
and replay attacks.

The mechanism works as follows:

1. The client generates an asymmetric key pair and creates a **DPoP proof** — a signed JWT with type `dpop+jwt`.
2. The proof contains the HTTP method (`htm`) and URL (`htu`) of the request, a unique identifier (`jti`), an issued-at
   timestamp (`iat`), and the client's public key in the `jwk` header.
3. The client sends the proof in the `DPoP` HTTP header when calling the token endpoint (`/api/oauth2/token`).
4. SympAuthy validates the proof: it verifies the signature against the embedded public key, checks that `htm` and `htu`
   match the current request, and confirms that `iat` is within 60 seconds.
5. If valid, the issued access token includes a `cnf.jkt` claim containing the SHA-256 thumbprint of the client's public
   key ([RFC 7638](https://datatracker.ietf.org/doc/html/rfc7638)). The token response returns `token_type: "DPoP"`
   instead of `"Bearer"`.
6. Refresh tokens are also DPoP-bound. When refreshing a DPoP-bound token, the client must present a new DPoP proof
   signed with the same key.

The bound access token is then presented the same way on every request it authorizes — to the UserInfo endpoint, the
[Client API](/reference/api/client) and the [Admin API](/reference/api/admin) alike:

1. The client sends `Authorization: DPoP <token>` and a new proof in the `DPoP` header.
2. The proof names the method of the request in `htm` and its URL, without query or fragment, in `htu`, as at the token
   endpoint. It also carries `ath`: the base64url-encoded SHA-256 hash of the access token.
3. SympAuthy validates the proof as it does at the token endpoint, checks `ath`, and checks that the proof is signed by
   the key the token is bound to (`cnf.jkt`).

A bound token sent as `Authorization: Bearer` is refused, even beside a valid proof — otherwise whoever stole it would
simply present it the old way. A token bound to no key sent under the `DPoP` scheme is refused too. The
[Client API](/reference/api/client#error-format) and [Admin API](/reference/api/admin#error-format) list the error code
of each refusal.

**`htu` is compared with the configured [`urls.root`](/reference/configuration/#urls) joined to the request path**, not
with the host the request arrived on — at the token endpoint as on every other request. A client reaching SympAuthy
through a proxy or on another port must name the URL the server is configured with, or its proof is refused.

The following asymmetric algorithms are supported for DPoP proof signatures:

| Family | Algorithms          |
|--------|---------------------|
| RSA    | RS256, RS384, RS512 |
| EC     | ES256, ES384, ES512 |
| RSA-PS | PS256, PS384, PS512 |

DPoP is configured under `auth.token`:

| Key             | Type    | Description                                                                              | Default |
|-----------------|---------|------------------------------------------------------------------------------------------|---------|
| `dpop-required` | boolean | When `true`, all token requests must include a DPoP proof. When `false`, DPoP is opt-in. | `false` |

> DPoP is opt-in by default. Enabling `dpop-required` forces all clients to present a DPoP proof, which is recommended
> when all clients support it. Even when not required, any client that sends a valid DPoP proof receives a
> sender-constrained token.

The supported DPoP signing algorithms are advertised in the OpenID Connect discovery document
(`/.well-known/openid-configuration`) under the `dpop_signing_alg_values_supported` field.

SympAuthy does not currently implement DPoP server-provided nonces or `jti` replay detection. These are tracked for a
future release.

## CORS restriction on the Flow API

Browsers enforce the Same-Origin Policy: a web page cannot make API requests to a different origin (scheme + host +
port) unless the server explicitly permits it via CORS headers.

SympAuthy disables the global Micronaut CORS filter and replaces it with a narrower, flow-aware policy scoped to the
Flow API (`/api/v1/flow/**`). Only requests whose `Origin` header matches an origin derived from a registered
[flow](/reference/configuration/authorization#flows-id) are granted CORS access. All other origins receive no CORS headers and their requests are
blocked by the browser.

The allowed origins are computed at startup by extracting the `scheme://host:port` from every URI declared in each
configured `flows.<id>` entry — every page it names, sign-up, MFA and password reset included. The result is an
immutable set cached for the lifetime of the application.

This policy is **fail-secure**: if no flows are configured, the allowed-origins set is empty and no CORS headers are
ever added.

OPTIONS preflight requests from an allowed origin are short-circuited with a `200` response before the authentication
filter runs, so browsers receive the necessary permission headers even for endpoints that require a token. The preflight
allows the methods `GET`, `POST`, `PUT`, `PATCH`, `DELETE` and `OPTIONS`.

The request headers browsers may send across all CORS tiers are configurable — see the
[CORS configuration](/reference/configuration/cors) reference.

## CSRF protection on flow POST and PATCH endpoints

The Flow API uses a JWT-encoded state token to protect against cross-site request forgery. When an authorization request
is received, SympAuthy generates a signed JWT (containing the `InteractiveFlowSession` ID) and passes it through all flow
redirect URIs as the `state` query parameter. This token is required on every subsequent flow request.

For GET requests (page navigation and initial data fetching), the state is read from the `?state=` URL query parameter.
This is necessary because browsers follow server-side redirects and single-page applications need to read the state on
page load.

For POST and PATCH requests (form submissions, user actions, the [session context](/reference/api/flow#session-context)), the state must be sent in the `Authorization` header using the
custom `State` scheme:

```http
Authorization: State <jwt>
```

This distinction provides true CSRF protection for POST and PATCH requests. A custom `Authorization` header cannot be sent in a
cross-origin request without triggering a CORS preflight. Combined with the
strict [CORS policy](#cors-restriction-on-the-flow-api) that only allows origins derived from registered flow URIs, a
forged cross-origin POST or PATCH cannot carry a valid state header and is rejected before it reaches the application.

See the [Flow API](/reference/api/flow#state-management) page for a description of how to pass the state in practice.

## Replay protection on the interactive flow

The interactive authorization flow advances a single server-side session through a sequence of steps — sign-in, claim
collection, MFA, consent. Each step is a separate request, so without protection a **replayed or double-submitted
step** — one captured and resent, or a form submitted twice — could apply against an outdated view of the session and
overwrite state established by a more recent step.

A step submitted once the session has moved past it is not applied at all: every Flow API endpoint answers only the
step the session stands on, and sends any other request there — see
[The Step the Session Stands On](/reference/api/flow#the-step-the-session-stands-on). That leaves requests reaching
the same step at the same moment, which no such check can tell apart.

SympAuthy guards every lifecycle transition of the flow session with an optimistic-concurrency check. The session
carries a version that advances with each accepted step, and a step is applied only if the session has not moved on
since that step was issued:

1. When a step is served, it is bound to the current version of the flow session.
2. When the step is submitted, SympAuthy applies its update only if the stored version still matches — advancing the
   version in the same atomic operation.
3. If the version no longer matches, another request on the same step was applied first, so the stale update is
   rejected and changes nothing.

A rejected step is an unrecoverable conflict, and the end-user is redirected to the flow's
[error URI](/reference/configuration/authorization#flows-id). Where the session is still running, it is failed. Where a sibling
request has already ended it — an authorization that completed, for instance — the session is left as that sibling
left it and the late request is simply routed to the error page: the authorization code went to the request that
completed the authorization and is never handed out again. Either way, a replayed or stale request can never overwrite
the legitimate session state.

This protection is always on and requires no configuration.

## Redirect URI validation

After authentication, SympAuthy redirects the user back to the client application. Without restriction, an attacker
could manipulate this redirect to send users to a malicious URL.

Every client allowed the `authorization_code` grant must declare at least one permitted redirect URI via the
`clients.<id>.allowed-redirect-uris` configuration key. The server rejects such a client configuration without it at
startup. Any authorization request using
a URI outside that list is rejected at runtime.

As required by OAuth 2.1
([section 7.5.3](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1#section-7.5.3)), SympAuthy enforces
exact string matching when comparing the redirect URI in the authorization request against registered URIs. No prefix
matching, pattern matching, or normalization is applied.

For native applications using loopback redirects, [RFC 8252](https://datatracker.ietf.org/doc/html/rfc8252)
recommends ignoring the port component. SympAuthy follows this recommendation for redirect URIs whose host is
`127.0.0.1` or `[::1]` over `http` or `https`. This exception does **not** apply to `localhost` or to custom-scheme
URIs, which always require an exact match.

### Return URLs

Flows that a client or an administrator starts on a signed-in user's behalf — such as
[MFA enrollment](/reference/api/client#start-mfa-enrollment) and
[provider linking](/reference/api/client#provider-linking) — are not started from the authorization endpoint, but they
still return the end-user to the client, however the flow ends. That return URL is checked against the client's own
return URLs, `clients.<id>.return-uri` and `clients.<id>.allowed-return-uris`, with the exact-matching and loopback
rules above, so such a flow cannot be turned into an open redirect either. For an administrator-initiated flow, it is
checked against those of the client named in the request.

**A return URL is never checked against the client's redirect URIs**, nor a redirect URI against its return URLs. An
authorization code goes only to a URL the client declared to receive one: a page declared as a return destination was
not built to exchange a code, and would leave one in its address bar, history and `Referer`.

**The return is a plain redirect anyone can reproduce.** Its `sympauthy_flow` and `sympauthy_flow_error` parameters
say what to show the end-user, not what the account holds. A client that sends a `return_state` it can check — tied to
the end-user's session in the application — receives it back as `sympauthy_return_state` and tells a return it asked
for from a forged one, as OAuth 2's `state` lets it do for an authorization. See
[Returning to the client](/reference/api/client#returning-to-the-client).

## Secure grant types

SympAuthy supports only the grant types retained by the OAuth 2.1 specification:

| Grant Type                          | Status        | Reason                                                  |
|-------------------------------------|---------------|---------------------------------------------------------|
| Authorization Code Grant            | Supported     | Recommended secure flow                                 |
| Refresh Token Grant                 | Supported     | Standard mechanism for session continuity               |
| Client Credentials Grant            | Supported     | For service-to-service authentication                   |
| Implicit Grant                      | Not Supported | Exposes tokens in the browser URL; removed by OAuth 2.1 |
| Resource Owner Password Credentials | Not Supported | Requires clients to handle user credentials directly    |

The Implicit Grant and Resource Owner Password Credentials flows have been removed from OAuth 2.1. By not supporting
them, SympAuthy prevents patterns that expose credentials or tokens to third parties.

A refresh token goes only to a client that asked for it with the
[`offline_access`](/concepts/authorization/scope#offline-access) scope, and only where the deployment issues refresh tokens and the
client is allowed the `refresh_token` grant type. A client that did not ask holds nothing to renew its access with once
its access token expires.

## Scope restriction per client

A client can be limited to a specific subset of scopes through `clients.<id>.allowed-scopes`. An authorization request,
or a `client_credentials` token request, naming a scope outside this list is refused with `invalid_scope`, preventing a misconfigured or compromised client from
obtaining unintended access.

The `features.grant-unhandled-scopes` option is `false` by default. When disabled, any
[grantable scope](/concepts/authorization/scope#grantable-scope) that is not explicitly granted by a rule or
the API is rejected rather than automatically granted — `openid` and `offline_access` aside, granted whenever asked
for. This setting does not affect
[consentable scopes](/concepts/authorization/scope#consentable-scope), which are always granted through
end-user consent. Enabling this setting is marked as unsafe and intended for development use only.

See the [User Authorization](/concepts/authorization/user_authorization)
and [Client Authorization](/concepts/authorization/client_authorization) documentation for details on scope granting rules.

## Client authentication

SympAuthy supports two categories of clients:

- **Confidential clients** authenticate using a shared secret configured under `clients.<id>.secret`. Two transport
  methods are available:
    - **Client Secret Basic** — credentials passed in the HTTP `Authorization` header.
    - **Client Secret Post** — credentials passed in the POST request body.

- **Public clients** (`clients.<id>.public: true`) do not have a secret. They identify themselves using only their
  `client_id`. To secure the authorization code exchange, public clients must use
  [PKCE](#pkce-proof-key-for-code-exchange). Public clients can only use the authorization code and refresh token
  grants — the client credentials grant requires a secret and is not available to them.

See the [Client](/concepts/clients/client#confidential-and-public-clients) documentation for more details.

## Email validation

When `features.email-validation` is enabled, SympAuthy sends a one-time validation code to the user's email address and
requires the user to enter it before completing authentication. This confirms that the user controls the address they
provided and defends against account enumeration and impersonation.

Validation codes include several abuse-prevention measures:

| Setting                                 | Description                                         | Default |
|-----------------------------------------|-----------------------------------------------------|---------|
| `advanced.validation-code.length`       | Number of digits in each code.                      | `6`     |
| `advanced.validation-code.expiration`   | How long the code remains valid after being issued. | `10m`   |
| `advanced.validation-code.resend-delay` | Minimum delay before a new code can be requested.   | `1m`    |

A code is held to the value it was sent to: once the claim holds another value, the code is refused, so a code mailed to
one address never validates another. A new value is sent a code of its own, no sooner than the resend delay allows.

## Password reset

A [password reset](/concepts/authentication/#resetting-a-forgotten-password) proves the account with a validation
code, so the settings above apply to it too. It is guarded as follows:

- **No account enumeration**: every identifier leads to the same code page, a code typed for an identifier no code
  was sent to is refused with the same `flow.password.reset.invalid_code` as a wrong one, and a resend answers the
  same whether or not an account exists. What differs goes only to an inbox: a code, or a notice to an address no
  account uses, or to an account with no password.
- **Verified addresses only**: the code goes only to the account's verified email address, never to one nobody
  proved, and never to a disabled account.
- **Held to the resend delay**: `advanced.validation-code.resend-delay` holds a new request on the first page as well
  as a resend, so a script asking in a loop sends at most one mail per delay.
- **Second factor still required**: the code proves the account as a password does, and an enrolled second factor
  is challenged after it.
- **The old password's grants are revoked**: when the flow completes, the new password replaces every other, the
  [grants](/concepts/grants/grant#what-takes-a-grant-out-of-service) opened with a replaced password are revoked —
  listed with `revoked_by` `password_reset` — and the account is told by mail. A sign-in still in progress under the
  replaced password fails with `flow.authorization_flow.complete.password_replaced` rather than open a grant.

::: warning
Nothing limits how many codes a person may type during a flow: a code can be guessed at for as long as it is valid. Keep
[`advanced.validation-code.length`](/reference/configuration/advanced#advanced-validation-code) and `expiration` at
their defaults or stricter, and watch the refusals of `kind` `reset` on
[`sympauthy.authentication.attempts`](/deploy/run/monitoring/metrics#authentication).
:::

## Multi-factor authentication

When [MFA is enabled](/reference/configuration/authorization#mfa), SympAuthy can require users to verify their identity
with a second factor after their primary authentication: a TOTP code
([RFC 6238](https://datatracker.ietf.org/doc/html/rfc6238)) or a [passkey](#passkeys).

Several safeguards are in place:

- **Confirmed enrollment only**: When a user sets up TOTP, the enrollment is not activated until they enter a valid code
  generated by their authenticator app. This prevents incomplete setups where a secret is registered but the user never
  configured their app.
- **Skip guard**: The [skip endpoint](/reference/api/flow#mfa-skip) skips only while the session stands on an offer to
  enroll; from any other step it skips nothing and sends the browser to the step the session stands on. On the first
  offer, which a sign-in reaches only for an account with no method enrolled, it fails the flow when `mfa.required` is
  `true`. On the [second choice](/reference/api/flow#mfa-enrollment-selection), offered once a method is enrolled in the
  session, it always succeeds, since the account then holds a second factor. No enrolled user can bypass the challenge.
- **Per-session enforcement**: Each new sign-in session requires a fresh MFA verification — passing MFA once does not
  carry over to future sessions.
- **Server-side secrets**: TOTP secrets are never exposed to the client after the initial enrollment.

## Passkeys

When [passkeys are enabled](/reference/configuration/authorization#mfa), a user may register one as a second factor
and sign in with it alone — see [Passkeys](/concepts/authentication/#passkeys). They follow
[WebAuthn](https://www.w3.org/TR/webauthn-3/), which browsers expose only on `https://` pages and on `localhost`: a
deployment serving its pages over plain `http://` from any other host has no browser that can use a passkey. The
safeguards:

- **One domain**: every passkey is created for [`mfa.passkey.rp-id`](/reference/configuration/authorization#mfa), the
  WebAuthn *relying party ID*, and the browser refuses to use it from a page of any other domain. SympAuthy refuses to
  start where a flow's sign-in or passkey pages sit outside it.
- **User verification required**: every registration and every use asks the user to unlock the passkey with a
  fingerprint, their face or a PIN, and one made without it is refused. That is what lets a passkey sign-in pass the
  second factor: the device held is one factor, the gesture unlocking it the other.
- **The flow's own pages only**: a passkey is accepted only from the origins (`scheme://host:port`) of the pages of the
  flow serving the session, narrower than the [CORS policy](#cors-restriction-on-the-flow-api), which admits the pages
  of every flow.
- **One challenge per session**: the random value a passkey signs, which WebAuthn calls the *challenge*, is issued on
  the first page of the session needing one, and handed again on every reload and second tab, to the sign-in, the
  enrollment and the second factor alike, until a passkey verifies with it. WebAuthn expects a fresh one per ceremony:
  here it is bound to the session's state, accepted once, and lives no longer than the session
  ([`auth.interactive-flow.expiration`](/reference/configuration/authorization#auth-interactive-flow)).
- **Nothing said of accounts**: the sign-in page asks for a passkey before any identifier is typed, and refuses every
  passkey it does not accept with the same `flow.passkey.sign_in.invalid`, an account that is not enabled included.
- **No attestation, no counter**: the server asks for no *attestation*, the proof of which device model made a
  passkey, so any device may register one and passkeys cannot be restricted to approved models. It does not check the
  *signature counter* either, a number a device raises on every use, which a passkey synced between devices reports as
  0 every time, so a cloned passkey is not detected by it.
- **No secret on the server**: the device keeps the passkey's secret. Removing a passkey
  [revokes the grants](/concepts/authentication/#removing-a-passkey) opened by signing in with it.
- **Turning passkeys off** with `mfa.passkey.enabled` keeps the passkeys registered but accepts none, so an account
  whose only second factor is a passkey counts as enrolled in none: it signs in with its password alone while
  `mfa.required` is `false`, and is asked to enroll another factor at its next sign-in while it is `true`.

## Third-party authentication

When a user authenticates through a third-party provider (such as Google or Discord), SympAuthy acts as an OAuth 2
client towards that provider. The user authenticates directly on the provider's login page — their credentials are never
shared with SympAuthy or with the client application.

With [account merging](/concepts/authentication/#account-merging) enabled, a provider sign-in asserting an existing
account's identifier claims is not trusted to reach that account: the user must sign in to it with one of its own
methods before the provider is linked. A flow is not tied to the browser that started it, though: someone who sends a
person the link of a flow they started, and gets them to sign in on it, can then link their own provider identity to
that person's account.

See [Authentication](/concepts/authentication/#third-party-providers) for a description of the provider flow.

## Brand images

The images of a deployment's [brand](/concepts/branding#images) are obtained by the server and answered from
`/branding`. The browser only ever asks the server, so whoever hosts a logo never learns that a sign-in is starting.

An `<img>` does not run an SVG's scripts, but opening `/branding/logo` directly would, on the origin the sign-in pages
live on. The server does not try to clean an SVG. Every image is answered with these headers instead, which keep
whatever it holds from running:

```
Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox
X-Content-Type-Options: nosniff
```

An image's URL may be plain `http`, since internal asset hosts often are and the browser never sees the fetch. The cost
is that someone on that network path can swap the image until the next restart, and these headers limit that to a wrong
logo.
