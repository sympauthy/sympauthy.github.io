# Read and update your users through the Client API

Your application's backend can read the users who signed in to your application, and attach to them values it
answers for, such as the plan a user pays for, through SympAuthy's Client API. This guide takes you through one task:
obtain a token for your application, find a user, read their [claims](/concepts/claims/), write an
[application claim](/concepts/claims/kinds#an-application-claim) onto them, and check it was written. The
[Client API reference](/reference/api/client) lists every endpoint, and the other values each one accepts.

## Before you start

You need:

- a confidential client allowed the `client_credentials` grant type, its **client id** and its **client secret**, as
  [Plan your integration](/integrate/plan) asks the operator for them;
- the [client scopes](/concepts/authorization/scope#client-scope) `users:read`, `users:claims:read` and
  `users:claims:write`, which the operator allows your client and grants it by a
  [client authorization](/concepts/authorization/client_authorization) rule;
- an application claim to write, which the operator declares on the shipped `application`
  [template](/reference/configuration/claim#templates-claims-id): its [doors](/concepts/claims/access#doors) let a client holding `users:claims:read`
  read it, and one holding `users:claims:write` write it. This guide writes `plan`, declared as:

  ```yaml
  claims:
    plan:
      template: application
      type: string
  ```

- a user who has signed in. The Client API knows only the users holding the
  [consent](/concepts/authorization/consent#who-shares-a-consent) your client acts under: for a
  [first-party](/concepts/clients/client#first-party-and-third-party-clients) client, the one shared by the applications
  of its [audience](/concepts/clients/audience), which a user gives by signing in to any of them; for a third-party
  client, its own, which a user gives by signing in to that client. A backend that signs nobody in itself asks the
  operator for a first-party client, in the audience of the applications its users sign in to;
- the `token_endpoint` of `<issuer>/.well-known/openid-configuration`, and the address every endpoint of that document
  starts with, written `<server>` below, such as `https://auth.example.com`.

The examples call SympAuthy with `curl`; your application sends the same requests with its own HTTP client. An
application built with Micronaut obtains and adds the token as
[Micronaut Security](/integrate/libraries/micronaut_security#_1-call-sympauthy-s-apis-as-your-application) describes.

## 1. Obtain a token for your application

Ask the `token_endpoint` for a token, naming the three client scopes:

```sh
curl <token_endpoint> \
  -d grant_type=client_credentials \
  --data-urlencode 'client_id=<client id>' \
  --data-urlencode 'client_secret=<client secret>' \
  --data-urlencode 'scope=users:read users:claims:read users:claims:write'
```

SympAuthy answers:

```json
{
  "access_token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "bearer",
  "expires_in": 3600,
  "scope": "users:read users:claims:read users:claims:write"
}
```

A scope your request names and `scope` does not list is one no rule grants your client: ask the operator for the rule.
A request the token endpoint refuses answers an `error` instead, which
[Plan your integration](/integrate/plan#_6-check-the-registration) says how to correct. Send no `scope` and the token
holds none.

Send the token in the `Authorization` header of every call below. It is valid for `expires_in` seconds, after which a
call is refused with `401` and `jwt.expired`: ask for a new one the same way. A server that
[requires DPoP](/reference/configuration/authorization#auth-token) refuses the request above with
`invalid_dpop_proof`: the token request must carry a
[DPoP proof](/reference/security#dpop-demonstrating-proof-of-possession) in a `DPoP` header. The token it issues then
has `DPoP` as its `token_type`, and is sent under the `DPoP` scheme with a new proof on every call, as the
[reference](/reference/api/client#obtaining-an-access-token) shows.

## 2. Find the user

Your application knows the user by one of three things.

- **The `sub` of the ID token** your application received when the user signed in. It is the user's `user_id`, and
  you go straight to step 3.
- **Their account at a provider**, such as Google: [List Users](/reference/api/client#list-users) filtered by both
  `provider_id` and `subject` answers the user linked to it, or an empty `users` when none is.

  ```sh
  curl '<server>/api/v1/client/users?provider_id=google&subject=109876543210' \
    -H 'Authorization: Bearer <access token>'
  ```

- **Nothing yet**: list every user, with the same request and no filter.

The answer holds each user's `user_id`, the values they sign in with under `identifier_claims`, and the scopes they
consented to:

```json
{
  "users": [
    {
      "user_id": "550e8400-e29b-41d4-a716-446655440000",
      "identifier_claims": { "email": "jane@example.com" },
      "providers": [
        { "provider_id": "google", "subject": "109876543210", "linked_at": "2026-01-15T14:30:00" }
      ],
      "consented_scopes": ["profile", "email"],
      "consented_at": "2026-01-15T14:30:00"
    }
  ],
  "page": 0,
  "size": 20,
  "total": 1
}
```

The list comes one page at a time, oldest consent first. To read every page, send `page=0`, then `page=1` and so on,
and stop after the page whose `(page + 1) * size` reaches `total`; `size` sets how many users a page holds, up to a bound the deployment
sets. [Collections](/reference/api/collections#paging) gives the bound and the errors a page answers.

A user who never consented, or whose consent was revoked, is not listed, and is answered `404` with `not_found` by
the steps below.

## 3. Read their claims

Ask for the claims of the user, by their `user_id`:

```sh
curl <server>/api/v1/client/users/550e8400-e29b-41d4-a716-446655440000/claims \
  -H 'Authorization: Bearer <access token>'
```

```json
{
  "user_id": "550e8400-e29b-41d4-a716-446655440000",
  "claims": {
    "sub": "550e8400-e29b-41d4-a716-446655440000",
    "updated_at": 1768487400,
    "email": "jane@example.com",
    "name": "Jane Doe"
  }
}
```

[Get User Claims](/reference/api/client#get-user-claims) answers the claims your client may read, and no others. Each claim's
[`readable-by-client`](/reference/configuration/claim#claims-id-acl) door decides it, and the operator may write it
on the claim; with the doors the shipped configuration gives:

- a claim on the `application` template, `plan` among them once it holds a value, because your token holds
  `users:claims:read`;
- a claim the OpenID Connect specification defines, such as `email` or `name`, once the operator has enabled it —
  they ship disabled — and only when the user consented to the scope it belongs to, as `consented_scopes` of step 2
  lists them.

A claim left out is not an error, and the answer does not say why it is: it holds no value, or its door is
shut to your client.

## 4. Write the application claim

Send the claims to write, each under its identifier:

```sh
curl -X PATCH <server>/api/v1/client/users/550e8400-e29b-41d4-a716-446655440000/claims \
  -H 'Authorization: Bearer <access token>' \
  -H 'Content-Type: application/json' \
  -d '{"plan": "premium"}'
```

[Update User Claims](/reference/api/client#update-user-claims) answers the user's claims your client may read, as
step 3 does, once they are written. A claim sent as `null` is removed.

The request is written whole or refused whole. A refusal is a [JSON error](/reference/api/client#error-format) whose
`error_code` says why:

| `error_code`              | Status | What to do                                                                                                   |
|---------------------------|--------|--------------------------------------------------------------------------------------------------------------|
| `client.invalid_claim`    | 400    | check that your token holds `users:claims:write`, then ask the operator to declare and enable the claim it names in your audience |
| `client.identifier_claim` | 400    | remove the claim it names: a user signs in with it, and no client may change it                             |
| `flow.claims.invalid`     | 400    | correct each value its `properties` lists, under the claim's identifier: the claim's type, allowed values or size refuse it |
| `not_found`               | 404    | find the user again, as step 2 does: they no longer hold the consent your client acts under                  |

## 5. Check it worked

Read the user's claims again, as in step 3. The answer holds the value you wrote:

```json
{
  "user_id": "550e8400-e29b-41d4-a716-446655440000",
  "claims": {
    "sub": "550e8400-e29b-41d4-a716-446655440000",
    "updated_at": 1768573800,
    "email": "jane@example.com",
    "name": "Jane Doe",
    "plan": "premium"
  }
}
```

An answer without `plan` comes from a door shut to your client: check that the `scope` of step 1 lists
`users:claims:read`, then ask the operator whether the claim's `readable-by-client` door asks for more.
