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
- the scopes of your API, which the operator declares, if your API decides by scope;
- a JWT library that verifies the algorithm access tokens are signed with: `ES256` unless the operator set another with
  [`advanced.jwt.access-alg`](/reference/configuration/advanced#advanced-jwt), which allows `RS256`, `PS256` and
  `ES256`.

## 1. Fetch the keys

Read `jwks_uri` from the discovery document, and give it to your library, which fetches the key set and keeps it. The
set holds two keys: the one with `kid` `access` signs access tokens, and the other signs ID tokens. Your library picks
the key by the `kid` of each token, so it needs no other setting.

## 2. Check each access token

A request carries its token in the `Authorization` header, as `Bearer <token>`, or as `DPoP <token>` when it is bound
to a key, which [step 3](#_3-accept-dpop-bound-tokens) checks too. Accept the token only when all of these hold:

- **its signature verifies** with the key of its `kid`, in the algorithm of that key. Refuse an unsigned token, and
  one naming another algorithm;
- **its `typ` header is `at+jwt`**, as [RFC 9068](https://datatracker.ietf.org/doc/html/rfc9068#section-4) has it: an
  ID token is signed by SympAuthy too, and carries no such `typ`;
- **its `iss` is the issuer**, character for character, with a trailing `/` only if the discovery document's `issuer`
  has one;
- **its `aud` is your `token-audience`**. A token issued to a client of another audience is signed by the same
  SympAuthy, and only its `aud` tells it apart;
- **its `exp` has not passed.**

Answer a request whose token is missing or fails a check with `401` and a `WWW-Authenticate` header naming the scheme,
such as `Bearer error="invalid_token"`, as [RFC 6750](https://datatracker.ietf.org/doc/html/rfc6750#section-3) has
it. The calling application then asks SympAuthy for a new token, or signs its user in again.

### A revoked token is accepted until it expires

Your API checks no revocation. When a [grant](/concepts/grants/grant) is revoked, its access tokens keep passing these
checks until their `exp`: [`auth.token.access-expiration`](/reference/configuration/authorization#auth-token), one
hour unless the operator changed it, bounds how long. No access token outlives its grant's own lifetime.

[Token introspection](/reference/security#token-introspection) does not close that window for your API: SympAuthy
answers it only to the client a token was issued to, and answers every other caller that the token is inactive, so
an API introspecting the tokens other applications send it is told none is active.

## 3. Accept DPoP-bound tokens

An application may bind its tokens to a key it holds with
[DPoP](/reference/security#dpop-demonstrating-proof-of-possession), so that whoever steals one cannot use it. A bound
token carries a `cnf` claim holding `jkt`, the thumbprint of that key, and arrives as `Authorization: DPoP <token>`,
with a proof in the `DPoP` header. Beside the checks of [step 2](#_2-check-each-access-token), your API checks, as
[RFC 9449](https://datatracker.ietf.org/doc/html/rfc9449#section-7.1) has it:

- the proof is a JWT whose `typ` is `dpop+jwt`, signed with the key in its `jwk` header;
- its `htm` is the method of the request, and its `htu` the URL of the request, without query or fragment, as the
  application reached your API;
- its `iat` is recent: SympAuthy allows 60 seconds at its own endpoints;
- its `ath` is the base64url-encoded SHA-256 hash of the access token;
- the thumbprint of its `jwk` is the token's `cnf.jkt`.

Refuse a token holding `cnf` sent as `Bearer`, even beside a valid proof, and a token without `cnf` sent as `DPoP`.
Answer a failed proof with `401` and `WWW-Authenticate: DPoP error="invalid_dpop_proof"`.

A library that does not check DPoP proofs refuses every bound token. The applications calling your API then leave
DPoP off: the [settings any library needs](/integrate/libraries/#_6-turn-on-dpop-if-you-must-or-if-your-apis-accept-it)
turn it on only when every API they call accepts it, and a server that
[requires it](/reference/configuration/authorization#auth-token) issues them no other kind of token.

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

[Micronaut Security](/integrate/libraries/micronaut_security#_2-protect-your-api) does steps 1 and 2 with
configuration alone: `jwks` for the keys, and `claims-validators` for the issuer and the audience. It reads `scope`
as the token's roles, so `@Secured` names the scope an operation requires. It does not check DPoP proofs, so a
Micronaut API refuses bound tokens and the applications calling it leave DPoP off.

## 5. Check it works

1. Call an operation of your API with no `Authorization` header: it answers `401`.
2. Ask SympAuthy for a token as a client of your audience, with the client credentials grant, as
   [Check the registration](/integrate/plan#_6-check-the-registration) shows, and decode it: its `aud` is your
   `token-audience`. Call your API with `Authorization: Bearer <token>`: an operation that accepts any valid token
   answers it.
3. Change the last character of the token, and call again: your API answers `401`, since the signature no longer
   verifies.
4. When a user of an application of your audience has signed in, call your API with their access token: it answers
   the operations their scopes allow, and `403` the others.

When it does not:

| What you see                                              | What to do                                                                                                            |
|-----------------------------------------------------------|-----------------------------------------------------------------------------------------------------------------------|
| `401` to a token SympAuthy just issued                    | compare the token's `iss` and `aud` with what your API checks, as in [step 2](#_2-check-each-access-token): the client that asked may belong to another audience |
| `401` to every token, with an error naming the algorithm  | accept the algorithm of the key with `kid` `access`, as in [Before you start](#before-you-start)                      |
| `401` to a token whose response said `token_type: "DPoP"` | accept DPoP-bound tokens as in [step 3](#_3-accept-dpop-bound-tokens), or have the calling application leave DPoP off |
| `403` to a user's token                                   | the user was not granted the scope: the operator's [rules](/concepts/authorization/user_authorization) grant it       |
