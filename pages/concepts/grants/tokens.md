# Tokens

When SympAuthy successfully authenticates a user, it issues a set of **tokens** to the client application. A token is
a self-contained credential that carries information about the user and their permissions. The client uses these tokens
to know who the user is and to make requests on their behalf.

SympAuthy issues three kinds of tokens, each with a distinct purpose:

- **Access token** — used to access protected resources.
- **Refresh token** — used to obtain a new access token when the current one expires, issued only to a client that
  asked for one.
- **ID token** — used to identify who the user is.

Every one of them is issued under a **[grant](/concepts/grants/grant)** — the record of what the client was allowed — and
is in service only while that grant is.

## Access token

The **access token** is the credential the client presents whenever it wants to access a protected resource. It is
proof that the user has been authenticated and that certain permissions ([scopes](/concepts/authorization/scope)) have been granted.

Access tokens are intentionally short-lived. If one is stolen, it becomes useless quickly. When it expires, a client
holding a [refresh token](#refresh-token) uses it to obtain a new one without asking the user to sign in again.

### Structure of an access token

An access token is encoded as a JSON Web Token (JWT) following
the [JWT Profile for OAuth 2.0 Access Tokens (RFC 9068)](https://datatracker.ietf.org/doc/html/rfc9068). The JWT uses
the `at+jwt` type header and contains the following claims:

| Claim       | Description                                                                                                                                                                                                                                                              | RFC 9068 |
|-------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|----------|
| `iss`       | Issuer — the URL of this authorization server.                                                                                                                                                                                                                           | MUST     |
| `exp`       | Expiration time.                                                                                                                                                                                                                                                         | MUST     |
| `aud`       | Audience the token is intended for. The value comes from the [`token-audience`](/concepts/clients/audience#token-audience) of the [audience](/concepts/clients/audience) the client belongs to.                                                                                                                              | MUST     |
| `sub`       | Subject — the authenticated user's identifier.                                                                                                                                                                                                                           | MUST     |
| `client_id` | The client that requested the token.                                                                                                                                                                                                                                     | MUST     |
| `iat`       | Issued-at time — when *this token* was minted. It moves on every refresh, so it does not say how recently the user signed in; [`auth_time`](#when-the-user-authenticated) does.                                                                                            | MUST     |
| `jti`       | Unique token identifier.                                                                                                                                                                                                                                                 | MUST     |
| `auth_time` | [When the user authenticated](#when-the-user-authenticated), as a Unix timestamp. Absent on `client_credentials` and [delegated](/concepts/authorization/delegation) (token-exchange) tokens, behind which no user authenticated.                                                      | OPTIONAL |
| `scope`     | Space-separated list of granted scopes. For `authorization_code` tokens: [consentable](/concepts/authorization/scope#consentable-scope) and [grantable](/concepts/authorization/scope#grantable-scope) scopes. For `client_credentials` tokens: [client](/concepts/authorization/scope#client-scope) scopes. For [delegated](/concepts/authorization/delegation) (token-exchange) tokens: empty — the token is identity-only. | SHOULD   |
| `cnf`       | Confirmation claim. Present when the token is [DPoP-bound](#sender-constrained-tokens-dpop); contains the `jkt` (JWK SHA-256 Thumbprint) of the client's public key.                                                                                                     | OPTIONAL |
| `act`       | Actor claim ([RFC 8693](https://datatracker.ietf.org/doc/html/rfc8693)). Present on [delegated](/concepts/authorization/delegation) (act-as) tokens; a JSON object whose `sub` is the `client_id` of the client acting on behalf of the user.                                          | OPTIONAL |

The client can read this information directly from the token without making an additional request to SympAuthy.

### A claim in an access token

Beside what it says about its own authorization, an access token can carry [claims](/concepts/claims/) about the
end-user. A deployment names `access-token` in a claim's
[`published-in`](/reference/configuration/claim#claims-id-published-in), and the value then travels under
the claim's own identifier, where
[RFC 9068 section 2.2.3](https://www.rfc-editor.org/rfc/rfc9068#section-2.2.3) defines the profile that
carries an identity claim. What a resource server gets for it is an attribute of the person read off the
credential it already holds, rather than a round trip to `/userinfo` on every request.

It is also the place a value travels furthest, and the trade is not the ID token's:

- an access token is a **[bearer](#sender-constrained-tokens-dpop) credential presented on every request** (whoever
  holds it can use it), to every resource server of its [audience](/concepts/clients/audience), for the whole life of the token — where an ID token is handed over
  once;
- nothing encrypts it, so a claim in one is readable by every party the credential passes through;
- **withdrawing a claim from a token already issued means revoking the [grant](/concepts/grants/grant) it was
  issued under** — editing the configuration stops the next token carrying the value and does nothing to
  the ones already out.

The claim's [ACL](/concepts/claims/access) still decides who may be told: its `readable-by-client`
[door](/concepts/claims/access#doors) is asked, exactly as the ID token asks it, and a claim restricted to another
audience is left out. A claim a deployment happens to have named after one of the members above is left out rather than
written over it. A `client_credentials` token carries no claim of an end-user — there is none behind it —
and a [delegated](/concepts/authorization/delegation) (act-as) one holds no scope, so a door asking for a scope never opens
for it: it carries only a claim whose door asks for none, such as `"true"` or a `CLIENT(…)` condition.

### Expiration

Access tokens have a short lifespan — typically minutes to a few hours. The exact duration is controlled by the
[`auth.token.access-expiration`](/reference/configuration/authorization#auth-token) configuration key.

Once expired, the access token is rejected. The client must use its refresh token to obtain a new one, or, holding
none, send the user through the authorization again.

Expiry is not the only reason an access token is rejected. It is also refused when the
[grant](/concepts/grants/grant) it was issued under has been [revoked](/reference/security#token-revocation), and when the
deployment's configuration [no longer declares the client](/reference/configuration/client#removing-a-client) the
grant was opened for — a grant does not outlive its client. A grant given a lifetime needs no refusal of its own: no
access token under it is ever issued an expiry later than the grant's end.

### Acting on behalf of a user

A confidential client can also obtain an access token that acts **on behalf of a user** — without that
user signing in — by exchanging its own token for a delegated one. Such a token carries the user as
`sub`, the acting client in an `act` claim, and no scopes. See [Delegation](/concepts/authorization/delegation)
for details.

## Refresh token

The **refresh token** is a long-lived credential whose only purpose is to let the client obtain a new access token
when the current one expires. It is never sent to protected resources — only back to SympAuthy.

A client is issued one, when it exchanges its authorization code for tokens, only if it asked for the
[`offline_access` scope](/concepts/authorization/scope#offline-access) and can be issued one:
[Who is issued one](#who-is-issued-one) lists the conditions. A client holding no
refresh token sends the user through the whole sign-in again once its access token expires, since SympAuthy keeps no
sign-in session: a client that keeps its user signed in longer than one access token asks for `offline_access`.

When the client detects that its access token has expired, it sends the refresh token to SympAuthy. SympAuthy validates
it and issues a fresh access token in return, with a fresh ID token when the grant carries the `openid` scope. The
response always carries a `refresh_token`: a new one when the one presented would expire before the new access token,
otherwise the one presented, which the client keeps using. From the user's perspective, this happens silently: they
stay signed in without being prompted to authenticate again.

### Who is issued one

A refresh token comes back at the code exchange only where all of these hold:

- the deployment issues refresh tokens:
  [`auth.token.refresh-enabled`](/reference/configuration/authorization#auth-token) is `true`, as shipped;
- the client is allowed the `refresh_token` grant type in its
  [`allowed-grant-types`](/reference/configuration/client#clients-id-allowed-grant-types);
- the client may ask for `offline_access`: its [`allowed-scopes`](/reference/configuration/client#clients-id) lists
  it, or is not set;
- the authorization asked for it: the client named `offline_access` in its `scope`, or named no `scope` while its
  `default-scopes` lists it. The shipped `default` client template allows the `refresh_token` grant type but its
  `default-scopes` does not list `offline_access`.

Where one of the first two is missing, the token response has no `refresh_token`, and its `scope` lacks
`offline_access`; where the third is, the authorization is refused with `invalid_scope`.
[When no refresh token can be issued](/concepts/authorization/scope#when-no-refresh-token-can-be-issued) has the details.

### Expiration

Refresh tokens have a much longer lifespan than access tokens — thirty days by default, against an hour. The exact duration is
controlled by the [`auth.token.refresh-expiration`](/reference/configuration/authorization#auth-token) configuration
key.

If a refresh token itself expires, the user will need to sign in again from scratch.

A refresh also ends with the [grant](/concepts/grants/grant) the refresh token was issued under. Where the deployment
configures
[`auth.grant.expiration`](/reference/configuration/authorization#auth-grant), the grant has an absolute lifetime
no refresh extends: once it has passed, the refresh is refused however long the refresh token itself had left, and the
user signs in again.

## ID token

The **ID token** contains information about the authenticated user — their [claims](/concepts/claims/) such as a name, an email
address, or any custom attributes you have configured. It is intended for the client to read, not for accessing
resources.

While the access token answers "is this user allowed to do this?", the ID token answers "who is this user?"

Which claims it carries is the deployment's decision: a claim reaches the ID token when its
[`published-in`](/reference/configuration/claim#claims-id-published-in) names `id-token` and its ACL lets
the client read it. The OpenID Connect claims ship naming it, so they are where a client expects them.

A claim whose
[`published-in-when-requested`](/reference/configuration/claim#claims-id-published-in-when-requested)
names `id-token` reaches it too, but only for an authorization that
[asked for it by name](/concepts/claims/#asking-for-a-claim-in-the-request).

Every ID token also carries `sid`, the identifier of the [grant](/concepts/grants/grant) it was issued under. A client sends
the ID token back to [sign the user out](/integrate/beyond_sign_in/sign_out#_2-send-the-user-to-sympauthy-to-sign-out), and `sid` is what names the grant to revoke.

### Expiration

ID tokens have the same lifespan as access tokens by default. A deployment may give them one of their own with
[`auth.token.id-expiration`](/reference/configuration/authorization#auth-token), which falls back to
[`auth.token.access-expiration`](/reference/configuration/authorization#auth-token) when it is not set. Once expired,
a client holding a refresh token uses it to obtain a fresh access token and ID token; one holding none sends the user
through the authorization again.

## When the user authenticated

Every token SympAuthy issues for a user says when that user authenticated, as the `auth_time` claim
[OpenID Connect Core section 2](https://openid.net/specs/openid-connect-core-1_0.html#IDToken) defines. It is stated on
every such token, not only when a client asked for it:

- on the **[ID token](#id-token)**, where OpenID Connect defines it;
- on the **[access token](#access-token)**, where
  [RFC 9068 section 2.2.1](https://www.rfc-editor.org/rfc/rfc9068#section-2.2.1) puts it, so a resource server that is
  not SympAuthy can read it too;
- in the **[introspection response](#token-introspection)**, where
  [RFC 9470 section 6.2](https://www.rfc-editor.org/rfc/rfc9470#section-6.2) puts it.

The value is a Unix timestamp — seconds since the epoch. `auth_time` is also always listed in `claims_supported` on the
discovery document (`/.well-known/openid-configuration`), and because nothing configures it, a deployment declaring a
[claim](/reference/configuration/claim#claims-id) under that name is refused at startup.

### It is the moment the credential verified

`auth_time` is the moment the user proved a credential of their account: a password checked, a
[passkey](/concepts/authentication/#passkeys) signed in with, a third-party provider's callback resolved to the account, the
account created at sign-up, or the code proving a
[password reset](/concepts/authentication/#resetting-a-forgotten-password). It is **not** the moment the client
exchanged the authorization code for tokens.

Passing a second factor does not move it. `auth_time` says when the credential was proven; whether an
[MFA](/concepts/authentication/#multi-factor-authentication-mfa) step followed is what the `amr` claim would say, and
SympAuthy publishes no `amr`.

### A refresh reissues it unchanged

This is the whole reason to read `auth_time` rather than `iat`. `iat` is when the token was minted, so it moves on
every [refresh](#refresh-token); `auth_time` is the authentication the refresh descends from, recorded on the
[grant](/concepts/grants/grant) rather than on the token, so it does not move. An
authentication thirty days old shows an `iat` of a minute ago on a freshly refreshed token — and an `auth_time` of
thirty days ago.

A resource server asking "how recently did this user sign in?" must therefore read `auth_time`. `iat` does not answer
that question.

### Some tokens carry none

A `client_credentials` token and a token obtained through [delegation](/concepts/authorization/delegation) (token exchange) carry
no `auth_time` at all: the first has no user behind it, and the second asserts an identity nobody proved in that
exchange.

A resource server must treat an absent `auth_time` as **"no user authenticated"** — never as "just now".

## Token introspection

A confidential client may need to know whether a token it was issued is still valid — for example, whether the grant it was issued
under has been revoked, which nothing in the token itself says.

SympAuthy provides a token introspection endpoint (`/api/oauth2/introspect`) that accepts a token and returns whether
it is active, along with metadata such as the granted scopes, the client that requested the token, and the
authenticated user. The response also carries the [claims](/concepts/claims/) a deployment
[exposes](/concepts/claims/#where-a-claim-is-exposed) in the introspection response, each as a top-level
member.

Only a confidential client may call it, authenticated with its secret, and it reports a token active only to the client
the token was issued to: any other client is told the token is inactive. A resource server receiving the tokens of other applications therefore
[verifies them locally](/integrate/applications/api), against the keys published in the discovery document, and
accepts a token whose grant was revoked until it expires.

For technical details on the endpoint, authentication requirements, and response format, see the
[Security](/reference/security#token-introspection) documentation.

## Staying signed in

From the user's perspective, being "signed in" means the client holds a valid access token. As long as the client can
silently refresh that token using the refresh token, the user never needs to authenticate again. A client holding no
refresh token — it did not ask for [`offline_access`](/concepts/authorization/scope#offline-access), or could not be issued one —
sends the user through the whole sign-in again once its access token expires.

The user will be prompted to sign in again when:

- the access token has expired and the client holds no refresh token,
- the refresh token has expired (controlled by
  [`auth.token.refresh-expiration`](/reference/configuration/authorization#auth-token)),
- the [grant](/concepts/grants/grant) the tokens were issued under has been
  [revoked](/concepts/grants/grant#what-takes-a-grant-out-of-service) — by an administrator, by the client
  revoking either of its tokens, by the [consent](/concepts/authorization/consent) it was opened under being revoked, or by the
  authorization code being presented a second time,
- the grant has reached the end of the lifetime
  [`auth.grant.expiration`](/reference/configuration/authorization#auth-grant) gives it, which no refresh
  extends,
- the deployment removed the client from its configuration, or moved it to another audience
  ([a grant does not outlive its client](/concepts/grants/grant#a-grant-does-not-outlive-its-client)),
- the client discards its tokens to sign the user out of itself, which revokes nothing unless it also calls the
  [revocation endpoint](/reference/security#token-revocation).

## Sender-constrained tokens (DPoP)

By default, access tokens are **bearer tokens**: any party that holds the token can use it. If a bearer token is
intercepted, the attacker can use it as if they were the legitimate client.

SympAuthy supports **DPoP** ([Demonstrating Proof of Possession](https://datatracker.ietf.org/doc/html/rfc9449)) as a
way to bind tokens to the client that requested them. When a client presents a DPoP proof during token issuance, the
resulting access token is tied to the client's key pair and cannot be used by another party.

### How it works for the client

When using DPoP, the client must:

1. Generate an asymmetric key pair (e.g., RSA or ECDSA).
2. Include a signed DPoP proof JWT in the `DPoP` header of every token request.
3. Present the access token with `token_type: "DPoP"` to resource servers, along with a new DPoP proof for each
   request. SympAuthy's own APIs — the UserInfo endpoint, the [Client API](/reference/api/client) and the
   [Admin API](/reference/api/admin) — are among those resource servers, and refuse the token sent as a bearer token.

### Token response differences

When a DPoP proof is accepted, the token response differs from a standard bearer token response:

- `token_type` is `"DPoP"` instead of `"Bearer"`.
- The access token JWT contains a `cnf` claim with a `jkt` field — the SHA-256 thumbprint of the client's public key.

### Refresh tokens

Refresh tokens are also bound to the DPoP key. When refreshing a DPoP-bound token, the client must send a new DPoP
proof signed with the same key that was used during the original token issuance.

For technical details on the DPoP mechanism and configuration, see the
[Security](/reference/security#dpop-demonstrating-proof-of-possession) documentation.
