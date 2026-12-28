# Sign your users out

When a user signs out of your application, two things end: the session your application keeps with them — the cookie
it set once they signed in — and their [grant](/concepts/grants/grant) at SympAuthy, under which every token your
application holds for them was issued. A grant also ends without your application asking: an administrator signs the
user out, the user resets their password or revokes their consent. This guide takes you through both directions:
sending the user to SympAuthy to sign out, and receiving the **logout token** SympAuthy posts to your backend when one
of your application's grants is revoked, so that your application ends the session that went with it.

Signing out ends one grant: the one your application was given when the user signed in, with the grants a
[token exchange](/concepts/authorization/delegation) opened from its tokens. Their sign-ins to other applications, and
to yours from another browser or device, stay as they were, since SympAuthy keeps no session of its own across them.

An application with no backend, such as a single-page application, keeps no server session: it follows step 2 and
step 3, which its library does for it as [oidc-client-ts](/integrate/libraries/oidc_client_ts#_5-sign-your-users-out)
shows, and has no endpoint for the logout tokens of step 4.

## Before you start

You need:

- an application that signs its users in with the authorization code flow and asks for the `openid` scope, as
  [Any OpenID Connect library](/integrate/libraries/) sets it up, so that each sign-in gives it an ID token: SympAuthy
  finds the grant to end by that ID token, and sends a logout token only for a grant that issued one;
- from the operator, for each SympAuthy server, the URL a sign-out sends your users back to, such as
  `https://app.example.com/signed-out`, listed in your client's
  [`allowed-post-logout-redirect-uris`](/reference/configuration/client#clients-id) and compared as exactly as a
  [redirect URI](/integrate/plan#_2-list-your-redirect-uris);
- to be told when a grant is revoked, as [step 4](#_4-end-the-session-when-sympauthy-tells-you) does: an endpoint
  of your backend that SympAuthy reaches over `https`, such as `https://app.example.com/sympauthy/backchannel-logout`,
  which the operator declares as a [receiver](/concepts/clients/client#receivers) of your client with the
  `backchannel-logout` callback, at its
  [`backchannel-logout.uri`](/reference/configuration/receiver#receivers-id-backchannel-logout). `http` is refused,
  `localhost` included, so a development machine is reached through a tunnel. Ask for a receiver of its own: an
  endpoint that keeps failing stops the [authorization webhook](/integrate/beyond_sign_in/authorization_webhook) calls
  of a receiver it shares, as [What your answer does](#what-your-answer-does) says;
- a JWT library that checks a signature against a key set published at a URL. Your OpenID Connect library usually
  holds one, since it checks ID tokens the same way.

## 1. Keep the ID token and its `sid` with the session

When a user signs in, keep two things with the session your application opens for them:

- **the ID token**, which [step 2](#_2-send-the-user-to-sympauthy-to-sign-out) sends back to SympAuthy. A refresh
  issues a new one under the same grant: keep the latest;
- **its `sid` claim**, the identifier of the grant the ID token was issued under. Every ID token SympAuthy issues
  carries it, and every ID token of one grant carries the same. A logout token names the grant by its `sid` alone, so
  keep an index from `sid` to the session: [step 4](#_4-end-the-session-when-sympauthy-tells-you) finds the session to
  end through it.

Many libraries keep the ID token in the session already, for their own sign-out; the index by `sid` is yours to keep,
wherever your sessions are stored. A session your server does not store — a signed cookie it only checks — cannot be
found by `sid`: keep instead the `sid` of each logout token received, and refuse a cookie carrying one of them until
the cookie expires.

## 2. Send the user to SympAuthy to sign out

Your application signs a user out by sending their browser to SympAuthy's sign-out endpoint, the
`end_session_endpoint` of the discovery document, at `/api/openid/logout` on the SympAuthy server. This is
[OpenID Connect RP-Initiated Logout 1.0](https://openid.net/specs/openid-connect-rpinitiated-1_0.html), and most
OpenID Connect libraries build the request for you, as [Micronaut Security](/integrate/libraries/micronaut_security#sign-your-users-out)
and [oidc-client-ts](/integrate/libraries/oidc_client_ts#_5-sign-your-users-out) do. It is a `GET` with the parameters in the query, or a form `POST`, which keeps the ID token out of the URL and so
out of the logs of every server the browser passes through:

| Parameter                  | Required | What it does                                                                                                                                                              |
|----------------------------|----------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `id_token_hint`            | Yes      | The ID token kept in step 1. The grant it was issued under, which it names as `sid`, is revoked. An expired one is accepted.                                              |
| `post_logout_redirect_uri` | Yes      | Where the browser is sent once the grant is revoked: one of your client's `allowed-post-logout-redirect-uris`, matched as a redirect URI is.                              |
| `state`                    | No       | Returned unchanged as `state` on `post_logout_redirect_uri`, to carry what your signed-out page needs, such as where the user was. At most 512 characters.                |
| `client_id`                | No       | Your client's id. Must be the client the ID token was issued to when sent.                                                                                                |

`logout_hint` and `ui_locales` are accepted and not read. For example, your application answers the user's click on
*Sign out* with:

```http
HTTP/1.1 303 See Other
Location: https://auth.example.com/api/openid/logout?id_token_hint=eyJhbGciOi...&post_logout_redirect_uri=https%3A%2F%2Fapp.example.com%2Fsigned-out&state=orders
```

End your own session no later than the browser's return to `post_logout_redirect_uri`. SympAuthy asks the user
nothing and shows no page of its own, so they come back at once — unless it refuses the request, as
[step 3](#_3-handle-the-return) lists, and leaves them on its error page. Ending the session as you send the browser,
once you have read the ID token out of it, signs them out of your application in that case too; a library that ends
it only on the return leaves it open then, until they sign out again or it expires.

A user whose session has already ended holds no ID token to send, and their grant, if it is still live, stays until it
lapses. An application that cannot send a browser — or ends a session without one, such as when it expires — ends the
same grant from its backend by sending the refresh token, or an access token, to the
[revocation endpoint](/reference/security#token-revocation), as step 5 does; it is told by a logout token all the same.

## 3. Handle the return

SympAuthy revokes the grant and answers **303** to `post_logout_redirect_uri`, with `state` when the request carried
one:

```
https://app.example.com/signed-out?state=orders
```

It does so also when the grant was already revoked or has lapsed, so the return always means the user is signed out
of that grant. Your signed-out page tells them so.

A request SympAuthy refuses is answered **400** with an OAuth 2 error body, `{"error": "invalid_request", …}`, in the
browser: it is never redirected, and revokes nothing. Its `error_description` is written for the user and does not
say which check failed: the body names the cause in `details` only on a server whose operator turned
[`features.print-details-in-error`](/reference/configuration/authorization#features) on, which a development server
can. These are mistakes in your application or its registration, to fix before your users meet them:

| SympAuthy refuses                                                               | What to do                                                                                                                                                                                                 |
|---------------------------------------------------------------------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| a request with no `id_token_hint`                                               | send the ID token kept in step 1                                                                                                                                                                           |
| an ID token this server did not sign                                            | send one this server issued: not another server's, not one altered                                                                                                                                         |
| an ID token whose `iss` is not this server's issuer                              | sign in again: the operator changed the issuer since the ID token was issued                                                                                                                               |
| an ID token whose `aud` does not name exactly one client                         | send the ID token as SympAuthy issued it to your client                                                                                                                                                    |
| an ID token issued to a client the configuration no longer declares             | end your session without SympAuthy: the grant is out of service already, with the client                                                                                                                   |
| an ID token with no `sid`, issued before SympAuthy claimed it                   | sign in again, or refresh: the next ID token carries it                                                                                                                                                    |
| a `client_id` naming another client                                             | send your own, or none                                                                                                                                                                                     |
| a missing, malformed or unlisted `post_logout_redirect_uri`                     | send one the operator listed for this server, [matched as a redirect URI is](/integrate/plan#_2-list-your-redirect-uris): exactly, the port of a `127.0.0.1` or `[::1]` URL aside |
| a `state` longer than 512 characters                                            | send a shorter one, such as a key to what your application keeps                                                                                                                                           |

A form `POST` whose body is too large for the server is answered **413** `invalid_request` the same way. A request
that arrives while SympAuthy cannot reach its database is answered **503** `temporarily_unavailable` with a
`Retry-After` header, and revokes nothing either: the user tries again once the server is back.

## 4. End the session when SympAuthy tells you

When a grant that issued your client an ID token is revoked, SympAuthy posts a logout token to your endpoint, as
[OpenID Connect Back-Channel Logout 1.0](https://openid.net/specs/openid-connect-backchannel-1_0.html) has it. Every
[revocation](/concepts/grants/grant#what-takes-a-grant-out-of-service) sends one: an administrator's, a consent
revoked, a password reset, a passkey removed, a replayed authorization code, the sign-out of
[step 2](#_2-send-the-user-to-sympauthy-to-sign-out), and your own call to the revocation endpoint. The last two reach
your endpoint for a session you may have ended already, which it answers as any other.

None is sent for a grant that issued no ID token — one whose authorization did not ask for
[`openid`](/concepts/authorization/scope#openid-connect-scopes), a `client_credentials` grant, an
[act-as grant](/concepts/grants/grant#act-as-grants), or a grant revoked before its code was exchanged. Nor for a grant
already revoked, expired or lapsed, nor for one that stops being served without being revoked: past
[`auth.grant.expiration`](/reference/configuration/authorization#auth-grant), or whose client was removed or moved to
another [audience](/concepts/clients/audience), as [Revocation](/reference/security#token-revocation) says. Your application learns of those when a
refresh is refused with `invalid_grant`, and ends the session then.

### What your endpoint receives

The token is POSTed form-encoded as `logout_token`, at the next poll of SympAuthy's
[queue](/reference/configuration/advanced#advanced-queue) after the revocation is saved — within five seconds by
default:

```http
POST /sympauthy/backchannel-logout HTTP/1.1
Host: app.example.com
Content-Type: application/x-www-form-urlencoded

logout_token=eyJ0eXAiOiJsb2dvdXQrand0Ii...
```

It is a JWT signed with the key ID tokens are signed with, under the header `typ` `logout+jwt`, and carries:

| Claim        | Value                                                                                         |
|--------------|-----------------------------------------------------------------------------------------------|
| `iss`        | the issuer, as in an ID token                                                                 |
| `aud`        | your client's `client_id`: a receiver shared by several clients tells them apart by it        |
| `sub`        | the user, as the ID tokens of the grant name them                                             |
| `sid`        | the grant, as the ID tokens issued under it name it                                           |
| `iat`, `exp` | when the token was signed, and two minutes after                                              |
| `jti`        | a new identifier at each attempt                                                              |
| `events`     | `{"http://schemas.openid.net/event/backchannel-logout": {}}`                                  |

### Check it and end the session

1. Check the signature against the keys at the discovery document's `jwks_uri`, as for an ID token.
2. Check that the header's `typ` is `logout+jwt`, `iss` is the issuer, `aud` is your client's id, `exp` has not
   passed, and `events` holds the member `http://schemas.openid.net/event/backchannel-logout`.
3. End the session whose `sid` is the token's, found through the index of
   [step 1](#_1-keep-the-id-token-and-its-sid-with-the-session).
4. Answer `2xx` to every token you can read, one naming a session you no longer hold, or never opened, included.

Each attempt signs a new token with a new `jti`, so a token received twice is the logout of a session already ended,
not a replay to refuse. SympAuthy calls your endpoint itself, not a signed-in browser: leave it out of your
application's sign-in and CSRF protections, which would answer it a redirect or a `403`.

SympAuthy [departs from the specification](/reference/security#backchannel-logout) in what `sid` names and in how a
`400` is read; the steps above and the table below already follow SympAuthy.

### What your answer does

| Your endpoint                                                                                             | The token              |
|-----------------------------------------------------------------------------------------------------------|------------------------|
| answers `2xx`                                                                                             | delivered              |
| answers `408`, `429` or `5xx`, does not answer within [`advanced.client-events.timeout`](/reference/configuration/advanced#advanced-client-events), or cannot be reached | retried                |
| answers a redirect (`3xx`)                                                                                | given up, not followed |
| answers any other `4xx`, `400` included                                                                   | given up               |

Every answer but a `2xx` degrades the receiver's [condition](/deploy/run/monitoring/conditions) and counts toward its
[circuit breaker](/reference/configuration/advanced#advanced-circuit-breakers), which the receiver's authorization
webhook shares: an endpoint answering `400` can stop the webhook calls of every client on that receiver.

A token is retried on the [queue's schedule](/reference/configuration/advanced#advanced-queue-retry) until the grant
would have lapsed on its own: the latest expiry among its tokens and authorization codes when it was revoked, and no
later than its lifetime. A grant holding a refresh token with no expiry (no [`auth.token.refresh-expiration`](/reference/configuration/authorization#auth-token)), and with no lifetime
of its own (no `auth.grant.expiration`), sends a token retried until it is delivered or given up. A token whose
receiver, callback or client the configuration no longer holds, or whose client no longer references the receiver, is
given up; one still waiting when the deployment restarts with a new `backchannel-logout.uri` goes to the new one.

## 5. Check it works

1. **Sign out from your application.** Sign a user in, then sign out. Your browser goes through SympAuthy and lands on
   your signed-out URL with the `state` you sent, and your application treats you as signed out. Within a few seconds,
   your endpoint receives a logout token whose `sid` is the one kept at the sign-in, and answers `2xx`. If your
   application holds a refresh token, the token endpoint now answers it `invalid_grant`.
2. **Be told of a revocation you did not start in the browser.** Sign the user in again, and revoke the grant from
   your backend by sending its refresh token to the revocation endpoint, the discovery document's `revocation_endpoint`:

   ```sh
   curl -u '<client id>:<client secret>' -d 'token=<refresh token>' \
     https://auth.example.com/api/oauth2/revoke
   ```

   A [public client](/concepts/clients/client#confidential-and-public-clients) sends `-d 'client_id=<client id>'`
   instead of `-u`. Your endpoint receives a logout token naming the session's `sid`, and the user's next request to
   your application finds them signed out.

When it does not:

| What you see                                                     | What to do                                                                                                                                                                                                                                    |
|------------------------------------------------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| the browser stops at SympAuthy on a `400`                        | compare the request with the refusals of [step 3](#_3-handle-the-return); on a server with `print-details-in-error` on, the body's `details` names the one met |
| no logout token arrives                                          | check that the sign-in asked for `openid`, and that the endpoint is reachable from the SympAuthy server over `https`; ask the operator whether a receiver of your client declares `backchannel-logout` at your endpoint's URL, and whether `/health` lists it as failing |
| a logout token arrives, and the user stays signed in             | check the index from `sid` to the session of [step 1](#_1-keep-the-id-token-and-its-sid-with-the-session), and that the session it finds is ended where your application reads it                                                         |
| your endpoint answers a redirect or a `401`/`403`                | take the endpoint out of your application's sign-in and CSRF protections, as [step 4](#check-it-and-end-the-session) says: the token is given up                                                                                              |
| your endpoint answers `400` to every token                       | check what it compares: the header's `typ` is `logout+jwt`, which a JWT library may refuse until told to accept it, `aud` is your client's id, `iss` the issuer exactly as the discovery document writes it, and the keys those of its `jwks_uri` |
