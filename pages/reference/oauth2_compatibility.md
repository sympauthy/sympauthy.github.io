# OAuth 2.1 & OpenID Compatibility Matrix

This document provides an overview of SympAuthy's compatibility with the
[OAuth 2.1 specification (draft-ietf-oauth-v2-1)](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1) and
[OpenID Connect](https://openid.net/connect/). OAuth 2.1 consolidates OAuth 2.0 (RFC 6749) and its security best
practices into a single specification. Items marked **Planned** are not yet enforced but will be in a future release.

## Grant Types

| Grant Type                                | Status        | Reference                                                                                                            |
|-------------------------------------------|---------------|----------------------------------------------------------------------------------------------------------------------|
| Authorization Code Grant                  | Supported     | [draft-ietf-oauth-v2-1 - section 4.1](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1#section-4.1)       |
| Implicit Grant                            | Not Supported | Removed in [draft-ietf-oauth-v2-1](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1) (was RFC 6749 - 4.2) |
| Resource Owner Password Credentials Grant | Not Supported | Removed in [draft-ietf-oauth-v2-1](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1) (was RFC 6749 - 4.3) |
| Client Credentials Grant                  | Supported     | [draft-ietf-oauth-v2-1 - section 4.2](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1#section-4.2)       |
| Refresh Token Grant                       | Supported     | [draft-ietf-oauth-v2-1 - section 4.3](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1#section-4.3)       |
| Token Exchange Grant (delegation)         | Supported     | [RFC 8693](https://datatracker.ietf.org/doc/html/rfc8693)                                                            |

> The Implicit Grant and Resource Owner Password Credentials grant have been removed from OAuth 2.1. The Implicit Grant
> exposes tokens in the browser URL. The ROPC grant exposes user credentials directly to the client, bypassing the
> delegated authorization model that OAuth was designed to provide, and offers no support for multi-factor
> authentication.

> SympAuthy supports [OAuth 2.0 Token Exchange (RFC 8693)](https://datatracker.ietf.org/doc/html/rfc8693)
> for **delegation**: a confidential client can obtain an identity-only access token that acts on behalf
> of a user *by id* (Phase 1), recording the acting client in an `act` claim. On-behalf-of by exchanging
> a user's own token (Phase 2) is **planned**. See the [Delegation](/concepts/authorization/delegation) documentation
> for details.

## Token Types

| Token Type                              | Status        | Reference                                                                                                      |
|-----------------------------------------|---------------|----------------------------------------------------------------------------------------------------------------|
| Access Token                            | Supported     | [draft-ietf-oauth-v2-1 - section 1.4](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1#section-1.4) |
| Refresh Token                           | Supported     | [draft-ietf-oauth-v2-1 - section 1.5](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1#section-1.5) |
| ID Token (JWT)                          | Supported     | [OpenID Connect Core 1.0](https://openid.net/specs/openid-connect-core-1_0.html)                               |
| `auth_time` in ID, access and introspection | Supported | [OpenID Connect Core - section 2](https://openid.net/specs/openid-connect-core-1_0.html#IDToken), [RFC 9068 - section 2.2.1](https://www.rfc-editor.org/rfc/rfc9068#section-2.2.1), [RFC 9470 - section 6.2](https://www.rfc-editor.org/rfc/rfc9470#section-6.2) |
| Refresh Token Rotation                  | Not Supported | [draft-ietf-oauth-v2-1 - section 6.1](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1#section-6.1) |
| JWT Profile for Access Tokens           | Supported     | [RFC 9068](https://datatracker.ietf.org/doc/html/rfc9068)                                                      |
| Sender-constrained Tokens (DPoP)        | Supported     | [RFC 9449](https://datatracker.ietf.org/doc/html/rfc9449)                                                      |
| Sender-constrained Tokens (mTLS)        | Not Supported | [RFC 8705](https://datatracker.ietf.org/doc/html/rfc8705)                                                      |
| Bearer Tokens in Query Strings          | Not Supported | [draft-ietf-oauth-v2-1 - section 5.1](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1#section-5.1) |

> Refresh tokens are **not rotated**. A refresh token may be presented as often as its client likes until it expires,
> and one replaced during a refresh is not refused afterwards — so a leaked refresh token is not detected as a replay
> when the thief and the client both use it. The response always carries a `refresh_token`: a new one only where the
> one presented would otherwise expire before the access token issued with it, and otherwise the one presented — the
> one presented stays valid either way, and with the shipped lifetimes a refresh answers with it. What a client holds
> is withdrawn by revoking the [grant](/concepts/grants/grant) it was issued under, which the
> [revocation endpoint](/reference/security#token-revocation) does whichever token it is given.

> SympAuthy supports sender-constrained tokens via DPoP ([RFC 9449](https://datatracker.ietf.org/doc/html/rfc9449)).
> When a client sends a valid DPoP proof, the issued access token is bound to the client's key pair and returned with
> `token_type: "DPoP"`. See the [Security](/reference/security#dpop-demonstrating-proof-of-possession) documentation for details.

## Client Authentication Methods

| Method                | Status        | Reference                                                                                                          |
|-----------------------|---------------|--------------------------------------------------------------------------------------------------------------------|
| Client Secret Basic   | Supported     | [draft-ietf-oauth-v2-1 - section 2.4.1](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1#section-2.4.1) |
| Client Secret Post    | Supported     | [draft-ietf-oauth-v2-1 - section 2.4.1](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1#section-2.4.1) |
| Client Secret JWT     | Not Supported | [RFC 7523](https://datatracker.ietf.org/doc/html/rfc7523)                                                          |
| Private Key JWT       | Not Supported | [RFC 7523](https://datatracker.ietf.org/doc/html/rfc7523)                                                          |
| None (Public Clients) | Supported     | [draft-ietf-oauth-v2-1](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1)                               |

## Authorization Flow Security

| Feature                         | Status        | Reference                                                                                                          |
|---------------------------------|---------------|--------------------------------------------------------------------------------------------------------------------|
| PKCE (S256)                     | Required      | [RFC 7636](https://datatracker.ietf.org/doc/html/rfc7636)                                                          |
| PKCE Plain Method               | Not Supported | [RFC 7636](https://datatracker.ietf.org/doc/html/rfc7636)                                                          |
| State Parameter                 | Required      | [draft-ietf-oauth-v2-1 - section 7.5.1](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1#section-7.5.1) |
| Nonce Parameter                 | Supported     | [OpenID Connect Core](https://openid.net/specs/openid-connect-core-1_0.html)                                       |
| `max_age` Authentication Age Request | Supported | [OpenID Connect Core - section 3.1.2.1](https://openid.net/specs/openid-connect-core-1_0.html#AuthRequest)    |
| Step Up Authentication Challenge | Partial      | [RFC 9470](https://www.rfc-editor.org/rfc/rfc9470)                                                                 |
| Authorization Code One-Time Use | Enforced      | [draft-ietf-oauth-v2-1 - section 4.1.2](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1#section-4.1.2) |
| Authorization Code Replay Revocation | Enforced | [draft-ietf-oauth-v2-1 - section 4.1.2](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1#section-4.1.2) |
| HTTP 307 Redirect Prohibition   | Enforced      | [draft-ietf-oauth-v2-1 - section 7.5.3](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1#section-7.5.3) |
| DPoP Nonce & Replay Detection   | Planned       | [RFC 9449 - section 8](https://datatracker.ietf.org/doc/html/rfc9449#section-8)                                    |
| DPoP Authorization Code Binding (`dpop_jkt`) | Not Supported | [RFC 9449 - section 10](https://datatracker.ietf.org/doc/html/rfc9449#section-10)                    |
| Exact Redirect URI Matching     | Enforced      | [draft-ietf-oauth-v2-1 - section 7.5.3](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1#section-7.5.3) |

> The `plain` challenge method will not be
> implemented. [RFC 7636 section 7.2](https://www.rfc-editor.org/rfc/rfc7636#section-7.2) identifies it as vulnerable to
> interception and recommends `S256` for all deployments.

> OAuth 2.1 requires PKCE for all clients using the authorization code flow. SympAuthy enforces this for both
> public and confidential clients. See the [Security](/reference/security#pkce-proof-key-for-code-exchange) documentation
> for details.

> An authorization code is spent by the exchange that is issued tokens. A second exchange of the same code is refused
> with `invalid_grant` and, where it passes client authentication and the PKCE verifier, **revokes the
> [grant](/concepts/grants/grant) the code was issued under** — every token the first exchange was issued, and every token
> refreshed from them — so a client that retries an exchange whose response it lost signs the end-user out. A code
> whose grant was revoked before it was exchanged is refused for that too. See
> [authorization code security](/reference/security#authorization-code-security).

> `max_age` is satisfied by construction: SympAuthy keeps no session between authorizations, so every authorization
> signs the end-user in anew. See [Authentication](/concepts/authentication/#asking-for-a-recent-authentication) for
> why, and for what a client observes in return.

> [RFC 9470](https://www.rfc-editor.org/rfc/rfc9470) is **partially** supported, and the two halves differ. The
> authentication information the RFC asks a server to convey **is** served: `auth_time` on the access token and in the
> introspection response, so a resource server reading the access token, or a client introspecting its own, can decide
> for itself how recent an authentication is. The **challenge**
> itself — `WWW-Authenticate: Bearer error="insufficient_user_authentication"`, carrying the `max_age` an operation
> demands — is emitted by the end-user's own claim write, `PATCH /api/v1/user/claims`, when a claim's
> [`writable-by-person`](/concepts/claims/access#the-end-user-s-own-token) door asks for a more recent
> authentication. `acr` and
> `acr_values` are not supported at all — SympAuthy publishes no vocabulary of authentication strengths, so it
> advertises no `acr_values_supported` and the challenge never names `acr_values`.

## OpenID Connect

### Features

| Feature                     | Status        | Reference                                                                                  |
|-----------------------------|---------------|--------------------------------------------------------------------------------------------|
| OpenID Connect Discovery    | Supported     | [OpenID Connect Discovery 1.0](https://openid.net/specs/openid-connect-discovery-1_0.html) |
| ID Token                    | Supported     | [OpenID Connect Core 1.0](https://openid.net/specs/openid-connect-core-1_0.html)           |
| `claims` Request Parameter  | Partial       | [OpenID Connect Core - section 5.5](https://openid.net/specs/openid-connect-core-1_0.html#ClaimsParameter) |
| `ui_locales` Request Parameter | Supported  | [OpenID Connect Core - section 3.1.2.1](https://openid.net/specs/openid-connect-core-1_0.html#AuthRequest) |
| `prompt` Request Parameter  | Partial       | [OpenID Connect Core - section 3.1.2.1](https://openid.net/specs/openid-connect-core-1_0.html#AuthRequest), [OpenID Connect Prompt Create 1.0](https://openid.net/specs/openid-connect-prompt-create-1_0.html) |
| Request Object (`request`, `request_uri`) | Not Supported | [OpenID Connect Core - section 6](https://openid.net/specs/openid-connect-core-1_0.html#JWTRequests) |
| `response_mode`             | Not Supported | [OAuth 2.0 Multiple Response Type Encoding Practices](https://openid.net/specs/oauth-v2-multiple-response-types-1_0.html#ResponseModes) |
| RP-Initiated Logout         | Partial       | [OpenID Connect RP-Initiated Logout 1.0](https://openid.net/specs/openid-connect-rpinitiated-1_0.html) |
| Back-Channel Logout         | Partial       | [OpenID Connect Back-Channel Logout 1.0](https://openid.net/specs/openid-connect-backchannel-1_0.html) |
| Front-Channel Logout        | Not Supported | [OpenID Connect Front-Channel Logout 1.0](https://openid.net/specs/openid-connect-frontchannel-1_0.html) |
| Shared Signals (transmitter) | Partial     | [OpenID Shared Signals Framework 1.0](https://openid.net/specs/openid-sharedsignals-framework-1_0.html), [CAEP 1.0](https://openid.net/specs/openid-caep-1_0.html), [RFC 8935](https://www.rfc-editor.org/rfc/rfc8935) |
| Dynamic Client Registration | Not Supported | [RFC 7591](https://datatracker.ietf.org/doc/html/rfc7591)                                  |
| Grant Management            | Not Supported | [Grant Management for OAuth 2.0](https://openid.net/specs/oauth-v2-grant-management.html)  |

> The `claims` request parameter is **partially** supported, and `claims_parameter_supported` is advertised as `true`.
> A client may ask for a claim in the `id_token` or `userinfo` member, and the claim is carried there only where the
> deployment opened that place to a request with
> [`published-in-when-requested`](/reference/configuration/claim#claims-id-published-in-when-requested) — the request
> only ever adds, and never overrides access control, the audience or publication. The `essential`, `value` and
> `values` members of section 5.5.1 are ignored, as are `claims_locales` and the language tags of section 5.2. See
> [asking for a claim in the request](/concepts/claims/#asking-for-a-claim-in-the-request).

> `ui_locales` is handed to the sign-in pages, which show the flow in the first of its languages they translate. Each
> well-formed tag is kept as the client wrote it and in its order; a malformed tag, or `*`, is dropped, and never fails
> the request. The discovery document advertises no `ui_locales_supported`, since the languages are the pages' to
> translate, not the server's. A custom UI reads them from the
> [session context](/reference/api/flow#session-context).

> `prompt` is **partially** supported, answered without a session kept between authorizations: `none` is answered
> `login_required` (and `invalid_request` beside another value), `login` and `select_account` are met by every
> authorization, `consent` shows the [consent page](/concepts/authorization/consent#prompt-consent) with every consentable scope
> requested, and `create` opens on the sign-up page. `prompt_values_supported` lists `none`, `login`,
> `select_account`, `consent` and `create`. Where it departs:
> - A value not listed is **ignored**, where Prompt Create section 4.1 has a server refuse an unlisted value with
>   `invalid_request`.
> - `consent` asking a consentable scope where the client's flow declares no consent page is answered
>   `consent_required` through the flow's error page — leaving it hands the end-user back to the client with the error
>   and its `state` — rather than at once at the `redirect_uri`. `none` is answered `login_required` before consent is
>   reached, so it is never answered `consent_required`.
> - `create` is listed for the whole server, but served only where the client's audience lets anyone sign up and its
>   flow offers a way to; elsewhere the sign-in page is shown and nothing is refused. Ask the deployment's operator
>   before showing a "Sign up" button that relies on it.
>
> See [Choosing the first page](/concepts/authentication/#choosing-the-first-page-prompt).

> The JWT request objects of section 6 are **refused**, not ignored: an authorization request carrying `request` or
> `request_uri` fails with `authorize.request.unsupported` or `authorize.request_uri.unsupported`, and the end-user
> reaches the flow's error page rather than being redirected back to the client. The discovery document says so up
> front — `request_parameter_supported` and `request_uri_parameter_supported` are both `false`, and
> `require_request_uri_registration` is `false`. A client sends `claims` in the query string instead.

> RP-Initiated Logout is **partially** supported: `id_token_hint` and `post_logout_redirect_uri`, optional in the
> specification, are both required, since SympAuthy shows no logout page of its own to fall back on, and the end-user
> is never asked to confirm. A logout revokes the [grant](/concepts/grants/grant) the ID token names as `sid`, and nothing
> else. The discovery document states `frontchannel_logout_supported: false`. See
> [Signing out of a client](/reference/security#logout).

> Back-Channel Logout is **partially** supported:
> - `sid` names the [grant](/concepts/grants/grant) — one client's session with the end-user — not a session SympAuthy
>   keeps across clients, so a revocation notifies only the client whose grant it was, never the other clients the
>   end-user is signed in to. Every logout token carries it.
> - A token is sent for every revocation of a grant that issued an ID token, not only a logout: an administrator's, a
>   consent revoked, a password reset, a replayed code, and the client's own call to the revocation endpoint.
> - A `400` from the endpoint, which section 2.8 has it answer for a token it could not process, gives the token up
>   and counts as the receiver failing. Answer `2xx` to every token you can read.
> - The client's `backchannel_logout_uri` is not client metadata: it is declared on a
>   [receiver](/concepts/clients/client#receivers) the client references, as `backchannel-logout.uri`, must use `https`,
>   and a client referencing several such receivers is posted a token at each.
>
> See [Telling a client a grant was revoked](/reference/security#backchannel-logout).

> Shared Signals is **partially** supported, as a transmitter only:
> - Events are pushed (RFC 8935), never polled (RFC 8936). The CAEP events sent are `session-revoked` and
>   `credential-change`; no RISC (account-security) event is sent.
> - A stream is declared in the configuration, on a [receiver](/concepts/clients/client#receivers) the client references,
>   at most one per client, with the client's id as its `stream_id`. Creating, updating, replacing, deleting a stream and
>   changing its status are answered `403`, and the subject endpoints are not served: a stream reports every end-user
>   holding the [consent](/concepts/authorization/consent#who-shares-a-consent) its client acts under — its
>   [audience](/concepts/clients/audience)'s for a first-party client, its own for a third-party client — and its status is
>   always `enabled`.
> - The stream endpoints take the client's own `client_credentials` token carrying `ssf:stream:read`, not a credential
>   of the risk platform's: whoever reads a stream authenticates as its client.
> - `auth.issuer` must have no path: the metadata is served at `/.well-known/ssf-configuration` alone, never at the
>   path-inserted location section 7.2 allows.
> - A redirect, never followed, and any `4xx` but `408` and `429` — `400`, `401` and `403` included — give the event
>   up. Every answer but a `2xx` counts as the receiver failing.
>
> See [Pushing Shared Signals events to a risk platform](/reference/security#shared-signals) and
> [Reading a Shared Signals stream](/reference/security#shared-signals-stream).

> A `response_mode` in the authorization request is **ignored**: the authorization response is always sent in the query
> string of `redirect_uri`, and `response_modes_supported` advertises `query` alone.

> A grant is never put on the wire. SympAuthy records a [grant](/concepts/grants/grant) for every token it issues, but
> Grant Management — which would return a `grant_id` for a client to query and revoke, and advertise
> `grant_management_actions_supported` — is not served. A client withdraws what it holds through the
> [revocation endpoint](/reference/security#token-revocation), which revokes the grant whichever token it is given, and an
> administrator through the [Admin API](/reference/api/admin#revoke-grants).

### Scopes

| Scope            | Status        | Description                       |
|------------------|---------------|-----------------------------------|
| `openid`         | Supported     | Required for OpenID Connect flows |
| `offline_access` | Supported     | Asks for a refresh token — [OpenID Connect Core - section 11](https://openid.net/specs/openid-connect-core-1_0.html#OfflineAccess) |
| `profile`     | Supported     | User profile claims               |
| `email`       | Supported     | User email claims                 |
| `address`     | Supported     | User address claims               |
| `phone`       | Supported     | User phone claims                 |
| Custom Scopes | Supported     | Application-specific [consentable or grantable scopes](/concepts/authorization/scope#custom-scopes); custom client scopes are not supported |

> A refresh token is issued only to an authorization granted `offline_access`, without asking the end-user's consent.
> See [`offline_access`](/concepts/authorization/scope#offline-access).

## Endpoints

### OAuth 2.1 Endpoints

| Endpoint               | Status    | Path                     | Reference                                                                                                      |
|------------------------|-----------|--------------------------|----------------------------------------------------------------------------------------------------------------|
| Authorization Endpoint | Supported | `/api/oauth2/authorize`  | [draft-ietf-oauth-v2-1 - section 3.1](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1#section-3.1) |
| Token Endpoint         | Supported | `/api/oauth2/token`      | [draft-ietf-oauth-v2-1 - section 3.2](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1#section-3.2) |
| Token Revocation       | Supported | `/api/oauth2/revoke`     | [RFC 7009](https://datatracker.ietf.org/doc/html/rfc7009)                                                      |
| Token Introspection    | Supported | `/api/oauth2/introspect` | [RFC 7662](https://datatracker.ietf.org/doc/html/rfc7662)                                                      |

### Error Responses

| Feature                | Status    | Reference                                                                               |
|------------------------|-----------|-----------------------------------------------------------------------------------------|
| Error Response Body    | Supported | [RFC 6749 - section 5.2](https://datatracker.ietf.org/doc/html/rfc6749#section-5.2)     |
| `error_uri`            | Not Supported | [RFC 6749 - section 5.2](https://datatracker.ietf.org/doc/html/rfc6749#section-5.2) |

> A failed request to one of the four endpoints above answers the body RFC 6749 section 5.2 defines: `error` names the
> code and `error_description` carries the human-readable text. No `error_uri` is ever sent. When
> `features.print-details-in-error` is enabled, a technical `details` member is added beside them — an extension of
> this server's own. This is **not** the body the rest of the APIs answer: everything under `/api/v1/...` uses the
> [error format](/reference/api/client#error-format) with `status`, `error_code` and `description`.
>
> While the database is not called after failing repeatedly, as its
> [condition](/deploy/run/monitoring/conditions#the-conditions) describes, the token, revocation and introspection
> endpoints answer `503` with `temporarily_unavailable` and a `Retry-After` header giving the seconds to wait, and the
> authorization endpoint sends the browser back to the client's `redirect_uri` with it. RFC 6749 defines that code for
> the authorization redirect alone, not among the token endpoint's errors in section 5.2: a client library may not
> recognise it there, and should treat it as a server error to retry.

### OpenID Connect Endpoints

| Endpoint                      | Status    | Path                               | Reference                                                                                                 |
|-------------------------------|-----------|------------------------------------|-----------------------------------------------------------------------------------------------------------|
| OpenID Provider Configuration | Supported | `.well-known/openid-configuration` | [OpenID Connect Discovery 1.0](https://openid.net/specs/openid-connect-discovery-1_0.html#ProviderConfig) |
| UserInfo Endpoint             | Supported | `/api/openid/userinfo`             | [OpenID Connect Core 1.0 - section 5.3](https://openid.net/specs/openid-connect-core-1_0.html#UserInfo)   |
| End Session Endpoint          | Supported | `/api/openid/logout`               | [OpenID Connect RP-Initiated Logout 1.0](https://openid.net/specs/openid-connect-rpinitiated-1_0.html)    |

## Legend

- **Supported**: Feature is implemented and available
- **Supported (>= version)**: Feature is implemented and available since a specific version
- **Not Supported**: Feature is not implemented and not planned
- **Partial**: Feature is partly implemented — the note beside the table says which part
- **Planned**: Feature is not yet implemented but will be in a future release
- **Required**: Feature must be used by clients
- **Enforced**: Feature is enforced by the server

---

For more information about OAuth specifications, visit:

- [OAuth 2.1 (draft-ietf-oauth-v2-1)](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1)
- [OAuth 2.0 Framework (RFC 6749)](https://datatracker.ietf.org/doc/html/rfc6749)
- [JWT Profile for OAuth 2.0 Access Tokens (RFC 9068)](https://datatracker.ietf.org/doc/html/rfc9068)
- [OAuth 2.0 Demonstrating Proof of Possession (RFC 9449)](https://datatracker.ietf.org/doc/html/rfc9449)
- [OAuth 2.0 Token Introspection (RFC 7662)](https://datatracker.ietf.org/doc/html/rfc7662)
- [OAuth 2.0 Token Exchange (RFC 8693)](https://datatracker.ietf.org/doc/html/rfc8693)
- [OAuth 2.0 Step Up Authentication Challenge Protocol (RFC 9470)](https://www.rfc-editor.org/rfc/rfc9470)
- [OpenID Connect Specifications](https://openid.net/connect/)
