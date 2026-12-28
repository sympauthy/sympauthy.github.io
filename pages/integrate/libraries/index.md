# Any OpenID Connect library

SympAuthy has no SDK of its own. It speaks standard OAuth 2.1 and OpenID Connect, so your application signs its users
in with the OpenID Connect library its stack already has; [How it works](/getting-started/how_it_works) shows what
happens when it does. This guide takes you through the settings that library needs, whichever it is. A library with a
guide of its own is listed beside this page in the sidebar: follow that guide instead, as it gives the exact
configuration for that library:

- [Micronaut Security](/integrate/libraries/micronaut_security).
- [oidc-client-ts](/integrate/libraries/oidc_client_ts).

## Before you start

You need:

- your application registered by the operator of the SympAuthy server, as
  [Plan your integration](/integrate/plan) describes, and from them: the **issuer**, your **client id**, and, for a
  [confidential client](/concepts/clients/client#confidential-and-public-clients), its **client secret**;
- whether the operator requires [DPoP](#_6-turn-on-dpop-if-you-must-or-if-your-apis-accept-it) on that server;
- one of the [redirect URIs](/integrate/plan#_2-list-your-redirect-uris) the operator listed for your application,
  and, if your application signs its users out, one of the URLs they listed for a sign-out to send users back to;
- an OpenID Connect library that supports the authorization code flow with
  [PKCE](/reference/security#pkce-proof-key-for-code-exchange) using the `S256` method;
- a user who may sign in to your application on that server. When your application's
  [audience](/concepts/clients/audience) does not let anyone sign up, ask the operator for an
  [invitation](/concepts/accounts/invitation#how-invitations-work): its token is sent as the `invitation_token`
  parameter of the authorization request, which most libraries take as an extra authorization parameter.

## 1. Point the library at the issuer

Set the library's issuer, often called *authority* or *issuer URI*, to the issuer the operator gave you, such as
`https://auth.example.com`. The library reads everything else from the discovery document, at
`<issuer>/.well-known/openid-configuration`: the endpoints it calls and the keys tokens are signed with. Write the
issuer exactly as the `issuer` of that document: with a trailing `/` if it ends with one, and without one if it does
not, since the library compares it character for character with the `iss` of every token. The operator sets it with
[`auth.issuer`](/reference/configuration/authorization#auth).

A library that does not read the discovery document is given its endpoints one by one: copy
`authorization_endpoint`, `token_endpoint`, `userinfo_endpoint`, `jwks_uri` and `end_session_endpoint` from that
document rather than building them from the issuer.

## 2. Set the client and how it authenticates

Set the client id the operator gave you. Then, by the kind of client the operator registered:

- **A confidential client** sends its client secret when it exchanges a code or refreshes a token, by
  `client_secret_basic`, in the `Authorization` header, which most libraries do by default, or by
  `client_secret_post`, in the request body. SympAuthy accepts either, with nothing for the operator to set. It reads
  no client assertion, so a library set to `client_secret_jwt` or `private_key_jwt` sends no secret and is refused
  with `invalid_client`.
- **A public client** sends no secret: set the method to `none`, which some libraries call a public client and others
  infer from a secret left empty.

[Client authentication](/reference/security#client-authentication) describes both ways a secret is sent.

## 3. Use the authorization code flow with PKCE

Configure the library for the authorization code flow:

- **Response type** `code`. SympAuthy serves no other: the implicit flow (`token`, `id_token`) and the hybrid flow
  (`code id_token`) are answered with a `400` holding `unsupported_response_type`, not with a sign-in page.
- **Response mode** left to its default, `query`. SympAuthy sends the code and `state` back in the query string of
  your redirect URI whatever `response_mode` the request names. A library set to `form_post` or `fragment` looks for
  them elsewhere, and reports that the response holds no code.
- **PKCE** turned on, with the `S256` method. SympAuthy refuses an authorization request without a code challenge, and
  does not accept the `plain` method.
- **`state` and `nonce`** left on, as most libraries have them: `state` ties the response to the request your
  application sent, and `nonce` ties the ID token to it. SympAuthy returns `state` unchanged on your redirect URI, and
  writes `nonce` into the ID token issued when the code is exchanged, not into one issued at a refresh.
- **Redirect URI** set to one the operator listed, exactly as listed: SympAuthy compares it
  [character for character](/reference/configuration/client#exact-string-matching), except the port of a
  `127.0.0.1` or `[::1]` URI.

## 4. Ask for the scopes you planned

Set the [scopes](/concepts/authorization/scope) the library asks for to those you listed when you
[planned your integration](/integrate/plan#_3-list-the-scopes-and-the-claims-your-application-asks-for), and check
the library's defaults: some add `profile` and `email` without being told.

- `openid`, always, to be issued an [ID token](/concepts/grants/tokens#id-token);
- the [OpenID Connect scopes](/concepts/authorization/scope#openid-connect-scopes) and the scopes of your own API
  that your application needs;
- [`offline_access`](/concepts/authorization/scope#offline-access), if your application keeps its users signed in
  with a refresh token.

A scope that is unknown, a client scope, of another audience or not allowed to your client fails the whole
authorization request rather than being left out, so ask for none beyond those the operator allowed. `offline_access`
can be left out instead: when the server issues no refresh tokens, or your client is not allowed the `refresh_token`
grant type, the token response holds no `refresh_token` and no error, as
[When no refresh token can be issued](/concepts/authorization/scope#when-no-refresh-token-can-be-issued) explains.

## 5. Accept the algorithm ID tokens are signed with

SympAuthy signs ID tokens with one algorithm, the one the operator sets with
[`advanced.jwt.public-alg`](/reference/configuration/advanced#advanced-jwt): `es256` unless they changed it, which the
discovery document writes `ES256`. The document lists that one alone in `id_token_signing_alg_values_supported`:
`RS256` is not listed unless it is the one configured, although OpenID Connect Discovery asks every provider to
list it.

A library that reads that list accepts it with no setting. A library that expects `RS256` unless told otherwise
refuses every ID token: set the algorithm it expects to the one the discovery document lists. A library that cannot
verify that algorithm at all needs the operator to set `advanced.jwt.public-alg` to one it can, such as `rs256`,
which changes it for every application of the server. The library verifies the signature with the keys at
`jwks_uri`; [Token signing](/reference/security#token-signing) says which key signs which token.

## 6. Turn on DPoP, if you must or if your APIs accept it

[DPoP](/reference/security#dpop-demonstrating-proof-of-possession) binds the tokens your application is issued to a
key the library holds, so that whoever steals them cannot use them. SympAuthy binds the access token and the refresh
token, and the token response answers `token_type: "DPoP"`.

- **When the operator requires it**, with
  [`auth.token.dpop-required`](/reference/configuration/authorization#auth-token), turn it on: every token request
  without a proof is refused with `invalid_dpop_proof`.
- **Otherwise it is optional.** Turn it on when every API your application calls with the access token accepts a
  DPoP-bound token; SympAuthy's own userinfo endpoint and APIs do. A public client that keeps a refresh token should
  turn it on: SympAuthy does not rotate refresh tokens, so binding is what OAuth 2.1 leaves to protect it. Left off, a
  bearer token is issued.

The library must keep its key for as long as it keeps the refresh token: a refresh signed with another key is refused
with `invalid_dpop_proof`.

## 7. Leave off what SympAuthy does not serve

A library may offer features that rely on parts of OpenID Connect SympAuthy does not serve. Leave each one off:

| Library feature                                                  | What SympAuthy does                                                                                                         | What to do instead                                                                                            |
|------------------------------------------------------------------|-----------------------------------------------------------------------------------------------------------------------------|---------------------------------------------------------------------------------------------------------------|
| Silent renew, or any sign-in with `prompt=none`                  | sends the browser back with `login_required`: it keeps no session between authorizations, as [Authentication](/concepts/authentication/#choosing-the-first-page-prompt) explains | renew with a refresh token, asked for with `offline_access`, or send the user through a sign-in again |
| Session monitoring through a `check_session_iframe`              | advertises none                                                                                                             | turn it off                                                                                                   |
| Request objects: `request` or `request_uri`                      | refuses the authorization request with `request_not_supported` or `request_uri_not_supported`, on its error page            | send the parameters in the query string                                                                       |
| Sign-out without `id_token_hint` or `post_logout_redirect_uri`   | refuses the [sign-out](/integrate/beyond_sign_in/sign_out#_3-handle-the-return) with a `400` holding `invalid_request`, shown in the browser: it requires both | send both, with a URL the operator listed in [`allowed-post-logout-redirect-uris`](/reference/configuration/client#clients-id) |

The [compatibility matrix](/reference/oauth2_compatibility) lists every part of the standards SympAuthy implements,
and how far.

## 8. Check it works

Start your application and sign in from it.

1. Your browser is sent to SympAuthy's sign-in page. When it shows SympAuthy's error page instead, the page says what
   it refused. A setting of your library is the cause when it says:

   | The error page says                                                         | What to do                                      |
   |-----------------------------------------------------------------------------|-------------------------------------------------|
   | *…did not provide the required security parameter (PKCE code challenge)…* | turn PKCE on, as in [step 3](#_3-use-the-authorization-code-flow-with-pkce) |
   | *…used an unsupported security method…*                                     | set the PKCE method to `S256`, as in [step 3](#_3-use-the-authorization-code-flow-with-pkce) |
   | *…sent its request in a form this server does not support…*                 | turn request objects off, as in [step 7](#_7-leave-off-what-sympauthy-does-not-serve) |

   Any other message is the registration's: [Check the registration](/integrate/plan#_6-check-the-registration) lists
   what the page says and what to ask the operator for.
2. Sign in, and accept the [consent page](/concepts/authorization/consent#the-consent-page) if SympAuthy shows one.
   Your browser is sent back to your redirect URI, and the library exchanges the code for tokens.
3. Read the claims of the ID token the library holds, through the library or by decoding the JWT. Its `iss` is the
   issuer, its `aud` is your client id, and its `sub` is the id of the user who signed in, the same for every
   application of the server. When you asked for `offline_access`, check the token response holds a
   `refresh_token`.

When the library reports an error after the sign-in instead:

| The library reports                                       | What to do                                                                                    |
|-----------------------------------------------------------|-----------------------------------------------------------------------------------------------|
| an ID token signed with an unexpected algorithm           | set the algorithm it expects, as in [step 5](#_5-accept-the-algorithm-id-tokens-are-signed-with) |
| an issuer that does not match                             | write the issuer exactly as the discovery document's `issuer`, as in [step 1](#_1-point-the-library-at-the-issuer) |
| `invalid_client` from the token endpoint                  | check the client secret and the authentication method, as in [step 2](#_2-set-the-client-and-how-it-authenticates) |
| `invalid_grant` from the token endpoint                   | the code expired, was already exchanged, or its PKCE verifier does not match: start a new sign-in, and never retry an exchange, since a second one [signs the user out](/reference/security#authorization-code-security) |
| `invalid_dpop_proof` from the token endpoint              | turn DPoP on, or keep its key, as in [step 6](#_6-turn-on-dpop-if-you-must-or-if-your-apis-accept-it) |
| no code or no `state` in the response                     | set the response mode back to `query`, as in [step 3](#_3-use-the-authorization-code-flow-with-pkce) |
| `access_denied` on the redirect URI                       | the user left the sign-in, or took too long over it: offer them to start again                |

A [claim](/concepts/claims/) your application expects and the ID token lacks is one the operator has not enabled, one
no scope you ask for lets your application read, one the user has no value for, or one the operator publishes
elsewhere than the ID token, at the userinfo endpoint or only when a request asks for it, as its
[`published-in`](/reference/configuration/claim#claims-id-published-in) says. Ask the operator where each claim
you listed when you [planned your integration](/integrate/plan#_3-list-the-scopes-and-the-claims-your-application-asks-for)
is published, and have the library load the userinfo endpoint for those published there.
