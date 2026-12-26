# Client

This section holds the configuration of all clients that will be authorized to authenticate their users with this
authorization server.

## ```clients.<id>```

| Key                                    | Type            | Description                                                                                                                                                                                                                                                         | Required<br>Default  |
|----------------------------------------|-----------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|----------------------|
| ```<id>```                             | string          | Uniq identifier of the client.                                                                                                                                                                                                                                      | **YES**              |
| ```display-name```                     | string          | The name the client is shown under: the [sign-in pages](/reference/api/flow#session-context) name it as the application asking, and the [Admin API](/reference/api/admin) beside its identifier. One name for every language, and not blank. When absent, the client is shown by its `<id>`. Cannot be set on a [template](#templates-clients-id).                       | NO                   |
| ```kind```                             | string          | Whether the client is one of its audience's own applications, `first-party`, or an outside party the audience lets in, `third-party` — see [first-party and third-party clients](/concepts/clients/client#first-party-and-third-party-clients). Decides which [consent](/concepts/authorization/consent#who-shares-a-consent) the client acts under. Cannot be set on a [template](#templates-clients-id). The shipped `admin` client is `first-party`. | **YES**              |
| ```template```                         | string          | Name of a custom [client template](#templates-clients-id) to apply. The referenced template provides default values for fields not explicitly set on this client. The `default` template cannot be referenced here — it is auto-applied when no `template` is set.  | NO                   |
| ```authorization-flow```               | string          | The identifier of the authorization flow to use for this client's authorizations. See [authorization flows](/reference/configuration/authorization#flows-id) for more details. A flow the client or an administrator starts for one of its end-users — an [MFA enrollment](/reference/api/client#start-mfa-enrollment), a [provider link](/reference/api/client#provider-linking) — does not use it: its pages are those of the [`default` template](#templates-clients-id)'s `authorization-flow`, or the server's own.                                                                                                                                                                  | **YES**              |
| ```public```                           | boolean         | When `true`, the client is a [public client](/concepts/clients/client#confidential-and-public-clients) that does not require a secret. Public clients must use [PKCE](/reference/security#pkce-proof-key-for-code-exchange) and cannot use the client credentials grant.  | NO<br>```false```    |
| ```secret```                           | string          | Secret shared between the client and the authorization server. Required for confidential clients (`public: false`). Must be omitted for public clients.                                                                                                             | Conditional          |
| ```allowed-grant-types```              | array of string | List of OAuth2 grant types this client is allowed to use. Supported values: `authorization_code`, `refresh_token`, `client_credentials`. See [this section](#clients-id-allowed-grant-types) for more details.                                                      | **YES**              |
| ```allowed-scopes```                   | array of string | List of scopes the client is allowed to request. <br>If not set, **all scopes** are **allowed**; an empty list allows none. May list [`offline_access`](/concepts/authorization/scope#offline-access) only if the client's `allowed-grant-types` lists `refresh_token`: a client whose list, written here or inherited from its template, holds `offline_access` without that grant type is refused at startup. | NO                   |
| ```audience```                         | string          | The [audience](/concepts/clients/audience) this client belongs to. Determines the [consent](/concepts/authorization/consent) a `first-party` client shares, the one a `third-party` client's own is given in, and the `aud` claim in access tokens. Can be inherited from a [client template](#templates-clients-id).                                                       | **YES**              |
| ```default-scopes```                   | array of string | List of scopes that will be requested if the ```scope``` parameter is left out of the authorization request. May list [`offline_access`](/concepts/authorization/scope#offline-access) on the same terms as `allowed-scopes`. | NO                   |
| ```uris```                             | map of string   | Named URIs for this client, usable as `${client.uris.<key>}` templates in `allowed-redirect-uris`, `return-uri`, `allowed-return-uris` and `allowed-post-logout-redirect-uris`. Useful for defining base URLs once and referencing them in several URLs.                                                 | NO                   |
| ```allowed-redirect-uris```            | array of string | A list of URIs where the client is allowed to ask the redirection of the end-user at the end of the OAuth2 authorize grant flow. See [this section](#clients-id-allowed-redirect-uris) for more details. Serves authorizations only: it is never read for the URL a flow the client starts returns the end-user to, which `return-uri` and `allowed-return-uris` declare.                                                            | Conditional          |
| ```return-uri```                       | string          | The URL a flow the client starts for one of its end-users outside an authorization — an [MFA enrollment](/reference/api/client#start-mfa-enrollment) or a [provider link](/reference/api/client#provider-linking), whether the client or an administrator starts it — returns the end-user to, however it ends, when the request starting it names no `return_uri`. Without it, every such request must name a `return_uri` listed in `allowed-return-uris`. Must be absolute; accepts the same [`${...}` placeholders](#template-support) as redirect URIs. Never receives an authorization code. | NO                   |
| ```allowed-return-uris```              | array of string | The other URLs a request starting such a flow may name as its `return_uri`, compared with the same [exact string matching](#exact-string-matching) as redirect URIs. Must be absolute; accepts the same [`${...}` placeholders](#template-support). Kept apart from `allowed-redirect-uris`: neither list is read for the other. | NO                   |
| ```allowed-post-logout-redirect-uris``` | array of string | The URLs a [logout](/reference/security#logout) may send the end-user back to once they are signed out, as its `post_logout_redirect_uri`, compared with the same [exact string matching](#exact-string-matching) as redirect URIs. Accepts the same [`${...}` placeholders](#template-support). Kept apart from `allowed-redirect-uris` and `allowed-return-uris`: no list is read for another. Refused when `authorization_code` is not allowed, since such a client is never issued an ID token. | NO<br>```[]``` |
| ```receivers```                        | array of string | Ids of the [receivers](/concepts/clients/client#receivers) this client's callbacks are sent to, each declared under [`receivers`](/reference/configuration/receiver) and listed once. Each receives every callback it declares, for this client, and at most one of them may declare `authorization`, and at most one `shared-signals`. When absent, the template's list; a list written here replaces the template's whole, and `[]` references none. | NO                   |
| ```webhooks```                         | object          | What this client's authorizations do when its receiver of `authorization` fails. See [this section](#clients-id-webhooks-authorization) for details.                                                                                                                | NO                   |

### ```clients.<id>.allowed-grant-types```

Every client must declare at least one grant type. The server rejects any client configuration without
`allowed-grant-types` at startup.

Supported values:

| Value                | Description                                                                                                                                          |
|----------------------|------------------------------------------------------------------------------------------------------------------------------------------------------|
| `authorization_code` | Enables the [authorization code flow](/reference/oauth2_compatibility). The client can redirect end-users to the authorize endpoint.                 |
| `refresh_token`      | Allows the client to be issued a refresh token when it asks for the [`offline_access`](/concepts/authorization/scope#offline-access) scope, and to exchange it for new tokens. Requires `authorization_code` to also be present. |
| `client_credentials` | Allows the client to authenticate directly using its own credentials, without an end-user. Only available to confidential clients (`public: false`). |

**Constraints:**

- `refresh_token` cannot be used without `authorization_code`. The server rejects this combination at startup.
- When `authorization_code` is **not** in the allowed grant types, the authorize endpoint rejects the client, and
  neither `allowed-redirect-uris` nor `allowed-post-logout-redirect-uris` may be configured.
- When `refresh_token` is **not** in the allowed grant types, no refresh token is issued in the authorization code flow
  response, `offline_access` may not be listed in the client's `allowed-scopes` or `default-scopes`, its own or
  inherited from its template, and, where neither the client nor its template sets `allowed-scopes`, an
  `offline_access` the client requests is
  [dropped from the scopes granted](/concepts/authorization/scope#when-no-refresh-token-can-be-issued).
- When `refresh_token` is in the allowed grant types, a refresh token is issued only to an authorization granted
  `offline_access`, and only while [`auth.token.refresh-enabled`](/reference/configuration/authorization#auth-token) is
  `true`.

### ```clients.<id>.allowed-redirect-uris```

Clients that support the `authorization_code` grant type must declare at least one redirect URI. The server rejects
the configuration at startup if `allowed-redirect-uris` is missing when `authorization_code` is allowed, or if
`allowed-redirect-uris` is present when `authorization_code` is not allowed.

#### Exact string matching

As required by [OAuth 2.1](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1#section-7.5.3), redirect URIs
are compared using **exact string matching** — no prefix matching, pattern matching, or normalization is applied.

For native applications using loopback redirects, the port component is ignored when the host is `127.0.0.1` or
`[::1]` and the scheme is `http` or `https`, as recommended by
[RFC 8252](https://datatracker.ietf.org/doc/html/rfc8252). This exception does **not** apply to `localhost` or to
custom-scheme URIs.

#### Template support

Redirect URIs support `${...}` placeholders that are resolved at startup:

| Template               | Description                                                 |
|------------------------|-------------------------------------------------------------|
| `${urls.root}`         | The root URL of the authorization server.                   |
| `${client.uris.<key>}` | A named URI defined in the client's `uris` map (see above). |

Example configuration:

```yaml
clients:
  admin:
    uris:
      app: https://admin.example.com
    allowed-redirect-uris:
      - "${urls.root}/admin/callback"
      - "${client.uris.app}/callback"

  mobile:
    uris:
      app: myapp://
    allowed-redirect-uris:
      - "${client.uris.app}callback"
```

### ```clients.<id>.webhooks.authorization```

When one of the client's [`receivers`](#clients-id) declares the `authorization` callback, SympAuthy asks that
receiver which grantable scopes to grant instead of evaluating scope granting rules.
See [User Authorization](/concepts/authorization/user_authorization#delegating-to-a-third-party-through-webhook)
for how the webhook fits into the authorization flow and [Authorization Webhook](/integrate/beyond_sign_in/authorization_webhook) for
the full protocol specification (request format, response format, signature verification). The URL called and the
secret the request is signed with are the receiver's, under [`receivers.<id>`](/reference/configuration/receiver).

| Key          | Type   | Description                                                                                                                                                                                                                                                                                                                                                       | Required<br>Default  |
|--------------|--------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|----------------------|
| `on-failure` | string | Behaviour when the receiver is unreachable, does not answer within its timeout, answers anything but a `2xx` carrying the [expected response](/integrate/beyond_sign_in/authorization_webhook#response), or its breaker is open. `deny-all` (default): all grantable scopes are denied, `openid` and `offline_access` aside. `fallback-to-rules`: scope granting rules are evaluated as if no webhook were configured. Accepted only where one of the client's receivers declares `authorization`; a template that writes no `receivers` may set it for every client using it. | NO<br>```deny-all``` |

Example:

```yaml
clients:
  my-app:
    receivers:
      - my-app-backend
    webhooks:
      authorization:
        on-failure: deny-all
```

### Removing a client

**A [grant](/concepts/grants/grant) does not outlive its client.** When a client is no longer in the configuration, every
unexpired token of every grant opened for it is refused with **401** `grant.client_disabled`, on every API surface and
on `/api/openid/userinfo` alike. The configuration is read at startup, so the removal takes effect when the server
restarts.

The grants are **refused, not revoked**: nothing is written to them. Re-declaring the same `<id>` therefore serves
their unexpired tokens again, refresh tokens included. To end them for good, [revoke the
grants](/reference/api/admin#revoke-grants) by the client's identifier, which works whether or not the configuration
still declares it — see [a grant does not outlive its client](/concepts/grants/grant#a-grant-does-not-outlive-its-client).

## ```templates.clients.<id>```

Client templates provide default field values that are inherited by clients. A template named `default` is auto-applied to every client that does not declare a `template` field. Custom templates (any name other than `default`) must be explicitly referenced by a client via its `template` field.

When a client references a custom template, the `default` template is **not** applied — only the referenced template's values are used as defaults.

Fields set directly on a client always override the corresponding template value.

A template sets no `display-name`, and one that writes it is refused at startup: a template is shared by several
clients, and a name they all carried would tell none of them apart. It sets no `kind` either: each client states its
own, since a kind several clients inherited would decide whom a person's data reaches without anyone stating it.

| Key                         | Type            | Description                                                           | Required<br>Default |
|-----------------------------|-----------------|-----------------------------------------------------------------------|---------------------|
| ```<id>```                  | string          | Unique identifier of the template. Use `default` for the auto-applied template. | **YES**             |
| ```audience```              | string          | Default [audience](/concepts/clients/audience) for clients using this template.        | NO                  |
| ```authorization-flow```    | string          | Default authorization flow identifier.                                | NO                  |
| ```public```                | boolean         | Default value for the client's `public` field.                        | NO                  |
| ```uris```                  | map of string   | Default named URIs, usable as `${client.uris.<key>}` in redirect and return URLs. | NO                  |
| ```allowed-grant-types```   | array of string | Default list of allowed grant types.                                  | NO                  |
| ```allowed-redirect-uris``` | array of string | Default list of allowed redirect URIs.                                | NO                  |
| ```return-uri```            | string          | Default `return-uri`. A client's own value replaces it.               | NO                  |
| ```allowed-return-uris```   | array of string | Default `allowed-return-uris`. A client's own list replaces it whole. | NO                  |
| ```allowed-post-logout-redirect-uris``` | array of string | Default `allowed-post-logout-redirect-uris`. A client's own list replaces it whole; a client not allowed `authorization_code` takes none. | NO |
| ```allowed-scopes```        | array of string | Default list of allowed scopes. May list `offline_access` whatever the template's own `allowed-grant-types`, since a client built from it may name its own; a client inheriting the list while not allowed `refresh_token` is refused at startup. | NO                  |
| ```default-scopes```        | array of string | Default list of scopes requested when the `scope` parameter is left out. May list `offline_access` on the same terms as `allowed-scopes`. | NO                  |
| ```receivers```             | array of string | Default [`receivers`](#clients-id) for clients using this template. A client's own list replaces it whole. | NO                  |
| ```webhooks```              | object          | Default [`webhooks.authorization.on-failure`](#clients-id-webhooks-authorization) for clients using this template. | NO                  |

**Constraints:**

- The `default` template is auto-applied when no `template` key is set on a client. It **cannot** be referenced explicitly via the `template` directive.
- When a client references a custom template, only that template is applied — `default` is skipped.

**Example:**

```yaml
templates:
  clients:
    default:
      audience: my-app
      allowed-grant-types:
        - authorization_code
        - refresh_token
      default-scopes:
        - openid
        - offline_access # a refresh token is issued only to an authorization granted it
        - profile

    spa:
      audience: my-app
      public: true
      allowed-grant-types:
        - authorization_code
        - refresh_token

clients:
  admin:
    # No template key — inherits from templates.clients.default
    kind: first-party # never inherited from a template
    secret: "admin-secret"
    allowed-redirect-uris:
      - "https://admin.example.com/callback"

  frontend:
    template: spa
    kind: first-party
    # Inherits from templates.clients.spa (default template is NOT applied)
    allowed-redirect-uris:
      - "https://app.example.com/callback"
```
