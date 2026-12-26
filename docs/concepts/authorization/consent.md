# Consent

A **consent** is the record that an end-user agreed to share some of their information with an application: the
[consentable scopes](/concepts/authorization/scope#consentable-scope) — their profile, their email address, their phone number —
they allowed it to read. An end-user gives it while signing in through a [client](/concepts/clients/client), either on a
**consent page** listing what the application asks for, or automatically, without a page, when the application is one
of the deployment's own and the deployment chose not to ask. Every client reading the end-user's information afterwards reads it under that consent, and
revoking the consent takes the access away.

This page covers:

- who shares a consent: the clients of an [audience](/concepts/clients/audience), or one outside client alone;
- when the end-user is asked, and what the consent page shows;
- what a consent records;
- revoking a consent, and what it reaches.

::: info
Consents only apply to [consentable scopes](/concepts/authorization/scope#consentable-scope).
[Grantable scopes](/concepts/authorization/scope#grantable-scope) — which protect resources rather than user
claims — are managed through scope granting rules or the API and do not involve end-user consent.
:::

::: info
Consents only apply to user-facing authorization flows (e.g., authorization code). `client_credentials` grants operate
without a user and do not create consents.
:::

## Who shares a consent

Which consent a client reads depends on whether it is [first-party or
third-party](/concepts/clients/client#first-party-and-third-party-clients) — one of the audience's own applications, or an
outside party the audience lets in:

- **The first-party clients of an audience share one consent per end-user.** They are one product to the end-user, so
  what the end-user consented to through one of them serves them all: the web app and the mobile app of the same
  service do not ask twice.
- **A third-party client has a consent of its own, never shared.** What the end-user gave the audience's own
  applications does not open a third-party client, and what they gave a third-party client opens neither the
  audience's applications nor another third-party client.

An end-user therefore holds at most one active consent for an audience, and beside it at most one for each of the
audience's third-party clients.

Every completed sign-in records the consent its client acts under, even one asking no consentable scope: a client
asking only `openid` leaves a consent holding no scope. That is what lists the end-user among the client's users on the
[Client API](/reference/api/client), and what a refresh of its grant checks.

```
                         ┌─ Web app (first-party) ─────┐
Audience "my-app" ───────┤                             ├─ one shared consent
                         ├─ Mobile app (first-party) ──┘
                         └─ Partner app (third-party) ─── a consent of its own
```

### Adding scopes to a consent

When the end-user authorizes a client asking for scopes its consent does not hold yet — another first-party client of
the audience, or the same client asking for more — the new scopes are **added** to the consent. Scopes consented
before are kept: authorizing through one client never removes what was consented through another.

### A third-party client moved to another audience

A third-party client's consent belongs to the audience it was given in. A third-party client moved to another
audience finds no consent there, and the end-user is asked again. The consent given in the old audience stays listed,
naming that audience, until it is revoked, and opens nothing in the new one.

## When the end-user is asked

The end-user is shown the **consent page** while signing in when:

- the client is **third-party**: sharing their information with an outside party is always the end-user's decision,
  and no setting makes it automatic;
- the client is **first-party** and its audience's
  [`first-party-consent`](/reference/configuration/audience#audiences-id) is `prompted`;
- the client's request carries [`prompt=consent`](#prompt-consent), whatever the client and its audience are.

Otherwise — a first-party client of an audience whose `first-party-consent` is `automatic` — the consentable scopes
are consented **automatically**, without a page.

### The consent page

The page comes after the end-user has signed in and passed their second factor, and before the server
[collects the information](/concepts/authentication/interactive_flow#collecting-additional-information-optional) it still needs:
which scopes are new depends on whose account it is, and the information to collect depends on the scopes consented.

The page lists only the consentable scopes the end-user **has not accepted on a page before**, through any client
acting under the same consent. A request narrower than what was already accepted shows no page at all. A scope
consented automatically does not count as accepted: an operator who switches an audience from `automatic` to
`prompted` has every end-user who never saw the page asked on their next sign-in.

The end-user **accepts every scope listed, or declines**. There is no accepting some and not others. Declining is
[leaving the flow](/concepts/authentication/interactive_flow#cancelling-the-flow): the client receives `access_denied`, and nothing
is recorded. What the end-user accepts is recorded only once the sign-in completes — one abandoned on a later page, or
that expires or fails, records nothing, and the end-user is asked again next time. An end-user who
[goes back](/concepts/authentication/interactive_flow#going-back-to-the-step-before) from the next page is shown the consent page
again.

[`offline_access`](/concepts/authorization/scope#offline-access) is never listed: it is the client asking for a refresh token,
not information the end-user discloses. A request asking only `openid` and `offline_access` shows no page.

The page is part of the [flow](/reference/configuration/authorization#flows-id), which must declare it — the
`consent` URL — wherever one of its clients asks for consent. The flow shipped with SympAuthy declares one; a
[custom UI](/reference/api/flow#_12-consent-endpoint) builds its own.

### Asking again: `prompt=consent` {#prompt-consent}

A client asks for the consent page explicitly by sending `prompt=consent` in its authorization request. The page then
lists every consentable scope the request asks for, those already accepted included, whatever the client's kind and
its audience's setting. A request asking no consentable scope shows no page.

A client whose flow declares no consent page, asking `prompt=consent` with a consentable scope, is refused with
`consent_required`. See [OpenID Connect compatibility](/reference/oauth2_compatibility#features).

## What a consent records

A consent records:

- The **end-user** who gave consent.
- The **audience** it was given in.
- The **third-party client** it was given to, for a third-party client's consent. An audience's consent names none.
- The **client** whose authorization last updated the consent — kept for audit purposes. It records who asked, and
  decides nothing about which clients act under the consent.
- The **scopes** consented to, and among them **those the end-user accepted on the consent page**. The others were
  consented automatically. A scope accepted on the page stays so, even when an automatic sign-in adds scopes later.
- The **date** when consent was first given, which never moves, and the **date it was last updated** — when a sign-in
  added a scope, or the end-user accepted on the page a scope held automatically.
- The **revocation date**, the **revocation origin** — `admin` when an administrator revoked it through the
  [Admin API](/reference/api/admin#revoke-user-consent) — and the **revoking user**, once the consent is revoked.

A consent keeps its identifier while it is active: scopes added to it change the consent, not its identifier, so an
identifier an administrator listed still names it after the end-user signs in again. A revoked consent is kept for
audit purposes, and a later sign-in starts a new one.

### How a grant was consented

Each [grant](/concepts/grants/grant) records how its scopes were consented: `user` where every consentable scope it was
opened with was accepted on a page — on this sign-in or an earlier one — and `auto` otherwise, a grant opened with no
consentable scope included.

## Revoking consent

A consent can be revoked by an **administrator** through the [Admin API](/reference/api/admin#revoke-user-consent),
which names it by its identifier. The consent is marked with `revoked_by = admin` and the administrator's identifier.

When a consent is revoked, **every [grant](/concepts/grants/grant) opened under it** is revoked at the same instant, and
with each grant every token issued under it: access, ID and refresh alike. Revoking an audience's consent reaches the
grants of every first-party client acting under it; revoking a third-party client's consent reaches that client's
grants alone. A grant opened under another consent of the end-user stays in service.

A token of a revoked grant is refused on the next request rather than lasting until it expires. An authorization code
not yet exchanged is reached with its grant too, so a sign-in the end-user had just completed cannot be turned into
tokens afterwards. A refresh is refused once the consent its grant was opened under is revoked.

### A client whose kind changes

A grant stays tied to the consent it was opened under, even when its client is later declared the other kind: revoking
that consent still reaches the grant, and a refresh still checks it. The client's next sign-in is consented as its new
kind says.

### Delegated grants

A grant a client obtained through [delegation](/concepts/authorization/delegation) is the one exception: it rests on the
[act-as rules](/concepts/authorization/delegation#act-as-rules), not on a consent, so revoking a consent leaves its token in
service and the client may exchange for another.

## Relation to other concepts

- **[Consentable scopes](/concepts/authorization/scope#consentable-scope)** — a consent records which consentable scopes were
  granted. Only consentable scopes — those protecting user claims — are subject to consent.
- **[Audiences](/concepts/clients/audience)** — a consent is given in an audience. Its first-party clients share one consent,
  and its `first-party-consent` decides whether that consent is asked on a page.
- **[Clients](/concepts/clients/client)** — a client's kind decides which consent it acts under: its audience's when
  first-party, its own when third-party.
- **[Claims](/concepts/claims/)** — a claim whose [ACL](/concepts/claims/access) asks for consent to a scope is only
  shared with the client when the consent it acts under holds that scope.
- **[Tokens](/concepts/grants/tokens)** — tokens issued by SympAuthy reflect the scopes recorded in the consent.
- **[Grants](/concepts/grants/grant)** — a grant records the consent it was opened under. Revoking a consent revokes every
  grant opened under it, and every token issued under them.
