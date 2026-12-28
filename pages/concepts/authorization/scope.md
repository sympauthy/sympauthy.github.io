# Scope

A **scope** is a named permission. When a [client application](/concepts/clients/client) requests access on behalf of a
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
how a client asks for its tokens — [`authorization_code`](/concepts/authorization/user_authorization) when a person signs in,
[`client_credentials`](/concepts/authorization/client_authorization) when the client asks for itself — not the
[grant](/concepts/grants/grant) the tokens are then issued under:

| Type                                    | Protects          | Granted by                            | Grant type           |
|-----------------------------------------|-------------------|---------------------------------------|----------------------|
| [Consentable](#consentable-scope)       | User claims       | End-user consent                      | `authorization_code` |
| [Grantable](#grantable-scope)           | Resources         | Scope granting rules / third-party webhook; `openid` and `offline_access` on request | `authorization_code` |
| [Client](#client-scope)                 | Client operations | Scope granting rules / third-party webhook | `client_credentials` |

These types are **mutually exclusive** — a scope is always exactly one type. This separation exists by design:

- Personal information is shared only under the end-user's [consent](/concepts/authorization/consent) (**consentable**).
- The end-user should not be asked to consent to system-level permissions they have no control over (**grantable**).
- Operations that belong to the client itself should not depend on a user context (**client**).

Scopes can be [OpenID Connect](#openid-connect-scopes) (defined in the OpenID Connect specification) or
[custom](#custom-scopes) (defined by the operator).

## Consentable scope

A **consentable scope** protects [claims](/concepts/claims/) about the end-user — their name, email
address, or any other personal information. A client can only access a claim if the end-user has
[consented](/concepts/authorization/consent) to the corresponding scope.

Consentable scopes are granted **only** through end-user consent during an `authorization_code` flow — on a
[consent page](/concepts/authorization/consent#the-consent-page) for a
[third-party client](/concepts/clients/client#first-party-and-third-party-clients) and wherever the audience asks, or
automatically for the audience's own applications where it does not. No scope granting rule or API call can substitute
for that consent.

Examples of consentable scopes:

- `profile`, `email`, `address`, `phone` — OpenID Connect scopes that protect OpenID Connect claims.

See [User Authorization](/concepts/authorization/user_authorization) for details on how consentable scopes are granted
during an authorization flow.

### Consent on an application claim

An [application claim](/concepts/claims/kinds#an-application-claim) is not protected by a consentable scope by
default — its [doors](/concepts/claims/access#doors) open to a [client scope](#client-scope), whatever the end-user
agreed to. It can still be made to require consent by writing `SCOPE_IS_CONSENTED("<scope>")` on a door of its
[ACL](/reference/configuration/claim#claims-id-acl): consent gates disclosure, and says nothing about whose
the value is. The claim's door replaces the one its [claim template](/reference/configuration/claim#templates-claims-id)
gives rather than adding to it, so a door that should also open to the client scope keeps it:
`SCOPE_IS_CONSENTED("<scope>") || SCOPE_IS_GRANTED("users:claims:read")`. On a door asking consent alone, a client
obtains the claim only once the end-user consented to `<scope>` in an authorization that requested it; until then the
claim is absent from its tokens and from the [Client API](/reference/api/client#claims) answer.

## Grantable scope

A **grantable scope** protects a resource or represents a permission of the application, which SympAuthy grants to a
user: SympAuthy decides who holds it, and the application that checks it decides what it allows. Unlike consentable
scopes, grantable scopes are not tied to user claims and do not require end-user consent.

Grantable scopes are granted during `authorization_code` flows through
[scope granting rules](/concepts/authorization/user_authorization#scope-granting-rules) or by
[delegating to a third-party through webhook](/concepts/authorization/user_authorization#delegating-to-a-third-party-through-webhook),
except the built-in `openid` and `offline_access`, granted whenever the authorization asks for them and the client is
allowed them — `offline_access` only where the client can be issued a refresh token.

Examples of grantable scopes:

- `openid` — a protocol signal indicating that the client is using OpenID Connect. It is built in and granted
  automatically whenever it is requested, without a scope granting rule.
- `offline_access` — the client asks for a [refresh token](#offline-access). It is built in and granted the same way,
  where the client can be issued one.
- `admin:*` — scopes that protect administrative resources of the authorization server.
- Any custom scope that protects client resources without being tied to user claims.

See [User Authorization](/concepts/authorization/user_authorization) for details on scope granting rules.

### Admin scopes

Admin scopes are grantable scopes defined by SympAuthy that protect operations of the
[Admin API](/reference/api/admin). They follow the naming convention `admin:{domain}:{action}`,
providing fine-grained control so operators can grant only the minimum necessary privileges.

Admin scopes are bound to the [audience](/concepts/clients/audience) configured in
[`admin.audience`](/reference/configuration/admin). Only clients belonging to that audience can request
or receive admin scopes. This prevents privilege escalation where a client in an unrelated audience could
obtain administrative access.

The admin scopes, and the operations each one gates, are listed under
[Admin Scopes](/reference/api/admin#admin-scopes).

### Asking for a refresh token: `offline_access` {#offline-access}

A [refresh token](/concepts/grants/tokens#refresh-token) is issued only to a client that asks for `offline_access` — in the
`scope` of its authorization request, or through its [`default-scopes`](/reference/configuration/client#clients-id)
when it sends none. [OpenID Connect Core section 11](https://openid.net/specs/openid-connect-core-1_0.html#OfflineAccess)
lets a server issue refresh tokens without it; SympAuthy does not. Without one, the access token cannot be renewed once
it expires — after [`auth.token.access-expiration`](/reference/configuration/authorization#auth-token), an hour by
default — and since SympAuthy keeps no sign-in session, the end-user goes through the whole sign-in again. **A client
that keeps its user signed in longer asks for `offline_access`**; the shipped `default` client template does not.

The scope is always [served](#where-a-scope-is-exposed), with or without `openid`. It is granted whenever the
authorization asks for it and the client's `allowed-scopes` permits it, never by a rule or a
[webhook](/concepts/authorization/user_authorization#delegating-to-a-third-party-through-webhook), and without asking the
end-user, as section 11 allows where the deployment permits offline access: the
[consent page](/concepts/authorization/consent#the-consent-page) never lists it, even under `prompt=consent`.
The client reads whether it holds a refresh token from the response's `refresh_token`, not from `scope`: the
conditions below are checked again when it exchanges its code.

#### When no refresh token can be issued

A refresh token needs [`auth.token.refresh-enabled`](/reference/configuration/authorization#auth-token) and the
[`refresh_token` grant type](/reference/configuration/client#clients-id-allowed-grant-types). A client asking for
`offline_access` gets:

| Where                                                                                     | What the client gets                                                                                  |
|-------------------------------------------------------------------------------------------|-------------------------------------------------------------------------------------------------------|
| `refresh-enabled` is `false`                                                              | the scope **dropped**: left out of the scopes granted and of `scope`, no refresh token, the rest served |
| the client is not allowed `refresh_token`, and neither it nor its template sets `allowed-scopes` | the scope dropped, as above                                                                     |
| the `allowed-scopes` the client uses does not list `offline_access`                       | the request refused with `invalid_scope`                                                              |
| the client is not allowed `refresh_token`, and the `allowed-scopes` or `default-scopes` it uses lists `offline_access` | nothing: the configuration is refused at startup, leaving the server [unready](/deploy/run/monitoring/conditions#on-health) |

Dropping, which [RFC 6749 section 3.3](https://datatracker.ietf.org/doc/html/rfc6749#section-3.3) allows, leaves an
authorization that asked for `offline_access` alone with no scope, which under the default
[`features.allow-access-to-client-without-scope: false`](/reference/configuration/authorization#features) fails once
the end-user has signed in. Either refusal reaches the client
[when the end-user leaves the error page](/reference/api/flow#_7-cancel-endpoint); it recovers by asking for a served
scope such as `openid` beside `offline_access`, or by leaving it out.

## Client scope

A **client scope** represents an operation that the client application itself is authorized to perform — independently
of any user. Client scopes are used in `client_credentials` flows, where there is no end-user involved.

Client scopes are granted through
[scope granting rules](/concepts/authorization/client_authorization#scope-granting-rules) or by
[delegating to a third-party through webhook](/concepts/authorization/client_authorization#delegating-to-a-third-party-through-webhook).
Their granting rules evaluate client attributes rather than user claims.

Client scopes are defined by SympAuthy and protect operations of the
[Client API](/reference/api/client) and the [Shared Signals stream endpoints](/reference/security#shared-signals-stream),
or let a client through a claim's [door](/concepts/claims/access#doors) whose expression asks for the scope.
They follow the naming convention `{resource}:{action}`.

| Scope                | Description                                          |
|----------------------|------------------------------------------------------|
| `invitations:read`   | List and view [invitations](/concepts/accounts/invitation) created by this client |
| `invitations:write`  | Create and revoke [invitations](/concepts/accounts/invitation) |
| `ssf:stream:read`    | Read the client's [Shared Signals stream](/reference/security#shared-signals-stream) and ask for a verification event, a test of delivery |
| `users:read`         | List users with consented scopes                     |
| `users:claims:read`  | Read, through the Client API, the claims whose [`readable-by-client` door](/reference/configuration/claim#claims-id-acl) asks for it — by default, every [application claim](/concepts/claims/kinds#an-application-claim) on the shipped `application` template |
| `users:claims:write` | Write, through the Client API, the claims whose [`writable-by-client` door](/reference/configuration/claim#claims-id-acl) asks for it — by default, every application claim on the shipped `application` template |
| `users:mfa:read`     | Read a user's MFA enrollment status (reserved for future use) |
| `users:mfa:write`    | Start MFA enrollment for a signed-in user            |
| `users:providers:write` | Link an identity provider to a signed-in user     |

See [Client Authorization](/concepts/authorization/client_authorization) for details on client scope granting rules.

## Where a scope is exposed

A scope is exposed in one place: `scopes_supported` on the discovery document
(`/.well-known/openid-configuration`). A deployment says so with
[`published-in`](/reference/configuration/scope#scopes-id). A [claim](/concepts/claims/#where-a-claim-is-exposed)
uses the same key, but a claim can name several places where a scope names one.

**Being advertised is not being served.** The discovery document is a hint to a client that has not been
told what to ask for, and nothing consults it when an authorization request arrives. A scope is served
whether or not it appears there — so a deployment may hide one it serves, and every client already naming
it is answered exactly as before. Whether the scope is served at all is the other question, and `enabled`
is what answers it.

`openid` and `offline_access` are always advertised, whether or not the deployment issues refresh tokens, and no
deployment can declare either. Consentable and grantable scopes, the admin ones aside, are advertised unless the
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
| offline_access | Grantable | OpenID Connect | Asks for a [refresh token](#offline-access). Granted automatically, without a rule, where the client can be issued one. |
| profile | Consentable | OpenID Connect |                                                                   |
| email   | Consentable | OpenID Connect |                                                                   |
| address | Consentable | OpenID Connect |                                                                   |
| phone   | Consentable | OpenID Connect |                                                                   |

## Custom scopes

You can define your own scopes to:

- protect the [claims](/concepts/claims/) of the end-user — making the scope **consentable**.
- protect resources on behalf of a user — making the scope **grantable**.

The scope type is set explicitly via the `type` configuration property. A scope is **grantable** by default. Set
`type: consentable` to create a scope that protects user claims and requires end-user consent. Custom client scopes are
not supported — client scopes are defined exclusively by SympAuthy.

Custom scopes can optionally be scoped to an **[audience](/concepts/clients/audience)** by setting the `audience` field
in the scope configuration. When set, the scope only applies within that audience — clients in other audiences
cannot request it. When `audience` is not set (the default), the scope is shared across all audiences. Built-in
OpenID Connect and client scopes are always unscoped. Admin scopes are scoped to the audience configured in
[`admin.audience`](/reference/configuration/admin).

They are declared in the configuration: define a name, enable it, and set its type.

```yaml
scopes:
  <scope>:
    enabled: true
    type: consentable  # or grantable (default)
    audience: my-app   # optional — null means shared across all audiences
```

You can refer to the [configuration](/reference/configuration/scope) to learn more.
