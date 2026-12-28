# The browser integration guides

A browser integration guide takes the developer of an application whose code runs in the user's
browser through signing its users in with SympAuthy. Today it is one page, the library page of
[oidc-client-ts](../../pages/integrate/libraries/oidc_client_ts.md); the guide to a single-page
application, by kind of application, is still to be written. This document says what the library
page carries and why. The settings any OpenID Connect library needs, whatever its stack, are [Any
OpenID Connect library](../../pages/integrate/libraries/index.md)'s, and a backend's pages are [the
backend integration guides](integration-guides.md)'.

## What the oidc-client-ts page carries

**The page shows oidc-client-ts in plain TypeScript, with no framework.** The library depends on
none, and the calls a browser application makes — create the `UserManager`, send the user to sign
in, handle the redirect URI, renew, sign out — are the same whichever framework holds them. A reader
on any framework copies them as they are, and the page says in one sentence where a framework puts
them; a page per framework is added when someone asks for one.

**It configures the client SympAuthy's administration UI is: a public client that keeps a refresh
token bound with DPoP.** The administration UI signs in with oidc-client-ts, so its configuration is
the one known to work against the server. A public client keeping a refresh token is what keeps a
user signed in without a session at SympAuthy, and SympAuthy does not rotate refresh tokens, so DPoP
is what protects the one the browser holds, as Any OpenID Connect library already advises. The page
leaves out what is the administration UI's own: its settings read from the build's environment, and
`bind_authorization_code`, whose `dpop_jkt` SympAuthy does not read. Its user kept in `localStorage`
is named as the way to share a user between tabs, with what it exposes, rather than configured: the
library keeps it in the tab's `sessionStorage` unless told otherwise.

**It names where the library's defaults meet SympAuthy, and names the rest in one sentence.** The
response type, PKCE, the response mode and `state` are what Any OpenID Connect library asks for, and
oidc-client-ts does them unless told otherwise; the `nonce` it sends only when given one, so the
page's sign-in gives it. What a reader meets with a configuration that is otherwise right is what
the page spends its words on: the silent renewal in a hidden frame, which SympAuthy answers
`login_required`; `loadUserInfo`, which sends a DPoP-bound token as a bearer token; the sign-out,
which sends no `id_token_hint` once no user is stored; the DPoP proof of a request to an API, which
oidc-client-ts signs for the URL it is given, query included; and the DPoP key every tab shares.

**It shows the code every page shares, and leaves the rest to the reader's framework.** One module
holds the `UserManager`, the sign-in, the user a guard finds and the handlers registered once; the
callback page is shown whole, since it also answers the hidden frame of a renewal; and the page
names the two pages no guard may send to sign in, the callback page and the signed-out page,
without showing a guard, which is the framework's.

**The page follows the steps a browser application takes in time, and checks each in its last
step.** Signing in, staying signed in, calling APIs and signing out are what every browser
application does, in that order, so the page has no roles to choose among as a backend library page
does.

## What implements it

**The administration UI's `src/shared/auth/AuthService.ts`, in
[sympauthy-admin](https://github.com/sympauthy/sympauthy-admin), is where a change to the page
starts.** A setting it changes, or a version of oidc-client-ts it moves to, is checked against the
page's samples, and the page states the version of oidc-client-ts its samples are written for. What
the library does by default is read in its code, not its documentation, which leaves out several of
the behaviours above.

## What this document does not settle

- **What the single-page application guide carries**: where the application keeps its tokens, and
  whether it recommends a backend-for-frontend instead, which
  [#150](https://github.com/sympauthy/sympauthy.github.io/issues/150) leaves open.
- **How the single-page application guide handles silent renewal and refresh tokens**, beyond what
  the oidc-client-ts page does with them.
- **A page for a framework's binding of oidc-client-ts**, such as `react-oidc-context`, until
  someone asks for one.

---

← [How it works](index.md)
