# The backend integration guides

A backend integration guide takes the developer of a server-side application through connecting
it to SympAuthy: the page of a backend library under `pages/integrate/libraries/`, such as
[Micronaut Security](../../pages/integrate/libraries/micronaut_security.md), and the guides by kind
of application under `pages/integrate/applications/` that a backend follows, the [Client
API](../../pages/integrate/beyond_sign_in/client_api.md) guide, and the [sign-out
guide](../../pages/integrate/beyond_sign_in/sign_out.md) every application that signs users in
follows. This document says which roles a
backend plays against SympAuthy, the order every such guide gives them in, and what each page
carries. The settings any OpenID Connect library needs, whatever its stack, are
[Any OpenID Connect library](../../pages/integrate/libraries/index.md)'s; what a page of `pages/`
is written to is [the pages standard](../standards/pages-standard.md)'s, and the standards it
names.

## The three roles a backend plays

**A backend plays up to three roles against SympAuthy, and each guide gives them in one order: as
a client of SympAuthy's APIs, as a resource server, and as its own authorization server with
SympAuthy as its provider.** The order goes from the role with the fewest moving parts to the one
with the most, and each role reuses what the one before it set up, so a reader who stops after the
role their application plays has read nothing they do not need.

**As a client of SympAuthy's APIs, first.** The backend obtains a token for itself with the client
credentials grant, with the [client scopes](../../pages/concepts/authorization/scope.md) the
operator grants it, and calls SympAuthy's [Client API](../../pages/reference/api/client.md) with
it. No user and no browser take part, and one request checks it. It sets up what the other roles
reuse: the issuer and its discovery document, the client the operator registers, and a token. The
same token reaches the backend's own APIs, which recognize it by its `client_id`.

**As a resource server, second.** The backend protects its API with the access tokens SympAuthy
issues: it checks their signature against the keys at `jwks_uri`, their `iss`, and their `aud`
against the `token-audience` of its audience, and reads its permissions off their `scope`. It
needs no registration of its own. It is the role most backends play: a backend behind a browser or
mobile front end checks tokens and signs nobody in, and every backend built on SympAuthy so far
protects its API or calls one with client credentials rather than signing users in.

**As its own authorization server, with SympAuthy as its provider, last.** The backend signs its
users in through SympAuthy, with the authorization code flow of a confidential client, then issues
its own session or tokens to its front end: SympAuthy authenticates the user, and the backend
decides how long and by what its front end stays signed in. It holds the most moving parts — the
redirect, the backend's own credential and its lifetime, keeping it tied to the user's grant at
SympAuthy, and the sign-out — and the guide shows it once the two roles before it are in place.

## What each guide carries

**A backend library's page gives that library's configuration for each role, in the order above,
and checks each.** One page per library, at `pages/integrate/libraries/<library>.md`, with the
configuration and the code a reader copies, and a final step that checks every role the page
covers. It states the library's own limits against SympAuthy where they decide what a reader can
do, as Micronaut Security's lack of DPoP does.

**A guide by kind of application tells the task whatever the library, and takes its example from
a library page.** `machine_to_machine.md` is the first role, `api.md` the second and `web_app.md`
the third. Each says what the application asks the operator for, what it sends and checks, and
what it does when SympAuthy refuses, in terms of the standards; its library example is a backend
library's page, which it links to for the configuration rather than repeating it. Micronaut
Security is the library the server-side guides take their example from.

**A library page is added when someone asks for one.** SympAuthy has no SDK of its own, so a
library page covers a standard OpenID Connect library, and none is written for a library nobody
uses against it.

## The resource server guide

