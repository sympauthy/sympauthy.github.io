# Grant

A **grant** is the record of what a [client](/concepts/clients/client) — an application signing people in through
SympAuthy — was allowed. Every [token](/concepts/grants/tokens) SympAuthy issues — access, refresh and ID alike — is issued
under a grant, and a token is in service only while its grant is. The grant is what makes signing an
end-user out a single act: however often a client refreshed its tokens, everything it holds for one authorization
stands under the one grant, so taking that grant out of service takes every one of those tokens with it, at the same
instant. This page covers:

- what a grant records, and when one is opened;
- how long a grant lives, what takes it out of service, how the client is told, and where a grant stands;
- how a grant follows its client and, for a delegation, the actor's grant;
- the places a grant is used from;
- what a grant is not.

## What a grant records

A grant holds what every token under it has in common:

- The **end-user** it was opened for — absent for a [`client_credentials`](/concepts/authorization/client_authorization) grant,
  which no person is behind.
- The **client** that was allowed, and the **[audience](/concepts/clients/audience)** the grant was opened for.
- The **[scopes](/concepts/authorization/scope)** — the [consentable](/concepts/authorization/scope#consentable-scope) ones the end-user
  consented to, the [grantable](/concepts/authorization/scope#grantable-scope) ones granted to them, and the
  [client scopes](/concepts/authorization/scope#client-scope) — and when and how each set was obtained.
- The **[consent](/concepts/authorization/consent)** it was opened under — the audience's for a
  [first-party](/concepts/clients/client#first-party-and-third-party-clients) client, the client's own for a third-party
  one — which it keeps even when the client is later declared the other kind.
- **When the end-user authenticated**, which every token under the grant states as
  [`auth_time`](/concepts/grants/tokens#when-the-user-authenticated) — absent from a `client_credentials` grant, which no
  person is behind, and from a [token exchange](/concepts/authorization/delegation) — a client obtaining a token to act as a person
who did not sign in — which asserts an identity nobody proved.
- The **[claims the authorization asked for](/concepts/claims/#asking-for-a-claim-in-the-request)** by name, so a
  token minted months later honours the same request the first one did.
- The **[places](#the-places-a-grant-is-used-from)** it was used from — absent from a `client_credentials` grant and
  from a token exchange, as `auth_time` is.

A token keeps only what is its own: its type, its expiry, and the
[DPoP](/concepts/grants/tokens#sender-constrained-tokens-dpop) key it is bound to.

## When a grant is opened

Three things open a grant:

- an **[interactive flow](/concepts/authentication/interactive_flow)** that completes — the grant is opened as the flow ends, just
  before the authorization code is handed out, and exchanging that code issues tokens under it;
- a **`client_credentials`** request;
- a **[token exchange](/concepts/authorization/delegation)**, which opens an [act-as grant](#act-as-grants).

**A refresh opens none.** It issues its tokens under the grant of the refresh token it was given, which is why
`auth_time` does not move when a client refreshes: the authentication is the grant's, not the token's.

## How long a grant lives

By default a grant has no lifetime of its own — an [act-as grant](#act-as-grants) aside. It lasts as long as its
client keeps refreshing, and the end-user signs in again only once the
[refresh token](/concepts/grants/tokens#refresh-token) expires. A client holding no refresh token — it did not ask for
[`offline_access`](/concepts/authorization/scope#offline-access), or could not be issued one — signs the end-user in again once its
access token expires, and its grant stays live until the last of its tokens, the ID token included, has expired.

Setting [`auth.grant.expiration`](/reference/configuration/authorization#auth-grant) gives every grant an
**absolute lifetime that no refresh extends**. Once it has passed, the refresh is refused however long the refresh
token itself had left, and the end-user signs in again. Every token issued under a grant also expires no later than the
grant does — an access token issued a minute before the grant ends says so in its `exp`, so a resource server stops
honouring it when the grant stops.

## What takes a grant out of service

A grant is revoked, never one token of it. Each of these signs the end-user out of everything the grant covers:

- an **administrator** through the [Admin API](/reference/api/admin#revoke-grants), naming one grant, every grant of a
  person — signing them out, the act-as grants a client holds for them included — or every grant of a client or an
  audience;
- the client's own call to the **[revocation endpoint](/reference/security#token-revocation)** — whichever token it presents,
  an access token as surely as a refresh token;
- the end-user **[signing out](/reference/security#logout)** of the client, which sends them to the logout endpoint
  with an ID token of the grant — that grant alone, the end-user's others staying signed in;
- the end-user's **[consent](/concepts/authorization/consent#revoking-consent)** being revoked, which reaches every grant opened
  under it — the grants of every first-party client of the audience for the audience's consent, the client's alone for
  a third-party client's — [act-as grants](#act-as-grants) aside;
- the **authorization code being presented a second time**, which
  [revokes the grant it was issued under](/reference/security#authorization-code-security);
- the end-user **[resetting their password](/concepts/authentication/#resetting-a-forgotten-password)**, which reaches
  every grant opened by signing in with the password it replaces — and no other: neither the grant the reset itself
  opens nor a grant opened through a third-party provider;
- an administrator **[removing a passkey](/concepts/authentication/#removing-a-passkey)**, which reaches every grant
  opened by signing in with that passkey — and no other: not a grant whose second factor it answered after a password
  or a provider sign-in.

An authorization code not yet exchanged is reached with its grant too: a consent revoked, or an end-user signed out,
between the sign-in and the exchange leaves the code unspendable.

A token of a revoked grant is refused with **401** `grant.revoked`, and its refresh with `invalid_grant` — see
[Why an access token is refused](/reference/api/client#why-an-access-token-is-refused). The client recovers by sending
the end-user through a new authorization.

### Telling the client a grant was revoked {#telling-the-client}

A client's application often keeps a session of its own with the end-user — the cookie it set once they signed in —
and that session knows nothing of the grant. Without being told, the application keeps the end-user signed in until
it next tries to refresh a token and is refused.

A **logout token** tells it. It is a short signed message SympAuthy posts to the client's backend shortly after a
grant is revoked, naming the end-user and the grant, so that the application ends that session at once. This is
[OpenID Connect Back-Channel Logout](/reference/security#backchannel-logout). It is sent only:

- to a client one of whose [receivers](/concepts/clients/client#receivers) declares the `backchannel-logout` callback;
- for a grant that issued the client an ID token — one whose authorization asked for `openid`, and whose code was
  exchanged.

Any revocation above sends one, the client's own included. A grant that ends without being revoked — past its
lifetime, or whose client was removed — sends none.

A [risk platform](/concepts/clients/client#risk-platforms) watching the client's users may be told too: on the same
revocations, a receiver of the client declaring `shared-signals`, whose `events` lists `session-revoked` as it does by
default, is pushed a [`session-revoked` event](/reference/security#shared-signals) naming the grant.

## Where a grant stands

At any moment, a grant this server still holds stands in one of these states:

- **live** — not revoked, not past its lifetime, and holding a token that has not expired or an authorization code
  still to be exchanged. It is what a revocation made now would reach.
- **revoked** — taken out of service by one of the revocations above, whatever else holds of it.
- **expired** — past its [lifetime](#how-long-a-grant-lives).
- **lapsed** — neither revoked nor expired, but left with no token that has not expired and no code still to be
  exchanged: its client stopped refreshing, or held no refresh token to refresh with.

A grant that is no longer live is **collected** — deleted with its tokens — by the
[scheduled sweep](/reference/configuration/advanced#scheduled-cleanups) on its next run, within fifteen minutes, once no
authorization code names it any longer. An administrator [reads](/reference/api/admin#list-grants) where each grant
stands until then.

## A grant does not outlive its client

When a deployment [removes a client](/reference/configuration/client#removing-a-client) from its configuration, every
token of every grant opened for that client is refused on every surface. The grants are **refused, not revoked** —
nothing is written to them — so re-declaring the same client id serves their unexpired tokens again, refresh tokens
included. Ending them for good means revoking them: an administrator can
[revoke every grant of the client](/reference/api/admin#revoke-grants) by its identifier, whether the configuration
still declares it or not.

A grant also belongs to the audience it was opened for. A client moved to another audience can no longer use the
grants it already holds: their tokens are refused on every surface and cannot be refreshed, so the end-user signs in
again at once. Their tokens were issued for an audience the client has left, and a consent revoked for that audience
could no longer reach tokens issued for the new one.

## Act-as grants

An **act-as grant** is the grant a [token exchange](/concepts/authorization/delegation) opens, when a client obtains a token to
act as a person. It records the grant of the token the acting client presented — its own `client_credentials` grant —
and the delegation never outlives it: revoking that token revokes every act-as grant opened from it, and so every
delegated token obtained from it.

An act-as grant also expires no later than the token it was exchanged from, whether or not
[`auth.grant.expiration`](/reference/configuration/authorization#auth-grant) is set: it is the one grant with a
lifetime of its own by default.

## The places a grant is used from

A **place** is where a grant was used from: the address a request came from and the user agent it named — the
`User-Agent` header a browser or an application sends — with the location the deployment's
[edge](/reference/configuration/security-context#the-edges) gave for that address. The same address and user agent seen again under the grant is the same place, even where the location
differs.

A grant opens with the place the end-user proved who they were at, and only a
[public client](/concepts/clients/client#confidential-and-public-clients)'s successful code exchanges and refreshes add to
it. A confidential client sends those requests from its own server, whose address says nothing about where the
end-user is. A `client_credentials` grant and a token exchange have none.
An end-user's places are those of the grants they hold, so signing out and back in from the same device opens a new
grant with a new place. No API serves them, no client is shown them, and no request is refused because of them —
how they are read and how long they are kept is on the [Security Context](/reference/configuration/security-context#what-is-kept)
page.

## What a grant is not

- **It is not shown to the client.** An ID token names its grant's identifier as `sid`, for a
  [logout](/reference/security#logout) to find it, and nothing more: [Grant
  Management](/reference/oauth2_compatibility#features), which would let a client query and revoke a grant by
  identifier, is not served.
- **It is not an audit trail.** An administrator [reads](/reference/api/admin#grant-management) who revoked a grant
  and when only until it is [collected](#where-a-grant-stands), within fifteen minutes, and the record goes with it. A
  grant whose code is still stored waits for that code, which is collected once
  [its own lifetime](/reference/configuration/authorization#auth-authorization-code) has passed, exchanged or not.

## Relation to other concepts

- **[Tokens](/concepts/grants/tokens)** — every token is issued under a grant and refused once its grant is gone.
- **[Consent](/concepts/authorization/consent)** — a grant records the consent it was opened under, and revoking that consent
  revokes every grant opened under it.
- **[Audiences](/concepts/clients/audience)** — a grant is opened for one audience and cannot serve another.
- **[Clients](/concepts/clients/client)** — a grant is opened for one client, and does not outlive its declaration.
- **[Delegation](/concepts/authorization/delegation)** — an [act-as grant](#act-as-grants) rests on the act-as rules and on the
  actor's own grant,
  not on a consent.
