# oidc-client-ts

[oidc-client-ts](https://github.com/authts/oidc-client-ts) is a TypeScript library that signs users in through
OpenID Connect from code running in the browser. SympAuthy's own administration UI signs in with it. This page
configures oidc-client-ts for a SympAuthy server, in plain TypeScript, for a
[public client](/concepts/clients/client#confidential-and-public-clients): one module, `auth.ts`, creates the
`UserManager` and holds what every page calls, and your application calls it from wherever your framework puts that
kind of code — a route for the callback page, and a guard in front of every other page but the signed-out page. [Any
OpenID Connect library](/integrate/libraries/) explains why each setting holds for any library.

The samples below are written for oidc-client-ts 3.5.

## Before you start

You need:

- a browser application served over `https`, or from `http://localhost` while you develop it: oidc-client-ts computes
  the [PKCE](/reference/security#pkce-proof-key-for-code-exchange) challenge, and DPoP proofs, with the browser's Web
  Crypto API, which a page served over plain `http` from another host does not have;
- oidc-client-ts in its dependencies: `npm install oidc-client-ts`;
- two pages of your application, served by your host as it serves the others: a callback page, such as `/callback`,
  where SympAuthy sends the user back once they signed in, and a signed-out page, such as `/signed-out`, where it sends
  them back once they signed out;
- from the operator of the SympAuthy server:
  - its **issuer**, set by [`auth.issuer`](/reference/configuration/authorization#auth), such as
    `https://auth.example.com`;
  - whether it requires [DPoP](/reference/security#dpop-demonstrating-proof-of-possession);
- what the operator registered for your application, as [Plan your integration](/integrate/plan) describes:
  - the **client id** of a client with no secret, its [`public`](/reference/configuration/client#clients-id) set to
    `true`, in the [audience](/concepts/clients/audience) and of the
    [kind](/integrate/plan#_4-settle-the-audience-your-application-belongs-to) you settled with them, allowed the
    `authorization_code` grant type, and the `refresh_token` grant type to keep your users signed in;
  - the scopes your application asks for allowed to that client, those of the sample in step 1 included, and the
    [claims](/concepts/claims/) it reads enabled: `profile` and `email` bring only the claims the operator enabled;
  - refresh tokens issued by the server, with
    [`auth.token.refresh-enabled`](/reference/configuration/authorization#auth-token), which they are unless the
    operator turned it off;
  - among its [redirect URIs](/reference/configuration/client#clients-id-allowed-redirect-uris), your callback page,
    such as `https://app.example.com/callback`;
  - among its [`allowed-post-logout-redirect-uris`](/reference/configuration/client#clients-id), your signed-out page,
    such as `https://app.example.com/signed-out`;
- a user who may sign in: when your application's audience does not let anyone sign up, an
  [invitation](/concepts/accounts/invitation#how-invitations-work), as step 2 sends.

The operator has nothing to set for cross-origin requests: SympAuthy answers its discovery document, its token
endpoint and its userinfo endpoint to any origin, as [CORS](/reference/configuration/cors#cross-origin-tiers) lists.

## 1. Create the `UserManager`

A `UserManager` holds the settings of your client and the user signed in. Create one for the whole application:

```ts [auth.ts]
import { IndexedDbDPoPStore, UserManager } from 'oidc-client-ts'

export const userManager = new UserManager({
  authority: 'https://auth.example.com',
  client_id: 'my-application',
  redirect_uri: 'https://app.example.com/callback',
  post_logout_redirect_uri: 'https://app.example.com/signed-out',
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
  [step 3](#_3-keep-your-users-signed-in) uses. A scope the operator did not allow your client fails the whole
  sign-in.
- **`dpop`** binds the access token and the refresh token to a key oidc-client-ts creates and keeps in the browser's
  IndexedDB, so that whoever steals them cannot use them. Keep it:
  - when the operator requires DPoP, with
    [`auth.token.dpop-required`](/reference/configuration/authorization#auth-token), which holds for every application
    of the server: every token request without a proof is refused, so every API your application calls must accept
    DPoP-bound tokens;
  - when your application keeps a refresh token: SympAuthy does not rotate refresh tokens, it answers a refresh with
    the same one for as long as that one lasts, so a stolen refresh token keeps working unless it is bound to a key.

  Leave it out only when an API your application calls does not accept DPoP-bound tokens, and then leave
  `offline_access` out of `scope` too, as [Any OpenID Connect
  library](/integrate/libraries/#_6-turn-on-dpop-if-you-must-or-if-your-apis-accept-it) advises a public client.
  Its `bind_authorization_code` is not needed: SympAuthy does not read the `dpop_jkt` it adds to the authorization
  request, as [DPoP](/reference/security#dpop-demonstrating-proof-of-possession) says.

The rest of what [any library needs](/integrate/libraries/#_3-use-the-authorization-code-flow-with-pkce) is what
oidc-client-ts does unless told otherwise: the response type `code`, PKCE with `S256`, the response mode `query`, and
`state`. Leave `response_mode`, `disablePKCE` and `monitorSession` unset. It sends a `nonce` only when it is given one,
as step 2 does.

## 2. Sign your users in

Send the user to SympAuthy's sign-in page with a function of `auth.ts` that every page calls:

```ts [auth.ts]
export function signIn(targetUrl = window.location.pathname, invitationToken?: string | null) {
  return userManager.signinRedirect({
    nonce: crypto.randomUUID(),
    state: { targetUrl },
    extraQueryParams: invitationToken ? { invitation_token: invitationToken } : undefined,
  })
}
```

- **`nonce`** is a new random value for each sign-in: SympAuthy writes it into the ID token, and oidc-client-ts refuses
  an ID token that does not hold the one it sent, so that an ID token issued for another sign-in is not taken for
  this one.
- **`state`** holds what your application finds again once the user is back, here the page they were on.
- **`invitation_token`** is the token of an [invitation](/concepts/accounts/invitation#how-invitations-work). Whoever
  creates the invitation receives its token, and sends the invited user a link to your application that carries it,
  such as `https://app.example.com/?invitation_token=…`. Your application reads it from that link and passes it on:
  `signIn('/', new URLSearchParams(window.location.search).get('invitation_token'))`. SympAuthy refuses the sign-in
  when the invitation is unknown, used, revoked, expired or of another audience, as
  [Invitation Token](/reference/api/flow#invitation-token) lists.

SympAuthy sends the browser back to your callback page with a code. That page, which no guard sends to sign in, has
oidc-client-ts exchange the code for tokens, then sends the user on:

```ts [callback.ts]
import { ErrorResponse } from 'oidc-client-ts'
import { signIn, userManager } from './auth'

try {
  const user = await userManager.signinCallback()
  if (user) { // none in the hidden frame of a renewal, which reports to the page that opened it
    const { targetUrl } = (user.state ?? {}) as { targetUrl?: string }
    window.location.replace(targetUrl ?? '/')
  }
} catch (error) {
  console.error(error)
  const again = document.createElement('button')
  again.textContent = 'Sign in again'
  again.onclick = () => signIn('/')
  document.body.replaceChildren(
    error instanceof ErrorResponse && error.error === 'access_denied'
      ? 'You left the sign-in, or took too long over it. ' // SympAuthy sent back access_denied
      : 'The sign-in failed. ',
    again,
  )
}
```

`signinCallback()` also answers the hidden frame of [step 3](#_3-keep-your-users-signed-in), which loads the same
page. oidc-client-ts keeps the user it signed in in the tab's `sessionStorage`, and your application reads it with
`getUser()`:

```ts
const user = await userManager.getUser()
user?.profile.sub // the id of the user who signed in, the same for every application of the server
```

`profile` holds the claims of the ID token, without those that only serve the protocol, such as `auth_time` and
`nonce`. A claim the operator [publishes](/reference/configuration/claim#claims-id-published-in) at the userinfo
endpoint rather than in the ID token is read there, as [step 4](#_4-call-apis-with-the-access-token) does:
oidc-client-ts's own `loadUserInfo` sends a DPoP-bound access token as a bearer token, which SympAuthy refuses with
`401`, so leave it off while DPoP is on.

**Each tab signs in on its own.** SympAuthy keeps no session between two sign-ins, as
[Authentication](/concepts/authentication/#choosing-the-first-page-prompt) explains, so a new tab asks the user for
their credentials again and opens a [grant](/concepts/grants/grant) of its own. The DPoP key, in IndexedDB, is shared
by every tab, and signing out in one deletes it: the other tabs' next refresh is refused, and they sign in again. To
share the user between tabs, and keep it once the browser closes, add
`userStore: new WebStorageStateStore({ store: window.localStorage })` to the settings of step 1, as the administration
UI does; any script running on your application's origin can then read the tokens, as it can the key.

## 3. Keep your users signed in

When the token response holds a refresh token, oidc-client-ts renews the access token with it a minute before it
expires, signing the request with the same DPoP key, for as long as the page stays open. It keeps the refresh token it
holds, and takes the new one SympAuthy issues when the one it holds would expire before the new access token.

The guard in front of your pages finds the user with a function of `auth.ts`, which renews one whose access token
expired while no page of the tab was open, such as before a reload, and forgets one it cannot renew:

```ts [auth.ts]
export async function currentUser() {
  const user = await userManager.getUser()
  if (!user?.expired) {
    return user
  }
  if (user.refresh_token) {
    try {
      return await userManager.signinSilent()
    } catch {
      // the refresh was refused, as below
    }
  }
  await userManager.removeUser()
  return null
}
```

The guard sends a user it does not find to sign in: `if (!(await currentUser())) await signIn()`.

SympAuthy refuses a refresh once the refresh token has expired, after
[`auth.token.refresh-expiration`](/reference/configuration/authorization#auth-token), once the grant the user signed in
under has ended — revoked, expired, its consent withdrawn, its client moved to another audience — and when the proof is
signed with another key than the one the token is bound to. oidc-client-ts then raises a silent renew error, as it does
when the network fails. Register its handler once, in `auth.ts`, so that it sends the user to sign in again from the
page they are on:

```ts [auth.ts]
userManager.events.addSilentRenewError(() => signIn())
```

**Without a refresh token** — the server issues none, or your client is not allowed the `refresh_token` grant type —
set `automaticSilentRenew: false` in the settings of step 1. oidc-client-ts would otherwise renew the access token
with a sign-in in a hidden frame, with `prompt=none`, which SympAuthy answers `login_required`, since it keeps no
session between two sign-ins. Send the user to sign in again once the access token expires instead, with this handler
in `auth.ts` in place of the one above:

```ts [auth.ts]
userManager.events.addAccessTokenExpired(() => signIn())
```

## 4. Call APIs with the access token

`user.access_token` authorizes requests to the APIs of your application's audience, and to SympAuthy's userinfo
endpoint. Its `token_type` says how to send it: a DPoP-bound token goes under the `DPoP` scheme, with a proof that
oidc-client-ts signs for each request, and a bearer token under `Bearer`:

```ts [api.ts]
import { currentUser, userManager } from './auth'

export async function fetchWithToken(url: string, init: RequestInit = {}): Promise<Response> {
  const user = await currentUser()
  if (!user) {
    throw new Error('No user signed in')
  }
  const headers = new Headers(init.headers)
  if (user.token_type.toLowerCase() === 'dpop') {
    const proofUrl = new URL(url, window.location.href) // a proof names the full URL, without its query
    proofUrl.search = ''
    proofUrl.hash = ''
    const proof = await userManager.dpopProof(proofUrl.href, user, init.method ?? 'GET')
    if (!proof) {
      throw new Error('No DPoP key: the user signed out in another tab')
    }
    headers.set('Authorization', `DPoP ${user.access_token}`)
    headers.set('DPoP', proof)
  } else {
    headers.set('Authorization', `Bearer ${user.access_token}`)
  }
  return fetch(url, { ...init, headers })
}
```

Make a new proof for each request, a retry included: a proof names the method and the URL of one request. It names the
URL as SympAuthy knows it, built from its [`urls.root`](/reference/configuration/#urls), so call SympAuthy at the URLs
its discovery document gives rather than through a proxy of your development server. Read the claims the userinfo
endpoint holds with:

```ts
const userinfo = await (await fetchWithToken(await userManager.metadataService.getUserInfoEndpoint())).json()
```

SympAuthy answers `401` to an access token whose grant has ended: send the user to sign in again. An API of yours that
receives a DPoP-bound token checks its proof, as
[Protect an API](/integrate/applications/api#_3-accept-dpop-bound-tokens) describes, and allows the `Authorization`
and `DPoP` request headers to your application's origin when it is served from another.

## 5. Sign your users out

Send a signed-in user to SympAuthy to sign out:

```ts
if (await userManager.getUser()) {
  await userManager.signoutRedirect()
}
```

oidc-client-ts removes the user from its storage, then sends the browser to SympAuthy's
[sign-out endpoint](/integrate/beyond_sign_in/sign_out#_2-send-the-user-to-sympauthy-to-sign-out) with the ID token as
`id_token_hint` and your `post_logout_redirect_uri`, which SympAuthy requires both of. It sends them as a `GET`, so the
ID token travels in the URL: oidc-client-ts has no form `POST` for it. SympAuthy revokes the grant and sends the
browser back to your signed-out page, which tells the user they are signed out, has nothing to process, and is not
behind the guard: a guarded page would send them straight back to sign in. Call `signoutRedirect()` only for a user
`getUser()` returns: with none, oidc-client-ts has no ID token to send, and SympAuthy refuses the sign-out with a `400`
`invalid_request`, shown in the browser.

A grant revoked without your application — an administrator signs the user out, the user revokes their consent — ends
the user's session at SympAuthy at once: its userinfo endpoint answers the access token `401`, and the next refresh is
refused, which [step 3](#_3-keep-your-users-signed-in) answers with a new sign-in. An API of yours accepts the access
token until it expires, as [Protect an API](/integrate/applications/api#a-revoked-token-is-accepted-until-it-expires)
explains. A browser application receives no logout token: those
[Sign your users out](/integrate/beyond_sign_in/sign_out#_4-end-the-session-when-sympauthy-tells-you) sends go to a
backend.

## 6. Check it works

1. Open a guarded page of your application. Your browser is sent to SympAuthy's sign-in page. When it shows
   SympAuthy's error page instead, [Any OpenID Connect library](/integrate/libraries/#_8-check-it-works) says what it
   refused.
2. Sign in, and accept the [consent page](/concepts/authorization/consent#the-consent-page) if SympAuthy shows one.
   Your browser comes back to your callback page, then to the page you opened.
3. Read `await userManager.getUser()`. Its `profile.sub` is the id of the user who signed in, its `token_type` is
   `DPoP` when DPoP is on, and its `refresh_token` is set when the operator let your client have one.
4. Read the userinfo endpoint with `fetchWithToken`, as in [step 4](#_4-call-apis-with-the-access-token): it answers
   `200` with the user's `sub`.
5. Call `signoutRedirect()`. Your browser goes through SympAuthy and back to your signed-out page, and `getUser()` now
   returns `null`.

When it does not:

| What you see                                                                         | What to do                                                                                                                                                                                                  |
|--------------------------------------------------------------------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| *Crypto.subtle is available only in secure contexts (HTTPS).*                        | serve your application over `https`, or from `http://localhost`                                                                                                                                             |
| `signinCallback()` throws an `ErrorResponse` holding `invalid_client`                | the client is registered as confidential: ask the operator to set its `public` to `true`                                                                                                                    |
| `signinCallback()` throws an `ErrorResponse` holding `invalid_dpop_proof`            | the server requires DPoP: keep `dpop` in the settings, as in [step 1](#_1-create-the-usermanager)                                                                                                           |
| `signinCallback()` throws an `ErrorResponse` holding `invalid_grant`                 | the code expired, a minute after it was issued unless the operator set [`auth.authorization-code`](/reference/configuration/authorization#auth-authorization-code) otherwise, or was already exchanged: start a new sign-in, and never retry an exchange, since a second one [signs the user out](/reference/security#authorization-code-security) |
| `signinCallback()` throws *No matching state found in storage*                       | the callback page was reloaded once processed, the sign-in started on another origin than your callback page, such as `127.0.0.1` against `localhost`, or it waited too long: start a new sign-in             |
| the userinfo endpoint or your API answers `401` with DPoP on                         | send the token under the `DPoP` scheme with a proof naming the full URL without its query, as in [step 4](#_4-call-apis-with-the-access-token), and leave `loadUserInfo` off                              |
| a silent renew error holding `login_required`                                        | the user holds no refresh token: ask for `offline_access`, or set `automaticSilentRenew: false`, as in [step 3](#_3-keep-your-users-signed-in)                                                              |
| SympAuthy answers the sign-out with a `400` `invalid_request`                        | sign out only a user `getUser()` returns, and check your signed-out page is listed, as in [step 5](#_5-sign-your-users-out)                                                                                 |
| signing out sends the user straight back to SympAuthy's sign-in page                 | take your signed-out page out of the guard, as in [step 5](#_5-sign-your-users-out)                                                                                                                        |
