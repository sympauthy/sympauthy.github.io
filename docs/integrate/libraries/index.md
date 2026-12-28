# Any OpenID Connect library

SympAuthy has no SDK of its own. It speaks standard OAuth 2.1 and OpenID Connect, so your application signs its users
in with the OpenID Connect library its stack already has. This guide takes you through the settings that library
needs, whichever it is. When your library has a guide of its own in this group, follow that one instead: it gives the
exact configuration for that library.

## Before you start

You need:

- your application registered by the operator of the SympAuthy server, as
  [Plan your integration](/integrate/plan) describes, and from them: the **issuer**, your **client id**, and, for a
  confidential client, its **client secret**;
- one of the redirect URIs the operator listed for your application on that server;
- an OpenID Connect library that supports the authorization code flow with
  [PKCE](/reference/security#pkce-proof-key-for-code-exchange) using the `S256` method;
- a user who may sign in to your application on that server: when its audience does not let anyone sign up, ask the
  operator for an [invitation](/concepts/accounts/invitation).

## 1. Point the library at the issuer

Set the library's issuer, often called *authority* or *issuer URI*, to the issuer the operator gave you, such as
`https://auth.example.com`. The library reads everything else from
`<issuer>/.well-known/openid-configuration`: the endpoints it calls and the keys tokens are signed with. Write the
issuer exactly as the `issuer` of that document, trailing `/` included or left out alike, since the library compares
it character for character with the `iss` of every token. The operator sets it with
[`auth.issuer`](/reference/configuration/authorization#auth).

A library that does not read the discovery document is given its endpoints one by one: copy
`authorization_endpoint`, `token_endpoint`, `userinfo_endpoint`, `jwks_uri` and `end_session_endpoint` from that
document rather than building them from the issuer.

## 2. Set the client and how it authenticates

Set the client id the operator gave you. Then, by the kind of client the operator registered:

- **A confidential client** sends its client secret when it exchanges a code or refreshes a token, by
  `client_secret_basic`, in the `Authorization` header, which most libraries do by default, or by
  `client_secret_post`, in the request body. SympAuthy accepts neither `client_secret_jwt` nor `private_key_jwt`.
- **A public client** sends no secret: set the method to `none`, which some libraries call a public client and others
  infer from a secret left empty.

The [client authentication](/reference/security#client-authentication) section says what each method sends.

## 3. Use the authorization code flow with PKCE

Configure the library for the authorization code flow:

- **Response type** `code`. SympAuthy serves no other, so the implicit flow (`token`, `id_token`) and the hybrid flow
  (`code id_token`) fail.
- **Response mode** left to its default, `query`. SympAuthy sends the code back in the query string of your redirect
  URI whatever `response_mode` the request names, so a library set to `form_post` or `fragment` waits for an answer
  that never comes.
- **PKCE** turned on, with the `S256` method. SympAuthy refuses an authorization request without a code challenge, and
  does not accept the `plain` method.
- **`state` and `nonce`** left on, as most libraries have them. SympAuthy returns `state` unchanged on your redirect
  URI and writes `nonce` into the ID token, so the library can check both.
- **Redirect URI** set to one the operator listed, exactly as listed: SympAuthy compares it
  [character for character](/reference/configuration/client#exact-string-matching).

## 4. Ask for the scopes you planned

Set the scopes the library asks for to those you listed when you
[planned your integration](/integrate/plan#_3-list-the-scopes-and-the-claims-your-application-asks-for):

- `openid`, always, to be issued an ID token;
- the [OpenID Connect scopes](/concepts/authorization/scope#openid-connect-scopes) and the scopes of your own API
  that your application needs;
- [`offline_access`](/concepts/authorization/scope#offline-access), if your application keeps its users signed in
  with a refresh token.

A scope your client is not allowed fails the whole authorization request rather than being left out, so ask for none
beyond those the operator allowed.

## 5. Accept the algorithm ID tokens are signed with

SympAuthy signs ID tokens with one algorithm, the one the operator sets with
[`advanced.jwt.public-alg`](/reference/configuration/advanced#advanced-jwt): `ES256` unless they changed it. The
discovery document lists it alone in `id_token_signing_alg_values_supported`, and `RS256` is not among them unless it
is the one configured.

A library that reads that list accepts it with no setting. A library that expects `RS256` unless told otherwise
refuses every ID token: set the algorithm it expects to the one the discovery document lists. The library verifies the
signature with the keys at `jwks_uri`; [Token signing](/reference/security#token-signing) says which key signs which
token.

## 6. Turn on DPoP, if your APIs accept it

DPoP is optional. When your library supports [DPoP](/reference/security#dpop-demonstrating-proof-of-possession) and it
is turned on, SympAuthy binds the access token, and the refresh token, to the library's key, and the token response
answers `token_type: "DPoP"`. Every API your application calls with that token must then accept a DPoP-bound token.
Leave it off otherwise: a bearer token is issued as before.

## 7. Leave off what SympAuthy does not serve

A library may offer features that rely on parts of OpenID Connect SympAuthy does not serve. Leave each one off:

| Library feature                                                  | What SympAuthy does                                                                                                         | What to do instead                                                                                            |
|------------------------------------------------------------------|-----------------------------------------------------------------------------------------------------------------------------|---------------------------------------------------------------------------------------------------------------|
| Silent renew, or any sign-in with `prompt=none`                  | answers `login_required`: it keeps no session between authorizations, as [Authentication](/concepts/authentication/#asking-for-a-recent-authentication) explains | renew with a refresh token, asked for with `offline_access`                                                   |
| Session monitoring through a `check_session_iframe`              | advertises none                                                                                                             | turn it off                                                                                                   |
| Request objects: `request` or `request_uri`                      | refuses the authorization request, and shows its error page                                                                 | send the parameters in the query string                                                                       |
| Sign-out without `id_token_hint` or `post_logout_redirect_uri`   | refuses the [sign-out](/reference/security#logout): it requires both                                                         | send both, with a URL the operator listed in [`allowed-post-logout-redirect-uris`](/reference/configuration/client#clients-id) |

The [compatibility matrix](/reference/oauth2_compatibility) lists every part of the standards SympAuthy implements,
and how far.

## 8. Check it works

Start your application and sign in from it.

1. Your browser is sent to SympAuthy's sign-in page. When it shows SympAuthy's error page instead, the authorization
   request does not fit the registration: [Check the registration](/integrate/plan#_6-check-the-registration) lists
   what the page says and what to do.
2. Sign in. Your browser is sent back to your redirect URI, and the library exchanges the code for tokens.
3. Read the ID token the library holds. Its `iss` is the issuer, its `aud` is your client id, and its `sub` identifies
   the user who signed in.

When the library reports an error after the sign-in instead:

| The library reports                                       | What to do                                                                                    |
|-----------------------------------------------------------|-----------------------------------------------------------------------------------------------|
| an ID token signed with an unexpected algorithm           | set the algorithm it expects, as in [step 5](#_5-accept-the-algorithm-id-tokens-are-signed-with) |
| an issuer that does not match                             | write the issuer exactly as the discovery document's `issuer`, as in [step 1](#_1-point-the-library-at-the-issuer) |
| `invalid_client` from the token endpoint                  | check the client secret and the authentication method, as in [step 2](#_2-set-the-client-and-how-it-authenticates) |
| no answer on the redirect URI                             | set the response mode back to `query`, as in [step 3](#_3-use-the-authorization-code-flow-with-pkce) |

A claim your application expects and the ID token lacks is one the operator has not enabled, or one no scope you ask
for lets your application read: ask the operator, with the list you made when you
[planned your integration](/integrate/plan#_3-list-the-scopes-and-the-claims-your-application-asks-for).
