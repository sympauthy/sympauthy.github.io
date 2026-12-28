# Audience

An **audience** is a grouping boundary for [clients](/concepts/clients/client). Every client belongs to exactly one
audience. An audience represents a logical application — or a set of related services — whose own applications share
the same pool of end-user [consents](/concepts/authorization/consent).

## Why audiences exist

When multiple clients serve the same logical application — for example, a web frontend and a mobile app for the same
product — it makes sense for them to share end-user consent. Without audiences, each client would require its own
consent, forcing users to approve the same permissions separately for each client.

Audiences solve this by grouping clients together. When a user consents to scopes through any of the audience's
[first-party clients](/concepts/clients/client#first-party-and-third-party-clients), that consent covers all of them. The
user is never asked to re-approve scopes they have already granted to another of the audience's own applications. A
third-party client of the audience — an outside party it lets in — is consented to on its own.

Audiences also determine the `aud` claim in [access tokens](/concepts/grants/tokens#access-token), ensuring that tokens
issued for clients in the same audience carry the same audience identifier.

```
  Web app  ─┐                     ┌─ audience: "my-app"
             ├──► same audience ◄──┤
  Mobile app ─┘                    └─ shared consent
```

## How audiences affect consent

The [consent](/concepts/authorization/consent) of an audience's first-party clients is recorded per user and audience — not per
user and client. This has two consequences:

- **Shared consent**: when a user authorizes one first-party client in an audience, the consent applies to all
  first-party clients in that audience. Any other of them can access the consented scopes without prompting the user
  again.
- **Scope merging**: if the user later authorizes another first-party client in the same audience that requests
  additional scopes, the new scopes are merged into the existing consent. Previously consented scopes are preserved —
  they are never replaced.

A single end-user can have at most one active consent per audience at any given time, and beside it one for each
third-party client of the audience they consented to.

### Asking for the first-party consent

Each audience decides whether its first-party consent is asked, with `first-party-consent`:

- **`automatic`** — the scopes are consented without a page. Suited to an audience whose clients are all the
  deployment's own applications, where asking the end-user changes nothing they decide.
- **`prompted`** — the end-user is shown the [consent page](/concepts/authorization/consent#the-consent-page) for the scopes they
  have not accepted there yet.

The setting is the audience's rather than each client's because the consent is: with one consent shared by every
first-party client, a client that asks would be answered by another that did not. A third-party client's consent is
always asked, whatever the setting says.

## Audience-scoped resources

[Scopes](/concepts/authorization/scope) and [claims](/concepts/claims/) can optionally be scoped to an audience. When scoped,
they only apply within that audience — clients in other audiences cannot request or see them.

- A scope with `audience: my-app` is only available to clients in the `my-app` audience.
- A claim with `audience: admin` is only visible to clients in the `admin` audience.

When `audience` is not set (the default), the scope or claim is shared across all audiences.

Built-in [OpenID Connect](/concepts/authorization/scope#openid-connect-scopes) and
[client](/concepts/authorization/scope#client-scope) scopes are always unscoped and available to all audiences.
[Admin scopes](/concepts/authorization/scope#admin-scopes) are scoped to the audience configured in
[`admin.audience`](/reference/configuration/admin).

## Token audience

Each audience has a `token-audience` value that becomes the
[`aud` claim](/concepts/grants/tokens#structure-of-an-access-token) in access tokens issued for clients in that audience.
This value defaults to the audience identifier if not set explicitly.

This means all clients in the same audience produce access tokens with the same `aud` claim, making it easy for
resource servers to validate tokens regardless of which specific client requested them.

## Registration control

Each audience has two flags that control how end-users can register:

- **`sign-up-enabled`** — when `true` (the default), anyone can create an account through the interactive flow.
- **`invitation-enabled`** — when `true`, [invitations](/concepts/accounts/invitation) can be used to allow specific
  people to register, even when open registration is disabled.

These flags combine to produce four registration modes. See [Invitation](/concepts/accounts/invitation#registration-modes)
for the full matrix.

## Configuration

Audiences are declared in the `audiences` configuration section. Refer to the
[configuration](/reference/configuration/audience) for the full list of options and examples.
