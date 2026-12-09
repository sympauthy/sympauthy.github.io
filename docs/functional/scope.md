# Scope

A **scope** is a named permission. When a [client application](/functional/client) requests access on behalf of a
user, it declares which
scopes it needs — for example, the right to read the user's email address, or access to a premium feature. The granted
scopes are recorded inside the tokens SympAuthy issues. The client reads them to decide what the user is allowed to see
or do. This page covers:

- the types of scope, and who grants each;
- consentable, grantable and client scopes in turn, and `offline_access`, the scope a client asks for a refresh token
  with;
- where a scope is exposed;
- the OpenID Connect scopes, and the custom scopes a deployment defines.

SympAuthy sorts scopes into types, each with a distinct purpose, granting path, and grant type. The **grant type** is
how a client asks for its tokens — [`authorization_code`](/functional/user_authorization) when a person signs in,
[`client_credentials`](/functional/client_authorization) when the client asks for itself — not the
[grant](/functional/grant) the tokens are then issued under:

| Type                                    | Protects          | Granted by                            | Grant type           |
|-----------------------------------------|-------------------|---------------------------------------|----------------------|
| [Consentable](#consentable-scope)       | User claims       | End-user consent                      | `authorization_code` |
| [Grantable](#grantable-scope)           | Resources         | Scope granting rules / third-party webhook; the request alone for `openid` and [`offline_access`](#offline-access) | `authorization_code` |
| [Client](#client-scope)                 | Client operations | Scope granting rules / third-party webhook | `client_credentials` |

These types are **mutually exclusive** — a scope is always exactly one type. This separation exists by design:

- The server should never decide on behalf of the end-user which personal information to share (**consentable**).
- The end-user should not be asked to consent to system-level permissions they have no control over (**grantable**).
- Operations that belong to the client itself should not depend on a user context (**client**).

Scopes can be [OpenID Connect](#openid-connect-scopes) (defined in the OpenID Connect specification) or
[custom](#custom-scopes) (defined by the operator).

## Consentable scope

A **consentable scope** protects [claims](/functional/claims) about the end-user — their name, email
address, or any other personal information. A client can only access a claim if the end-user has explicitly
[consented](/functional/consent) to the corresponding scope.

Consentable scopes are granted **only** through end-user consent during an `authorization_code` flow. The authorization
server never grants them on its own — no scope granting rule or API call can substitute for the user's explicit
approval. This guarantees that the end-user always controls which personal information is shared with which client.

Examples of consentable scopes:

- `profile`, `email`, `address`, `phone` — OpenID Connect scopes that protect OpenID Connect claims.

See [User Authorization](/functional/user_authorization) for details on how consentable scopes are granted
during an authorization flow.

### Consent on an application claim

An [application claim](/functional/claim_kinds#an-application-claim) is not protected by a consentable scope by
default — its [doors](/functional/claim_access#doors) open to a [client scope](#client-scope), whatever the end-user
agreed to. It can still be made to require consent by writing `SCOPE_IS_CONSENTED("<scope>")` on a door of its
[ACL](/technical/configuration/claim#claims-id-acl): consent gates disclosure, and says nothing about whose
the value is. The claim's door replaces the one its [claim template](/technical/configuration/claim#templates-claims-id)
gives rather than adding to it, so a door that should also open to the client scope keeps it:
`SCOPE_IS_CONSENTED("<scope>") || SCOPE_IS_GRANTED("users:claims:read")`. On a door asking consent alone, a client
obtains the claim only once the end-user consented to `<scope>` in an authorization that requested it; until then the
claim is absent from its tokens and from the [Client API](/technical/api/client#claims) answer.

## Grantable scope

A **grantable scope** protects a resource or represents a permission that the authorization server manages on behalf of
a user. Unlike consentable scopes, grantable scopes are not tied to user claims and do not require end-user consent.

Grantable scopes are granted during `authorization_code` flows through
[scope granting rules](/functional/user_authorization#scope-granting-rules) or by
[delegating to a third-party through webhook](/functional/user_authorization#delegating-to-a-third-party-through-webhook).
Two built-in ones need neither: `openid` is granted whenever the `scope` of the authorization request names it, and
`offline_access` whenever it names it and the client [can be issued a refresh token](#when-no-refresh-token-can-be-issued).

Examples of grantable scopes:

- `openid` — a protocol signal indicating that the client is using OpenID Connect. It is built in and granted
  automatically whenever it is requested, without a scope granting rule.
- `offline_access` — the client asks for a [refresh token](#offline-access). It is built in and granted without a
  scope granting rule, where the client can be issued one.
- `admin:*` — scopes that protect administrative resources of the authorization server.
- Any custom scope that protects client resources without being tied to user claims.

See [User Authorization](/functional/user_authorization) for details on scope granting rules.

### Admin scopes

Admin scopes are grantable scopes defined by SympAuthy that protect operations of the
[Admin API](/technical/api/admin). They follow the naming convention `admin:{domain}:{action}`,
providing fine-grained control so operators can grant only the minimum necessary privileges.

Admin scopes are bound to the [audience](/functional/audience) configured in
[`admin.audience`](/technical/configuration/admin). Only clients belonging to that audience can request
or receive admin scopes. This prevents privilege escalation where a client in an unrelated audience could
obtain administrative access.

The admin scopes, and the operations each one gates, are listed under
[Admin Scopes](/technical/api/admin#admin-scopes).

### Asking for a refresh token: `offline_access` {#offline-access}

A client asks for a [refresh token](/functional/tokens#refresh-token) with `offline_access`, with or without `openid`:
by naming it in the `scope` of its authorization request, or by naming no `scope` while its
[`default-scopes`](/technical/configuration/client#clients-id) lists it. A client that does not ask holds no refresh
token, and once its access token expires the end-user signs in again, credentials and all: SympAuthy keeps
[no session between authorizations](/functional/authentication#asking-for-a-recent-authentication). Any client that must keep
its user signed in longer than one access token asks for it, whether the user is present or away.

This is stricter than OAuth 2.1, where the `refresh_token` grant type alone is enough, and it departs from
[OpenID Connect Core section 11](https://openid.net/specs/openid-connect-core-1_0.html#OfflineAccess) on consent: the
end-user is never asked to consent to offline access, and `prompt=consent` is not required beside it. The deployment
allowing the client the scope and the `refresh_token` grant type is what permits it, and no configuration asks the
end-user. No rule decides it, and no webhook can add it. Once granted, it is listed in the `scope` of the token
response, at the code exchange and at every refresh, and among the scopes of the [grant](/functional/grant).

#### When no refresh token can be issued

| Where the client asks for `offline_access` and…                                                                                                                                              | The client receives                                                                                                                                                                                                                                                     |
|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| its `allowed-scopes` is set and does not list it                                                                                                                                              | `error=invalid_scope` on its `redirect_uri`, as for any scope outside that list. It asks without `offline_access`, or the deployment lists it.                                                                                                                         |
| the deployment issues no refresh tokens ([`auth.token.refresh-enabled: false`](/technical/configuration/authorization#auth-token)), or the client is not allowed the [`refresh_token` grant type](/technical/configuration/client#clients-id-allowed-grant-types) | The scope is **dropped, not refused**, as section 11 has a server ignore one it cannot honour: the token response has no `refresh_token` and no `offline_access` in its `scope`, and the rest of the request is served as it would have been. |

A client not allowed the `refresh_token` grant type cannot list `offline_access` in its `allowed-scopes` or
`default-scopes`, so the drop reaches it only where it sets no `allowed-scopes`. An authorization whose only scope was
a dropped `offline_access` is left with none: under the shipped
[`features.allow-access-to-client-without-scope: false`](/technical/configuration/authorization#features), the
end-user signs in and is sent back to the client with `access_denied`.

## Client scope

A **client scope** represents an operation that the client application itself is authorized to perform — independently
of any user. Client scopes are used in `client_credentials` flows, where there is no end-user involved.

Client scopes are granted through
[scope granting rules](/functional/client_authorization#scope-granting-rules) or by
[delegating to a third-party through webhook](/functional/client_authorization#delegating-to-a-third-party-through-webhook).
Their granting rules evaluate client attributes rather than user claims.

Client scopes are defined by SympAuthy and protect operations of the
[Client API](/technical/api/client), or let a client through a claim's [door](/functional/claim_access#doors) whose
expression asks for the scope.
They follow the naming convention `{resource}:{action}`.

| Scope                | Description                                          |
|----------------------|------------------------------------------------------|
| `invitations:read`   | List and view [invitations](/functional/invitation) created by this client |
| `invitations:write`  | Create and revoke [invitations](/functional/invitation) |
| `users:read`         | List users with consented scopes                     |
| `users:claims:read`  | Read, through the Client API, the claims whose [`readable-by-client` door](/technical/configuration/claim#claims-id-acl) asks for it — by default, every [application claim](/functional/claim_kinds#an-application-claim) on the shipped `application` template |
| `users:claims:write` | Write, through the Client API, the claims whose [`writable-by-client` door](/technical/configuration/claim#claims-id-acl) asks for it — by default, every application claim on the shipped `application` template |
| `users:mfa:read`     | Read a user's MFA enrollment status (reserved for future use) |
| `users:mfa:write`    | Start MFA enrollment for a signed-in user            |
| `users:providers:write` | Link an identity provider to a signed-in user     |

See [Client Authorization](/functional/client_authorization) for details on client scope granting rules.

## Where a scope is exposed

A scope is exposed in one place: `scopes_supported` on the discovery document
(`/.well-known/openid-configuration`). A deployment says so with
[`published-in`](/technical/configuration/scope#scopes-id). A [claim](/functional/claims#where-a-claim-is-exposed)
uses the same key, but a claim can name several places where a scope names one.

**Being advertised is not being served.** The discovery document is a hint to a client that has not been
told what to ask for, and nothing consults it when an authorization request arrives. A scope is served
whether or not it appears there — so a deployment may hide one it serves, and every client already naming
it is answered exactly as before. Whether the scope is served at all is the other question, and `enabled`
is what answers it.

`openid` and `offline_access` are always advertised, whether or not the deployment issues refresh tokens, and no
deployment can [declare](/technical/configuration/scope) either. Consentable and grantable scopes, the admin ones aside, are advertised unless the
deployment says otherwise: they have no value
to keep back, and taking one out of `scopes_supported` would stop a client that configures itself from the
document asking for something this server still serves. The [admin](#admin-scopes) and
[client](#client-scope) scopes are never advertised, and no deployment decides that — a client scope is
unusable outside `client_credentials`, so advertising it to a client configuring an authorization would
say nothing true.

## OpenID Connect scopes

OpenID Connect scopes are scopes defined in the
[OpenID Connect specification](https://openid.net/specs/openid-connect-core-1_0.html). The list of OpenID Connect scopes
supported by SympAuthy is the following:

| Scope   | Type        | Origin  | Description                                                       |
|---------|-------------|---------|-------------------------------------------------------------------|
| openid  | Grantable   | OpenID Connect | Protocol signal for OpenID Connect. Granted automatically, without a rule. |
| offline_access | Grantable | OpenID Connect | Asks for a [refresh token](#offline-access). Granted without a rule, where the client can be issued one. |
| profile | Consentable | OpenID Connect |                                                                   |
| email   | Consentable | OpenID Connect |                                                                   |
| address | Consentable | OpenID Connect |                                                                   |
| phone   | Consentable | OpenID Connect |                                                                   |

## Custom scopes

You can define your own scopes to:

- protect the [claims](/functional/claims) of the end-user — making the scope **consentable**.
- protect resources on behalf of a user — making the scope **grantable**.

The scope type is set explicitly via the `type` configuration property. A scope is **grantable** by default. Set
`type: consentable` to create a scope that protects user claims and requires end-user consent. Custom client scopes are
not supported — client scopes are defined exclusively by SympAuthy.

Custom scopes can optionally be scoped to an **[audience](/functional/audience)** by setting the `audience` field
in the scope configuration. When set, the scope only applies within that audience — clients in other audiences
cannot request it. When `audience` is not set (the default), the scope is shared across all audiences. Built-in
OpenID Connect and client scopes are always unscoped. Admin scopes are scoped to the audience configured in
[`admin.audience`](/technical/configuration/admin).

They are declared in the configuration: define a name, enable it, and set its type.

```yaml
scopes:
  <scope>:
    enabled: true
    type: consentable  # or grantable (default)
    audience: my-app   # optional — null means shared across all audiences
```

You can refer to the [configuration](/technical/configuration/scope) to learn more.
