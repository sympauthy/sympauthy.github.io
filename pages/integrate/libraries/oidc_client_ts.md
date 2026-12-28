# oidc-client-ts

[oidc-client-ts](https://github.com/authts/oidc-client-ts) is a TypeScript library that signs users in through
OpenID Connect from code running in the browser. SympAuthy's own administration UI signs in with it. This page
configures oidc-client-ts for a SympAuthy server, in plain TypeScript, for a
[public client](/concepts/clients/client#confidential-and-public-clients): one module creates the `UserManager`, and
your application calls it from wherever your framework puts that kind of code, such as a route for the redirect URI or
a guard that sends a signed-out user to sign in. [Any OpenID Connect library](/integrate/libraries/) explains why each
setting holds for any library.

The samples below are written for oidc-client-ts 3.5.

## Before you start

You need:

- a browser application served over `https`, or from `http://localhost` while you develop it: oidc-client-ts computes
  the [PKCE](/reference/security#pkce-proof-key-for-code-exchange) challenge, and DPoP proofs, with the browser's Web
  Crypto API, which a page served over plain `http` from another host does not have;
- oidc-client-ts in its dependencies: `npm install oidc-client-ts`;
- the **issuer** of the SympAuthy server, from its operator, such as `https://auth.example.com`;
- what the operator registered for your application, as [Plan your integration](/integrate/plan) describes:
  - the **client id** of a public client allowed the `authorization_code` grant type, and the `refresh_token` grant
    type to keep your users signed in;
  - among its [redirect URIs](/reference/configuration/client#clients-id-allowed-redirect-uris), the page of your
    application SympAuthy sends the user back to, such as `https://app.example.com/callback`;
  - among its [`allowed-post-logout-redirect-uris`](/reference/configuration/client#clients-id), the page a sign-out
    sends the user back to, such as `https://app.example.com/`;
- a user who may sign in: when your application's [audience](/concepts/clients/audience) does not let anyone sign up,
  an [invitation](/concepts/accounts/invitation#how-invitations-work) from the operator.

Nothing is to be asked for cross-origin requests: SympAuthy answers its discovery document, its token endpoint and its
userinfo endpoint to any origin, as [CORS](/reference/configuration/cors#cross-origin-tiers) lists.

## 1. Create the `UserManager`

A `UserManager` holds the settings of your client and the user signed in. Create one for the whole application:

```ts [auth.ts]
import { IndexedDbDPoPStore, UserManager } from 'oidc-client-ts'

export const userManager = new UserManager({
  authority: 'https://auth.example.com',
  client_id: 'my-application',
  redirect_uri: 'https://app.example.com/callback',
  post_logout_redirect_uri: 'https://app.example.com/',
  scope: 'openid profile email offline_access',
  dpop: { store: new IndexedDbDPoPStore() },
})
```

- **`authority`** is the issuer. oidc-client-ts reads the endpoints from the discovery document, at
  `<authority>/.well-known/openid-configuration`. It does not check the ID token's signature: it receives the token
  straight from SympAuthy's token endpoint over `https`, which OpenID Connect allows, so the algorithm the operator
  [signs tokens with](/integrate/libraries/#_5-accept-the-algorithm-id-tokens-are-signed-with) needs no setting here.
- **`client_id`** is the client id the operator registered. Set no `client_secret`: oidc-client-ts then sends the
  client id alone when it exchanges a code, as a public client does.
- **`redirect_uri`** and **`post_logout_redirect_uri`** are written exactly as the operator listed them, since
  SympAuthy compares them [character for character](/reference/configuration/client#exact-string-matching).
- **`scope`** holds the [scopes](/concepts/authorization/scope) you
  [planned](/integrate/plan#_3-list-the-scopes-and-the-claims-your-application-asks-for): `openid`, which oidc-client-ts
  asks for alone when `scope` is left out, and
  [`offline_access`](/concepts/authorization/scope#offline-access) for a refresh token, which
  [step 3](#_3-keep-your-users-signed-in) uses.
- **`dpop`** binds the access token and the refresh token to a key oidc-client-ts creates and keeps in the browser's
  IndexedDB, so that a stolen token cannot be used: [DPoP](/reference/security#dpop-demonstrating-proof-of-possession).
  Keep it when the operator requires DPoP with
  [`auth.token.dpop-required`](/reference/configuration/authorization#auth-token), and when your application keeps a
  refresh token, since SympAuthy does not rotate refresh tokens. Leave it out only when an API your application calls
  does not accept a DPoP-bound token. Leave its `bind_authorization_code` off: SympAuthy does not read the `dpop_jkt`
  it adds to the authorization request.

The rest of what [any library needs](/integrate/libraries/#_3-use-the-authorization-code-flow-with-pkce) is what
oidc-client-ts does unless told otherwise: the response type `code`, PKCE with `S256`, the response mode `query`,
`state` and `nonce`. Leave `response_mode`, `disablePKCE` and `monitorSession` unset.

## 2. Sign your users in

Send the user to SympAuthy's sign-in page, with what your application must find again once they are back, such as the
page they were on:

```ts
await userManager.signinRedirect({ state: { targetUrl: window.location.pathname } })
```

A user with an [invitation](/concepts/accounts/invitation#how-invitations-work) has its token sent with the request:

```ts
await userManager.signinRedirect({ extraQueryParams: { invitation_token: token } })
```

SympAuthy sends the browser back to `redirect_uri` with a code. The page there has oidc-client-ts exchange the code
for tokens, then sends the user on:

```ts [callback.ts]
import { ErrorResponse } from 'oidc-client-ts'
import { userManager } from './auth'

try {
  const user = await userManager.signinRedirectCallback()
  const { targetUrl } = (user.state ?? {}) as { targetUrl?: string }
  window.location.replace(targetUrl ?? '/')
} catch (error) {
  if (error instanceof ErrorResponse && error.error === 'access_denied') {
    // The user left the sign-in, or took too long over it: offer them to start again.
  } else {
    throw error
  }
}
```

oidc-client-ts keeps the user it signed in in the tab's `sessionStorage`, so that a new tab starts signed out. Your
application reads it with `getUser()`:

```ts
const user = await userManager.getUser()
user?.profile.sub // the id of the user who signed in, the same for every application of the server
```

`profile` holds the claims of the ID token. A claim the operator publishes at the userinfo endpoint rather than in the
ID token is read there, as [step 4](#_4-call-apis-with-the-access-token) does: oidc-client-ts's own `loadUserInfo`
sends a DPoP-bound access token as a bearer token, which SympAuthy refuses with `401`, so leave it off while DPoP is
on.

## 3. Keep your users signed in

When the token response holds a refresh token, oidc-client-ts renews the access token with it a minute before it
expires, signing the request with the same DPoP key, for as long as the page stays open. It keeps the refresh token it
holds, as SympAuthy does not issue a new one. A user whose access token expired while the page was closed is renewed
when your application starts:

```ts
let user = await userManager.getUser()
if (user?.expired && user.refresh_token) {
  user = await userManager.signinSilent().catch(() => null)
}
```

A refresh SympAuthy refuses, once the [grant](/concepts/grants/grant) the user signed in under is revoked or has
expired, is answered `invalid_grant`, and oidc-client-ts raises a silent renew error. Send the user to sign in again:

```ts
userManager.events.addSilentRenewError(() => userManager.signinRedirect())
```

**Without a refresh token** — the server issues none, or your client is not allowed the `refresh_token` grant type —
set `automaticSilentRenew: false` in the settings of step 1. oidc-client-ts would otherwise renew the access token
with a sign-in in a hidden frame, with `prompt=none`, which SympAuthy answers `login_required`, since it keeps no
session between two sign-ins. Send the user to sign in again once the access token expires instead:

```ts
userManager.events.addAccessTokenExpired(() => userManager.signinRedirect())
```

## 4. Call APIs with the access token

`user.access_token` authorizes requests to the APIs of your application's [audience](/concepts/clients/audience), and to
SympAuthy's userinfo endpoint. Its `token_type` says how to send it: a DPoP-bound token goes under the `DPoP` scheme,
with a proof that oidc-client-ts signs for each request, and a bearer token under `Bearer`:

```ts [api.ts]
import { userManager } from './auth'

export async function fetchWithToken(url: string, init: RequestInit = {}): Promise<Response> {
  const user = await userManager.getUser()
  if (!user) {
    throw new Error('No user signed in')
  }
  const headers = new Headers(init.headers)
  if (user.token_type.toLowerCase() === 'dpop') {
    headers.set('Authorization', `DPoP ${user.access_token}`)
    const proofUrl = url.split(/[?#]/)[0] // a proof names the URL without its query
    headers.set('DPoP', (await userManager.dpopProof(proofUrl, user, init.method ?? 'GET'))!)
  } else {
    headers.set('Authorization', `Bearer ${user.access_token}`)
  }
  return fetch(url, { ...init, headers })
}
```

Make a new proof for each request, a retry included: a proof names the method and the URL of one request. It names the
URL as the server knows it, so call SympAuthy at the issuer's address rather than through a proxy of your development
server. Read the claims the userinfo endpoint holds with:

```ts
const userinfo = await (await fetchWithToken(await userManager.metadataService.getUserInfoEndpoint())).json()
```

An API of yours that receives a DPoP-bound token checks its proof, as [Protect an API](/integrate/applications/api#_3-accept-dpop-bound-tokens)
describes.

## 5. Sign your users out

Send a signed-in user to SympAuthy to sign out:

```ts
if (await userManager.getUser()) {
  await userManager.signoutRedirect()
}
```

oidc-client-ts removes the user from its storage, then sends the browser to SympAuthy's
[sign-out endpoint](/integrate/beyond_sign_in/sign_out#_2-send-the-user-to-sympauthy-to-sign-out) with the ID token as
`id_token_hint` and your `post_logout_redirect_uri`, which SympAuthy requires both of. SympAuthy revokes the grant and
sends the browser back to `post_logout_redirect_uri`: your application finds no user there, and has nothing to
process. Call it only for a user `getUser()` returns: with none, oidc-client-ts has no ID token to send, and SympAuthy
refuses the sign-out on a `400` page.

A grant revoked without your application — an administrator signs the user out, the user revokes their consent — ends
the user's session at the next refresh, which [step 3](#_3-keep-your-users-signed-in) answers with a new sign-in; the
access token is accepted until it expires. A browser application receives no logout token: those
[Sign your users out](/integrate/beyond_sign_in/sign_out#_4-end-the-session-when-sympauthy-tells-you) sends go to a
backend.

## 6. Check it works

1. Call `signinRedirect()`. Your browser is sent to SympAuthy's sign-in page. When it shows SympAuthy's error page
   instead, [Any OpenID Connect library](/integrate/libraries/#_8-check-it-works) says what it refused.
2. Sign in, and accept the [consent page](/concepts/authorization/consent#the-consent-page) if SympAuthy shows one.
   Your browser comes back to `redirect_uri`, then to the page you signed in from.
3. Read `await userManager.getUser()`. Its `profile.sub` is the id of the user who signed in, its `token_type` is
   `DPoP` when DPoP is on, and its `refresh_token` is set when the operator let your client have one.
4. Read the userinfo endpoint with `fetchWithToken`, as in [step 4](#_4-call-apis-with-the-access-token): it answers
   `200` with the user's `sub`.
5. Call `signoutRedirect()`. Your browser goes through SympAuthy and back to `post_logout_redirect_uri`, and
   `getUser()` now returns `null`.

When it does not:

| What you see                                                                                        | What to do                                                                                                                                                       |
|-----------------------------------------------------------------------------------------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `signinRedirect()` throws because `crypto.subtle` is undefined                                     | serve your application over `https`, or from `http://localhost`                                                                                                  |
| `signinRedirectCallback()` throws an `ErrorResponse` holding `invalid_client`                       | the client is registered as confidential: ask the operator for a public client                                                                                   |
| `signinRedirectCallback()` throws an `ErrorResponse` holding `invalid_dpop_proof`                   | the server requires DPoP: keep `dpop` in the settings, as in [step 1](#_1-create-the-usermanager)                                                                |
| `signinRedirectCallback()` throws an `ErrorResponse` holding `invalid_grant`                        | the code expired or was already exchanged: start a new sign-in                                                                                                   |
| `signinRedirectCallback()` throws *No matching state found in storage*                              | the redirect URI was opened in another tab, or reloaded once processed: start a new sign-in from the tab that shows the page                                      |
| the userinfo endpoint or your API answers `401` with DPoP on                                        | send the token under the `DPoP` scheme with a proof naming the URL without its query, as in [step 4](#_4-call-apis-with-the-access-token), and leave `loadUserInfo` off |
| a silent renew error holding `login_required`                                                       | the user holds no refresh token: ask for `offline_access`, or set `automaticSilentRenew: false`, as in [step 3](#_3-keep-your-users-signed-in)                    |
| SympAuthy answers the sign-out with a `400` page                                                    | sign out only a user `getUser()` returns, and check `post_logout_redirect_uri` is listed, as in [step 5](#_5-sign-your-users-out)                                 |
