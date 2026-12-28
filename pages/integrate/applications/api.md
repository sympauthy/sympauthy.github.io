# Protect an API

Your API receives the [access tokens](/concepts/grants/tokens#access-token) SympAuthy issues to the applications that
call it, and decides from each one whether to answer. It signs nobody in and needs no registration of its own: each
token is a JWT signed with keys SympAuthy publishes, so your API checks it itself, with no call to SympAuthy on each
request. This guide says what to check, whatever the library; [Micronaut Security](#with-micronaut-security) is the
example.

## Before you start

You need:

- the **issuer** of the SympAuthy server, from its operator: the URL its tokens name in their `iss`, such as
  `https://auth.example.com`. Its discovery document, at `<issuer>/.well-known/openid-configuration`, gives the
  `jwks_uri` holding the keys tokens are signed with;
- the [`token-audience`](/reference/configuration/audience#audiences-id-token-audience) of the
  [audience](/concepts/clients/audience) whose clients call your API, from the operator: every access token issued to
  one of those clients names it as its `aud`. It is the audience's id unless the operator set another value, such as
  your API's URL. [Plan your integration](/integrate/plan#_4-settle-the-audience-your-application-belongs-to) says
  what to ask for;
- the algorithm access tokens are signed with, from the operator:
  [`advanced.jwt.access-alg`](/reference/configuration/advanced#advanced-jwt), `ES256` unless they set `RS256` or
  `PS256`. Neither the key set nor the discovery document names it, and `RS256` and `PS256` use the same kind of key;
- a JWT library that verifies that algorithm;
- the scopes of your API, which the operator declares, if your API decides by scope;
- to [check it works](#_5-check-it-works), the client id and secret of a confidential client of the same audience
  allowed the `client_credentials` grant type, such as a service that calls your API.

## 1. Fetch the keys

Read `jwks_uri` from the discovery document, and give it to your library, which fetches the key set and keeps it. The
set holds two keys: the one with `kid` `access` signs access tokens, and the other signs ID tokens, logout tokens and
security event tokens. Your library picks the key by the `kid` of each token, so it needs no other setting.

Have the library fetch the set again after a while rather than keep it for good. When the operator changes
`advanced.jwt.access-alg`, SympAuthy replaces the access key under the same `kid`, so a library that fetches the set
again only for a `kid` it does not know refuses every new token until your API restarts.

## 2. Check each access token

A request carries its token in the `Authorization` header, as `Bearer <token>`, or as `DPoP <token>` when it is bound
to a key, which [step 3](#_3-accept-dpop-bound-tokens) checks too. Accept the token only when all of these hold:

- **its signature verifies** with the key of its `kid`, in the algorithm the operator gave you. Refuse an unsigned
  token, and one naming another algorithm;
- **its `typ` header is `at+jwt`**, as [RFC 9068](https://datatracker.ietf.org/doc/html/rfc9068#section-4) has it: an
  ID token is signed by SympAuthy too, and carries no such `typ`;
- **its `iss` is the issuer**, character for character, with a trailing `/` only if the discovery document's `issuer`
  has one;
- **its `aud` is your `token-audience`**. A token issued to a client of another audience is signed by the same
  SympAuthy, and only its `aud` tells it apart;
- **its `exp` has not passed.**

Answer a request with no token with `401` and a `WWW-Authenticate` header naming each scheme your API accepts, with no
error code: `Bearer`, and `DPoP` too once it accepts [bound tokens](#_3-accept-dpop-bound-tokens). Answer a token that
fails a check with `401` and `error="invalid_token"`, such as `Bearer error="invalid_token"`, as
[RFC 6750](https://datatracker.ietf.org/doc/html/rfc6750#section-3) has it. The calling application then asks
SympAuthy for a new token, or signs its user in again.

### A revoked token is accepted until it expires

Your API checks no revocation. When a [grant](/concepts/grants/grant) is revoked, its access tokens keep passing these
checks until their `exp`: [`auth.token.access-expiration`](/reference/configuration/authorization#auth-token), one
hour unless the operator changed it, bounds how long. No access token outlives its grant's own lifetime.

[Token introspection](/reference/security#token-introspection) does not close that window for your API. Only a
confidential client may call it, authenticated with its secret, and SympAuthy reports a token active only to the
client it was issued to: an API with no registration of its own is refused with `401` `invalid_client`, and one
registered as a client is told that every token another application sends it is inactive.

## 3. Accept DPoP-bound tokens

An application may bind its tokens to a key it holds with
[DPoP](/reference/security#dpop-demonstrating-proof-of-possession), so that whoever steals one cannot use it. A bound
token carries a `cnf` claim holding `jkt`, the thumbprint of that key, and arrives as `Authorization: DPoP <token>`,
with a proof in the `DPoP` header. Beside the checks of [step 2](#_2-check-each-access-token), your API checks, as
[RFC 9449](https://datatracker.ietf.org/doc/html/rfc9449#section-7.1) has it:

- the request carries exactly one `DPoP` header;
- the proof is a JWT whose `typ` is `dpop+jwt`, signed with an asymmetric algorithm, never `none`, by the key in its
  `jwk` header, which holds a public key and no private one;
- its `htm` is the method of the request, and its `htu` the URL of the request, without query or fragment, as the
  application reached your API;
- its `iat` is recent: SympAuthy allows 60 seconds at its own endpoints;
- its `ath` is the base64url-encoded SHA-256 hash of the access token;
- the thumbprint of its `jwk` is the token's `cnf.jkt`;
- its `jti` was not seen in another proof within that window, so a proof captured with its request cannot be sent
  again. RFC 9449 recommends this check without requiring it, and SympAuthy does not make it at its own endpoints.

Refuse a token holding `cnf` sent as `Bearer`, even beside a valid proof, and a token without `cnf` sent as `DPoP`.
Answer a failed proof with `401` and `WWW-Authenticate: DPoP error="invalid_dpop_proof"`.

A library that checks no DPoP proof refuses a bound token sent as `DPoP`, but accepts it sent as `Bearer`, which is
how whoever stole it sends it. With such a library, refuse every token holding `cnf`, whatever its scheme. The
applications calling your API then leave DPoP off: the
[settings any library needs](/integrate/libraries/#_6-turn-on-dpop-if-you-must-or-if-your-apis-accept-it) turn it on
only when every API they call accepts it. A server that
[requires it](/reference/configuration/authorization#auth-token) issues no other kind of token, so such an API refuses
them all.

## 4. Decide what the token allows

What a token lets its holder do in your API is your application's to decide. A token that passed the checks above
says who it was issued for and what was granted, in its
[claims](/concepts/grants/tokens#structure-of-an-access-token):

- **`sub`** is the user the token was issued for, the same for every application of the server, or the client id for
  a token issued with the client credentials grant;
- **`client_id`** is the application the token was issued to;
- **`scope`** holds the granted [scopes](/concepts/authorization/scope), separated by spaces. A user's token holds the
  scopes of your API that the user consented to or was granted; a client credentials token holds
  [client scopes](/concepts/authorization/scope#client-scope) only, never those of your API; a
  [delegated](/concepts/authorization/delegation) token holds none, and names the client acting for the user in its
  `act` claim.

When your API refuses a valid token what it asks for, answer `403`, with `error="insufficient_scope"` in the
`WWW-Authenticate` header when a scope is missing.

## With Micronaut Security

[Micronaut Security](/integrate/libraries/micronaut_security#_2-protect-your-api) does step 1 and checks the
signature, the issuer, the audience and the expiry of step 2 with configuration alone: `jwks` for the keys, and
`claims-validators` for the issuer and the audience. It does not check `typ`, so the operator gives the audience a
`token-audience` no client id takes, such as your API's URL: an ID token's `aud` is its client id. It reads `scope` as
the token's roles, so `@Secured` names the scope an operation requires. It checks no DPoP proof, so the page adds a
validator refusing every token holding `cnf`, and the applications calling a Micronaut API leave DPoP off.

## 5. Check it works

1. Call an operation of your API with no `Authorization` header: it answers `401`.
2. Ask SympAuthy for a token as a client of your audience, with the client credentials grant, as
   [Check the registration](/integrate/plan#_6-check-the-registration) shows, and decode it: its `aud` is your
   `token-audience`. Call your API with `Authorization: Bearer <token>`: an operation that accepts any valid token
   answers it. On a server that requires DPoP, the token request needs a proof, which this `curl` does not send: check
   with a library that sends one, and send the token it is issued as `DPoP`, with a new proof.
3. Change a character in the middle of the token's second part, between its two dots, and call again: your API
   answers `401`, since the signature no longer verifies.
4. When a user of an application of your audience has signed in, call your API with their access token: it answers
   the operations their scopes allow, and `403` the others.

When it does not:

| What you see                                              | What to do                                                                                                            |
|-----------------------------------------------------------|-----------------------------------------------------------------------------------------------------------------------|
| `401` to a token SympAuthy just issued                    | compare the token's `iss` and `aud` with what your API checks, as in [step 2](#_2-check-each-access-token): the client that asked may belong to another audience |
| `401` to every token, with an error naming the algorithm  | accept the algorithm the operator gave you, as in [Before you start](#before-you-start)                               |
| `401` to every token since the operator changed the algorithm | fetch the key set again, as in [step 1](#_1-fetch-the-keys)                                                       |
| `401` to a token whose response said `token_type: "DPoP"` | accept DPoP-bound tokens as in [step 3](#_3-accept-dpop-bound-tokens), or have the calling application leave DPoP off |
| `403` to a user's token                                   | the user was not granted the scope: the operator's [rules](/concepts/authorization/user_authorization) grant it       |
