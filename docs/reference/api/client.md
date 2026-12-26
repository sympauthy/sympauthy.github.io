# Client API

The Client API provides endpoints allowing client applications to query the authorization server for information about
end-users. This API enables client applications to retrieve user data and manage the [claims](/concepts/claims/) —
the pieces of information held about an end-user — they are authorized to write.

All Client API endpoints are under `/api/v1/client/` and require client authentication.

## Client Scopes

Client scopes follow the `{resource}:{action}` naming convention. They control what operations a client application
can perform through the Client API, or open the claim [doors](/concepts/claims/access#doors) whose expression asks
for them. See [Scope](/concepts/authorization/scope#client-scope) for details on how client scopes
are granted.

| Scope                | Description                                              |
|----------------------|----------------------------------------------------------|
| `invitations:read`   | List and view [invitations](/concepts/accounts/invitation) created by this client |
| `invitations:write`  | Create and revoke [invitations](/concepts/accounts/invitation)  |
| `ssf:stream:read`    | Read the client's [Shared Signals stream](/reference/security#shared-signals-stream) and ask for a verification event, a test of delivery, at `/api/ssf` rather than under `/api/v1/client/` |
| `users:read`         | List the users holding the consent the client acts under |
| `users:claims:read`  | Read, through the [claim endpoints](#claims), the claims whose `readable-by-client` door asks for it — as the shipped `application` [template](/reference/configuration/claim#templates-claims-id)'s door does |
| `users:claims:write` | Write, through the [claim endpoints](#claims), the claims whose `writable-by-client` door asks for it — as the shipped `application` template's door does |
| `users:mfa:read`     | *(Reserved)* Read a user's MFA enrollment status — no endpoint consumes it yet |
| `users:mfa:write`    | Start [MFA enrollment](#multi-factor-authentication-mfa) for a signed-in user |
| `users:providers:write` | Start [provider linking](#provider-linking) for a signed-in user      |

## Authentication

All Client API endpoints require authentication using an OAuth 2.1 access token obtained via the Client Credentials
flow.

### Obtaining an Access Token

To authenticate with the Client API, you must first obtain an access token using the OAuth 2.1 Client Credentials grant:

**Step 1**: Request an access token from the Token Endpoint

**Endpoint**: `/api/oauth2/token`

**Method**: POST

**Request Format**:

```
POST /api/oauth2/token
Content-Type: application/x-www-form-urlencoded

grant_type=client_credentials
&client_id=YOUR_CLIENT_ID
&client_secret=YOUR_CLIENT_SECRET
```

**Response Format**:

```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "bearer",
  "expires_in": 3600
}
```

**Step 2**: Use the access token in Client API requests

Include the access token in the `Authorization` header, under the scheme its `token_type` names. A token issued with
`token_type: "bearer"` is sent as a bearer token:

```http
GET /api/v1/client/users
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

A token issued with `token_type: "DPoP"` is
[bound to the key the client signed its proof with](/reference/security#dpop-demonstrating-proof-of-possession). It is
sent under the `DPoP` scheme, with a new proof in the `DPoP` header on every request, and is refused if sent as a
bearer token — even beside a valid proof:

```http
GET /api/v1/client/users
Authorization: DPoP eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
DPoP: eyJ0eXAiOiJkcG9wK2p3dCIsImFsZyI6IkVTMjU2IiwiandrIjp7...
```

### Authorization

Most Client API endpoints require a specific client scope, and the access token must include it. The
[claim endpoints](#claims) require none: each claim's [ACL](/concepts/claims/access) decides what the client
reads and writes there.

- If no access token is sent: **401 Unauthorized** (`unauthorized`)
- If a token is sent but cannot be accepted: **401 Unauthorized** with the code saying why — see
  [Why an access token is refused](#why-an-access-token-is-refused)
- If the token was not obtained through `client_credentials` — an end-user's access token, for instance: **403
  Forbidden** (`forbidden`), on every endpoint, the claim endpoints included
- If the token is valid but lacks the scope the endpoint requires: **403 Forbidden** (`forbidden`). The claim
  endpoints never answer this case.

The required scope for each endpoint is documented in the [Endpoints](#endpoints) section below.

### Error format

When a request to one of this API's `/api/v1/client/...` endpoints fails, it responds with a JSON error object
containing the HTTP `status`, a stable machine-readable `error_code`, a user-facing `description`, and — only when the
`print-details-in-error` feature is enabled on the server — a technical `details` message. Each failure case in this
page is listed by its `error_code` and `description`.

An error refusing several values of a body at once — `flow.claims.invalid` is the one on this page — also carries
`properties`, a list with one entry per refused value: its `path` in the body, and its own `error_code`,
`description` and `details`, read the same way as the error's.

> A failed request to `/api/oauth2/token` — where an access token is obtained — answers a different body: the one
> [RFC 6749 section 5.2](https://datatracker.ietf.org/doc/html/rfc6749#section-5.2) defines, naming the code `error`
> and the text `error_description`, with no `status` and no `error_code`. See
> [Error Responses](/reference/oauth2_compatibility#error-responses).

The following errors may be returned by any endpoint:

| Error code              | Status | Description                                                                    |
|-------------------------|--------|--------------------------------------------------------------------------------|
| `unauthorized`          | 401    | The access to this resource is protected. Please authenticate before retrying. |
| `forbidden`             | 403    | The access token does not include the required scope to access this resource. Also answered to a token not obtained through `client_credentials`, as described in [Authorization](#authorization). |
| `parameter.malformed`   | 400    | A parameter cannot be read as the type the operation expects.                  |
| `parameter.missing`     | 400    | A required parameter was not carried by the request.                           |
| `not_found`             | 404    | The resource you are looking for is not available on this authorization server. |
| `method.unsupported`    | 405    | The route does not answer the request's method.                                |
| `accept.unsupported`    | 406    | The operation answers with none of the media types the request accepts.         |
| `internal_server_error` | 500    | Internal server error.                                                         |
| `temporarily_unavailable` | 503  | The server cannot serve this request for now. Please try again shortly. Answered while the database is not called after failing repeatedly, as its [condition](/deploy/run/monitoring/conditions#the-conditions) describes; the `Retry-After` header gives the seconds to wait before sending the request again. |

An endpoint taking a JSON body may also answer:

| Error code              | Status | Description                                                                     |
|-------------------------|--------|---------------------------------------------------------------------------------|
| `body.malformed`        | 400    | The body is not JSON, or a property in it is missing or holds a value of the wrong type. |
| `body.missing`          | 400    | The operation takes a body and the request carried none.                        |
| `body.too_large`        | 413    | The body is larger than this server is configured to accept.                    |
| `content_type.unsupported` | 415 | The operation does not read a body of the request's content type.               |

### Why an access token is refused

A request carrying an access token this server will not accept is answered **401 Unauthorized** with the code saying
why.

| Error code                    | When                                                                                                 |
|-------------------------------|------------------------------------------------------------------------------------------------------|
| `unauthorized`                | No access token is sent.                                                                             |
| `jwt.malformed`               | The access token is not a signed JWT.                                                                |
| `jwt.invalid_signature`       | The access token is not signed with the key this server signs access tokens with.                    |
| `jwt.expired`                 | The access token has expired.                                                                        |
| `token.invalid_token_id`      | This server issued no such access token.                                                             |
| `grant.revoked`               | The [grant](/concepts/grants/grant) the access token was issued under was revoked.                         |
| `grant.client_disabled`       | The client the grant of the access token was opened for is [no longer in the configuration](/reference/configuration/client#removing-a-client). |
| `grant.mismatching_audience`  | The grant of the access token was opened for an audience the client has since [moved out of](/concepts/grants/grant#a-grant-does-not-outlive-its-client). |
| `grant.actor_revoked`         | The access token was obtained by token exchange, and the grant of the token presented in that exchange was revoked. |
| `grant.actor_expired`         | The access token was obtained by token exchange, and the grant of the token presented in that exchange has expired. |

A request presenting a DPoP-bound access token, or presenting one under the `DPoP` scheme, is refused with one of
these instead. The proof is checked as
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

**Every endpoint of the Client API that returns a collection follows the
[collection grammar](/reference/api/collections)**: `page` and `size` to read a page, and `{field}` or
`{field}.{operator}` to filter it; a listing that orders on something also accepts `sort`, and one that searches
something also accepts `q`. That page holds the operators, the paging bounds and the
[error codes](/reference/api/collections#errors).

This API publishes no `capabilities` endpoint — what reads it is generated from the published OpenAPI specification.
The fields each listing offers are named with it below.

## Endpoints

### User Management

Endpoints for listing users and viewing their authorization status. Requires the `users:read` scope.

#### List Users

**Path**: `/api/v1/client/users`

**Method**: GET

**Authentication**: Access token with `users:read` scope

**Purpose**: Retrieves a paginated list of all end-users holding the [consent](/concepts/authorization/consent#who-shares-a-consent) the requesting client acts under: the one they gave the [audience](/concepts/clients/audience) the client belongs to, for a [first-party client](/concepts/clients/client#first-party-and-third-party-clients), or the one they gave the client itself, for a third-party client.

**Query Parameters**:

- `page` and `size` — see [Collections](#collections)

**Fields**:

| Field | Type | Sortable | Searchable |
|---|---|---|---|
| `provider_id` | `string` — exact match only | — | — |
| `subject` | `string` — exact match only | — | — |

Both fields accept an exact match and nothing else. `provider_id` restricts the page to users linked to that
provider, and `subject` narrows it further to the account bearing it.

```
GET /api/v1/client/users?provider_id=discord&subject=123456789012345678
```

A `subject` sent without a `provider_id` identifies nobody — a subject is a provider's own word for a person —
and is refused with `client.subject_without_provider`.

It orders on nothing and searches nothing, so a `sort` or a `q` sent to it is refused with
`collection.sort.unknown_field` or `collection.search.unsupported`.

**Default order**: oldest consent first.

**Response Format**:

`200 OK`:

```json
{
  "users": [
    {
      "user_id": "550e8400-e29b-41d4-a716-446655440000",
      "identifier_claims": {
        "email": "jane@example.com"
      },
      "providers": [
        {
          "provider_id": "discord",
          "subject": "123456789012345678",
          "linked_at": "2026-01-15T14:30:00"
        }
      ],
      "consented_scopes": [
        "profile",
        "email"
      ],
      "consented_at": "2026-01-15T14:30:00"
    },
    {
      "user_id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
      "identifier_claims": {
        "email": "john@example.com"
      },
      "providers": [
        {
          "provider_id": "google",
          "subject": "109876543210",
          "linked_at": "2026-02-20T09:15:30"
        }
      ],
      "consented_scopes": [
        "email"
      ],
      "consented_at": "2026-02-20T09:15:30"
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
| `client.subject_without_provider` | The `subject` query parameter requires a `provider_id` to be specified. |

**Properties**:

- `users`: Array of user consent records
    - `user_id`: Unique identifier of the end-user
    - `identifier_claims`: Object containing the user's identifier claim values as key/value pairs. Only claims configured as identifiers are included.
    - `providers`: Array of linked provider identity records
        - `provider_id`: Identifier of the external provider (e.g. `"discord"`, `"google"`)
        - `subject`: The user's unique identifier at the provider
        - `linked_at`: When the provider was linked
    - `consented_scopes`: List of OAuth scopes in the consent the client acts under. Only
      [consentable scopes](/concepts/authorization/scope#consentable-scope) are consented to, so `openid` is never in
      it. Empty for a user whose authorizations asked for none, such as `openid` alone: the user is listed all the same
    - `consented_at`: When that consent was first given
- `page`: Current page number
- `size`: Number of results per page
- `total`: Total number of users holding the consent, those whose `consented_scopes` is empty included

**Use Cases**:

- Audit which users have authorized the audience
- Display active user connections in client admin panels
- Synchronize user access across distributed systems
- Monitor application usage and user adoption

---

#### Get User Info

**Path**: `/api/v1/client/users/{user_id}`

**Method**: GET

**Authentication**: Access token with `users:read` scope

**Purpose**: Retrieves basic information about a specific end-user and their authorization status with the client.

**Path Parameters**:

- `user_id`: Unique identifier of the end-user

**Response Format**:

`200 OK`:

```json
{
  "user_id": "550e8400-e29b-41d4-a716-446655440000",
  "identifier_claims": {
    "email": "jane@example.com"
  },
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
  "consented_scopes": ["profile", "email"],
  "consented_at": "2026-01-15T14:30:00"
}
```

**Errors**:

| Error code | Description |
|------------|-------------|
| `not_found` | The resource you are looking for is not available on this authorization server. |

**Properties**:

- `user_id`: Unique identifier of the end-user
- `identifier_claims`: Object containing the user's identifier claim values as key/value pairs. Only claims configured as identifiers are included.
- `providers`: Array of linked provider identity records
    - `provider_id`: Identifier of the external provider (e.g. `"discord"`, `"google"`)
    - `subject`: The user's unique identifier at the provider
    - `linked_at`: When the provider was linked
- `consented_scopes`: List of OAuth scopes in the consent the client acts under. Only
  [consentable scopes](/concepts/authorization/scope#consentable-scope) are consented to, so `openid` is never in it.
  Empty for a user whose authorizations asked for none, such as `openid` alone
- `consented_at`: When that consent was first given

**Use Cases**:

- Check authorization status for a specific user
- Verify which scopes a user has consented to
- Determine when a user first consented

---

### Claims

Endpoints for reading and updating user claims. Calling them requires no scope: what a client may read or write is
decided by each claim's [ACL](/concepts/claims/access), not by a scope of the endpoint. `users:claims:read` and
`users:claims:write` matter only where a claim's [door](/concepts/claims/access#doors) asks for them, as the shipped
`application` [template](/reference/configuration/claim#templates-claims-id)'s doors do.

Both endpoints answer `not_found` for a user who does not hold the active [consent](/concepts/authorization/consent) the client
acts under — its [audience](/concepts/clients/audience)'s for a
[first-party client](/concepts/clients/client#first-party-and-third-party-clients), its own for a third-party client — one
that never consented, or whose consent was revoked, exactly as for a user that does not exist. A user who consented
only to the audience's own applications is not found by a third-party client, and the other way round. For a user who consented, the ACL decides which of their claims the client reads and writes.

#### Get User Claims

**Path**: `/api/v1/client/users/{user_id}/claims`

**Method**: GET

**Authentication**: Access token of the client, obtained through `client_credentials`. Which claims it is told is
decided by each claim's [`readable-by-client`](/reference/configuration/claim#claims-id-acl) door, not by a scope of
the endpoint.

**Purpose**: Retrieves claims associated with a specific end-user. Returns claims that the client is authorized to
read based on each claim's [ACL](/reference/configuration/claim#claims-id-acl).

**Path Parameters**:

- `user_id`: Unique identifier of the end-user

**Response Format**:

`200 OK`, for a client holding `users:claims:read`, about an end-user who consented to `profile`, `email` and `phone`
for its audience:

```json
{
  "user_id": "550e8400-e29b-41d4-a716-446655440000",
  "claims": {
    "sub": "550e8400-e29b-41d4-a716-446655440000",
    "updated_at": 1768487400,
    "email": "user@example.com",
    "name": "John Doe",
    "given_name": "John",
    "family_name": "Doe",
    "phone_number": "+1234567890",
    "birthdate": "1990-01-15",
    "department": "Engineering",
    "employee_id": "EMP-12345",
    "preferences": {
      "theme": "dark"
    }
  }
}
```

**Errors**:

| Error code | Status | Description |
|------------|--------|-------------|
| `not_found` | 404 | The resource you are looking for is not available on this authorization server. |

**Properties**:

- `user_id`: Unique identifier of the end-user
- `claims`: Object containing the user's claims. Which claims are included depends on each claim's
  [ACL](/reference/configuration/claim#claims-id-acl):
    - A claim is included when its `readable-by-client` expression is true for the client — for instance
      when the end-user consented to the scope it names, or when the client holds the client scope it names
    - When a door's expression calls [`SCOPE_IS_CONSENTED`](/reference/expressions/functions#scope-is-consented),
      it is answered from the consent the client acts under
    - A [`json`](/reference/configuration/claim#claims-id-type) claim's value is an object, as it was written —
      `preferences` above — and every other claim's value is a string, a number or a boolean
    - Only claim values are returned. The verification status of a claim — `email_verified` beside `email`, for
      instance — is not: only `/api/openid/userinfo` publishes it, beside the value

**Important Notes**:

- Claims scoped to a different [audience](/concepts/clients/audience) than the requesting client are filtered out. Only
  claims that are unscoped or scoped to the client's audience are returned.
- Each OpenID Connect claim the shipped configuration declares requires the end-user's consent to the scope the
  specification puts it in; a claim on the shipped `application` template is returned to any client holding
  `users:claims:read`, whatever the end-user consented to. Both are customizable through
  [ACL configuration](/reference/configuration/claim#claims-id-acl).
- `sub` and `updated_at` are computed by the server rather than stored. They are returned to a client the end-user
  consented to `profile` for, or to one holding `users:claims:read`, and no configuration changes that.
- A claim whose `readable-by-client` door is shut to the client is left out of `claims`, and the response is
  `200 OK` even when none is left. The client is not told why a claim is missing: it comes back once the end-user
  consents to the scope its door asks for, through an [authorization](/concepts/authorization/user_authorization) that requests
  it, or once the deployment [grants the client](/concepts/authorization/client_authorization) the client scope its door asks
  for.

**Use Cases**:

- Retrieve user profile information
- Display user details in client applications
- Synchronize user data across systems
- Access custom attributes stored for users

---

#### Update User Claims

**Path**: `/api/v1/client/users/{user_id}/claims`

**Method**: PATCH

**Authentication**: Access token of the client, obtained through `client_credentials`. Which claims it may write is
decided by each claim's [`writable-by-client`](/reference/configuration/claim#claims-id-acl) door, not by a scope of
the endpoint.

**Purpose**: Updates claims for a specific end-user. Only claims that the client is authorized to write based on the
claim's [ACL](/reference/configuration/claim#claims-id-acl) can be modified through this endpoint.

**Path Parameters**:

- `user_id`: Unique identifier of the end-user

**Request Format**:

```json
{
  "department": "Product Management",
  "employee_id": "EMP-67890",
  "role": "Senior Product Manager",
  "preferences": {
    "theme": "dark",
    "density": "compact"
  }
}
```

**Response Format**:

`200 OK`, for a client holding `users:claims:read` and `users:claims:write`, about the same end-user as in
[Get User Claims](#get-user-claims):

```json
{
  "user_id": "550e8400-e29b-41d4-a716-446655440000",
  "claims": {
    "sub": "550e8400-e29b-41d4-a716-446655440000",
    "updated_at": 1768573800,
    "email": "user@example.com",
    "name": "John Doe",
    "given_name": "John",
    "family_name": "Doe",
    "phone_number": "+1234567890",
    "birthdate": "1990-01-15",
    "department": "Product Management",
    "employee_id": "EMP-67890",
    "role": "Senior Product Manager",
    "preferences": {
      "theme": "dark",
      "density": "compact"
    }
  }
}
```

**Errors**:

| Error code | Status | Description |
|------------|--------|-------------|
| `client.identifier_claim` | 400 | The claim `{claim}` is what an end-user signs in with, and it cannot be changed by a client. |
| `client.invalid_claim` | 400 | The claim `{claim}` cannot be modified by the client. Either the claim does not exist, is not enabled, belongs to another audience, or its access control list does not let this client write it. |
| `flow.claims.invalid` | 400 | One or more of the values you submitted were refused. Please correct them and try again. |
| `not_found` | 404 | The resource you are looking for is not available on this authorization server. |

**Properties**:

- `user_id`: Unique identifier of the end-user
- `claims`: Object containing the user's claims this client may read after the update, as
  [Get User Claims](#get-user-claims) returns them

**Important Notes**:

- Only claims whose [ACL](/reference/configuration/claim#claims-id-acl) grants write access to the client can be
  modified. An [application claim](/concepts/claims/kinds#an-application-claim) — a value a backend answers for — on the
  shipped `application` template is writable by a client holding `users:claims:write`. A [personal claim](/concepts/claims/kinds#a-personal-claim) is
  writable only where it is restricted to this client's own [audience](/concepts/clients/audience): a shared one grants no
  client write at all, and a deployment configuring one is refused at startup.
- An [identifier claim](/concepts/claims/#identifier-claims) is refused to every client, whatever its scopes, with
  `client.identifier_claim`.
- `client.invalid_claim` is answered for a claim that is not configured, not
  [enabled](/reference/configuration/claim#claims-id), restricted to another [audience](/concepts/clients/audience), or whose
  `writable-by-client` door is shut to the client. No scope is asked of the endpoint: a client missing
  `users:claims:write` is refused only the claims whose door asks for it.
- The error names the first refused claim in the body, and the request is refused as a whole: no claim in the body is
  written. Neither claim endpoint answers `403 Forbidden` for a missing scope.
- `flow.claims.invalid` is answered for a value refused by the claim's
  [`type`](/reference/configuration/claim#claims-id-type),
  [`allowed-values`](/reference/configuration/claim#claims-id) or
  [`max-size`](/reference/configuration/claim#claims-id). Every value is checked before the request is refused, and
  [`properties`](#error-format) holds one entry per refused claim, its `path` the claim's identifier and its
  `error_code` a `user.claim_value_validator` code — `invalid_email`, `invalid_value` and so on.
- A [`json`](/reference/configuration/claim#claims-id-type) claim takes a JSON object, sent as one rather than as its
  text. Any other JSON value is refused with `user.claim_value_validator.invalid_json`, and a document over the
  claim's `max-size` with `user.claim_value_validator.too_large`, whose `description` states how many bytes the
  claim accepts — the size counted on the compact JSON this server stores, not on the request's own text. A body
  larger than the server accepts at all is answered `413 body.too_large` before any claim is looked at.

  ```json
  {
    "status": 400,
    "error_code": "flow.claims.invalid",
    "description": "One or more of the values you submitted were refused. Please correct them and try again.",
    "properties": [
      {
        "path": "preferences",
        "error_code": "user.claim_value_validator.too_large",
        "description": "The value provided is larger than the 2048 bytes this claim accepts. Please make it smaller and try again."
      }
    ]
  }
  ```

- Claims can be set to `null`, or to a blank string, to remove them — a `json` claim too: `{}` is a document, not a
  removal.
- **A write that changes a claim's value clears its verification.** The
  [`verified-id`](/reference/configuration/claim#claims-id) companion — `email_verified` for `email`, for instance —
  goes back to `false`, and the end-user is asked to validate the new value at their next authorization. Writing the
  value it already holds changes nothing.

**Use Cases**:

- Store application-specific user metadata
- Tag users with custom attributes (roles, departments, etc.)
- Maintain additional user information beyond OpenID Connect claims
- Update user attributes from external systems

---

### Multi-Factor Authentication (MFA)

Endpoint for starting [multi-factor authentication](/concepts/authentication/#multi-factor-authentication-mfa)
enrollment for a signed-in end-user on demand — outside of a sign-in flow. This lets an application offer MFA
enrollment from, for example, an account-settings or security screen. Requires the `users:mfa:write` scope.

#### Start MFA Enrollment

**Path**: `/api/v1/client/mfa/enrollment`

**Method**: POST

**Authentication**: Access token with `users:mfa:write` scope, **plus** the end-user's access token in the request
body (see **Dual authentication** below)

**Purpose**: Starts a standalone MFA enrollment [interactive flow](/concepts/authentication/interactive_flow) for an
already-signed-in end-user and returns a URL to send them to. When the enrollment completes, or the end-user leaves
it, they are [returned to a page of your application](#returning-to-the-client); when it fails, they are shown the
flow's error page first. Unlike enrollment
offered during sign-in, a standalone enrollment started through this endpoint cannot be skipped.

**Dual authentication**: This endpoint acts on behalf of an end-user, so it identifies **two** parties and requires
**two** credentials:

1. **The client** — authenticates with its client-credentials access token, like every other Client API endpoint, and
   must hold the `users:mfa:write` scope.
2. **The end-user** — identified by their own access token, passed in the request body as `access_token`. The server
   validates this token and derives the user to enroll from it.

The end-user's access token must have been **issued to the calling client**: a client cannot start enrollment using a
token minted for another client. It must also be a user token — a client-credentials token, which has no associated
user, is rejected.

**Request Format**:

```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "return_uri": "https://app.example.com/account/security",
  "return_state": "c2V0dGluZ3MtODQyMQ"
}
```

**Properties**:

- `access_token`: A valid, non-expired access token belonging to the end-user to enroll. It must have been issued to
  the calling client.
- `return_uri` (optional): URL the end-user is returned to once the enrollment ends. See
  [Returning to the client](#returning-to-the-client).
- `return_state` (optional): Value sent back unchanged with the end-user. See
  [Returning to the client](#returning-to-the-client).

**Response Format**:

`200 OK`:

```json
{
  "state": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "redirect_url": "https://auth.example.com/flow/confirm?state=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**Errors**:

| Error code | Description |
|------------|-------------|
| `client.mfa.enrollment.mfa_disabled` | This authorization server does not offer TOTP, the only method an enrollment started by an application offers, so an enrollment cannot be started. Please contact the support of the application to report this issue. |
| `client.mfa.enrollment.invalid_access_token` | The access token identifying the end-user is missing, expired, revoked, not associated with an end-user, not issued to your client, or issued for another audience than the one your client belongs to. Obtain a fresh access token for the end-user and try again. |

A `return_uri` or `return_state` the server cannot return the end-user with is refused with **400** too: see
[Returning to the client](#returning-to-the-client).

**Properties**:

- `state`: Signed token identifying the enrollment [interactive flow](/reference/api/flow#state-management) session.
- `redirect_url`: URL to navigate the end-user's browser to in order to run the enrollment steps. The `state` is
  already included in the URL.

The client is responsible for navigating the end-user's browser to `redirect_url`. The endpoint returns JSON rather
than issuing a `303` redirect because the caller is a client backend holding an access token, not the browser itself.

**Important Notes**:

- The enrollment offers TOTP alone, never a [passkey](/concepts/authentication/#passkeys): the approval proves
  nothing about who is at the browser, and a passkey would hand them a way to sign in. Your application cannot offer
  one at all: a passkey is registered only in the flow where an account enrolls its first second factor. A user who
  already holds TOTP adds another authenticator app beside the first, and a code from either then passes. The check happens up front: if
  TOTP is not enabled in the server configuration
  ([`mfa.totp.enabled`](/reference/configuration/authorization#mfa)), the endpoint fails immediately with a `400`
  error before any enrollment session is created, whatever `mfa.passkey.enabled` says.
- The flow opens with a [confirmation](/reference/api/flow#_8-confirm-endpoint), where the end-user approves the
  enrollment, then reuses the TOTP enrollment step of the sign-in flow. See
  [How an Interactive Flow Works](/concepts/authentication/interactive_flow).
- Its pages are those of the flow the [`default` client template](/reference/configuration/client#templates-clients-id)
  names as its `authorization-flow`, or the server's own pages when it names none. Your client's own
  `authorization-flow` is not used.

**Use Cases**:

- Offer MFA enrollment from an application's account-settings or security screen.
- Prompt existing users to add a second factor without sending them through a full re-authentication.
- Drive MFA enrollment from a custom, branded UI.

---

### Provider Linking

Endpoint for starting an identity-provider link for a signed-in end-user on demand — outside of a sign-in flow. This
lets an application offer a "connect another sign-in method" action from, for example, an account-settings or security
screen. Requires the `users:providers:write` scope.

#### Start Provider Link

**Path**: `/api/v1/client/providers/{providerId}/link`

**Method**: POST

**Authentication**: Access token with `users:providers:write` scope, **plus** the end-user's access token in the
request body (see **Dual authentication** below)

**Purpose**: Starts a standalone provider-link [interactive flow](/concepts/authentication/interactive_flow) for an
already-signed-in end-user and returns a URL to send them to. In the flow the end-user is asked to **confirm** the
action and to **re-authenticate**, then to authorize the target provider; the resolved provider identity is attached to
their existing account. When the link completes, or the end-user leaves it, they are
[returned to a page of your application](#returning-to-the-client); when it fails, they are shown the flow's error
page first.

**Why re-authentication is required**: linking a provider mints a **durable login credential** — anyone who can
subsequently sign in through that provider gains access to the account. Requiring the browser to prove it owns the
account before the link commits prevents a leaked end-user access token from silently attaching a new way to sign in.
This step is not optional and cannot be skipped.

**Path Parameters**:

- `providerId`: Identifier of the [provider](/reference/configuration/provider) to link (e.g. `discord`, `google`). It
  must be a known, enabled provider.

**Dual authentication**: This endpoint acts on behalf of an end-user, so it identifies **two** parties and requires
**two** credentials:

1. **The client** — authenticates with its client-credentials access token, like every other Client API endpoint, and
   must hold the `users:providers:write` scope.
2. **The end-user** — identified by their own access token, passed in the request body as `access_token`. The server
   validates this token and derives the user to link the provider to from it.

The end-user's access token must have been **issued to the calling client**: a client cannot start a link using a
token minted for another client. It must also be a user token — a client-credentials token, which has no associated
user, is rejected.

**Request Format**:

```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "return_uri": "https://app.example.com/account/security",
  "return_state": "c2V0dGluZ3MtODQyMQ"
}
```

**Properties**:

- `access_token`: A valid, non-expired access token belonging to the end-user the provider will be linked to. It must
  have been issued to the calling client.
- `return_uri` (optional): URL the end-user is returned to once the link ends. See
  [Returning to the client](#returning-to-the-client).
- `return_state` (optional): Value sent back unchanged with the end-user. See
  [Returning to the client](#returning-to-the-client).

**Response Format**:

`200 OK`:

```json
{
  "state": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "redirect_url": "https://auth.example.com/flow/confirm?state=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**Errors**:

| Error code | Description |
|------------|-------------|
| `client.providers.link.invalid_access_token` | The access token identifying the end-user is missing, expired, revoked, not associated with an end-user, not issued to your client, or issued for another audience than the one your client belongs to. Obtain a fresh access token for the end-user and try again. |
| `not_found` | The resource you are looking for is not available on this authorization server. |

A `return_uri` or `return_state` the server cannot return the end-user with is refused with **400** too: see
[Returning to the client](#returning-to-the-client).

**Properties**:

- `state`: Signed token identifying the provider-link [interactive flow](/reference/api/flow#state-management) session.
- `redirect_url`: URL to navigate the end-user's browser to in order to run the link steps (confirmation,
  re-authentication, then provider authorization). The `state` is already included in the URL.

The client is responsible for navigating the end-user's browser to `redirect_url`. The endpoint returns JSON rather
than issuing a `303` redirect because the caller is a client backend holding an access token, not the browser itself.

**Important Notes**:

- The provider is validated up front: an unknown or disabled provider is refused with **404** `not_found` before any
  link session is created.
- The link is attached to the end-user's existing account — it never creates a new account. If the target provider
  identity (its subject, or an identifier claim it carries) is **already linked to a different account**, the flow
  hard-fails and the link cannot be completed. Otherwise, if that identity is already linked to *this* account, the
  operation is idempotent.
- The link is committed only after the end-user authorizes the target provider at the end of the flow. See
  [How an Interactive Flow Works](/concepts/authentication/interactive_flow).

**Use Cases**:

- Offer a "connect another sign-in method" action from an application's account-settings or security screen.
- Let users add a social or enterprise identity provider to an account they originally created with a password.
- Drive provider linking from a custom, branded UI.

---

### Returning to the client

An [MFA enrollment](#start-mfa-enrollment) or a [provider link](#start-provider-link) your application starts — or one
an administrator [starts for it](/reference/api/admin#start-mfa-enrollment) — returns the end-user's browser to a page
of your application. It is never checked against your redirect URIs, and never carries an authorization code.

**When the end-user returns.** How the flow ends decides it:

- **It completes**: the end-user is redirected to the page straight away.
- **The end-user leaves it**, through the [`cancel_url`](/reference/api/flow#leaving-the-flow) on any page of the flow:
  redirected straight away.
- **It fails or expires**: the end-user is shown the flow's error page, and reaches your page only if they follow the
  `cancel_url` that page offers. They may close the tab instead, so a failed flow may never return: do not hold
  anything open waiting for it.

**Where the end-user returns.** To the `return_uri` the start request names, which must be your client's
[`return-uri`](/reference/configuration/client) or one of its
[`allowed-return-uris`](/reference/configuration/client), compared with the exact-string and loopback rules of a
redirect URI. When the request names none, to the client's `return-uri`. Your
[`allowed-redirect-uris`](/reference/configuration/client) are never read for it: list a page there and not among the
return URLs, and the request is refused.

**What the return page receives.** The URL carries these query parameters, beside any it already had:

| Parameter                | Value                                                                                                                                                                                                                                            |
|--------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `sympauthy_flow`         | The flow the end-user returns from: `mfa_enrollment` or `link_provider`.                                                                                                                                                                         |
| `sympauthy_flow_error`   | Absent when the flow completed. `auth.interactive_flow_session.cancelled` when the end-user left it, and otherwise the code it failed with — the one the flow's error page shows, such as `auth.interactive_flow_session.validate.expired` when it ran out of time. |
| `sympauthy_return_state` | The `return_state` the start request carried, unchanged. Absent when it carried none.                                                                                                                                                            |

```
https://app.example.com/account/security?sympauthy_flow=mfa_enrollment&sympauthy_flow_error=auth.interactive_flow_session.cancelled&sympauthy_return_state=c2V0dGluZ3MtODQyMQ
```

**The parameters say what to show the end-user, not what the account holds.** The return is a plain redirect, and
anyone can send a browser to the same URL with the same parameters. Send a `return_state` you can check — a value tied
to the end-user's session in your application — to tell a return you asked for from a forged one. Read what the
account now holds through this API: a provider link shows in the `providers` of [Get User Info](#get-user-info).

**What a start request is refused with.** Each of these answers **400** before any flow starts:

| Error code                       | Cause                                                                                                                       |
|----------------------------------|-----------------------------------------------------------------------------------------------------------------------------|
| `client.return_uri.missing`      | The request names no `return_uri`, or a blank one, and the configuration gives your client no `return-uri`.                 |
| `client.return_uri.invalid`      | `return_uri` cannot be read as a URL.                                                                                       |
| `client.return_uri.not_allowed`  | `return_uri` is neither your client's `return-uri` nor one of its `allowed-return-uris`.                                    |
| `client.return_state.too_long`   | `return_state` is longer than 512 characters.                                                                               |

---

### Invitation Management

Endpoints for creating, viewing, and revoking [invitations](/concepts/accounts/invitation). Invitations allow
invitation-only registration for [audiences](/concepts/clients/audience) where open sign-up is disabled.
Requires `invitations:read` for read operations and `invitations:write` for creation and revocation.

A client can only see and manage invitations it created. The [Admin API](/reference/api/admin#invitation-management)
can manage all invitations regardless of creator.

#### Create Invitation

**Path**: `/api/v1/client/invitations`

**Method**: POST

**Authentication**: Access token with `invitations:write` scope

**Purpose**: Creates a single-use invitation for the client's [audience](/concepts/clients/audience). The audience is
always the requesting client's own, so this API neither accepts nor publishes an audience field anywhere. The
invitation token is returned only in this response — it cannot be retrieved later.

**Request Format**:

```json
{
  "expires_at": "2026-04-15T00:00:00",
  "claims": {
    "custom_department": "Engineering"
  },
  "locked_claims": ["custom_department"],
  "note": "Onboarding Jane"
}
```

**Properties**:

- `expires_at` (optional): Expiration date as an ISO 8601 date-time with no zone, in UTC — `2026-12-01T00:00:00`.
  A value carrying a zone or an offset (`...Z`, `...+02:00`) is **refused, not converted**, and a value that is not
  in the future is refused too. Defaults to `now + default-expiration`. Capped at `now + max-expiration`. See
  [advanced configuration](/reference/configuration/advanced#advanced-invitation) for these values.
- `claims` (optional): [Claim](/concepts/claims/) values to pre-set on the user's account upon registration. An
  [identifier claim](/concepts/claims/#identifier-claims) such as `email` can be pre-assigned whatever its
  [ACL](/reference/configuration/claim#claims-id-acl). Every other claim's
  [`writable-by-client`](/reference/configuration/claim#claims-id-acl) door must open with no consent behind it: the
  account does not exist yet, so nobody has consented to anything, and a door opened only by `SCOPE_IS_CONSENTED`
  refuses the claim. A claim `locked_claims` does not name is
  [proposed or written](/concepts/accounts/invitation#proposing-a-pre-assigned-value): an identifier claim is proposed on
  the sign-up step, and the account holds what the person submits.
- `locked_claims` (optional): Identifiers of the claims of `claims` to
  [lock](/concepts/accounts/invitation#locking-a-pre-assigned-value): the person redeeming the invitation is shown the value
  of each and cannot sign up with another — a locked identifier claim on the sign-up step, any other locked claim
  on the claims step where that step asks for it. Each must be a key of `claims` holding a value that is not blank.
  A claim named twice is locked once. When absent, the invitation locks none.
- `note` (optional): Note attached to the invitation.

**Response Format**:

`201 Created`:

```json
{
  "invitation_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "token": "dGhpcyBpcyBhIHNlY3VyZSByYW5kb20gdG9rZW4",
  "status": "pending",
  "claims": {
    "custom_department": "Engineering"
  },
  "locked_claims": ["custom_department"],
  "note": "Onboarding Jane",
  "created_at": "2026-03-28T10:00:00",
  "expires_at": "2026-04-04T10:00:00"
}
```

**Properties**:

- `invitation_id`: Unique identifier of the invitation
- `token`: The invitation token. **Returned only at creation** — subsequent reads show `token_prefix` instead.
  The client application is responsible for building the authorize URL with the `invitation_token` parameter.
- `status`: Invitation status (`pending`)
- `claims`: Pre-assigned claims. Absent when none were set
- `locked_claims`: Identifiers of the claims of `claims` the invitation locks. Absent when it locks none
- `note`: Note. Absent when none was set
- `created_at`: When the invitation was created
- `expires_at`: When the invitation expires

**Errors**:

| Error code | Description |
|------------|-------------|
| `invitation.claim_not_writable` | The claim `{claim}` cannot be pre-assigned by this client: its `writable-by-client` door is shut to the client with no consent behind it. |
| `invitation.claim_of_another_audience` | The claim `{claim}` is restricted to another audience than `{audience}`. |
| `invitation.expires_at.malformed` | The `expires_at` property expects a date and time in ISO-8601 with no zone and was sent `{value}`. |
| `invitation.expires_at.past` | The `expires_at` property names `{expiresAt}`, which is not in the future. |
| `invitation.locked_claim_not_assigned` | The claim `{claim}` cannot be locked, as the invitation does not give it a value. |
| `invitation.unknown_claim` | The claim `{claim}` does not exist or is not enabled. Please check the available claims and try again. |

**Use Cases**:

- Application-driven invitation flow where the client manages who can register
- Onboarding workflows that create invitations as part of a larger process
- Self-service invite features within an application

---

#### List Invitations

**Path**: `/api/v1/client/invitations`

**Method**: GET

**Authentication**: Access token with `invitations:read` scope

**Purpose**: Retrieves a paginated list of invitations created by the requesting client. Invitations created by
other clients or by administrators are not returned.

**Query Parameters**:

- `page`, `size`, `sort`, `q` and every filter criterion — see [Collections](#collections)

**Fields**:

| Field | Type | Sortable | Searchable |
|---|---|---|---|
| `consumed_at` | `date_time` | Yes | — |
| `consumed_by_user_id` | `uuid` | — | — |
| `created_at` | `date_time` | Yes | — |
| `expires_at` | `date_time` | Yes | — |
| `id` | `uuid` | — | — |
| `note` | `string` | — | Yes |
| `revoked_at` | `date_time` | Yes | — |
| `status` | `enum` — `pending`, `consumed`, `revoked`, `expired` | Yes | — |
| `token_prefix` | `string` | — | Yes |

`consumed_at`, `consumed_by_user_id`, `note` and `revoked_at` may be absent, so each also admits `is_null`.

This listing carries no field naming its creator: it returns only the invitations the requesting client created,
so there is nothing to filter on.

**Default order**: `created_at`, ascending.

**Response Format**:

```json
{
  "invitations": [
    {
      "invitation_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      "token_prefix": "dGhpcyBp",
      "status": "pending",
      "claims": {
        "custom_department": "Engineering"
      },
      "locked_claims": ["custom_department"],
      "note": "Onboarding Jane",
      "created_at": "2026-03-28T10:00:00",
      "expires_at": "2026-04-04T10:00:00"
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
    - `token_prefix`: First 8 characters of the token, for identification purposes
    - `status`: Invitation status. Possible values: `"pending"` | `"consumed"` | `"revoked"` | `"expired"`
    - `claims`: Pre-assigned claims. Absent when none were set
    - `locked_claims`: Identifiers of the claims of `claims` the invitation locks. Absent when it locks none
    - `note`: Note. Absent when none was set
    - `created_at`: When the invitation was created
    - `expires_at`: When the invitation expires
- `page`: Current page number
- `size`: Number of results per page
- `total`: Total number of invitations matching the filters

**Use Cases**:

- Display pending invitations in an application's admin panel
- Track invitation usage and redemption
- Manage invitations within the application's own workflow

---

#### Get Invitation

**Path**: `/api/v1/client/invitations/{invitation_id}`

**Method**: GET

**Authentication**: Access token with `invitations:read` scope

**Purpose**: Retrieves details for a specific invitation created by the requesting client. Returns 404 if the
invitation was not created by this client.

**Path Parameters**:

- `invitation_id`: Unique identifier of the invitation

**Response Format**:

`200 OK` (pending invitation):

```json
{
  "invitation_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "token_prefix": "dGhpcyBp",
  "status": "pending",
  "claims": {
    "custom_department": "Engineering"
  },
  "locked_claims": ["custom_department"],
  "note": "Onboarding Jane",
  "created_at": "2026-03-28T10:00:00",
  "expires_at": "2026-04-04T10:00:00"
}
```

`200 OK` (used invitation):

```json
{
  "invitation_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "token_prefix": "dGhpcyBp",
  "status": "consumed",
  "claims": {
    "custom_department": "Engineering"
  },
  "locked_claims": ["custom_department"],
  "note": "Onboarding Jane",
  "created_at": "2026-03-28T10:00:00",
  "expires_at": "2026-04-04T10:00:00",
  "user_id": "550e8400-e29b-41d4-a716-446655440000",
  "consumed_at": "2026-03-29T09:15:00"
}
```

**Errors**:

| Error code | Description |
|------------|-------------|
| `not_found` | The resource you are looking for is not available on this authorization server. |

**Properties**:

- `invitation_id`: Unique identifier of the invitation
- `token_prefix`: First 8 characters of the token
- `status`: Invitation status (`pending`, `consumed`, `revoked`, `expired`)
- `claims`: Pre-assigned claims. Absent when none were set
- `locked_claims`: Identifiers of the claims of `claims` the invitation locks. Absent when it locks none
- `note`: Note. Absent when none was set
- `created_at`: When the invitation was created
- `expires_at`: When the invitation expires
- `user_id`: Identifier of the user who redeemed the invitation (only present when `status` is `consumed`)
- `consumed_at`: When the invitation was redeemed (only present when `status` is `consumed`)

**Use Cases**:

- Check whether a specific invitation has been redeemed
- Display invitation status in the application's admin panel
- Correlate invitation redemption with user onboarding steps

---

#### Revoke Invitation

**Path**: `/api/v1/client/invitations/{invitation_id}/revoke`

**Method**: POST

**Authentication**: Access token with `invitations:write` scope

**Purpose**: Revokes a pending invitation created by the requesting client. The invitation can no longer be
redeemed. Returns 404 if the invitation was not created by this client. This operation is immediate and permanent.
The response is the full invitation, with `status` now `revoked`.

**Path Parameters**:

- `invitation_id`: Unique identifier of the invitation

**Response Format**:

`200 OK`:

```json
{
  "invitation_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "token_prefix": "dGhpcyBp",
  "status": "revoked",
  "claims": {
    "custom_department": "Engineering"
  },
  "locked_claims": ["custom_department"],
  "note": "Onboarding Jane",
  "created_at": "2026-03-28T10:00:00",
  "expires_at": "2026-04-04T10:00:00"
}
```

**Errors**:

| Error code | Description |
|------------|-------------|
| `not_found` | The resource you are looking for is not available on this authorization server. |
| `invitation.cannot_revoke` | The invitation cannot be revoked because it is in status `{status}`; only pending invitations can be revoked. |

**Use Cases**:

- Cancel an invitation that is no longer needed
- Revoke access before the invitation is redeemed
- Clean up invitations as part of an application's lifecycle management
