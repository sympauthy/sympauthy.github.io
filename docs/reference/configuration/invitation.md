# Invitation

This page documents bootstrap invitations — invitations declared in configuration that are automatically created at
startup. This follows the same Infrastructure-as-Code pattern as
[clients](/reference/configuration/client), [claims](/reference/configuration/claim), and
[scopes](/reference/configuration/scope).

See [Invitation](/concepts/accounts/invitation) for an overview of the concept.

## ```invitations.<id>```

| Key                 | Type            | Description                                                                                                                                                                                                                               | Required<br>Default |
|---------------------|-----------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```<id>```          | string          | Key the invitation is declared under. A startup that creates the invitation revokes the previous pending one of the same key, and the [Admin API](/reference/api/admin#get-invitation) names the invitation's creator by it.                 | **YES**             |
| ```audience```      | string          | Audience the invitation is bound to. Must match an [audience](/reference/configuration/audience) identifier.                                                                                                                              | **YES**             |
| ```claims```        | object          | Claim values to pre-set on the user's account upon registration. Each key must match an enabled claim the invitation's audience has.                                                                                                      | NO                  |
| ```locked-claims``` | list of strings | Claims of `claims` the invitation [locks](/concepts/accounts/invitation#locking-a-pre-assigned-value). Each entry must name a key of `claims` holding a value that is not blank, matched like those keys: case-insensitively, `_` and `-` alike. | NO<br>`[]`          |
| ```note```          | string          | Admin note attached to the invitation. Defaults to `Bootstrap invitation '<id>'`.                                                                                                                                                         | NO                  |
| ```url-template```  | string          | URL template with a `{token}` placeholder. Used to generate a clickable URL in the startup log.                                                                                                                                           | NO                  |

### ```invitations.<id>```

The key appears in the startup log, is used as the invitation's default `note` when none is set, and is the
`created_by.id` the [Admin API](/reference/api/admin#get-invitation) answers for the invitation.

### ```invitations.<id>.audience```

The audience identifier determines which audience the invitation targets. When a user redeems the invitation, the
requesting client must belong to this audience.

### ```invitations.<id>.url-template```

When set, SympAuthy replaces `{token}` with the generated invitation token and logs the resulting URL at startup.
This makes it easy to share a direct registration link. When not set, the raw token is logged instead.

### ```invitations.<id>.claims```

Claims to pre-assign to the user's account upon registration. Each key must match the identifier of an **enabled**
[claim](/reference/configuration/claim) the invitation's audience has; an unknown or disabled key, or one restricted
to another [audience](/reference/configuration/claim#claims-id), fails configuration validation at startup. Keys
are matched case-insensitively, treating `_` and `-` as equivalent (so `is_admin` matches `is-admin`).

In practice these are custom claims, because OpenID Connect claims (`email`, `name`, …) are disabled by default. If
you explicitly enable an OpenID Connect claim, it may be pre-assigned here as well.

Pre-assigned claims are commonly consumed by
[scope granting rules](/concepts/authorization/user_authorization#scope-granting-rules) to control which scopes the user
receives.

## Startup behavior

For each configured invitation, SympAuthy checks whether **any user holds an active (non-revoked) consent for the
configured audience** — the one its [first-party clients](/concepts/clients/client#first-party-and-third-party-clients)
share; a consent given only to a third-party client does not count:

- **No active consent**: the invitation is created. If `url-template` is set, the resulting URL is logged to
  stdout; otherwise the raw token is logged.
- **At least one active consent**: the invitation is skipped — someone already registered for this audience and
  the bootstrap invitation is no longer needed.

On each startup where the invitation is (re)created, a **new token is generated** and the previous pending invitation
of the same key is revoked; invitations declared for the audience under other keys keep their own. The operator should
use the token from the latest startup log. [Restarting](/concepts/accounts/invitation#restarting) says which pending
invitations a startup revokes, and what a removed key leaves behind.

## Example

Bootstrap the first person of a `backoffice` audience declared with `sign-up-enabled: false` and
`invitation-enabled: true`:

```yaml
invitations:
  first-backoffice-admin:
    audience: backoffice
    url-template: "https://backoffice.example.com/register?invitation_token={token}"
    claims:
      role: admin
    note: Initial backoffice invitation
```

This bootstrap invitation allows the first person to self-register. Once a user has consented to any first-party
`backoffice` client, subsequent restarts skip the invitation.

The `admin` [environment](/reference/configuration/environments) ships its own `first-admin` invitation for the
`admin` audience, pre-assigning `is_sympauthy_admin: "true"`, the claim that grants the administration scopes. Give
an invitation of yours another identifier, so that the two are not mixed.

Invite a person at an address they sign up under and cannot change. `email` must be enabled and listed in
[`auth.identifier-claims`](/reference/configuration/authorization#auth); the `mail` environment does both, and
validates the address:

```yaml
invitations:
  jane:
    audience: backoffice
    claims:
      email: jane@enterprise.com
    locked-claims: [ email ]
```
