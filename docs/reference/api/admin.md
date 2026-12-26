# Admin API

The Admin API provides endpoints for administering the SympAuthy authorization server, including client management,
user administration, access control, and monitoring. This API is intended for operators and internal tooling, not for
end-user-facing applications.

All Admin API endpoints are under `/api/v1/admin/` and require authentication with appropriate admin scopes.

## Admin Environment

SympAuthy provides a dedicated `admin` [Micronaut environment](/reference/configuration/environments) that
pre-configures everything needed to use the Admin API:

- An `admin` [audience](/concepts/clients/audience) that admin scopes are bound to
- All admin scopes listed in the [Admin Scopes](#admin-scopes) table below, restricted to the `admin` audience
- A default `admin` client, named `Admin`, in the `admin` audience, whose `allowed-scopes` and `default-scopes` both
  hold `openid`, `profile`, [`offline_access`](/concepts/authorization/scope#offline-access) and every admin scope. An
  administration application signing in through it without naming a `scope` asks for all of them, so it is issued a
  refresh token — while [`auth.token.refresh-enabled`](/reference/configuration/authorization#auth-token) is `true`,
  the default — and renews its tokens until that refresh token expires

To activate the admin environment, include `admin` in the `MICRONAUT_ENVIRONMENTS` variable:

```
MICRONAUT_ENVIRONMENTS=default,mail,admin
```

The default admin client is a [public client](/concepts/clients/client#confidential-and-public-clients) that
uses [PKCE](/reference/security#pkce-proof-key-for-code-exchange) instead of a client secret.
Everything is ready out of the box — no secret to configure.

> You can also configure admin access manually without using the `admin` environment. Set
> [`admin.audience`](/reference/configuration/admin) to an existing audience, add the desired admin scopes,
> with `openid`, to a client's `allowed-scopes` in the [configuration](/reference/configuration/client), and ensure the
> client belongs to the same audience. A request naming a scope its `allowed-scopes` does not list is refused with
> `invalid_scope`. For the client to renew its tokens, also list `offline_access` there and `refresh_token` in its
> `allowed-grant-types`. Mark the client as a
> [public client](/concepts/clients/client#confidential-and-public-clients) to use PKCE. This is useful if
> you need multiple admin clients with different permission levels.

## Admin Scopes

Admin scopes follow the naming convention `admin:{domain}:{action}`, providing fine-grained control so operators can
grant only the minimum necessary privileges.

| Scope                       | Description                                                                |
|-----------------------------|----------------------------------------------------------------------------|
| `admin:config:read`         | List and view configuration resources (audiences, clients, claims, scopes) |
| `admin:consent:read`        | View consents                                                              |
| `admin:consent:write`       | Revoke consents, and with each the grants opened under it                  |
| `admin:grants:read`         | List and view [grants](/concepts/grants/grant)                                  |
| `admin:grants:write`        | Revoke [grants](/concepts/grants/grant)                                         |
| `admin:interactive-flow-sessions:read` | Read the [interactive flow](/concepts/authentication/interactive_flow) sessions currently in flight, and the places each one was driven from |
| `admin:invitations:read`    | List and view [invitations](/concepts/accounts/invitation), with the identifier claims of who created, revoked and signed up with each |
| `admin:invitations:write`   | Create and revoke [invitations](/concepts/accounts/invitation), a revocation answering the same people |
| `admin:users:read`          | List and view users and their MFA methods                                  |
| `admin:users:write`         | Create, update, disable, enable users; revoke MFA methods, start MFA enrollment, and start a provider link |
| `admin:users:delete`        | Delete users (separated for GDPR sensitivity)                              |

The `admin:users:delete` scope is intentionally separated from `admin:users:write` because user deletion is an
irreversible operation with GDPR implications and should require explicit authorization.

## Authentication

All Admin API endpoints require authentication using an OAuth 2.1 access token belonging to **an administrator**: an
end-user who signed in through the authorization code grant of a client of the admin
[audience](/concepts/clients/audience), and was granted the admin scope the operation names. It is not a client acting on its
own behalf — there is no `client_credentials` token that reaches this API.

Which end-users become administrators is a
[scope granting rule](/concepts/authorization/user_authorization#scope-granting-rules). The `admin` environment ships one that
grants every admin scope to an end-user whose `is_sympauthy_admin` claim is `true`, and a bootstrap invitation that
sets that claim for the first administrator.

### Obtaining an Access Token

The admin client is a [public client](/concepts/clients/client#confidential-and-public-clients), so the exchange is secured
by [PKCE](/reference/security#pkce-proof-key-for-code-exchange) rather than by a client secret. Obtain the token the way
any public client does:

**Step 1**: Generate a PKCE code verifier and challenge

Before starting the authorization, generate a random `code_verifier` and compute the challenge:

```
code_challenge = BASE64URL(SHA256(code_verifier))
```

**Step 2**: Send the administrator through the Authorization Endpoint

```
GET /api/oauth2/authorize
    ?response_type=code
    &client_id=YOUR_ADMIN_CLIENT_ID
    &redirect_uri=YOUR_REDIRECT_URI
    &scope=openid+offline_access+admin:users:read
    &state=YOUR_STATE
    &code_challenge=YOUR_CODE_CHALLENGE
    &code_challenge_method=S256
```

The administrator signs in through the [interactive flow](/concepts/authentication/interactive_flow), and the browser comes back to
`redirect_uri` with an authorization `code`.

**Step 3**: Exchange the code at the Token Endpoint

**Endpoint**: `/api/oauth2/token`

**Method**: POST

**Request Format**:

```
POST /api/oauth2/token
Content-Type: application/x-www-form-urlencoded

grant_type=authorization_code
&code=THE_AUTHORIZATION_CODE
&client_id=YOUR_ADMIN_CLIENT_ID
&code_verifier=YOUR_CODE_VERIFIER
```

> When using the `admin` Micronaut environment, the default admin client ID is pre-configured, and its allowed grant
> types are `authorization_code` and `refresh_token` only. No client secret is needed — PKCE secures the exchange.
> The response carries a `refresh_token` only where the authorization was granted
> [`offline_access`](/concepts/authorization/scope#offline-access). The example above asks for it. A request naming no `scope` is
> granted it through the client's `default-scopes`; one naming its own `scope` without `offline_access` is issued no
> refresh token.
> An authorization code is spent once: a second exchange of the same code is refused and
> [revokes the grant the first one was issued under](/reference/security#authorization-code-security).

**Response Format**:

```json
{
  "access_token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "Bearer",
  "expires_in": 3600,
  "refresh_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "id_token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...",
  "scope": "openid offline_access admin:users:read"
}
```

**Step 4**: Use the access token in Admin API requests

Include the access token in the `Authorization` header, under the scheme its `token_type` names. A token issued with
`token_type: "bearer"` is sent as a bearer token:

```http
GET /api/v1/admin/users
Authorization: Bearer eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...
```

A token issued with `token_type: "DPoP"` is
[bound to the key the client signed its proof with](/reference/security#dpop-demonstrating-proof-of-possession). It is
sent under the `DPoP` scheme, with a new proof in the `DPoP` header on every request, and is refused if sent as a
bearer token — even beside a valid proof:

```http
GET /api/v1/admin/users
Authorization: DPoP eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...
DPoP: eyJ0eXAiOiJkcG9wK2p3dCIsImFsZyI6IkVTMjU2IiwiandrIjp7...
```

### Authorization

Each Admin API endpoint requires a specific admin scope. The access token must include the scope required by the
endpoint being called.

- If no access token is sent: **401 Unauthorized** (`unauthorized`)
- If a token is sent but cannot be accepted: **401 Unauthorized** with the code saying why — see
  [Why an access token is refused](/reference/api/client#why-an-access-token-is-refused)
- If the token is valid but lacks the required scope: **403 Forbidden** (`forbidden`)

The required scope for each endpoint is documented in the [Endpoints](#endpoints) section below.

### Error format

When a request to one of this API's `/api/v1/admin/...` endpoints fails, it responds with a JSON error object
containing the HTTP `status`, a stable machine-readable `error_code`, a user-facing `description`, and — only when the
`print-details-in-error` feature is enabled on the server — a technical `details` message. Each failure case in this
page is listed by its `error_code` and `description`.

> A failed request to `/api/oauth2/token` — where the access token is obtained — answers a different body: the one
> [RFC 6749 section 5.2](https://datatracker.ietf.org/doc/html/rfc6749#section-5.2) defines, naming the code `error`
> and the text `error_description`, with no `status` and no `error_code`. See
> [Error Responses](/reference/oauth2_compatibility#error-responses).

The following errors may be returned by any endpoint:

| Error code              | Status | Description                                                                    |
|-------------------------|--------|--------------------------------------------------------------------------------|
| `unauthorized`          | 401    | The access to this resource is protected. Please authenticate before retrying. |
| `forbidden`             | 403    | The access token does not include the required scope to access this resource.  |
| `parameter.malformed`   | 400    | A parameter cannot be read as the type the operation expects.                  |
| `parameter.missing`     | 400    | A required parameter was not carried by the request.                           |
| `not_found`             | 404    | The resource you are looking for is not available on this authorization server. |
| `method.unsupported`    | 405    | The route does not answer the request's method.                                |
| `accept.unsupported`    | 406    | The operation answers with none of the media types the request accepts.         |
| `internal_server_error` | 500    | Internal server error.                                                         |

An endpoint taking a JSON body may also answer:

| Error code              | Status | Description                                                                     |
|-------------------------|--------|---------------------------------------------------------------------------------|
| `body.malformed`        | 400    | The body is not JSON, or a property in it is missing or holds a value of the wrong type. |
| `body.missing`          | 400    | The operation takes a body and the request carried none.                        |
| `body.too_large`        | 413    | The body is larger than this server is configured to accept.                    |
| `content_type.unsupported` | 415 | The operation does not read a body of the request's content type.               |

A request carrying an access token this server will not accept is answered **401 Unauthorized** with the code saying
why — `jwt.expired`, `grant.revoked`, `grant.client_disabled` and the rest are listed under
[Why an access token is refused](/reference/api/client#why-an-access-token-is-refused), and they hold on this surface
too. A request presenting a DPoP-bound access token, or presenting one under the `DPoP` scheme, may also be answered
**401 Unauthorized** with one of these errors. The proof is checked as
[Security](/reference/security#dpop-demonstrating-proof-of-possession) describes.

| Error code                    | When                                                                                                 |
|-------------------------------|------------------------------------------------------------------------------------------------------|
| `dpop.bound_token_as_bearer`  | The access token is bound to a DPoP key and is sent as `Authorization: Bearer`.                      |
| `dpop.unbound_token`          | The access token is sent as `Authorization: DPoP` and is bound to no DPoP key.                       |
| `dpop.missing_header`         | The access token is sent as `Authorization: DPoP` with no `DPoP` header.                             |
| `dpop.multiple_headers`       | The `DPoP` header is sent more than once.                                                            |
| `dpop.malformed`              | The `DPoP` header is not a signed JWT.                                                               |
| `dpop.invalid_type`           | The `typ` of the proof is not `dpop+jwt`.                                                            |
| `dpop.unsupported_algorithm`  | The proof is signed with an algorithm `dpop_signing_alg_values_supported` does not list.             |
| `dpop.private_key_in_header`  | The `jwk` of the proof holds a private key.                                                          |
| `dpop.invalid_signature`      | The proof does not verify against its `jwk`.                                                         |
| `dpop.missing_claims`         | The proof has no `jwk`, `jti`, `htm`, `htu` or `iat`.                                                |
| `dpop.invalid_htm`            | `htm` is not the method of the request.                                                              |
| `dpop.invalid_htu`            | `htu` is not the URL of the request, as the server's configured root names it.                       |
| `dpop.expired`                | `iat` is more than 60 seconds away from the time of the request.                                     |
| `dpop.invalid_ath`            | `ath` is missing or is not the hash of the access token.                                             |
| `dpop.mismatching_key`        | The proof is signed with another key than the one the access token is bound to.                      |

Endpoints returning a collection may return additional errors. See [Collections](#collections).

### Date and time format

Every date and time this API publishes is ISO-8601 with no zone, because the server runs in UTC and every timestamp it
holds is UTC — `2026-01-15T14:30:00`, never `2026-01-15T14:30:00Z`. A field holding no value is absent from the
response rather than published as `null`.

## Collections

**Every endpoint of the Admin API that returns a collection follows the
[collection grammar](/reference/api/collections)**: `page` and `size` to read a page, `sort` to order it, `q` to search
it, and `{field}` or `{field}.{operator}` to filter it. That page holds the operators, the paging bounds, the
[error codes](/reference/api/collections#errors) and the format of the capability document.

Each listing publishes what it accepts at `capabilities` under its own path — for instance
`/api/v1/admin/users/capabilities` — gated by the same scope as the listing, and built from this deployment's own
configuration. The fields each listing offers are named with it below.

## Endpoints

> **Work in progress** — [Create User](#create-user), [Update User](#update-user), [Disable User](#disable-user),
> [Enable User](#enable-user), [Delete User](#delete-user) and [Reset Password](#reset-password) are planned but not
> yet implemented: the server answers none of them, and their paths and response formats are preliminary and may
> change. Every other endpoint below is implemented.

### Client Management

Endpoints for viewing configured client applications. Since clients are defined in configuration files
(not in a database), these endpoints expose them as read-only resources. Client secrets are never included
in responses. Requires the `admin:config:read` scope.

#### List Clients

**Path**: `/api/v1/admin/clients`

**Method**: GET

**Authentication**: Access token with `admin:config:read` scope

**Purpose**: Retrieves a paginated list of all configured client applications.

**Query Parameters**:

- `page`, `size`, `sort`, `q` and every filter criterion — see [Collections](#collections)

**Fields**:

| Field | Type | Sortable | Searchable |
|---|---|---|---|
| `audience_id` | `enum` — the audiences this deployment configures | Yes | — |
| `id` | `string` | — | Yes |
| `public` | `boolean` | Yes | — |


**Default order**: by client identifier, ascending.

**Response Format**:

```json
{
  "clients": [
    {
      "client_id": "my-app",
      "display_name": "My App",
      "type": "public",
      "audience_id": "my-audience",
      "allowed_redirect_uris": [
        "https://my-app.com/callback"
      ]
    }
  ],
  "page": 0,
  "size": 20,
  "total": 1
}
```

**Properties**:

- `clients`: Array of client records
    - `client_id`: Unique identifier of the client, as defined in configuration
    - `display_name`: The [`display-name`](/reference/configuration/client) the configuration gives the client. Absent
      when it gives none
    - `type`: Type of the client as defined by
      the [OAuth 2.1 specification](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1-12#section-2.1).
      Possible values: `"public"` | `"confidential"`
    - `audience_id`: The [audience](/concepts/clients/audience) the client belongs to
    - `allowed_redirect_uris`: Redirect URIs the client is allowed to use during authorization. Empty when the client
      may not use the `authorization_code` grant
- `page`: Current page number
- `size`: Number of results per page
- `total`: Total number of clients

The scopes, grant types, flow and webhook of a client are on [Get Client Details](#get-client-details).

**Use Cases**:

- Admin dashboard listing all registered clients and their permissions
- Verifying which scopes and redirect URIs are configured for a specific client
- Auditing client configurations without accessing configuration files directly

---

#### Get Client Details

**Path**: `/api/v1/admin/clients/{client_id}`

**Method**: GET

**Authentication**: Access token with `admin:config:read` scope

**Purpose**: Retrieves details for a specific client.

**Path Parameters**:

- `client_id`: Unique identifier of the client

**Response Format**:

`200 OK`:

```json
{
  "client_id": "my-app",
  "display_name": "My App",
  "type": "public",
  "kind": "first_party",
  "audience_id": "my-audience",
  "allowed_grant_types": [
    "authorization_code",
    "refresh_token"
  ],
  "authorization_flow_id": "default",
  "allowed_scopes": [
    "openid",
    "profile"
  ],
  "default_scopes": [
    "openid"
  ],
  "allowed_redirect_uris": [
    "https://my-app.com/callback"
  ],
  "return_uri": "https://my-app.com/account/security",
  "allowed_return_uris": [
    "https://my-app.com/onboarding"
  ],
  "allowed_post_logout_redirect_uris": [
    "https://my-app.com/signed-out"
  ],
  "receivers": [
    {
      "id": "my-app-backend",
      "url": "https://my-app.com/sympauthy/authorize",
      "callbacks": [
        "authorization",
        "backchannel_logout"
      ],
      "backchannel_logout": {
        "uri": "https://my-app.com/sympauthy/backchannel-logout"
      }
    },
    {
      "id": "risk-platform",
      "callbacks": [
        "shared_signals"
      ],
      "shared_signals": {
        "endpoint": "https://risk.example.com/ssf/events",
        "events": [
          "https://schemas.openid.net/secevent/caep/event-type/credential-change"
        ]
      }
    }
  ],
  "on_failure": "deny_all"
}
```

**Errors**:

| Error code | Description |
|------------|-------------|
| `not_found` | The resource you are looking for is not available on this authorization server. |

**Properties**:

- `client_id`: Unique identifier of the client, as defined in configuration
- `display_name`: The [`display-name`](/reference/configuration/client) the configuration gives the client. Absent when
  it gives none
- `type`: Type of the client as defined by
  the [OAuth 2.1 specification](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1-12#section-2.1). Possible
  values: `"public"` | `"confidential"`
- `kind`: Whose [consent](/concepts/authorization/consent#who-shares-a-consent) the client acts under, as its
  [`kind`](/reference/configuration/client#clients-id) declares it. Possible values: `"first_party"`, sharing the
  consent of its audience's first-party clients | `"third_party"`, consented to on its own and always asked
- `audience_id`: The [audience](/concepts/clients/audience) the client belongs to
- `allowed_grant_types`: Grant types the client may use: `authorization_code`, `refresh_token`, `client_credentials`
  and `urn:ietf:params:oauth:grant-type:token-exchange`
- `authorization_flow_id`: The [authorization flow](/reference/configuration/authorization#flows-id) an end-user goes
  through to authorize the client. Absent when the configuration names none, and the default flow is used
- `allowed_scopes`: Scopes the client is allowed to request. Absent when the configuration does not restrict them, and
  the client may request every scope
- `default_scopes`: Scopes the client is given when its authorization request names none
- `allowed_redirect_uris`: Redirect URIs the client is allowed to use during authorization. Empty when the client may
  not use the `authorization_code` grant
- `return_uri`: The [`return-uri`](/reference/configuration/client) an MFA enrollment or a provider link started for
  the client returns the end-user to when the request starting it names none. Absent when the configuration gives
  none
- `allowed_return_uris`: The other URLs a request starting such a flow may name as its `return_uri`. Empty when the
  configuration lists none
- `allowed_post_logout_redirect_uris`: The URLs a [logout](/reference/security#logout) may send the end-user back to.
  Empty when the configuration lists none, and every logout of the client is then refused
- `receivers`: The [receivers](/concepts/clients/client#receivers) the client's callbacks are sent to, written on the client
  or inherited from its template, each with:
    - `id`: The receiver's identifier
    - `callbacks`: The callbacks it receives, one or more of `authorization`, `backchannel_logout` and
      `shared_signals` — the configuration's `backchannel-logout` and `shared-signals`, spelled with an underscore as
      every value of this API is
    - `url`: Where the `authorization` callback is sent, with `${urls.root}` resolved. Absent unless `callbacks`
      holds `authorization`
    - `backchannel_logout`: An object whose `uri` is where [logout tokens](/reference/security#backchannel-logout) are
      posted. Absent unless `callbacks` holds `backchannel_logout`
    - `shared_signals`: An object whose `endpoint` is where [Shared Signals events](/reference/security#shared-signals)
      are pushed, and whose `events` lists the URIs of the event types pushed — every one when the configuration lists
      none. Absent unless `callbacks` holds `shared_signals`

  The receiver's `secret` and its `shared-signals.authorization-header` are never returned. Empty when the client references none
- `on_failure`: What the client's authorizations do when its receiver of `authorization`, the
  [authorization webhook](/integrate/beyond_sign_in/authorization_webhook), fails: `deny_all` or `fallback_to_rules`, the
  configuration's `deny-all` and `fallback-to-rules`. Absent unless one of `receivers` receives `authorization`

**Use Cases**:

- Admin dashboard listing all registered clients and their permissions
- Verifying which scopes and redirect URIs are configured for a specific client
- Auditing client configurations without accessing configuration files directly

---

### Claim Management

Endpoints for viewing configured claims. Since claims are defined in configuration files
(not in a database), these endpoints expose them as read-only resources — following the same pattern as
[Client Management](#client-management). Every configured claim is returned, of either
[kind](/concepts/claims/kinds#two-kinds-of-claim) and whichever half of the specification its name comes from.
Requires the `admin:config:read` scope.

#### List Claims

**Path**: `/api/v1/admin/claims`

**Method**: GET

**Authentication**: Access token with `admin:config:read` scope

**Purpose**: Retrieves a paginated list of all configured claims (OpenID Connect and custom).

**Query Parameters**:

- `page`, `size`, `sort`, `q` and every filter criterion — see [Collections](#collections)

**Fields**:

| Field | Type | Sortable | Searchable |
|---|---|---|---|
| `audience_id` | `enum` — the audiences this deployment configures | Yes | — |
| `data_type` | `enum` — `boolean`, `date`, `email`, `json`, `locale`, `number`, `phone_number`, `string`, `timezone` | Yes | — |
| `enabled` | `boolean` | Yes | — |
| `generated` | `boolean` | Yes | — |
| `group` | `enum` — the standard groups `identity`, `about`, `contact`, `links`, `address`, `locale`, then each group this deployment declares | Yes | — |
| `id` | `string` | — | Yes |
| `kind` | `enum` — `personal`, `application` | Yes | — |
| `origin` | `enum` — `openid`, `custom` | Yes | — |
| `required` | `boolean` | Yes | — |


`audience_id`, `group` and `kind` may be absent from a claim, so all three also admit `is_null`.

**Default order**: `-enabled` — enabled claims first.

**Response Format**:

```json
{
  "claims": [
    {
      "id": "email",
      "type": "string",
      "origin": "openid",
      "kind": "personal",
      "enabled": true,
      "required": true,
      "identifier": true,
      "published_in": [
        "id_token",
        "userinfo",
        "discovery"
      ],
      "published_in_when_requested": []
    },
    {
      "id": "name",
      "type": "string",
      "origin": "openid",
      "kind": "personal",
      "enabled": true,
      "required": false,
      "identifier": false,
      "group": "identity",
      "published_in": [
        "id_token",
        "userinfo",
        "discovery"
      ],
      "published_in_when_requested": []
    },
    {
      "id": "custom_department",
      "type": "string",
      "origin": "custom",
      "kind": "application",
      "enabled": true,
      "required": false,
      "identifier": false,
      "allowed_values": [
        "Engineering",
        "Marketing",
        "Sales"
      ],
      "published_in": [
        "access_token",
        "introspection"
      ],
      "published_in_when_requested": [
        "userinfo"
      ]
    }
  ],
  "page": 0,
  "size": 20,
  "total": 3
}
```

**Properties**:

- `claims`: Array of claim records
    - `id`: Unique claim identifier, as defined in configuration
    - `type`: The claim's [data type](/concepts/claims/#what-a-claim-can-hold). Possible values: `"boolean"` | `"date"` | `"email"` | `"json"` | `"locale"` | `"number"` | `"phone_number"` | `"string"` | `"timezone"`
    - `origin`: Where the claim is defined. Possible values: `"openid"` (OpenID Connect specification) | `"custom"` (defined by the operator in configuration)
    - `kind`: Whose the claim's value is, as configured with [`kind`](/reference/configuration/claim#claims-id-kind). Possible values: `"personal"` (the person's, collected from them and written by a client only within its own audience) | `"application"` (an application's, which a backend answers for and the person is never asked to type). Null for a claim this server generates, which is nobody's to write
    - `enabled`: Whether this claim is in use. A disabled claim is collected, written, read and published nowhere — it is still listed here, and the values already collected for it are kept and served again if it is re-enabled
    - `required`: Whether the end-user must provide this claim to complete an authorization flow
    - `identifier`: Whether this claim is configured as an [identifier claim](/reference/configuration/authorization#auth), used for password login and, where [account merging](/concepts/authentication/#account-merging) is enabled, to find the account a provider sign-in belongs to
    - `allowed_values`: Array of accepted values. Absent when the claim accepts any value
    - A claim's [`max-size`](/reference/configuration/claim#claims-id) is not published
    - `group`: The [group](/concepts/claims/#claim-groups) the flow shows the claim under: one of the standard groups `"identity"` | `"about"` | `"contact"` | `"links"` | `"address"` | `"locale"`, or a group the configuration declares. Absent when the claim belongs to no group
    - `published_in`: Places this claim is [exposed in](/concepts/claims/#where-a-claim-is-exposed) for
      every authorization alike, as configured with
      [`published-in`](/reference/configuration/claim#claims-id-published-in). Possible values:
      `"id_token"` | `"userinfo"` | `"access_token"` | `"introspection"` — which carry the value — and
      `"discovery"`, which advertises the name in `claims_supported`. Empty when an enabled claim is
      exposed in none of them, which leaves it readable through this API and the
      [Client API](/reference/api/client) and carried by no token. **Always empty for a disabled claim**,
      whatever the configuration names, because a disabled claim is served nowhere
    - `published_in_when_requested`: Places this claim is exposed in **only for an authorization that
      [asked for it by name](/concepts/claims/#asking-for-a-claim-in-the-request)**, as configured with
      [`published-in-when-requested`](/reference/configuration/claim#claims-id-published-in-when-requested).
      Possible values: `"id_token"` | `"userinfo"`. Empty when the deployment opened neither to a request —
      and always empty for a disabled claim
- `page`: Current page number
- `size`: Number of results per page
- `total`: Total number of claims

**Use Cases**:

- Admin dashboard displaying all configured claims and their settings
- Auditing which claims are enabled and required without accessing configuration files
- Reviewing allowed values for claims with restricted inputs
- Reading where each claim is exposed without decoding a token

---

### Scope Management

Endpoints for viewing configured scopes. Since scopes are defined in configuration files or by SympAuthy itself
(not in a database), these endpoints expose them as read-only resources — following the same pattern as
[Client Management](#client-management) and [Claim Management](#claim-management). All three scope types
(consentable, grantable, client) are returned. Requires the `admin:config:read` scope.

#### List Scopes

**Path**: `/api/v1/admin/scopes`

**Method**: GET

**Authentication**: Access token with `admin:config:read` scope

**Purpose**: Retrieves a paginated list of all configured scopes (OpenID Connect and custom, across all three types).

**Query Parameters**:

- `page`, `size`, `sort`, `q` and every filter criterion — see [Collections](#collections)

**Fields**:

| Field | Type | Sortable | Searchable |
|---|---|---|---|
| `audience_id` | `enum` — the audiences this deployment configures | Yes | — |
| `enabled` | `boolean` | Yes | — |
| `scope` | `string` | — | Yes |
| `type` | `enum` — `consentable`, `grantable`, `client` | Yes | — |


`audience_id` may be absent from a scope, so it also admits `is_null`.

**Default order**: by scope, ascending.

**Response Format**:

```json
{
  "scopes": [
    {
      "id": "openid",
      "type": "grantable",
      "origin": "openid",
      "enabled": true
    },
    {
      "id": "profile",
      "type": "consentable",
      "origin": "openid",
      "enabled": true,
      "claims": [
        "name",
        "family_name",
        "given_name",
        "middle_name",
        "nickname",
        "preferred_username",
        "picture",
        "website",
        "gender",
        "birthdate",
        "zoneinfo",
        "locale",
        "updated_at"
      ]
    },
    {
      "id": "admin:users:read",
      "type": "grantable",
      "origin": "system",
      "enabled": true
    },
    {
      "id": "users:read",
      "type": "client",
      "origin": "system",
      "enabled": true
    }
  ],
  "page": 0,
  "size": 20,
  "total": 4
}
```

**Properties**:

- `scopes`: Array of scope records
    - `id`: Unique scope identifier
    - `type`: Scope type. Possible values: `"consentable"` | `"grantable"` | `"client"`.
      See [Scope](/concepts/authorization/scope) for the meaning of each type
    - `origin`: Where the scope is defined. Possible values:
      `"oauth2"` (OAuth 2 specification) | `"openid"` (OpenID Connect specification) |
      `"system"` (defined by SympAuthy) | `"custom"` (defined by the operator in configuration)
    - `enabled`: Whether the scope is enabled
    - `claims` (consentable scopes only): Array of [claim](/concepts/claims/) identifiers
      protected by this scope. Omitted for grantable and client scopes
- `page`: Current page number
- `size`: Number of results per page
- `total`: Total number of scopes

**Use Cases**:

- Admin dashboard displaying all available scopes and their types
- Auditing which scopes are enabled and how they are categorized
- Reviewing which claims are protected by each consentable scope
- Filtering scopes by type to inspect admin, client, or user-facing permissions separately

---

### Audience Management

Endpoints for viewing configured [audiences](/concepts/clients/audience). Since audiences are defined in configuration files
(not in a database), these endpoints expose them as read-only resources — following the same pattern as
[Client Management](#client-management), [Claim Management](#claim-management), and
[Scope Management](#scope-management). Requires the `admin:config:read` scope.

#### List Audiences

**Path**: `/api/v1/admin/audiences`

**Method**: GET

**Authentication**: Access token with `admin:config:read` scope

**Purpose**: Retrieves a paginated list of all configured audiences.

**Query Parameters**:

- `page`, `size`, `sort`, `q` and every filter criterion — see [Collections](#collections)

**Fields**:

| Field | Type | Sortable | Searchable |
|---|---|---|---|
| `client_count` | `number` — how many clients belong to the audience | Yes | — |
| `id` | `string` | — | Yes |
| `invitation_enabled` | `boolean` | Yes | — |
| `sign_up_enabled` | `boolean` | Yes | — |
| `token_audience` | `string` | Yes | — |


**Default order**: by audience identifier, ascending.

**Response Format**:

```json
{
  "audiences": [
    {
      "audience_id": "my-app",
      "token_audience": "my-app",
      "first_party_consent": "automatic"
    }
  ],
  "page": 0,
  "size": 20,
  "total": 1
}
```

**Properties**:

- `audiences`: Array of audience records
    - `audience_id`: Unique identifier of the audience, as defined in the [configuration](/reference/configuration/audience)
    - `token_audience`: Value used as the [`aud`](https://datatracker.ietf.org/doc/html/rfc7519#section-4.1.3) claim in access and refresh tokens issued for clients belonging to this audience. Defaults to the audience identifier when not explicitly configured
    - `first_party_consent`: How the [consent](/concepts/authorization/consent) the audience's first-party clients share is
      obtained, as its [`first-party-consent`](/reference/configuration/audience#audiences-id) declares it.
      Possible values: `"automatic"`, without a page | `"prompted"`, on the
      [consent page](/concepts/authorization/consent#the-consent-page). A third-party client's consent is always asked
- `page`: Current page number
- `size`: Number of results per page
- `total`: Total number of audiences

**Use Cases**:

- Admin dashboard listing all configured audiences and their token audience values
- Verifying which `aud` claim value will appear in tokens for a given audience
- Auditing audience configurations without accessing configuration files directly

---

#### Get Audience Details

**Path**: `/api/v1/admin/audiences/{audienceId}`

**Method**: GET

**Authentication**: Access token with `admin:config:read` scope

**Purpose**: Retrieves details for a specific audience.

**Path Parameters**:

- `audienceId`: Unique identifier of the audience

**Response Format**:

`200 OK`:

```json
{
  "audience_id": "my-app",
  "token_audience": "my-app",
  "first_party_consent": "automatic"
}
```

**Errors**:

| Error code | Description |
|------------|-------------|
| `not_found` | The resource you are looking for is not available on this authorization server. |

**Properties**:

- `audience_id`: Unique identifier of the audience, as defined in the [configuration](/reference/configuration/audience)
- `token_audience`: Value used as the [`aud`](https://datatracker.ietf.org/doc/html/rfc7519#section-4.1.3) claim in access and refresh tokens issued for clients belonging to this audience. Defaults to the audience identifier when not explicitly configured
- `first_party_consent`: How the [consent](/concepts/authorization/consent) the audience's first-party clients share is
  obtained, as its [`first-party-consent`](/reference/configuration/audience#audiences-id) declares it. Possible
  values: `"automatic"`, without a page | `"prompted"`, on the [consent page](/concepts/authorization/consent#the-consent-page).
  A third-party client's consent is always asked

**Use Cases**:

- Verify the token audience value for a specific audience in an admin dashboard
- Confirm an audience exists and inspect its configuration
- Look up the `aud` claim value that will appear in tokens issued for a specific audience

---

### User Management

Endpoints for managing end-user accounts. Different operations require different scopes: `admin:users:read` for
read operations, and `admin:users:write` for modifications — today, an account's [MFA methods](#mfa-management)
and [provider links](#provider-links). `admin:users:delete` is meant for deleting an account, which no implemented endpoint does yet.

#### Create User

::: warning Not implemented
The server does not answer this endpoint yet. Its path and format are preliminary — see the note under
[Endpoints](#endpoints).
:::

**Path**: `/api/v1/admin/users`

**Method**: POST

**Authentication**: Access token with `admin:users:write` scope

**Purpose**: Creates a new user account. Useful for bulk provisioning and user migrations.

**Request Format**:

```json
{
  "claims": {
    "email": "user@example.com",
    "name": "Jane Doe",
    "given_name": "Jane",
    "family_name": "Doe"
  },
  "password": "initial-password"
}
```

**Response Format**:

```json
{
  "user_id": "550e8400-e29b-41d4-a716-446655440000",
  "claims": {
    "email": "user@example.com",
    "name": "Jane Doe",
    "given_name": "Jane",
    "family_name": "Doe"
  },
  "status": "enabled",
  "created_at": "2026-03-06T10:00:00"
}
```

**Properties**:

- `user_id`: Unique identifier assigned to the new user
- `claims`: Object containing the user's claims
- `status`: Account status (`enabled`)
- `created_at`: When the account was created

**Use Cases**:

- Bulk user provisioning from an external system
- User migration from another identity provider
- Creating service accounts

---

#### List Users

**Path**: `/api/v1/admin/users`

**Method**: GET

**Authentication**: Access token with `admin:users:read` scope

**Purpose**: Retrieves a paginated list of users. Filters on the account's own fields and on any claim this
deployment collects, searches across claim values, orders on any of them, and selects which claims to include in the
response.

**Query Parameters**:

- `page`, `size`, `sort`, `q` and every filter criterion — see [Collections](#collections)
- `claims` (optional): Comma-separated claim IDs to include in the response (default: all enabled claims). This
  selects what is published rather than what is kept, so it is not a filter criterion — it may name any enabled
  claim, a [`json`](/reference/configuration/claim#claims-id-type) one included, whose document comes back as an
  object under `claims`.

**Fields**:

| Field | Type | Sortable | Searchable |
|---|---|---|---|
| `created_at` | `date_time` | Yes | — |
| `id` | `uuid` | — | — |
| `last_authenticated_at` | `date_time` | Yes | — |
| `last_refreshed_at` | `date_time` | Yes | — |
| `status` | `enum` — `enabled`, `disabled` | Yes | — |

`last_authenticated_at` and `last_refreshed_at` are absent for a user who has never done either, so each also admits
`is_null`. They are how a dormant account is found: `last_authenticated_at.lt=2026-01-01T00:00:00` keeps the users
who have not signed in since, and leaves out those who never have, which `last_authenticated_at.is_null=true` asks
for.

In addition, **every enabled claim this deployment collects is a field of its own**, filterable, sortable and
searchable. A claim field takes the type of the claim's data type — so a `date` claim admits the ordered
operators and an `email` claim the text ones — enumerates the claim's allowed values where the configuration
restricts them, and admits `is_null` for users who have no value for it.

```
GET /api/v1/admin/users?status=enabled&email.contains=ana&created_at.gte=2026-01-01T00:00:00
```

Three kinds of claim are not offered as fields:

- a [generated claim](/concepts/claims/kinds#a-generated-claim);
- a [`json`](/reference/configuration/claim#claims-id-type) claim, which no criterion and no `q` reaches into;
- a claim whose identifier would collide with one of `id`, `status`, `created_at`, `last_authenticated_at`,
  `last_refreshed_at`, `page`, `size`, `sort`, `q` or `claims`.

Call `/api/v1/admin/users/capabilities` to discover the fields this deployment actually offers.

**Default order**: `created_at`, ascending.

**Response Format**:

```json
{
  "users": [
    {
      "user_id": "550e8400-e29b-41d4-a716-446655440000",
      "claims": {
        "email": "jane@example.com",
        "name": "Jane Doe"
      },
      "status": "enabled",
      "created_at": "2026-01-15T14:30:00",
      "last_authenticated_at": "2026-09-02T08:14:51",
      "last_refreshed_at": "2026-09-19T17:40:03"
    }
  ],
  "page": 0,
  "size": 20,
  "total": 42
}
```

**Properties**:

- `users`: Array of user records
    - `user_id`: Unique identifier of the user
    - `claims`: Object containing the user's claim values. By default includes all enabled claims; use the `claims`query
      parameter to select specific claims.
    - `status`: Account status (`enabled` or `disabled`)
    - `created_at`: When the account was created
    - `last_authenticated_at`: When the user
      [last authenticated](/concepts/accounts/end-user_management#last-authentication). Absent when they never have.
    - `last_refreshed_at`: When a grant held for the user was
      [last refreshed](/concepts/accounts/end-user_management#last-refresh). Absent when none ever was.
- `page`: Current page number
- `size`: Number of results per page
- `total`: Total number of users matching the query

**Errors**:

| Error code | Status | Description |
|------------|--------|-------------|
| `user.claims.unknown` | 400 | The claim `{claim}` is not recognized or is currently disabled. Please check the available claims and try again. |

`user.claims.unknown` is answered when `claims` names a claim that is not configured or not enabled. A `sort` or a
criterion naming a field this collection does not offer is refused with the
[collection errors](/reference/api/collections#errors) — `collection.sort.unknown_field` and
`collection.filter.unknown_field`.

**Use Cases**:

- Display user lists with profile details in an admin dashboard
- Search for users by name or email
- Sort users by a specific claim value (e.g., alphabetically by name)
- Filter users by a specific claim value (e.g., all users in a department)

---

#### Get User

**Path**: `/api/v1/admin/users/{user_id}`

**Method**: GET

**Authentication**: Access token with `admin:users:read` scope

**Purpose**: Retrieves the account status, metadata, and identifier claim values for a specific user.

**Path Parameters**:

- `user_id`: Unique identifier of the user

**Response Format**:

```json
{
  "user_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "enabled",
  "created_at": "2026-01-15T14:30:00",
  "last_authenticated_at": "2026-09-02T08:14:51",
  "last_refreshed_at": "2026-09-19T17:40:03",
  "identifier_claims": {
    "email": "jane@example.com"
  }
}
```

**Properties**:

- `user_id`: Unique identifier of the user
- `status`: Account status (`enabled` or `disabled`)
- `created_at`: When the account was created
- `last_authenticated_at`: When the user
  [last authenticated](/concepts/accounts/end-user_management#last-authentication). Absent when they never have.
- `last_refreshed_at`: When a grant held for the user was
  [last refreshed](/concepts/accounts/end-user_management#last-refresh). Absent when none ever was.
- `identifier_claims`: Object containing the user's identifier claim values as key/value pairs. Only claims configured as identifiers are included.

**Use Cases**:

- Check a user's account status in an admin dashboard
- Verify whether a user account exists and is active
- Display a user summary with their identifying information (e.g., email) without loading full claim data

---

#### List User Claims

**Path**: `/api/v1/admin/users/{user_id}/claims`

**Method**: GET

**Authentication**: Access token with `admin:users:read` scope

**Purpose**: Retrieves a paginated list of claim values for a specific user, with claim definition metadata. Only claims
enabled in the configuration are returned. OpenID `*_verified` claims (e.g., `email_verified`, `phone_number_verified`)
are excluded — their status is represented by the `verified_at` field on the parent claim.

**Path Parameters**:

- `user_id`: Unique identifier of the user

**Query Parameters**:

- `page`, `size`, `sort`, `q` and every filter criterion — see [Collections](#collections)

**Fields**:

| Field | Type | Sortable | Searchable |
|---|---|---|---|
| `claim_id` | `enum` — the claims this deployment configures | — | Yes |
| `collected` | `boolean` — whether a value has been collected | Yes | — |
| `data_type` | `enum` — `boolean`, `date`, `email`, `json`, `locale`, `number`, `phone_number`, `string`, `timezone` | Yes | — |
| `generated` | `boolean` | Yes | — |
| `group` | `enum` — the groups [List Claims](#list-claims) names | Yes | — |
| `identifier` | `boolean` | Yes | — |
| `origin` | `enum` — `openid`, `custom` | Yes | — |
| `required` | `boolean` | Yes | — |
| `value` | `string` — the collected value | — | Yes |
| `verified` | `boolean` — whether the claim has been verified | Yes | — |

`group` and `value` may be absent, so both also admit `is_null`; `value` is absent for a claim that has not been
collected. Every criterion and `q` read a
[`json`](/reference/configuration/claim#claims-id-type) claim as having no `value`, whatever it holds — so
`value.is_null=true` keeps one that holds a document — and `collected=true` is how one holding a value is found.

**Default order**: by claim identifier, ascending.

**Response Format**:

```json
{
  "claims": [
    {
      "claim_id": "email",
      "value": "jane@example.com",
      "type": "string",
      "origin": "openid",
      "required": true,
      "identifier": true,
      "collected_at": "2026-01-15T14:30:00",
      "verified_at": "2026-01-15T14:35:00"
    },
    {
      "claim_id": "name",
      "value": "Jane Doe",
      "type": "string",
      "origin": "openid",
      "required": false,
      "identifier": false,
      "group": "identity",
      "collected_at": "2026-01-15T14:30:00"
    },
    {
      "claim_id": "custom_department",
      "type": "string",
      "origin": "custom",
      "required": false,
      "identifier": false
    }
  ],
  "page": 0,
  "size": 20,
  "total": 3
}
```

**Properties**:

- `claims`: Array of claim records
    - `claim_id`: Unique claim identifier, as defined in configuration
    - `value`: The user's value for this claim, in its type — an object for a [`json`](/reference/configuration/claim#claims-id-type) claim. Absent when it has not been collected
    - `type`: The claim's [data type](/concepts/claims/#what-a-claim-can-hold), with the values [List Claims](#list-claims) names
    - `origin`: Where the claim is defined. Possible values: `"openid"` (OpenID Connect specification) | `"custom"` (defined by the operator in configuration)
    - `required`: Whether the end-user must provide this claim
    - `identifier`: Whether this claim is configured as an identifier claim
    - `group`: The [group](/concepts/claims/#claim-groups) the flow shows the claim under, with the values [List Claims](#list-claims) names. Absent when the claim belongs to no group
    - `collected_at`: When the value was collected. Absent when no value has been collected
    - `verified_at`: When the value was verified. Absent when the claim has not been verified
- `page`: Current page number
- `size`: Number of results per page
- `total`: Total number of claims matching the filters

**Use Cases**:

- View a user's profile data in an admin dashboard
- Audit which required claims are missing (`?collected=false&required=true`)
- Check which claims have been verified (`?verified=true`)
- Find unverified identifier claims (`?identifier=true&verified=false`)
- List only custom claims (`?origin=custom`)

---

#### Update User

::: warning Not implemented
The server does not answer this endpoint yet. Its path and format are preliminary — see the note under
[Endpoints](#endpoints).
:::

**Path**: `/api/v1/admin/users/{user_id}`

**Method**: PATCH

**Authentication**: Access token with `admin:users:write` scope

**Purpose**: Updates claims for a specific user. Only the provided claims are modified; omitted claims remain unchanged.

**Path Parameters**:

- `user_id`: Unique identifier of the user

**Request Format**:

```json
{
  "claims": {
    "name": "Jane Smith",
    "family_name": "Smith",
    "custom_department": "Engineering"
  }
}
```

**Response Format**:

```json
{
  "user_id": "550e8400-e29b-41d4-a716-446655440000",
  "claims": {
    "email": "user@example.com",
    "email_verified": true,
    "name": "Jane Smith",
    "given_name": "Jane",
    "family_name": "Smith",
    "custom_department": "Engineering"
  },
  "status": "enabled",
  "created_at": "2026-01-15T14:30:00"
}
```

**Properties**:

- `user_id`: Unique identifier of the user
- `claims`: Object containing all of the user's claims after the update
- `status`: Account status
- `created_at`: When the account was created

**Important Notes**:

- **A write that changes a claim's value clears its verification.** The
  [`verified-id`](/reference/configuration/claim#claims-id) companion — `email_verified` for `email`, for instance —
  goes back to `false` and `verified_at` is cleared, so the end-user is asked to validate the new value at their next
  authorization. Writing the value the claim already holds changes nothing.
- A claim the deployment has [disabled](/reference/configuration/claim#claims-id) is written nowhere.

**Use Cases**:

- Update user attributes from an external HR system
- Correct user profile information
- Manage custom claims for application-specific metadata

---

#### Disable User

::: warning Not implemented
The server does not answer this endpoint yet. Its path and format are preliminary — see the note under
[Endpoints](#endpoints).
:::

**Path**: `/api/v1/admin/users/{user_id}/disable`

**Method**: POST

**Authentication**: Access token with `admin:users:write` scope

**Purpose**: Disables a user account. A disabled user cannot authenticate but their data is preserved.

**Path Parameters**:

- `user_id`: Unique identifier of the user

**Response Format**:

```json
{
  "user_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "disabled"
}
```

**Use Cases**:

- Temporarily suspend a user account during a security investigation
- Offboard employees while retaining their data for audit purposes
- Comply with account suspension requests

---

#### Enable User

::: warning Not implemented
The server does not answer this endpoint yet. Its path and format are preliminary — see the note under
[Endpoints](#endpoints).
:::

**Path**: `/api/v1/admin/users/{user_id}/enable`

**Method**: POST

**Authentication**: Access token with `admin:users:write` scope

**Purpose**: Re-enables a previously disabled user account.

**Path Parameters**:

- `user_id`: Unique identifier of the user

**Response Format**:

```json
{
  "user_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "enabled"
}
```

**Use Cases**:

- Restore access after a security investigation concludes
- Re-onboard a returning employee
- Resolve accidental account suspensions

---

#### Delete User

::: warning Not implemented
The server does not answer this endpoint yet. Its path and format are preliminary — see the note under
[Endpoints](#endpoints).
:::

**Path**: `/api/v1/admin/users/{user_id}`

**Method**: DELETE

**Authentication**: Access token with `admin:users:delete` scope

**Purpose**: Permanently deletes a user account and all associated data. This operation is irreversible.

**Path Parameters**:

- `user_id`: Unique identifier of the user

**Response Format**:

`204 No Content` — a successful deletion returns no body.

**Important Notes**:

- This operation is **irreversible** — all user data, claims, sessions, and consents are permanently removed
- Requires the dedicated `admin:users:delete` scope, which is intentionally separated from `admin:users:write`
- Intended for GDPR right-to-erasure compliance

**Use Cases**:

- Fulfill GDPR deletion requests (right to erasure)
- Remove accounts during data cleanup operations
- Complete user offboarding with full data removal

---

#### Reset Password

::: warning Not implemented
The server does not answer this endpoint yet. Its path and format are preliminary — see the note under
[Endpoints](#endpoints).
:::

**Path**: `/api/v1/admin/users/{user_id}/reset-password`

**Method**: POST

**Authentication**: Access token with `admin:users:write` scope

**Purpose**: Administratively resets the password for a user account.

**Path Parameters**:

- `user_id`: Unique identifier of the user

**Request Format**:

```json
{
  "new_password": "new-secure-password"
}
```

**Response Format**:

```json
{
  "user_id": "550e8400-e29b-41d4-a716-446655440000",
  "password_reset": true
}
```

**Use Cases**:

- Help users locked out of their accounts
- Enforce password changes during security incidents
- Set initial passwords during bulk user provisioning

---

### MFA Management

Endpoints for viewing and managing a user's registered
[multi-factor authentication](/concepts/authentication/#multi-factor-authentication-mfa) methods, and for starting an
admin-initiated MFA enrollment on a user's behalf. Requires `admin:users:read` for read operations and
`admin:users:write` for modifications.

#### List MFA Methods

**Path**: `/api/v1/admin/users/{user_id}/mfa`

**Method**: GET

**Authentication**: Access token with `admin:users:read` scope

**Purpose**: Retrieves a paginated list of the MFA methods a user has registered: their TOTP enrollments and their
[passkeys](/concepts/authentication/#passkeys), whether or not the configuration enables each. A TOTP enrollment the
user has not confirmed yet is not listed.

**Path Parameters**:

- `user_id`: Unique identifier of the user

**Query Parameters**:

- `page`, `size`, `sort` and every filter criterion — see [Collections](#collections)

**Fields**:

| Field | Type | Sortable | Searchable |
|---|---|---|---|
| `confirmed_date` | `date_time` | Yes | — |
| `creation_date` | `date_time` | Yes | — |
| `id` | `uuid` | — | — |

`confirmed_date` is the `registered_at` of the response. `creation_date` is when a TOTP enrollment was started, before
its first code confirmed it, and when a passkey was registered.

This listing names no searchable field, so it accepts no `q`, and one sent to it is refused with
`collection.search.unsupported`.

**Default order**: `confirmed_date`, ascending.

**Response Format**:

`200 OK`:

```json
{
  "mfa_methods": [
    {
      "mfa_id": "6f2a1b7c-9d3e-4a5f-8b21-0c4d5e6f7a8b",
      "type": "totp",
      "registered_at": "2026-01-15T14:30:00"
    }
  ],
  "page": 0,
  "size": 20,
  "total": 1
}
```

**Errors**:

| Error code | Description |
|------------|-------------|
| `not_found` | The resource you are looking for is not available on this authorization server. |

**Properties**:

- `mfa_methods`: Array of registered MFA method records
    - `mfa_id`: Unique identifier of the MFA registration
    - `type`: Type of MFA method. Possible values: `"totp"`, `"passkey"`
    - `registered_at`: When the MFA method was registered: when the user confirmed a TOTP enrollment with a first code,
      or registered a passkey. It is the only property that tells two methods of one type apart
- `page`: Current page number
- `size`: Number of results per page
- `total`: Total number of MFA methods registered by the user

**Use Cases**:

- Display a user's registered second factors in an admin dashboard
- Verify whether a user has MFA configured before enforcing a policy
- Audit MFA coverage across accounts

---

#### Revoke MFA Method

**Path**: `/api/v1/admin/users/{user_id}/mfa/{mfa_id}`

**Method**: DELETE

**Authentication**: Access token with `admin:users:write` scope

**Purpose**: Revokes a specific MFA method registered by a user. The user can no longer use it as a second factor,
nor, for a passkey, sign in with it.
Returns 404 if no MFA registration matches the given identifier. Where `mfa.required` is `true`, a user left with no
method enrolls a new one the next time they sign in.

Revoking a [passkey](/concepts/authentication/#removing-a-passkey) also revokes every grant opened by signing in with
it, as one change: each is then [listed](#list-grants) as `revoked`, with `revoked_by` `passkey_removed` and
`revoked_by_user_id` naming the administrator, and its clients are
[told](/concepts/grants/grant#telling-the-client) as for any revocation. A grant opened with a password or a provider, whose
challenge the passkey answered, is not touched. Revoking a TOTP enrollment revokes no grant.

**Path Parameters**:

- `user_id`: Unique identifier of the user
- `mfa_id`: Unique identifier of the MFA registration to revoke

**Response Format**:

`204 No Content` — a successful revocation returns no body.

**Errors**:

| Error code | Description |
|------------|-------------|
| `not_found` | The resource you are looking for is not available on this authorization server. |

**Use Cases**:

- Remove a lost or compromised authenticator from a user's account, signing out whoever signed in with a lost passkey
- Help a user locked out of their second factor recover access
- Clean up stale MFA registrations during account maintenance

---

#### Start MFA Enrollment

**Path**: `/api/v1/admin/users/{user_id}/mfa/enrollment`

**Method**: POST

**Authentication**: Access token with `admin:users:write` scope

**Purpose**: Starts a standalone MFA enrollment [interactive flow](/concepts/authentication/interactive_flow) on a user's behalf and
returns a `redirect_url` to hand or send to that user. When the enrollment completes, or the user leaves it, they are
[returned to a page of the client](/reference/api/client#returning-to-the-client) named by `client_id`; when it fails,
they are shown the flow's error page first. Because the enrollment is initiated by an administrator rather than the
user, the flow is gated by a confirmation the user must approve — shown as initiated by "an
administrator." The enrollment offers TOTP alone, never a passkey.

This is the administrator counterpart to the client-driven
[Start MFA Enrollment](/reference/api/client#start-mfa-enrollment) endpoint. Unlike that endpoint, it requires no
end-user access token: the administrator names the **user** via the path and the **client** the user will be returned
into via `client_id` in the body.

The flow opens with a [confirmation](/reference/api/flow#_8-confirm-endpoint), and its pages are those of the flow
the [`default` client template](/reference/configuration/client#templates-clients-id) names as its
`authorization-flow`, or the server's own pages when it names none, whatever the `client_id`.

**Path Parameters**:

- `user_id`: Unique identifier of the user to enroll

**Request Format**:

```json
{
  "client_id": "my-app",
  "return_uri": "https://app.example.com/account/security",
  "return_state": "c3VwcG9ydC0xMjk0"
}
```

**Properties**:

- `client_id`: Identifier of the client the end-user is returned to once the enrollment ends. The `return_uri` is
  checked against **this client's** [`return-uri` and `allowed-return-uris`](/reference/configuration/client), never its
  redirect URIs.
- `return_uri` (optional): URL the end-user is returned to once the enrollment ends. When absent, the client's
  `return-uri`. See [Returning to the client](/reference/api/client#returning-to-the-client) for what the page
  receives.
- `return_state` (optional): Value sent back unchanged as `sympauthy_return_state`, at most 512 characters.

**Response Format**:

`200 OK`:

```json
{
  "redirect_url": "https://auth.example.com/flow/confirm?state=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**Errors**:

| Error code | Description |
|------------|-------------|
| `admin.users.mfa.enrollment.mfa_disabled` | This authorization server does not offer TOTP, the only method an enrollment started by an administrator offers, so an enrollment cannot be started. |
| `not_found` | The resource you are looking for is not available on this authorization server. |

- Returns **400 Bad Request** with `admin.users.mfa.enrollment.mfa_disabled` when TOTP is not enabled in the server
  configuration ([`mfa.totp.enabled`](/reference/configuration/authorization#mfa)), whatever `mfa.passkey.enabled`
  says. The check happens up front, before any enrollment session is created.
- Returns **400 Bad Request** with `client.return_uri.missing`, `client.return_uri.invalid`,
  `client.return_uri.not_allowed` or `client.return_state.too_long` when the client cannot be returned to as asked —
  see [Returning to the client](/reference/api/client#returning-to-the-client).
- Returns **404 Not Found** (`not_found`) when no user **or** no client exists for the given identifiers.

**Properties**:

- `redirect_url`: URL to hand or send to the end-user so they can enroll their authenticator. The signed `state`
  identifying the enrollment [interactive flow](/reference/api/flow#state-management) session is already included as a
  query parameter.

Unlike the [client endpoint](/reference/api/client#start-mfa-enrollment), the response carries **only** `redirect_url`
— no standalone `state` field. The administrator does not drive the flow through the API; they simply deliver the link
to the user, so the `state` is needed only inside the URL.

**Use Cases**:

- Enroll a second factor for a user during onboarding or a support interaction
- Enforce MFA on privileged accounts by sending users a ready-to-use enrollment link
- Drive MFA enrollment from an admin dashboard without the user starting it themselves

---

### Provider Links

Endpoints for viewing and managing the links between end-user accounts and external identity providers. Requires
`admin:users:read` for read operations and `admin:users:write` for modifications.

#### List User Provider Links

**Path**: `/api/v1/admin/users/{user_id}/providers`

**Method**: GET

**Authentication**: Access token with `admin:users:read` scope

**Purpose**: Retrieves a paginated list of all external identity providers linked to a specific user account.

**Path Parameters**:

- `user_id`: Unique identifier of the user

**Query Parameters**:

- `page`, `size`, `sort`, `q` and every filter criterion — see [Collections](#collections)

**Fields**:

| Field | Type | Sortable | Searchable |
|---|---|---|---|
| `change_date` | `date_time` | Yes | — |
| `fetch_date` | `date_time` | Yes | — |
| `link_date` | `date_time` | Yes | — |
| `provider_id` | `enum` — the providers this deployment configures | — | Yes |

**Default order**: `link_date`, ascending.

**Response Format**:

`200 OK`:

```json
{
  "providers": [
    {
      "provider_id": "discord",
      "subject": "123456789012345678",
      "linked_at": "2026-01-15T14:30:00"
    },
    {
      "provider_id": "google",
      "subject": "109876543210",
      "linked_at": "2026-02-01T10:00:00"
    }
  ],
  "page": 0,
  "size": 20,
  "total": 2
}
```

**Errors**:

| Error code | Description |
|------------|-------------|
| `not_found` | The resource you are looking for is not available on this authorization server. |

**Properties**:

- `providers`: Array of provider link records
    - `provider_id`: Identifier of the external provider, as defined in configuration
    - `subject`: The user's unique identifier at the provider
    - `linked_at`: When the provider was linked to this account
- `page`: Current page number
- `size`: Number of results per page
- `total`: Total number of linked providers

**Use Cases**:

- View which external providers a user has linked in an admin dashboard
- Investigate authentication issues related to a specific provider
- Audit provider links for security reviews

---

#### Unlink Provider

**Path**: `/api/v1/admin/users/{user_id}/providers/{provider_id}`

**Method**: DELETE

**Authentication**: Access token with `admin:users:write` scope

**Purpose**: Removes the link between a user account and an external identity provider. The user will no longer be
able to authenticate through this provider until they re-link it via the authentication flow. Returns 404 if no
link exists for the user and provider pair.

**Path Parameters**:

- `user_id`: Unique identifier of the user
- `provider_id`: Identifier of the provider to unlink

**Response Format**:

`204 No Content` — a successful unlink returns no body.

**Errors**:

| Error code | Description |
|------------|-------------|
| `not_found` | The resource you are looking for is not available on this authorization server. |

**Use Cases**:

- Disconnect a compromised provider account from a user
- Clean up provider links during account maintenance
- Respond to user requests to remove a linked provider

---

#### Start Provider Link

**Path**: `/api/v1/admin/users/{user_id}/providers/{provider_id}/link`

**Method**: POST

**Authentication**: Access token with `admin:users:write` scope

**Purpose**: Starts a standalone provider-link [interactive flow](/concepts/authentication/interactive_flow) on a user's behalf and
returns a `redirect_url` to hand or send to that user. In the flow the end-user is asked to **confirm** the action —
shown as initiated by "an administrator" — and to **re-authenticate**, then to authorize the target provider; the
resolved provider identity is attached to their existing account. When the link completes, or the user leaves it, they
are [returned to a page of the client](/reference/api/client#returning-to-the-client) named by `client_id`; when it
fails, they are shown the flow's error page first.

This is the administrator counterpart to the client-driven
[Start Provider Link](/reference/api/client#provider-linking) endpoint. Unlike that endpoint, it requires no end-user
access token: the administrator names the **user** via the path and the **client** the user will be returned into via
`client_id` in the body.

**Why re-authentication is required**: linking a provider mints a **durable login credential** — anyone who can
subsequently sign in through that provider gains access to the account. The user must prove they own the account before
the link commits, so an administrator cannot attach a new sign-in method without the account holder's participation.
This step is not optional and cannot be skipped.

**Path Parameters**:

- `user_id`: Unique identifier of the user to link the provider to
- `provider_id`: Identifier of the [provider](/reference/configuration/provider) to link (e.g. `discord`, `google`). It
  must be a known, enabled provider.

**Request Format**:

```json
{
  "client_id": "my-app",
  "return_uri": "https://app.example.com/account/security",
  "return_state": "c3VwcG9ydC0xMjk0"
}
```

**Properties**:

- `client_id`: Identifier of the client the end-user is returned to once the link ends. The `return_uri` is checked
  against **this client's** [`return-uri` and `allowed-return-uris`](/reference/configuration/client), never its
  redirect URIs.
- `return_uri` (optional): URL the end-user is returned to once the link ends. When absent, the client's
  `return-uri`. See [Returning to the client](/reference/api/client#returning-to-the-client) for what the page
  receives.
- `return_state` (optional): Value sent back unchanged as `sympauthy_return_state`, at most 512 characters.

**Response Format**:

`200 OK`:

```json
{
  "redirect_url": "https://auth.example.com/flow/confirm?state=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**Errors**:

| Error code | Description |
|------------|-------------|
| `not_found` | The resource you are looking for is not available on this authorization server. |

- Returns **400 Bad Request** with `client.return_uri.missing`, `client.return_uri.invalid`,
  `client.return_uri.not_allowed` or `client.return_state.too_long` when the client cannot be returned to as asked —
  see [Returning to the client](/reference/api/client#returning-to-the-client).
- Returns **404 Not Found** (`not_found`) when no user, no client **or** no enabled provider exists for the given
  identifiers. The provider is checked up front, before any link session is created.

**Properties**:

- `redirect_url`: URL to hand or send to the end-user so they can link the provider. The signed `state` identifying the
  provider-link [interactive flow](/reference/api/flow#state-management) session is already included as a query
  parameter.

Unlike the [client endpoint](/reference/api/client#provider-linking), the response carries **only** `redirect_url` — no
standalone `state` field. The administrator does not drive the flow through the API; they simply deliver the link to the
user, so the `state` is needed only inside the URL.

**Important Notes**:

- The link is attached to the named user's existing account — it never creates a new account. If the target provider
  identity (its subject, or an identifier claim it carries) is **already linked to a different account**, the flow
  hard-fails and the link cannot be completed. Otherwise, if that identity is already linked to *this* account, the
  operation is idempotent.

**Use Cases**:

- Help a user connect a social or enterprise identity provider during onboarding or a support interaction
- Send a user a ready-to-use link to add a sign-in method to an account they created with a password
- Drive provider linking from an admin dashboard without the user starting it themselves

---

### Access Control

Endpoints for viewing and managing end-user consents. Requires the `admin:consent:read` scope for read operations
and `admin:consent:write` for modifications.

#### List User Consents

**Path**: `/api/v1/admin/users/{user_id}/consents`

**Method**: GET

**Authentication**: Access token with `admin:consent:read` scope

**Purpose**: Retrieves all active consents granted by a specific user: the one each [audience](/concepts/clients/audience)'s
first-party clients share, and the one each [third-party client](/concepts/clients/client#first-party-and-third-party-clients)
holds on its own — see [who shares a consent](/concepts/authorization/consent#who-shares-a-consent).

**Path Parameters**:

- `user_id`: Unique identifier of the user

**Query Parameters**:

- `page`, `size`, `sort`, `q` and every filter criterion — see [Collections](#collections)

**Fields**:

| Field | Type | Sortable | Searchable |
|---|---|---|---|
| `audience_id` | `enum` — the audiences this deployment configures | Yes | — |
| `consented_at` | `date_time` | Yes | — |
| `id` | `uuid` | — | — |
| `prompted_by_client` | `enum` — the clients this deployment configures, and those active consents were prompted by | Yes | — |
| `scope` | `string` — the scopes the consent covers | — | Yes |

A consent may cover several scopes, so `scope=profile` keeps a consent holding `profile` among others, and
`scope.ne=profile` keeps only the consents that do not hold it at all. Only
[consentable scopes](/concepts/authorization/scope#consentable-scope) are consented to: `scope=openid` keeps none.
`prompted_by_client` takes the client's identifier and sorts by it, and still offers a client the configuration no longer declares while an active consent names it.

**Default order**: `consented_at`, ascending.

**Response Format**:

```json
{
  "consents": [
    {
      "consent_id": "7b1e4c2a-3f5d-4e8a-9c6b-1d2e3f4a5b6c",
      "audience_id": "my-app",
      "prompted_by_client": {
        "id": "my-web-app",
        "display_name": "My Web App"
      },
      "scopes": [
        "profile",
        "email"
      ],
      "user_consented_scopes": [],
      "consented_at": "2026-01-15T14:30:00",
      "updated_at": "2026-01-15T14:30:00"
    },
    {
      "consent_id": "c4d5e6f7-8a9b-4c0d-9e1f-2a3b4c5d6e7f",
      "client": {
        "id": "partner-app",
        "display_name": "Partner App"
      },
      "audience_id": "my-app",
      "prompted_by_client": {
        "id": "partner-app",
        "display_name": "Partner App"
      },
      "scopes": [
        "email"
      ],
      "user_consented_scopes": [
        "email"
      ],
      "consented_at": "2026-02-20T09:15:30",
      "updated_at": "2026-02-20T09:15:30"
    }
  ],
  "page": 0,
  "size": 20,
  "total": 2
}
```

**Properties**:

- `consents`: Array of active consent records
    - `consent_id`: Identifier of the consent, kept while it is active; [Revoke User Consent](#revoke-user-consent)
      takes it
    - `client`: The third-party client the consent was given to, as its `id` and `display_name` — the latter absent
      when the configuration gives none, or no longer declares the client. Absent for the consent an audience's
      first-party clients share
    - `audience_id`: Identifier of the [audience](/concepts/clients/audience) the consent was given in
    - `prompted_by_client`: The client whose authorization last updated the consent (kept for audit), as its `id` and
      the [`display-name`](/reference/configuration/client) the configuration gives it — absent when it gives none, or
      no longer declares the client. It records who asked, and decides nothing about which clients act under the
      consent
    - `scopes`: List of scopes the user has consented to —
      [consentable scopes](/concepts/authorization/scope#consentable-scope) only, so never `openid`
    - `user_consented_scopes`: The scopes among `scopes` the user accepted on the
      [consent page](/concepts/authorization/consent#the-consent-page). The others were consented automatically, and the user is
      asked for them wherever the consent page is shown
    - `consented_at`: When the consent was first given. It never moves while the consent is active
    - `updated_at`: When a sign-in last added a scope to the consent, or the user accepted on the page one held
      automatically
- `page`: Current page number
- `size`: Current page size
- `total`: Total number of active consents for this user

**Use Cases**:

- Audit which audiences a user has authorized
- Review consent history for compliance reporting
- Investigate user data access for privacy requests

---

#### Revoke User Consent

**Path**: `/api/v1/admin/users/{user_id}/consents/{consent_id}`

**Method**: DELETE

**Authentication**: Access token with `admin:consent:write` scope

**Purpose**: Revokes an active consent of a user — the one an [audience](/concepts/clients/audience)'s first-party clients
share, or one given to a [third-party client](/concepts/clients/client#first-party-and-third-party-clients). The clients
acting under it can no longer access the user's data until the user authorizes again. Answers `404` `not_found` when
the user holds no active consent identified by `consent_id`: none has that identifier, it is another user's, or it was
already revoked.

**Path Parameters**:

- `user_id`: Unique identifier of the user
- `consent_id`: Identifier of the consent, as [List User Consents](#list-user-consents) answers it

**Response Format**:

`204 No Content` — a successful revocation returns no body.

**Revocation behavior**:

When a consent is revoked through this endpoint:

1. The consent is marked as revoked — the consent's own `revoked_by` is `admin` — with the administrator's
   identifier.
2. Every [live](/concepts/grants/grant#where-a-grant-stands) [grant](/concepts/grants/grant) opened under that consent is
   revoked at the same instant — for an audience's consent, whichever of its first-party clients it was opened for; for
   a third-party client's, that client's alone — and with it every token issued under it, access, ID and refresh alike. Each is refused on the next request rather than lasting until it expires,
   and each of those grants is then [listed](#list-grants) as `revoked`, the grant's `revoked_by` set to
   `consent_revoked`. A grant already revoked, expired or lapsed is left as it was, and so is a grant opened under
   another consent of the user.
3. An authorization code not yet exchanged is reached with its grant too, so a sign-in completed just before the
   revocation cannot be turned into tokens afterwards.
4. As a safety net, a refresh checks that the consent its grant was opened under is still active, and is refused with
   `invalid_grant` otherwise — whatever the client's
   [`kind`](/reference/configuration/client#clients-id) is declared to be since.

A grant obtained through [delegation](/concepts/authorization/delegation) is the one exception: it rests on the
[act-as rules](/concepts/authorization/delegation#act-as-rules), not on a consent, so its token is left in service and the acting
client may exchange for another.

**Use Cases**:

- Revoke access for a decommissioned audience
- Respond to user requests to disconnect an application
- Enforce access policies during security incidents

---

### Grant Management

Endpoints for viewing and revoking the [grants](/concepts/grants/grant) every token is issued under. Requires the
`admin:grants:read` scope for read operations and `admin:grants:write` to revoke.

Grants are one collection rather than one nested under each user, so a `client_credentials` grant, which no user
holds, is listed too. A person's grants are read with `GET /api/v1/admin/grants?user={user_id}`, and a client's
with `GET /api/v1/admin/grants?client={client_id}`.

#### List Grants

**Path**: `/api/v1/admin/grants`

**Method**: GET

**Authentication**: Access token with `admin:grants:read` scope

**Purpose**: Retrieves every grant this server still holds, whoever it was opened for, each with
[where it stands](/concepts/grants/grant#where-a-grant-stands). A grant that is revoked, expired or lapsed is listed only
until the [scheduled sweep](/reference/configuration/advanced#scheduled-cleanups) collects it, which is its next run —
within fifteen minutes — once no authorization code names it.

**Query Parameters**:

- `page`, `size`, `sort`, `q` and every filter criterion — see [Collections](#collections)

**Fields**:

| Field | Type | Sortable | Searchable |
|---|---|---|---|
| `actor_grant_id` | `uuid` | — | — |
| `audience_id` | `enum` — the audiences this deployment configures, and those stored grants were opened for | — | Yes |
| `client` | `enum` — the clients this deployment configures, and those stored grants were opened for | — | Yes |
| `created_at` | `date_time` | Yes | — |
| `expires_at` | `date_time` | Yes | — |
| `grant_type` | `enum` — `authorization_code`, `client_credentials`, `urn:ietf:params:oauth:grant-type:token-exchange` | — | — |
| `id` | `uuid` | — | — |
| `revoked_at` | `date_time` | Yes | — |
| `revoked_by` | `enum` — `client`, `admin`, `consent_revoked`, `authorization_code_replayed`, `password_reset`, `passkey_removed`, `logout` | — | — |
| `scope` | `enum` — the scopes this deployment enables | — | — |
| `status` | `enum` — `live`, `revoked`, `expired`, `lapsed` | — | — |
| `user` | `uuid` — the account the grant was opened for | — | — |

`id` is the field the response names `grant_id`, and `client` and `user` take the identifiers of the client and the
account the response publishes as objects. `q` also matches every
[identifier claim](/concepts/claims/#identifier-claims) of the user the grant was opened for, so a person's grants
are found by typing what they sign in with — their email address, where it is an identifier claim. A grant holds
several scopes across its granted, consented and client scopes, so `scope=openid` keeps a grant holding `openid` in
any of the three, and `scope.ne=openid` keeps only the grants holding it in none. `actor_grant_id`, `expires_at`,
`revoked_at`, `revoked_by` and `user` may be absent, so each also admits `is_null`. A client or an audience the
configuration no longer declares is still offered under `client` and `audience_id` while a stored grant names
it. The [capability document](/reference/api/collections#capabilities) shows each client under its display name.

**Default order**: `created_at`, ascending.

**Response Format**:

```json
{
  "grants": [
    {
      "grant_id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
      "user": {
        "user_id": "550e8400-e29b-41d4-a716-446655440000",
        "status": "enabled",
        "created_at": "2026-01-15T14:30:00",
        "claims": {
          "email": "jane@example.com"
        }
      },
      "client": {
        "id": "my-client-app",
        "display_name": "My Client App"
      },
      "audience_id": "default",
      "grant_type": "authorization_code",
      "status": "live",
      "created_at": "2026-03-28T10:00:00",
      "granted_scopes": ["openid"],
      "consented_scopes": ["profile", "email"],
      "client_scopes": []
    }
  ],
  "page": 0,
  "size": 20,
  "total": 1
}
```

**Properties**:

- `grants`: Array of grants
    - `grant_id`: Unique identifier of the grant
    - `user`: The user the grant was opened for — on an act-as grant, the user the client acts as — with their
      `user_id`, `status`, `created_at`, and under `claims` the
      [identifier claims](/concepts/claims/#identifier-claims) they hold a value for. It never carries the user's
      [last activity](/concepts/accounts/end-user_management#last-activity), which `admin:users:read` covers and this scope
      does not. Absent on a `client_credentials` grant
    - `client`: The client the grant was opened for, as its `id` and the
      [`display-name`](/reference/configuration/client) the configuration gives it — absent when it gives none, or no longer declares
      the client
    - `audience_id`: The [audience](/concepts/clients/audience) the grant was opened for
    - `grant_type`: How the client asked for the grant's tokens: `authorization_code` when a person signed in,
      `client_credentials` when the client asked for itself, or the token exchange URN when it acts as a person
      through [delegation](/concepts/authorization/delegation). A refresh opens no grant
    - `status`: [Where the grant stands](/concepts/grants/grant#where-a-grant-stands) — `live`, `revoked`, `expired` or
      `lapsed`
    - `created_at`: When the grant was opened
    - `expires_at`: When the grant's [lifetime](/concepts/grants/grant#how-long-a-grant-lives) ends. Absent when it has
      none
    - `revoked_at`, `revoked_by`: When the grant was revoked, and what revoked it — `client` through the
      [revocation endpoint](/reference/security#token-revocation), `admin`, `consent_revoked`,
      `authorization_code_replayed`, `password_reset` when the password it was opened with was replaced by a
      [reset](/concepts/authentication/#resetting-a-forgotten-password), `passkey_removed` when an administrator
      [removed](#revoke-mfa-method) the passkey it was opened with, or `logout` when the end-user
      [signed out](/reference/security#logout) of its client. Absent unless `status` is `revoked`
    - `actor_grant_id`: On a grant obtained through a [token exchange](/concepts/authorization/delegation), the grant of the token
      the acting client presented
    - `granted_scopes`: The [grantable scopes](/concepts/authorization/scope#grantable-scope) granted to the end-user
    - `consented_scopes`: The [consentable scopes](/concepts/authorization/scope#consentable-scope) the end-user
      [consented](/concepts/authorization/consent) to
    - `client_scopes`: The scopes a `client_credentials` grant gave the client on its own behalf
- `page`: Current page number
- `size`: Number of results per page
- `total`: Total number of grants matching the filters

The three scope lists are always present, empty when the grant holds none of that kind: `granted_scopes` and
`consented_scopes` on a `client_credentials` grant or a token exchange, `client_scopes` on any grant but a
`client_credentials` one.

**Use Cases**:

- List where a person is signed in, one grant per sign-in on each client
- Check that a revocation took, in the minutes before the grant is collected
- Find what a client removed from the configuration still holds

---

#### Get Grant

**Path**: `/api/v1/admin/grants/{grant_id}`

**Method**: GET

**Authentication**: Access token with `admin:grants:read` scope

**Purpose**: Retrieves everything a grant records: the properties [List Grants](#list-grants) returns, and what the
authorization behind it decided.

**Path Parameters**:

- `grant_id`: Unique identifier of the grant

**Response Format**:

```json
{
  "grant_id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "user": {
    "user_id": "550e8400-e29b-41d4-a716-446655440000",
    "status": "enabled",
    "created_at": "2026-01-15T14:30:00",
    "claims": {
      "email": "jane@example.com"
    }
  },
  "client": {
    "id": "my-client-app",
    "display_name": "My Client App"
  },
  "audience_id": "default",
  "grant_type": "authorization_code",
  "status": "revoked",
  "created_at": "2026-03-28T10:00:00",
  "revoked_at": "2026-03-30T11:05:00",
  "revoked_by": "admin",
  "revoked_by_user_id": "1f0e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b",
  "granted_scopes": ["openid"],
  "granted_at": "2026-03-28T10:00:00",
  "granted_by": "auto",
  "consented_scopes": ["profile", "email"],
  "consented_at": "2026-03-28T10:00:00",
  "consented_by": "auto",
  "client_scopes": [],
  "authenticated_at": "2026-03-28T09:59:40",
  "requested_claims": {
    "id_token": ["email"],
    "userinfo": []
  }
}
```

**Errors**:

| Error code | Description |
|------------|-------------|
| `not_found` | The resource you are looking for is not available on this authorization server. |

A grant already collected is answered `not_found` too.

**Properties** — besides those of [List Grants](#list-grants):

- `revoked_by_user_id`: The administrator who revoked the grant, or who removed the passkey it was opened with. Absent
  unless `revoked_by` is `admin` or `passkey_removed`
- `granted_at`, `granted_by`: When the scopes in `granted_scopes` were granted, and how:
    - `auto`: every one of them is a scope SympAuthy grants by itself whenever it is requested, as `openid` is
    - `rule`: a [scope granting rule](/concepts/authorization/user_authorization#scope-granting-rules), or
      [`grant-unhandled-scopes`](/reference/configuration/authorization#features), granted at least one
    - `webhook`: the [authorization webhook](/integrate/beyond_sign_in/authorization_webhook) granted at least one
- `consented_at`, `consented_by`: When the end-user [consented](/concepts/authorization/consent) to the scopes in
  `consented_scopes`, and how: `user` where every consentable scope the grant was opened with was accepted on the
  [consent page](/concepts/authorization/consent#the-consent-page) — in this sign-in or an earlier one — and `auto` otherwise, a
  grant opened with no consentable scope included
- `authenticated_at`: When the end-user authenticated in the flow that opened the grant — the `auth_time` every token
  under it states
- `requested_claims`: The claims the `claims` parameter of the authorization request asked for, under `id_token` and
  `userinfo`. Absent when it asked for none

`granted_at`, `granted_by`, `consented_at`, `consented_by` and `authenticated_at` are absent on a `client_credentials`
grant and on a token exchange, which no authorization request is behind. `requested_claims` is absent when
the request asked for no claim at all; otherwise a member it asked for none under is an empty list.

---

#### Revoke Grants

**Path**: `/api/v1/admin/grants/revoke`

**Method**: POST

**Authentication**: Access token with `admin:grants:write` scope

**Purpose**: Revokes every grant the body names, and every token issued under them. A token of a revoked grant is
refused on its next request with **401** `grant.revoked`, and its refresh with `invalid_grant` — see
[Why an access token is refused](/reference/api/client#why-an-access-token-is-refused). A grant opened by
[exchanging](/concepts/authorization/delegation) a token of a revoked grant is revoked with it.

**Request Format**:

```json
{
  "user_ids": ["550e8400-e29b-41d4-a716-446655440000"],
  "client_ids": ["my-client-app"]
}
```

**Properties**:

- `grant_ids`: Identifiers of the grants to revoke
- `user_ids`: Identifiers of the users whose grants to revoke. A grant a client holds while
  [acting as](/concepts/authorization/delegation) one of them is reached too — unlike a [consent revoked](#revoke-user-consent) —
  and the acting client may exchange for a new one while the act-as rules allow it
- `client_ids`: Identifiers of the clients whose grants to revoke, its `client_credentials` grants included, and
  including a client the configuration no longer declares. Nothing stops the client asking for new ones
- `audience_ids`: Identifiers of the audiences whose grants to revoke, including one the configuration no longer
  declares

Each property sent narrows the grants revoked, and they narrow together: the body above revokes one person's grants
on one client. A body sending none of them is refused with `grant.revoke.no_criterion`. A property sent as an empty
list matches no grant, so the call answers `0` whatever else it sends. An identifier naming no grant, user, client or
audience is not an error: it only matches nothing.

| To revoke                                     | Send                        |
|-----------------------------------------------|-----------------------------|
| One sign-in, found in [List Grants](#list-grants) by its client and `created_at` | `grant_ids` |
| Everything a person holds — signing them out  | `user_ids`                  |
| A person's grants on one client               | `user_ids` and `client_ids` |
| Everything a client holds                     | `client_ids`                |
| Everything an audience holds                  | `audience_ids`              |

**Response Format**:

`200 OK`:

```json
{
  "grants_revoked": 2
}
```

**Properties**:

- `grants_revoked`: Number of grants this call revoked, the grants opened by exchanging their tokens included. A
  grant that is no longer `live` is left as it was, keeping the revocation that came first, and is not counted, so
  calling again answers `0`

Each grant revoked is then [listed](#list-grants) as `revoked`, with `revoked_by` set to `admin` and
`revoked_by_user_id` naming the administrator.

**Errors**:

| Error code | Description |
|------------|-------------|
| `grant.revoke.no_criterion` | Choose which grants to revoke: by grant, by user, by client or by audience. |

**Use Cases**:

- Respond to a compromised account by signing the person out everywhere
- Sign a person out of one sign-in, leaving their others in service
- Cut off every token a compromised client holds

---

### Invitation Management

Endpoints for creating, viewing, and revoking [invitations](/concepts/accounts/invitation). Invitations allow
invitation-only registration for [audiences](/concepts/clients/audience) where open sign-up is disabled.
Requires `admin:invitations:read` for read operations and `admin:invitations:write` for creation and revocation.

The admin API can see and manage all invitations regardless of who created them: an administrator, a client, or the
server from a [bootstrap invitation](/reference/configuration/invitation) of the configuration.

[Get Invitation](#get-invitation) and [Revoke Invitation](#revoke-invitation) name who created the invitation, who
revoked it and who signed up with it, each person with the [identifier claims](/concepts/claims/#identifier-claims)
they hold a value for; [List Invitations](#list-invitations) names no person. These are read under
`admin:invitations:read` alone, which does not cover users, and revoking answers them under `admin:invitations:write`
alone: a token carrying only the write scope reads the identifier claims of the administrator who created the
invitation, and of its own user as the revoker.

#### Create Invitation

**Path**: `/api/v1/admin/invitations`

**Method**: POST

**Authentication**: Access token with `admin:invitations:write` scope

**Purpose**: Creates a single-use invitation for a specific audience. The invitation token is returned only in this
response — it cannot be retrieved later.

**Request Format**:

```json
{
  "audience_id": "default",
  "expires_at": "2026-04-15T00:00:00",
  "claims": {
    "custom_department": "Engineering",
    "email": "jane@enterprise.com",
    "role": "admin"
  },
  "locked_claims": ["email"],
  "note": "Onboarding Jane from the Engineering team"
}
```

**Properties**:

- `audience_id` (required): The [audience](/concepts/clients/audience) the invitation is bound to. When the invitation is
  redeemed, the requesting client must belong to this audience.
- `expires_at` (optional): Expiration date as an ISO 8601 date-time with no zone, in UTC — `2026-12-01T00:00:00`.
  A value carrying a zone or an offset (`...Z`, `...+02:00`) is **refused, not converted**, and a value that is not
  in the future is refused too. Defaults to `now + default-expiration`. Capped at `now + max-expiration`. See
  [advanced configuration](/reference/configuration/advanced#advanced-invitation) for these values.
- `claims` (optional): [Claim](/concepts/claims/) values to pre-set on the user's account upon registration. Any
  enabled claim the audience has can be pre-assigned, an [identifier claim](/concepts/claims/#identifier-claims)
  such as `email` included. Unlike the [Client API](/reference/api/client#create-invitation), admin invitations skip
  the claim [ACL](/reference/configuration/claim#claims-id-acl) check. A claim `locked_claims` does not name is
  [proposed or written](/concepts/accounts/invitation#proposing-a-pre-assigned-value): an identifier claim is proposed on
  the sign-up step, and the account holds what the person submits.
- `locked_claims` (optional): Identifiers of the claims of `claims` to
  [lock](/concepts/accounts/invitation#locking-a-pre-assigned-value): the person redeeming the invitation is shown the value
  of each and cannot sign up with another — a locked identifier claim on the sign-up step, any other locked claim
  on the claims step where that step asks for it. Each must be a key of `claims` holding a value that is not blank.
  A claim named twice is locked once. When absent, the invitation locks none.
- `note` (optional): Admin-only note attached to the invitation.

**Response Format**:

`201 Created`:

```json
{
  "invitation_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "token": "dGhpcyBpcyBhIHNlY3VyZSByYW5kb20gdG9rZW4",
  "audience_id": "default",
  "status": "pending",
  "claims": {
    "custom_department": "Engineering",
    "email": "jane@enterprise.com",
    "role": "admin"
  },
  "locked_claims": ["email"],
  "note": "Onboarding Jane from the Engineering team",
  "created_at": "2026-03-28T10:00:00",
  "expires_at": "2026-04-04T10:00:00"
}
```

**Properties**:

- `invitation_id`: Unique identifier of the invitation
- `token`: The invitation token. **Returned only at creation** — subsequent reads show `token_prefix` instead.
  The client application is responsible for building the authorize URL with the `invitation_token` parameter.
- `audience_id`: Audience identifier the invitation is bound to
- `status`: Invitation status (`pending`)
- `claims`: Pre-assigned claims. Absent when none were set
- `locked_claims`: Identifiers of the claims of `claims` the invitation locks. Absent when it locks none
- `note`: Admin note. Absent when none was set
- `created_at`: When the invitation was created
- `expires_at`: When the invitation expires

**Errors**:

| Error code | Description |
|------------|-------------|
| `invitation.claim_of_another_audience` | Claim `{claim}` is restricted to another audience than `{audience}`. |
| `invitation.expires_at.malformed` | The `expires_at` property expects a date and time in ISO-8601 with no zone and was sent `{value}`. |
| `invitation.expires_at.past` | The `expires_at` property names `{expiresAt}`, which is not in the future. |
| `invitation.locked_claim_not_assigned` | Claim `{claim}` is in `locked_claims` but the invitation does not pre-assign it a value under `claims`. |
| `invitation.unknown_audience` | Audience `{audience}` does not exist. |
| `invitation.unknown_claim` | Claim `{claim}` does not exist or is not enabled. |

**Use Cases**:

- Invite specific people to register for a closed-registration audience
- Pre-assign roles or department claims during onboarding
- Create time-limited invitations for contractors or temporary team members

---

#### List Invitations

**Path**: `/api/v1/admin/invitations`

**Method**: GET

**Authentication**: Access token with `admin:invitations:read` scope

**Purpose**: Retrieves a paginated list of all invitations across all audiences and creators.

**Query Parameters**:

- `page`, `size`, `sort`, `q` and every filter criterion — see [Collections](#collections)

**Fields**:

| Field | Type | Sortable | Searchable |
|---|---|---|---|
| `audience_id` | `enum` — the audiences this deployment configures | Yes | — |
| `consumed_at` | `date_time` | Yes | — |
| `consumed_by_user_id` | `uuid` | — | — |
| `created_at` | `date_time` | Yes | — |
| `created_by` | `enum` — `admin`, `client`, `bootstrap` | Yes | — |
| `created_by_id` | `string` — whoever created the invitation, as `created_by.id` names them | — | — |
| `expires_at` | `date_time` | Yes | — |
| `id` | `uuid` | — | — |
| `note` | `string` | — | Yes |
| `revoked_at` | `date_time` | Yes | — |
| `status` | `enum` — `pending`, `consumed`, `revoked`, `expired` | Yes | — |
| `token_prefix` | `string` | — | Yes |

`created_by` and `created_by_id` filter on what the response publishes as `created_by.kind` and `created_by.id`:
`created_by_id` matches the identifier of the user who created an invitation as an administrator, of the client that
created it, or the key of a bootstrap invitation, such as `first-admin`. `created_by=client&created_by_id=my-client-app`
keeps one client's invitations. `consumed_at`, `consumed_by_user_id`, `note` and `revoked_at` may be absent, so each
also admits `is_null` — `revoked_at.is_null=false` lists the invitations that were revoked.

**Default order**: `created_at`, ascending.

**Response Format**:

```json
{
  "invitations": [
    {
      "invitation_id": "c3d4e5f6-a7b8-9012-cdef-123456789012",
      "token_prefix": "c2FtLWlu",
      "audience_id": "default",
      "status": "pending",
      "claims": {
        "email": "sam@enterprise.com"
      },
      "locked_claims": ["email"],
      "note": "Onboarding Sam",
      "created_by": {
        "kind": "client",
        "id": "my-client-app",
        "display_name": "My Client App"
      },
      "created_at": "2026-03-29T08:30:00",
      "expires_at": "2026-04-05T08:30:00"
    }
  ],
  "page": 0,
  "size": 20,
  "total": 1
}
```

**Properties**:

- `invitations`: Array of invitation records
    - `invitation_id`: Unique identifier of the invitation
    - `token_prefix`: First 8 characters of the token, for identification purposes. The full token is never
      returned after creation.
    - `audience_id`: Audience identifier
    - `status`: Invitation status. Possible values: `"pending"` | `"consumed"` | `"revoked"` | `"expired"`
    - `claims`: Pre-assigned claims
    - `locked_claims`: Identifiers of the claims of `claims` the invitation locks, a bootstrap invitation's
      included, which come from its [`locked-claims`](/reference/configuration/invitation). Absent when it locks none
    - `note`: Admin note
    - `created_by`: Who created the invitation, as [Get Invitation](#get-invitation) names them — its `kind`, its
      `id` and a client's `display_name` — but never with the administrator's `user`
    - `created_at`: When the invitation was created
    - `expires_at`: When the invitation expires
    - `user_id`, `consumed_at`: The identifier of the user who signed up with the invitation, and when. Absent
      unless `status` is `consumed`
    - `revoked_at`: When the invitation was revoked. Absent unless `status` is `revoked`. No item names who revoked
      it, which [Get Invitation](#get-invitation) does
- `page`: Current page number
- `size`: Number of results per page
- `total`: Total number of invitations matching the filters

**Use Cases**:

- List all pending invitations in an admin dashboard
- Audit invitation usage across audiences
- Find expired or unused invitations for cleanup

---

#### Get Invitation

**Path**: `/api/v1/admin/invitations/{invitation_id}`

**Method**: GET

**Authentication**: Access token with `admin:invitations:read` scope

**Purpose**: Retrieves everything an invitation records, with who created it, who revoked it and who signed up with
it.

**Path Parameters**:

- `invitation_id`: Unique identifier of the invitation

**Response Format**:

`200 OK` (pending invitation, created by an administrator):

```json
{
  "invitation_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "token_prefix": "dGhpcyBp",
  "audience_id": "default",
  "status": "pending",
  "claims": {
    "custom_department": "Engineering",
    "email": "jane@enterprise.com",
    "role": "admin"
  },
  "locked_claims": ["email"],
  "note": "Onboarding Jane from the Engineering team",
  "created_by": {
    "kind": "admin",
    "id": "1f0e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b",
    "user": {
      "user_id": "1f0e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b",
      "status": "enabled",
      "created_at": "2026-01-02T09:00:00",
      "claims": {
        "email": "admin@enterprise.com"
      }
    }
  },
  "created_at": "2026-03-28T10:00:00",
  "expires_at": "2026-04-04T10:00:00"
}
```

`200 OK` (consumed invitation, created from the configuration):

```json
{
  "invitation_id": "b2c3d4e5-f6a7-8901-bcde-f12345678901",
  "token_prefix": "aW52aXRl",
  "audience_id": "admin",
  "status": "consumed",
  "claims": {
    "is_sympauthy_admin": "true"
  },
  "note": "Bootstrap invitation for the first admin user",
  "created_by": {
    "kind": "bootstrap",
    "id": "first-admin"
  },
  "created_at": "2026-01-02T08:55:00",
  "expires_at": "2026-01-09T08:55:00",
  "user": {
    "user_id": "1f0e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b",
    "status": "enabled",
    "created_at": "2026-01-02T09:00:00",
    "claims": {
      "email": "admin@enterprise.com"
    }
  },
  "consumed_at": "2026-01-02T09:00:00"
}
```

**Errors**:

| Error code | Description |
|------------|-------------|
| `not_found` | The resource you are looking for is not available on this authorization server. |

**Properties**:

- `invitation_id`: Unique identifier of the invitation
- `token_prefix`: First 8 characters of the token
- `audience_id`: Audience identifier
- `status`: Invitation status (`pending`, `consumed`, `revoked`, `expired`)
- `claims`: Pre-assigned claims
- `locked_claims`: Identifiers of the claims of `claims` the invitation locks
- `note`: Admin note
- `created_by`: Who created the invitation
    - `kind`: `admin` for an administrator, through this API; `client` for a client, through the
      [Client API](/reference/api/client#create-invitation); `bootstrap` for the server at startup, from a
      [bootstrap invitation](/reference/configuration/invitation) of the configuration
    - `id`: Read within `kind`: the identifier of the user who acted as an administrator, the identifier of the
      client, or the key the configuration declares the bootstrap invitation under, such as `first-admin`
    - `display_name`: The [`display-name`](/reference/configuration/client) the configuration gives the client.
      Absent unless `kind` is `client`, and absent when the configuration gives the client none or no longer
      declares it
    - `user`: The administrator, with their `user_id`, `status`, `created_at`, and under `claims` the
      [identifier claims](/concepts/claims/#identifier-claims) they hold a value for. It never carries the user's
      [last activity](/concepts/accounts/end-user_management#last-activity), which `admin:users:read` covers and this
      scope does not. Absent unless `kind` is `admin`, and absent when the user no longer exists
- `created_at`: When the invitation was created
- `expires_at`: When the invitation expires
- `user`: The user who signed up with the invitation, in the shape of `created_by.user`. Absent unless `status` is
  `consumed`, and absent when the user no longer exists
- `consumed_at`: When the invitation was redeemed (only present when `status` is `consumed`)
- `revoked_at`: When the invitation was revoked (only present when `status` is `revoked`)
- `revoked_by`: Who revoked the invitation, in the shape of `created_by`. Absent unless `status` is `revoked`.
  `admin` is an administrator revoking it through [Revoke Invitation](#revoke-invitation), `client` a client
  revoking it through the [Client API](/reference/api/client#revoke-invitation), and `bootstrap` the server at
  startup, revoking a bootstrap invitation because it [creates a new one](/reference/configuration/invitation#startup-behavior)
  in its place: `id` is then the key of that new one

`claims`, `locked_claims`, `note`, `user`, `consumed_at`, `revoked_at` and `revoked_by` are omitted from the response
when they hold no value.

**Use Cases**:

- Check whether an invitation has been used and by whom
- Verify invitation details before sharing with the intended user
- Audit invitation lifecycle for compliance

---

#### Revoke Invitation

**Path**: `/api/v1/admin/invitations/{invitation_id}/revoke`

**Method**: POST

**Authentication**: Access token with `admin:invitations:write` scope

**Purpose**: Revokes a pending invitation. The invitation can no longer be redeemed. This operation is immediate
and permanent. The response is the invitation as [Get Invitation](#get-invitation) answers it, with `status` now
`revoked`, `revoked_at` set, and `revoked_by` naming the administrator the access token was issued to.

Only a **pending** invitation can be revoked. One that is already revoked, expired, or was consumed by a sign-up in
the meantime is refused with `invitation.cannot_revoke` naming the status it is in, and is left as it is.

**Path Parameters**:

- `invitation_id`: Unique identifier of the invitation

**Response Format**:

`200 OK`:

```json
{
  "invitation_id": "c3d4e5f6-a7b8-9012-cdef-123456789012",
  "token_prefix": "c2FtLWlu",
  "audience_id": "default",
  "status": "revoked",
  "claims": {
    "email": "sam@enterprise.com"
  },
  "locked_claims": ["email"],
  "note": "Onboarding Sam",
  "created_by": {
    "kind": "client",
    "id": "my-client-app",
    "display_name": "My Client App"
  },
  "created_at": "2026-03-29T08:30:00",
  "expires_at": "2026-04-05T08:30:00",
  "revoked_at": "2026-03-30T11:05:00",
  "revoked_by": {
    "kind": "admin",
    "id": "1f0e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b",
    "user": {
      "user_id": "1f0e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b",
      "status": "enabled",
      "created_at": "2026-01-02T09:00:00",
      "claims": {
        "email": "admin@enterprise.com"
      }
    }
  }
}
```

**Errors**:

| Error code | Description |
|------------|-------------|
| `invitation.cannot_revoke` | The invitation cannot be revoked because it is in status `{status}`; only a pending invitation can be revoked. |
| `not_found` | The resource you are looking for is not available on this authorization server. |

**Use Cases**:

- Revoke an invitation that was sent to the wrong person
- Cancel an invitation after an employee's offer is rescinded
- Clean up unused invitations as part of a security audit


### Interactive Flow Session Management

Endpoints for observing the [interactive flow](/concepts/authentication/interactive_flow) sessions the server currently holds.
Requires the `admin:interactive-flow-sessions:read` scope.

::: warning This is not a history
Expired sessions are collected every fifteen minutes, so the window these endpoints see is the session lifetime plus
up to a quarter of an hour. An empty result means *nothing in flight*, not *nothing ever happened*, and a session an
operator read a moment ago may be gone by the time they open it.
:::

#### List Interactive Flow Sessions

**Path**: `/api/v1/admin/interactive-flow-sessions`

**Method**: GET

**Authentication**: Access token with `admin:interactive-flow-sessions:read` scope

**Purpose**: Retrieves a paginated list of the interactive flow sessions currently in flight, each with the
[type](/concepts/authentication/interactive_flow#types-and-steps) of flow it runs, the [step](/concepts/authentication/interactive_flow#types-and-steps)
it stands on, the account it identified, and the place it was last driven from.

**Query Parameters**:

- `page`, `size`, `sort`, `q` and every filter criterion — see [Collections](#collections)

**Fields**:

| Field | Type | Sortable | Searchable |
|---|---|---|---|
| `client` | `enum` — the clients this deployment configures, and those stored sessions were started for | Yes | Yes |
| `expiration_date` | `date_time` | Yes | — |
| `flow_type` | `enum` — `oauth2_authorize`, `mfa_enrollment`, `link_provider` | Yes | — |
| `id` | `uuid` | — | — |
| `ip` | `string` — every address the session was driven from | — | Yes |
| `session_date` | `date_time` | Yes | — |
| `signed_up` | `boolean` — whether the account was created during this session | Yes | — |
| `status` | `enum` — `ongoing`, `completed`, `cancelled`, `failed`, `expired` | Yes | — |
| `step` | `enum` — `confirm`, `sign_in`, `sign_up`, `consent`, `claims`, `claims_validation`, `mfa_enrollment`, `totp_enrollment`, `passkey_enrollment`, `mfa_challenge`, `totp_challenge`, `passkey_challenge`, `reauthentication`, `link_provider`, `password_reset`, `password_reset_validation`, `password_reset_choice` — every step the session carries | — | — |
| `user` | `uuid` — the account the session identified | — | — |
| `user_agent` | `string` — every user agent the session was driven with | — | Yes |

`client`, `ip`, `user`, and `user_agent` may be absent, so each also admits `is_null` —
`user.is_null=true` lists the sessions that have identified nobody yet.

`step` matches a session carrying that step anywhere in its list, whether passed, current or still ahead, and not only
one standing on it: `step=totp_challenge` keeps every session that asked for an authenticator app code, wherever it
stands now. `ip` and `user_agent` each read every place the session was driven from, so `ip=203.0.113.42`
keeps a session driven from that address among others, and `ip.ne=203.0.113.42` keeps only the sessions never driven
from it, while the response publishes only the most recent of them.

`client` and `user` take the identifiers of the client and the account the response publishes as objects, and
`client` sorts by identifier too.

```
GET /api/v1/admin/interactive-flow-sessions?status=ongoing&flow_type=oauth2_authorize&sort=-session_date
```

**Default order**: `session_date`, ascending — the oldest session in flight first.

**Response Format**:

`200 OK`:

```json
{
  "sessions": [
    {
      "id": "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
      "status": "ongoing",
      "flow_type": "oauth2_authorize",
      "current_step": "totp_enrollment",
      "client": {
        "id": "my-app",
        "display_name": "My App"
      },
      "signed_up": false,
      "user": {
        "user_id": "550e8400-e29b-41d4-a716-446655440000",
        "status": "enabled",
        "created_at": "2026-01-15T14:30:00",
        "claims": {
          "email": "jane@example.com"
        }
      },
      "ip": "203.0.113.42",
      "user_agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
      "session_date": "2026-09-19T09:12:44",
      "expiration_date": "2026-09-19T09:27:44"
    }
  ],
  "page": 0,
  "size": 20,
  "total": 7
}
```

| Field                | Type    | Description                                                                                                        |
|----------------------|---------|----------------------------------------------------------------------------------------------------------------------|
| `client`             | object  | The client the session was started for, as its `id` and the [`display-name`](/reference/configuration/client) the configuration gives it — absent when it gives none, or no longer declares the client. Absent where an administrator started the session, or where nothing named a client. |
| `current_step`       | string  | The step the session stands on — the first one the person has yet to complete — as the `step` filter takes it. Absent for a session that completed, cancelled or failed, once every step is completed, and where the server could not tell which step the session stands on. |
| `expiration_date`    | string  | When the session expires.                                                                                          |
| `flow_type`          | string  | The type of flow the session runs, decided when it started and never changed: `oauth2_authorize` for an authorization request a client sent, `mfa_enrollment` for setting up a second factor, `link_provider` for linking a provider. The last two are started by a client or an administrator on a signed-in person's behalf. |
| `id`                 | string  | Unique identifier of the session.                                                                                  |
| `ip`                 | string  | The address the session was last driven from. The places before this one are on the session's own listing.         |
| `session_date`       | string  | When the session started.                                                                                          |
| `signed_up`          | boolean | Whether the account was created during this session. This is what tells a sign-up in progress apart from a person who has not identified themselves at all. |
| `status`             | string  | `ongoing`, `completed`, `cancelled`, `failed` or `expired`.                                                        |
| `user`               | object  | The account the session identified. Absent where it identified nobody, and where the account is one this session is still signing up. It never carries the user's [last activity](/concepts/accounts/end-user_management#last-activity), which `admin:users:read` covers and this scope does not. |
| `user_agent`         | string  | The user agent observed alongside that address.                                                                    |

`ip` and `user_agent` are the place the session was **last** driven from, not the only place it holds, while `q`
matches any of them. A row whose address does not match what the operator searched for is therefore not a bug — the
match was on an earlier place. Every place a session holds is on
[List Session Security Contexts](#list-session-security-contexts).

A type and a step are each published as their value alone: branch on `flow_type` and `current_step`, and send them
back as the `flow_type` and `step` filters. The name a person reads for each is the one the `flow_type` and `step`
fields' values carry on `/api/v1/admin/interactive-flow-sessions/capabilities`, in the language the request asks for —
see [Capabilities](/reference/api/collections#capabilities).

::: info `expired` never relabels a terminal session
`expired` means the session was still ongoing when its expiration passed — nobody finished it. A session that
completed, cancelled or failed first keeps the status it reached.
:::

**Errors**:

See [Collections](#collections) for the errors a bad page, filter, order or search returns.

**Use Cases**:

- Answer a user who says they clicked sign in and nothing happened, by finding the session they are stuck in
- Watch what is in flight for one client, or for one person, while a release is rolling out
- Find the sessions driven from an address or a user agent an incident named

#### Get Interactive Flow Session

**Path**: `/api/v1/admin/interactive-flow-sessions/{session_id}`

**Method**: GET

**Authentication**: Access token with `admin:interactive-flow-sessions:read` scope

**Purpose**: Retrieves one interactive flow session: every step it carries, where each one stands, and the values the
session holds for its type and for each step.

**Path Parameters**:

- `session_id`: Unique identifier of the interactive flow session

**Response Format**:

`200 OK`:

```json
{
  "id": "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
  "status": "ongoing",
  "flow_type": "oauth2_authorize",
  "client": {
    "id": "my-app",
    "display_name": "My App"
  },
  "flow_id": "default",
  "user": {
    "user_id": "550e8400-e29b-41d4-a716-446655440000",
    "status": "enabled",
    "created_at": "2026-01-15T14:30:00",
    "claims": {
      "email": "jane@example.com"
    }
  },
  "signed_up": false,
  "session_date": "2026-09-19T09:12:44",
  "expiration_date": "2026-09-19T09:27:44",
  "debug": [
    { "code": "client_id", "type": "text", "value": "my-app" },
    { "code": "redirect_uri", "type": "text", "value": "https://my-app.com/callback" },
    { "code": "requested_scopes", "type": "text_list", "value": ["openid", "profile", "email"] },
    { "code": "consented_scopes", "type": "text_list", "value": ["profile", "email"] },
    { "code": "consented_at", "type": "date" },
    { "code": "consented_by", "type": "text" },
    { "code": "granted_scopes", "type": "text_list" },
    { "code": "granted_at", "type": "date" },
    { "code": "granted_by", "type": "text" },
    { "code": "invitation_id", "type": "text" },
    { "code": "state", "type": "presence", "value": true },
    { "code": "nonce", "type": "presence", "value": false },
    { "code": "code_challenge", "type": "presence", "value": true },
    { "code": "code_challenge_method", "type": "text", "value": "S256" }
  ],
  "steps": [
    {
      "step": "sign_in",
      "status": "completed",
      "debug": []
    },
    {
      "step": "mfa_enrollment",
      "status": "completed",
      "debug": [
        { "code": "enrolled_methods", "type": "text_list", "value": [] },
        { "code": "mfa_passed_at", "type": "date" }
      ]
    },
    {
      "step": "totp_enrollment",
      "status": "current",
      "debug": [
        { "code": "mfa_passed_at", "type": "date" }
      ]
    },
    {
      "step": "consent",
      "status": "pending",
      "debug": [
        { "code": "accepted_scopes", "type": "text_list" },
        { "code": "accepted_at", "type": "date" }
      ]
    },
    {
      "step": "claims",
      "status": "pending",
      "debug": [
        { "code": "missing_claims", "type": "text_list", "value": ["phone_number"] }
      ]
    },
    {
      "step": "claims_validation",
      "status": "pending",
      "debug": [
        { "code": "validation_media", "type": "text_list", "value": [] }
      ]
    }
  ]
}
```

| Field                  | Type    | Description                                                                                                      |
|------------------------|---------|--------------------------------------------------------------------------------------------------------------------|
| `debug`                | array   | The values the session holds for its type rather than for any one step. Empty for a type that holds none of its own. |
| `error_description`    | string  | The message `error_description_id` names, as the error page showed it to the end-user but in the language the request asks for in `Accept-Language`. It may be reworded in any release. Absent along with `error_description_id`, and where this server holds no message under that identifier. |
| `error_description_id` | string  | Identifier of the message the end-user was shown on the error page: the failure's own, or `description.internal_server_error` where the failure names none. Absent unless `status` is `failed` or `expired`. |
| `error_details`        | string  | The technical message `error_details_id` names, in the language the request asks for. It may name a claim, a provider or a configuration key, and may be reworded in any release. Published whatever the `print-details-in-error` feature says, unlike the `details` of an [error](#error-format). Absent along with `error_details_id`, and where this server holds no message under that identifier. |
| `error_details_id`     | string  | Identifier of the message detailing, technically, what the session failed with. Absent unless `status` is `failed` or `expired`. |
| `error_values`         | object  | Values interpolated into `error_details` and `error_description`, keyed by name. Absent unless `status` is `failed` or `expired`. |
| `flow_id`              | string  | Identifier of the interactive flow the person is going through.                                                  |
| `steps`                | array   | Every step the session carries, in the order it takes the person through them.                                   |

The remaining fields are the ones the listing publishes, with the same meaning.

An `expired` session did not fail — nobody finished it — and still carries the failure the end-user is shown on
reaching it again: `error_details_id` `auth.interactive_flow_session.validate.expired`, `error_description_id`
`description.oauth2.expired`, and `error_values` holding the `expirationDate` it passed.

Each entry of `steps` carries the `step` it is about, its `status` — `completed`, `current` or `pending` — and a `debug`
array of the values the session holds for it. The `current` step is the one the listing publishes as `current_step`. A
terminal session has no `current` step; a session that was ongoing when it expired still has one. A step the person
passed and was sent back to is `current` again, not `completed`: a required claim cleared from the claim validation
page sends them back to the claims.

The list grows while the session runs, as the [interactive flow](/concepts/authentication/interactive_flow#types-and-steps) adds
steps: an authorization starts with `sign_in` — `sign_up` where an invitation brought the person — then `consent`,
`claims` and `claims_validation`, and gains the second factor right after the sign-in or sign-up once the account calls for one.

Each `debug` entry, of the session's and of a step's alike, carries:

- `code`: what the value is. The code is the contract: it is never renamed, and a new one may appear in any release,
  so a reader keyed on codes renders one it does not know under the code itself
- `type`: how `value` is written — `text` a string, `text_list` an array of strings, `date` a date and time in
  [UTC](#date-and-time-format), and `presence` a boolean saying whether the session holds a value this server does not
  publish
- `value`: the value, in that type. Absent when the session holds nothing for it, and the entry is listed all the same.
  An empty array is a value: `enrolled_methods` is `[]` for an account that has enrolled no MFA method, and absent only
  where the session has identified nobody

Only `oauth2_authorize` answers entries in the session's own `debug`: `client_id`, `redirect_uri`, `requested_scopes`,
`consented_scopes`, `consented_at`, `consented_by`, `granted_scopes`, `granted_at`, `granted_by`, `invitation_id`,
`state`, `nonce`, `code_challenge`, `code_challenge_method`. Its scope, consent and grant codes carry the values
[Get Grant](#get-grant) publishes under the same names; `consented_at`, `consented_by` and the `granted_*` codes hold
none until the session completes, as the authorization is only recorded then. A request that failed validation still
answers every one of its codes, each with no `value`: what went wrong is on `error_details_id` and `error_description_id`.

| Step                        | Codes                                                                                                                  |
|-----------------------------|------------------------------------------------------------------------------------------------------------------------|
| `claims`                    | `missing_claims`: the identifier claims and required claims holding no value, then the claims the [invitation](/concepts/accounts/invitation#proposing-a-pre-assigned-value) proposes that the person has not answered |
| `claims_validation`         | `validation_media`: the media a code must still be validated through, such as `email`                                  |
| `confirm`                   | `action`, `initiated_by` (`client` or `admin`), `client_id` (absent where an administrator started it), `confirmed_at` |
| `consent`                   | `accepted_scopes`, `accepted_at`: what the person accepted on the [consent page](/concepts/authorization/consent#the-consent-page), and when — absent until they accept |
| `link_provider`             | `target_provider_id`, `target_subject` (absent unless only one identity at that provider may be linked), `authorizing_provider_id` |
| `mfa_challenge`             | `mfa_passed_at`, `challengeable_methods`                                                                               |
| `mfa_enrollment`            | `enrolled_methods` (every method the account holds, enabled or not), `mfa_passed_at`, `second_choice_skipped_at` (when the end-user skipped the [second choice](/reference/api/flow#mfa-enrollment-selection)), `first_choice_passed_over_at` (when an optional enrollment was passed over, the browser able to use none of its methods) |
| `passkey_challenge`         | `mfa_passed_at`                                                                                                        |
| `passkey_enrollment`        | `mfa_passed_at`                                                                                                        |
| `password_reset`            | `code_sent_to_user_id` (absent where no code was sent), `requested_at`                                                 |
| `password_reset_choice`     | `password_chosen_at`                                                                                                   |
| `password_reset_validation` | `code_proven_at`                                                                                                       |
| `reauthentication`          | `user_id`: the account to prove, `primary_credential_proven_at`                                                        |
| `sign_in`, `sign_up`        | none                                                                                                                   |
| `totp_challenge`            | `mfa_passed_at`                                                                                                        |
| `totp_enrollment`           | `mfa_passed_at`                                                                                                        |

Neither the identifier a password reset was asked for nor anything of the new password is published.

**A credential is never published here.** `state`, `nonce` and `code_challenge` are `presence` entries — `true` where
the request carried one — and never their values. The method a code challenge was sent with is an entry of its own,
`code_challenge_method`, absent where the request carried no code challenge.

::: info Branch on the identifiers, read the sentences
`error_details_id` and `error_description_id` are what to branch on, group sessions by and search for: the sentences
beside them, `error_details` and `error_description`, are rendered in the language of the request and may be reworded
in any release. A session that recorded an identifier this server holds no message under — one an upgrade renamed —
carries no sentence for it, and the identifier still says what the session failed with. A `debug` entry is keyed the
same way, with no sentence beside it: branch on its `code` and its `type`, and choose the words a person reads for it
yourself.
:::

**Errors**:

| Error code  | Description                                                                     |
|-------------|-----------------------------------------------------------------------------------|
| `not_found` | The resource you are looking for is not available on this authorization server. |

A session that has already been collected answers `not_found` like one that never existed.

**Use Cases**:

- See which step a stalled session is stopped at, and the values the session holds for it
- Read what a failed or expired session ended with, to see why the person did not get through: the failure is
  recorded on the session, not written to the [log](/deploy/run/monitoring/logs#what-is-not-logged)
- Confirm whether a session signed a new account up or identified an existing one

#### List Session Security Contexts

**Path**: `/api/v1/admin/interactive-flow-sessions/{session_id}/security-contexts`

**Method**: GET

**Authentication**: Access token with `admin:interactive-flow-sessions:read` scope

**Purpose**: Retrieves a paginated list of the places one interactive flow session was driven from — one entry per
distinct address and user agent, counting the requests that came from it rather than repeating them.

**Path Parameters**:

- `session_id`: Unique identifier of the interactive flow session

**Query Parameters**:

- `page`, `size`, `sort`, `q` and every filter criterion — see [Collections](#collections)

**Fields**:

| Field | Type | Sortable | Searchable |
|---|---|---|---|
| `city` | `string` | Yes | Yes |
| `country_code` | `string` | Yes | Yes |
| `first_seen_date` | `date_time` | Yes | — |
| `ip` | `string` | — | Yes |
| `last_seen_date` | `date_time` | Yes | — |
| `observation_count` | `number` — how many requests came from here | Yes | — |
| `proven_date` | `date_time` — when a credential was last proven from here | Yes | — |
| `region` | `string` | Yes | Yes |
| `time_zone` | `timezone` | Yes | — |
| `user_agent` | `string` | — | Yes |

Every field but `ip`, `first_seen_date`, `last_seen_date` and `observation_count` may be absent, so each of the others
also admits `is_null` — `proven_date.is_null=false` lists the places a credential was actually proven at.

The `region_code` field the response publishes is not one this listing filters or orders on.

**Default order**: `-last_seen_date` — the place seen most recently first.

::: warning A walk through these pages may skip or repeat an entry
The default order is on the last sighting, and every request the session makes rewrites it. Two calls still agree on a
snapshot, but a walk in progress can see an entry twice or skip one. Order on `first_seen_date` to walk a stable key.
:::

**Response Format**:

`200 OK`:

```json
{
  "security_contexts": [
    {
      "ip": "203.0.113.42",
      "user_agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
      "country_code": "FR",
      "region_code": "IDF",
      "region": "Île-de-France",
      "city": "Paris",
      "time_zone": "Europe/Paris",
      "first_seen_date": "2026-09-19T09:12:44",
      "last_seen_date": "2026-09-19T09:18:02",
      "observation_count": 11,
      "proven_date": "2026-09-19T09:13:10"
    }
  ],
  "page": 0,
  "size": 20,
  "total": 2
}
```

| Field               | Type    | Description                                                                                                       |
|---------------------|---------|---------------------------------------------------------------------------------------------------------------------|
| `city`              | string  | City the edge placed the address in.                                                                              |
| `country_code`      | string  | Country the edge placed the address in.                                                                           |
| `first_seen_date`   | string  | When this place was first seen driving the session.                                                               |
| `ip`                | string  | Address the requests were observed coming from.                                                                   |
| `last_seen_date`    | string  | When this place was last seen driving the session.                                                                |
| `observation_count` | integer | How many requests of this session came from here. A session driven from one place for eleven requests is one entry saying eleven rather than eleven entries. |
| `proven_date`       | string  | When a credential was last proven from here. Absent for a place only requests were seen from — which anybody holding the session's state can produce, so this is what tells a proven place from a merely observed one. |
| `region`            | string  | Region the edge placed the address in.                                                                            |
| `region_code`       | string  | Region code the edge placed the address in.                                                                       |
| `time_zone`         | string  | Time zone the edge placed the address in.                                                                         |
| `user_agent`        | string  | User agent the requests announced themselves with. Absent when none arrived.                                      |

The geo fields are the words of the edge in front of this server, unaltered, and each is present only where that edge
sent it. See [Security Context](/reference/configuration/security-context) for how the edge's headers are read.

::: warning `proven_date` separates two very different rows
Every request against a session writes a place, and the signed state a flow travels under carries no identity — so
anybody holding a state URL can have an entry recorded. An entry **with** a `proven_date` is one where a credential
verified *and* resolved that session's user; an entry **without** one says a request arrived and nothing more. Only
a proven place is ever kept on the grant the flow opens.

Reading an entry with no `proven_date` as the person's own is reading an attacker's user agent as theirs.
:::

**The collection is bounded and rolls over.** A session holds at most ten places — fixed in the server rather than
configured — and a request from a new one beyond that drops the place seen least recently, never the place a
credential was proven at. A place a reader saw earlier may therefore be gone, and a place rolled out and seen again
returns counting from one.

**Errors**:

| Error code  | Description                                                                     |
|-------------|-----------------------------------------------------------------------------------|
| `not_found` | The resource you are looking for is not available on this authorization server. |

See [Collections](#collections) for the errors a bad page, filter, order or search returns.

**Use Cases**:

- Tell a session driven from one browser apart from one being driven from two places at once
- Check whether the request that proved a credential came from the same place as the rest of the flow
- Read the addresses a stalled sign-in was attempted from, before the session is collected