**[Protect an API](../../pages/integrate/applications/api.md) has the API verify each access token
itself, against the keys at `jwks_uri`, and calls SympAuthy for none.** SympAuthy's introspection
reports a token active only to the confidential client it was issued to: an API with no
registration of its own is refused, and one registered as a client is told every token another
application sends it is inactive, so it would refuse them all. RFC 7662 means
the protected resource to be the caller, so the guide says introspection does not serve an API
today, and that a revoked grant's access token is accepted until it expires. The guide gains an
introspection step once [sympauthy/sympauthy#938](https://github.com/sympauthy/sympauthy/issues/938)
lets a client of the token's audience introspect it.

**The guide says how to accept a DPoP-bound token rather than telling callers to leave DPoP off.**
Any OpenID Connect library turns DPoP on for a client whose APIs accept it, so an API that checks
the proof is what lets a public client bind its tokens. A library that checks no proof accepts a
stolen bound token sent as `Bearer`, so the guide has an API built on one, such as Micronaut
Security, refuse every token holding `cnf`.

**The guide says what a token carries, and leaves what it allows to the application**, as [the pages
standard](../standards/pages-standard.md) holds: it names `sub`, `client_id`, `scope` and `act`, and
maps no scope onto a permission.

## The third role on the Micronaut Security page

**Until the third role is designed, the Micronaut Security page signs users in with `idtoken`
mode.** The ID token SympAuthy issues is the session, and the user signs in again when it expires.
It is the closest Micronaut Security comes to the third role with configuration alone: the backend
issuing its own credential is Micronaut's `cookie` mode, which signs a JWT of its own, and renewing
it from SympAuthy's refresh token takes code the application writes, since Micronaut Security does
not refresh a provider's tokens. The page's section *Use SympAuthy as a provider* is rewritten to
the third role once the questions below are settled. It does not combine with the resource server
of the section before it, whose access tokens `idtoken` mode refuses.

## The Client API guide

**[The Client API guide](../../pages/integrate/beyond_sign_in/client_api.md) takes the first role
through one task: find a user, read their claims, write an application claim onto them, and read it
back.** It is the task a backend calling the Client API comes for — attaching to a user a value it
answers for, such as a plan — and it reaches the three scopes such a backend asks for, `users:read`,
`users:claims:read` and `users:claims:write`, in the order it needs them. It calls SympAuthy with
`curl`, whatever the library, and a library page shows how that library obtains and adds the token.
The [Client API reference](../../pages/reference/api/client.md) stays where it is, and the guide
links to it for each endpoint rather than restating its errors.

**It finds the user without paging, and gives paging one paragraph.** A backend knows its user by
the `sub` of their ID token or by their account at a provider, and neither needs a second page; the
paragraph says how to walk every page, and [Collections](../../pages/reference/api/collections.md)
holds the bounds and the errors.

## Signing out, whatever the role

**Signing out has a guide of its own, [Sign your users
out](../../pages/integrate/beyond_sign_in/sign_out.md), which every application that signs its
users in follows, whatever its library.** It holds what crosses SympAuthy in both directions: the
sign-out request and its refusals, and the logout token SympAuthy posts when a grant is revoked,
with what the endpoint checks and how its answer is retried. The Security page's sections on
logout and back-channel logout keep only what SympAuthy implements and where it departs from the
specifications, and link to the guide: the tables an integrator reads while building were
otherwise on a page they look things up in, written from the server's side.

**The guide covers the application's own session only where it meets SympAuthy.** It has the
application keep the ID token and its `sid` with the session, end the session no later than the
browser's return from SympAuthy, and find it by `sid` when a logout token arrives; a session the
server cannot find by `sid`, such as one held only in a signed cookie, is refused once a logout
token named its `sid`. What the session is — a cookie, a signed JWT, a mobile application's store
— the guide leaves to the application, as the closing section leaves the third role's credential
open.

## What this document does not settle

- **The credential the backend issues to its front end**: a session cookie, its own signed JWT, or
  either, and what sets its lifetime.
- **Where the backend keeps SympAuthy's refresh token** — in a server-side store, or inside the
  credential it issues — and whether renewing it is what keeps the backend's credential tied to a
  grant still live at SympAuthy.
- **What a sign-out ends in the third role**: the backend's credential alone, or the grant at
  SympAuthy too through [the sign-out guide](../../pages/integrate/beyond_sign_in/sign_out.md), and
  whether the Shared Signals events that also report a revoked grant end the backend's session.
- **The code the Micronaut Security page carries for the third role**, such as a
  `RefreshTokenPersistence`, and how it is checked.
- **DPoP for a backend**, which Micronaut Security neither sends nor checks.
- **Whether the guides by kind of application show the requests on the wire** beside the
  library's configuration, which #149 leaves open.

---

← [How it works](index.md)
