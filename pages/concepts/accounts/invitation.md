# Invitation

An **invitation** is a single-use token that allows a specific person to register for an
[audience](/concepts/clients/audience) even when open registration is disabled. Invitations give operators and client
applications fine-grained control over who can create an account, without falling back to fully manual account
provisioning through the [Admin API](/reference/api/admin).

## Why invitations exist

SympAuthy supports open registration (`sign-up-enabled: true`), where anyone can create an account during the
[interactive flow](/concepts/authentication/interactive_flow). But many deployments need to restrict who can register — for
example, an internal backoffice that should only be accessible to handpicked employees, or an admin panel where the
first administrator must bootstrap themselves.

Without invitations, the only alternative to open registration will be creating accounts entirely through the
[Admin API](/reference/api/admin#create-user) — planned, and not yet implemented — which requires the administrator
to set a password on behalf of the user. Invitations fill the gap: registration stays closed to the public, but invited users can still go through the
normal self-service sign-up flow.

## Registration modes

Each [audience](/concepts/clients/audience) has two flags that control how users can register:

| `sign-up-enabled` | `invitation-enabled` | Behavior |
|--------------------|----------------------|----------|
| `true` | `false` | **Open registration** — anyone can sign up (default) |
| `true` | `true` | **Open registration + invitations** — anyone can sign up; invitations can pre-assign claims |
| `false` | `false` | **No self-registration** — nobody can sign up; creating accounts through the Admin API is planned, and not yet implemented |
| `false` | `true` | **Invitation-only** — registration is closed, but invited users can self-register |

The last row is the primary use case: closed registration with invitation-only sign-up.

These flags are configured per audience in the [audience configuration](/reference/configuration/audience).

## How invitations work

```
Admin / Client                          Invited user
      │                                       │
      │  1. Create invitation (API)            │
      │──────────────────────┐                 │
      │                      │                 │
      │  ◄── token returned  │                 │
      │                                        │
      │  2. Share token                        │
      │───────────────────────────────────────►│
      │                                        │
      │         3. Authorize with token        │
      │         ──────────────────────►  SympAuthy
      │                                        │
      │         4. Sign up through flow        │
      │         ──────────────────────►  SympAuthy
      │                                        │
      │         5. Account created,            │
      │            invitation consumed         │
```

1. An **administrator** (via the [Admin API](/reference/api/admin)) or a **client application** (via the
   [Client API](/reference/api/client)) creates an invitation for a specific audience. The API returns a token.
2. The creator shares the token with the intended user — by email, chat, or any other channel. SympAuthy does not
   send the invitation itself.
3. The user opens a link to the application, which starts a sign-in through SympAuthy carrying the token as the
   `invitation_token` parameter of its authorization request (see
   [Invitation Token](/reference/api/flow#invitation-token)). SympAuthy validates the token and binds the invitation
   to the authorization flow.
4. The user completes the sign-up form (password or third-party provider). Because the invitation is bound to the
   flow, sign-up is allowed even when open registration is disabled.
5. On successful registration, the invitation is marked as **used** and cannot be redeemed again.

Invitations are always **single-use**: one invitation allows exactly one registration. To invite multiple people,
create multiple invitations.

## Claims pre-assignment

An invitation can carry **[claims](/concepts/claims/)** whose values the user's account receives upon registration,
written onto it or [proposed](#proposing-a-pre-assigned-value) to the person first. Any enabled claim of the invitation's audience can be pre-assigned, an
[identifier claim](/concepts/claims/#identifier-claims) such as `email` included. A client application creating an
invitation may pre-assign an identifier claim, and any other claim its
[access rules](/reference/configuration/claim#claims-id-acl) let it write. An invitation reaches only the account its
own sign-up creates, so an identifier it pre-assigns is one the person redeeming it could have typed themselves.

Pre-assigned claims are useful for granting permissions indirectly. Since invitations do not carry
[scopes](/concepts/authorization/scope) directly, operators use
[scope granting rules](/concepts/authorization/user_authorization#scope-granting-rules) that evaluate the pre-assigned claims.
For example, an invitation that pre-assigns `role: admin` combined with a rule
`CLAIM("role") = "admin"` → grant admin scopes gives the invited user admin access without hardcoding scope
assignments in the invitation itself.

This keeps scope management in one place — the scope granting rules — rather than splitting it between rules and
invitations.

### Proposing a pre-assigned value

What the person signs in with, and a value they [consent](/concepts/authorization/consent) to share, are theirs to confirm. A
value the invitation pre-assigns without [locking](#locking-a-pre-assigned-value) it is **proposed** rather than
written, whoever created the invitation, when the claim is:

- An [identifier claim](/concepts/claims/#identifier-claims), such as `email`. The
  [sign-up form](/concepts/authentication/interactive_flow#authenticating-the-user) shows it filled in and editable, and the account
  holds what the person submits there, held to the rules a typed value is: leaving it out, or a value another account
  holds, is refused.
- A claim the flow asks for on a scope the person consents to — its
  [`collected-in-flow`](/reference/configuration/claim#claims-id-acl) door opens on `SCOPE_IS_CONSENTED`. The
  [claims step](/concepts/authentication/interactive_flow#collecting-additional-information-optional) shows it filled in and
  editable, and the account holds what the person submits there — the value kept, another one, or none.

What else holds for a proposal:

- The flow holds the claims step until the person has answered every proposal it makes, even when nothing it asks for
  is required.
- Where a third-party provider the person signed up with asserts a value for the claim, the provider's wins and the
  invitation's is neither shown nor written: the claims step suggests the provider's, and the account holds the
  provider's identifier. A provider asserting no identifier, or one the claim refuses, is refused as it would be
  without the invitation.
- A claim the flow does not ask this person for, such as one on a scope they did not consent to, gets neither the
  proposal nor the value.

Every other value is written to the account when it is created: that of a claim the flow never asks for under a
consented scope, such as an [application claim](/concepts/claims/kinds#an-application-claim) — so a scope granting
rule reads it from the first authorization.

### Locking a pre-assigned value

Whoever creates an invitation may also **lock** a claim it pre-assigns, claim by claim: `locked_claims` on the
[Admin API](/reference/api/admin#create-invitation) or the [Client API](/reference/api/client#create-invitation),
`locked-claims` in the [configuration](/reference/configuration/invitation). The account is created holding a locked
value exactly as the invitation writes it, upper- and lower-case included, and the person signing up cannot replace it.

The choice is made per claim because an invitation carries values of two kinds: an address the person is invited
at, which they must not change, and a name the inviter happened to know, which they may want to correct. A claim
pre-assigned without a lock is [proposed or written](#proposing-a-pre-assigned-value), as described above.

#### What the person signing up sees

- A locked identifier claim appears on the password sign-up form, and any other locked claim on the claims step where
  that step asks for it. The flow tells its pages which claims are locked and to which value, so they can show the
  value filled in and not editable; whatever a page shows, another value submitted for the claim is
  [refused](/reference/api/flow#post-request-1).
- A sign-up through a third-party provider takes the locked value over whatever the provider asserts for the claim.
- A locked claim the flow never asks for is written as it would be without a lock.
- Where another account already holds a locked identifier value, the sign-up fails and the person is told to sign in
  to that account or to ask for a new invitation. The invitation stays pending: its creator revokes it and issues
  another.

The lock holds only during the sign-up the invitation starts; afterwards the value can be changed like any other. A
person whose third-party sign-in matches an account that already exists, where
[user merging](/reference/configuration/authorization#auth) is on, is asked to
[prove that account](/concepts/authentication/interactive_flow#proving-you-still-own-the-account) instead, and the invitation's
claims and locks do not apply. A claim the deployment has since disabled or restricted to another
[audience](/concepts/clients/audience#audience-scoped-resources), or a value the claim no longer accepts, is not written,
and wherever the flow asks for that claim it is asked as if nothing locked it.

#### What a lock does not prove

A lock fixes the value; it does not prove the person controls it. Where the deployment
[validates](/concepts/authentication/interactive_flow#verifying-the-user-s-contact-details-optional) the claim, the flow sends a
code to the locked address as it would to a typed one. Where it does not —
[email validation](/reference/configuration/authorization#features) is off unless turned on — whoever holds the
invitation signs up under that address. The lock never marks a value verified.

## Bootstrap invitations

Invitations can be declared directly in [configuration](/reference/configuration/invitation) for bootstrapping
purposes. This follows the same Infrastructure-as-Code pattern as
[clients](/reference/configuration/client), [claims](/reference/configuration/claim), and
[scopes](/reference/configuration/scope).

The primary use case is bootstrapping the first administrator. When the `admin`
[environment](/reference/configuration/environments) is active, the admin audience has `sign-up-enabled: false` and
`invitation-enabled: true` by default. A bootstrap invitation in the configuration allows the first admin to
self-register without any manual database intervention.

On startup, SympAuthy checks whether any user holds an active (non-revoked) [consent](/concepts/authorization/consent) for the
invitation's audience — the one its [first-party clients](/concepts/clients/client#first-party-and-third-party-clients)
share; a consent given only to a third-party client of the audience does not count. If none does, the invitation is
created and its token is logged to stdout. If at least one such consent exists, the bootstrap invitation is skipped —
it is no longer needed.

### Restarting

Each bootstrap invitation is declared under a key, such as the `admin` environment's `first-admin`. A restart that
creates the invitation generates a new token and revokes the previous pending invitation of the same key, along with
any pending bootstrap invitation of the audience under a key the configuration no longer declares for it. A restart
that skips it, because someone already consented, revokes nothing. Bootstrap invitations declared for one audience
under different keys — `first-admin` and one an operator declares beside it — each keep their own token.

Removing a key from the configuration revokes nothing on its own: its pending invitation is revoked only at a startup
that creates another bootstrap invitation for the same audience. Otherwise an administrator
[revokes it](/reference/api/admin#revoke-invitation). A revoked bootstrap invitation names the key of the one created
in its place as its [revoker](/reference/api/admin#get-invitation).

## Token security

- **Entropy**: 256 bits (32 bytes of cryptographic randomness, base64url-encoded). Exceeds the 128-bit minimum
  from [RFC 6750](https://datatracker.ietf.org/doc/html/rfc6750).
- **Storage**: tokens are hashed with scrypt before storage. The raw token is returned only once at creation and
  is never stored in plaintext.
- **Expiration**: enforced when the token is presented at the authorize endpoint. Configurable default and maximum
  in the [advanced configuration](/reference/configuration/advanced#advanced-invitation).
- **Single-use**: an invitation is consumed on successful registration and cannot be reused.
- **Audience validation**: the authorize endpoint verifies that the requesting client belongs to the invitation's
  audience, preventing cross-audience token usage.

## Relation to other concepts

- **[Audiences](/concepts/clients/audience)** — each invitation is bound to an audience. The `sign-up-enabled` and
  `invitation-enabled` flags on the audience control registration behavior.
- **[Claims](/concepts/claims/)** — invitations can pre-assign claims to the user's account, propose them for the
  person to confirm, and lock them.
- **[Scope granting rules](/concepts/authorization/user_authorization#scope-granting-rules)** — pre-assigned claims can be
  evaluated by rules to grant scopes indirectly.
- **[Consent](/concepts/authorization/consent)** — bootstrap invitations use the presence of consents to decide whether the
  invitation is still needed.
- **[Interactive flow](/concepts/authentication/interactive_flow)** — invitations are redeemed through the standard authorize
  and sign-up flow. All existing security mechanisms (PKCE, state, redirect URI validation) apply.

## Configuration

Invitations involve several configuration sections:

- [Audience](/reference/configuration/audience) — per-audience `sign-up-enabled` and `invitation-enabled` flags.
- [Invitation](/reference/configuration/invitation) — bootstrap invitations declared in configuration.
- [Advanced](/reference/configuration/advanced#advanced-invitation) — token length, expiration defaults, and
  hashing parameters.
- [Authorization](/reference/configuration/authorization#flows-id) — `sign-up` flow URL required when invitations
  are enabled.
