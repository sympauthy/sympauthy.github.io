# Micronaut Security

[Micronaut Security](https://micronaut-projects.github.io/micronaut-security/latest/guide/) is the security module of
the Micronaut framework. Against SympAuthy, it signs your users in through OpenID Connect, protects your API with the
access tokens SympAuthy issues, and obtains tokens for your application itself with the client credentials grant. This
guide gives its configuration for each of the three; follow the steps for those your application does, and skip the
others. [Any OpenID Connect library](/integrate/libraries/) explains why each setting holds for any library.

The samples below were checked with Micronaut 5.2 and Micronaut Security 5.4.

## Before you start

You need:

- a Micronaut application, with Micronaut Security in its build:
  - `micronaut-security-jwt`, always;
  - `micronaut-security-oauth2` too, to sign users in or to use the client credentials grant;
  - `micronaut-security-annotations` as an annotation processor, to use `@Secured`;
- the **issuer** of the SympAuthy server, from its operator;
- the **DPoP** setting of that server: Micronaut Security does not send or check
  [DPoP](/reference/security#dpop-demonstrating-proof-of-possession) proofs, so it cannot work with a server whose
  [`auth.token.dpop-required`](/reference/configuration/authorization#auth-token) is `true`;
- what the operator registered for your application, as [Plan your integration](/integrate/plan) describes:
  - to **sign users in**: the **client id** and **client secret** of a confidential client, with
    `<your application>/oauth/callback/sympauthy` among its
    [redirect URIs](/reference/configuration/client#clients-id-allowed-redirect-uris), and, to sign them out,
    `<your application>/logout` among its
    [`allowed-post-logout-redirect-uris`](/reference/configuration/client#clients-id);
  - to **protect an API**: the [`token-audience`](/reference/configuration/audience#audiences-id-token-audience) of its
    audience, and the scopes of your API;
  - to **call an API as your application**: the client id and secret of a client allowed the `client_credentials`
    grant type, in the [audience](/concepts/clients/audience) of the API it calls, whose `token-audience` its tokens
    carry as their `aud`, and the [client scopes](/concepts/authorization/scope#client-scope) it is granted, if any.

Micronaut builds `<your application>` in both URLs from the request it answers. Behind a reverse proxy, that is the
proxy's address only when Micronaut reads the forwarded headers: set
[`micronaut.server.host-resolution`](https://docs.micronaut.io/latest/guide/#hostResolution), or SympAuthy refuses
the redirect URI it is sent, and later the sign-out.

One application does not both sign users in and protect an API with the configuration below: in the `idtoken` mode
of [step 1](#_1-sign-your-users-in), Micronaut accepts only tokens issued to the application's own client id, and
refuses every access token with `401`. Run the API as an application of its own.

## 1. Sign your users in

Declare SympAuthy as an OpenID client of Micronaut, here named `sympauthy`:

```yaml [application.yml]
micronaut:
  security:
    authentication: idtoken
    oauth2:
      clients:
        sympauthy:
          client-id: my-application
          client-secret: ${SYMPAUTHY_CLIENT_SECRET}
          scopes: [ openid, profile, email ]
          openid:
            issuer: https://auth.example.com
```

- **`openid.issuer`** is the issuer, written exactly as the `issuer` of its discovery document: with a trailing `/` if
  it ends with one, and without one if it does not. Micronaut reads the endpoints and the signing keys from that document, and from its
  `code_challenge_methods_supported` turns on [PKCE](/reference/security#pkce-proof-key-for-code-exchange) with `S256`,
  which SympAuthy requires. It sends the client secret by `client_secret_basic`, verifies the ID token with the keys
  at `jwks_uri`, `ES256` included, and leaves the response mode to `query`, so nothing else is set for
  [the settings any library needs](/integrate/libraries/#_3-use-the-authorization-code-flow-with-pkce).
- **`scopes`** are the [scopes](/concepts/authorization/scope) you planned. Micronaut asks for `openid` alone when the
  list is left out.
- **`authentication: idtoken`** keeps the ID token SympAuthy issues as the session, in a cookie: the user is signed in
  for as long as the ID token is valid, which the operator sets with
  [`auth.token.id-expiration`](/reference/configuration/authorization#auth-token), and then sent to sign in again.
  `offline_access` brings nothing here, since Micronaut does not refresh the ID token.

The name of the client is part of two paths Micronaut serves: a link to `/oauth/login/sympauthy` sends the user to
SympAuthy's sign-in page, and SympAuthy sends them back to `/oauth/callback/sympauthy`, the redirect URI the operator
listed. Micronaut then sends the user to `/`, or to the URL set by
[`micronaut.security.redirect.login-success`](https://micronaut-projects.github.io/micronaut-security/latest/guide/#redirection).

A controller reads the user who signed in from the `Authentication`: `getName()` is their `sub`, and
`getAttributes()` holds the claims of the ID token, without those it was not issued with.

```java
@Secured(SecurityRule.IS_AUTHENTICATED)
@Get("/me")
public Map<String, Object> me(Authentication authentication) {
    Map<String, Object> me = new HashMap<>();
    me.put("sub", authentication.getName());
    me.put("email", authentication.getAttributes().get("email")); // null when the ID token holds no email
    return me;
}
```

## 2. Sign your users out

Micronaut sends a user to the end session endpoint of the providers it recognizes by their issuer, and SympAuthy is
not one of them. Tell it to sign out as it does with Okta, whose request is the standard one: it sends the
`id_token_hint` and the `post_logout_redirect_uri` that [SympAuthy's logout](/reference/security#logout) requires.

```yaml [application.yml]
micronaut:
  security:
    endpoints:
      logout:
        get-allowed: true
    oauth2:
      clients:
        sympauthy:
          authorization-server: okta
```

A link to `/oauth/logout` then sends the user to SympAuthy, which revokes the grant their ID token was issued under
and sends them back to `/logout`, where Micronaut deletes its cookie. `get-allowed` lets `/logout` answer that redirect, which is a `GET`.
Without `authorization-server`, Micronaut serves no `/oauth/logout`, and answers a request for it as for any path it
does not know.

## 3. Protect your API

An API checks the access token each request carries itself, against the keys SympAuthy signs tokens with:

```yaml [application.yml]
micronaut:
  security:
    token:
      roles-name: scope
      roles-separator: " "
      jwt:
        signatures:
          jwks:
            sympauthy-access-tokens:
              url: https://auth.example.com/.well-known/public.jwk
        claims-validators:
          issuer: https://auth.example.com
          audience: https://api.example.com
```

- **`jwks.sympauthy-access-tokens.url`** is the `jwks_uri` of the discovery document. Name it otherwise than an OpenID
  client of the same application: a JWKS named like one stops the application at startup, with a
  `NonUniqueBeanException` on a duplicate key.
- **`claims-validators.issuer`** is the issuer, written as in [step 1](#_1-sign-your-users-in), and **`claims-validators.audience`** the
  [`token-audience`](/reference/configuration/audience#audiences-id-token-audience) of your audience: a token issued to
  a client of another audience is refused, although SympAuthy signed it.
- **`roles-name`** makes each scope in the token's [`scope`](/concepts/grants/tokens#structure-of-an-access-token) claim
  a role, and **`roles-separator`** splits that claim, which holds the scopes separated by spaces. Without the
  separator, the whole claim is one role, and a token holding several scopes is refused by every `@Secured` naming
  one of them.

Each operation then names the scope it requires:

```java
@Secured("orders:read")
@Get("/orders")
public List<Order> orders(Authentication authentication) {
    return orderRepository.findByOwner(authentication.getName()); // the sub of the user the token was issued for
}
```

A token issued with the client credentials grant carries [client scopes](/concepts/authorization/scope#client-scope)
only, never those of your API: recognize the service that sent it by its `client_id`, which
`authentication.getAttributes().get("client_id")` holds, and secure its operations with
`SecurityRule.IS_AUTHENTICATED` and a check of that value.

## 4. Call an API as your application

A service with no user signed in obtains its token with the client credentials grant, which Micronaut adds to the
requests of the HTTP clients you name:

```yaml [application.yml]
micronaut:
  http:
    services:
      orders:
        url: https://api.example.com
  security:
    oauth2:
      clients:
        sympauthy:
          client-id: my-service
          client-secret: ${SYMPAUTHY_CLIENT_SECRET}
          openid:
            issuer: https://auth.example.com
          client-credentials:
            service-id-regex: orders
```

- **`client-credentials.scope`** is left out: your own APIs recognize your service by its `client_id`, never by a
  scope. Set it to the [client scopes](/concepts/authorization/scope#client-scope) your service asks for, separated by
  spaces, when it calls SympAuthy's own APIs, such as `users:read` for the [Client API](/reference/api/client), through
  an HTTP client pointed at SympAuthy.
- **`client-credentials.service-id-regex`** names the HTTP clients the token is added to: here the
  `@Client(id = "orders")` declared under `micronaut.http.services.orders`. Micronaut keeps the token, and asks for
  another when it expires.

An application that also signs its users in as in [step 1](#_1-sign-your-users-in) adds `client-credentials` to the
`sympauthy` client of that step, rather than declaring it twice, once the operator allows that client the
`client_credentials` grant type too.

## 5. Check it works

1. **Sign in.** Open `/oauth/login/sympauthy` in your application. Your browser is sent to SympAuthy's sign-in page;
   sign in, and it is sent back to `/`. An operation secured with `SecurityRule.IS_AUTHENTICATED` now answers, and
   its `Authentication` holds the `sub` of the user who signed in. When SympAuthy shows its error page instead,
   [Check the registration](/integrate/plan#_6-check-the-registration) says what it refused.
2. **Sign out.** Open `/oauth/logout`. Your browser goes through SympAuthy and back to your application, and the same
   operation now treats you as anonymous.
3. **Protect your API.** Call an operation of your API with no token: it answers `401`. Ask for a token as
   [Check the registration](/integrate/plan#_6-check-the-registration) shows, and call it again with
   `Authorization: Bearer <token>`: it answers `200` when the token holds the scope the operation names, and `403`
   when it does not.
4. **Call an API as your application.** Have your service call your API through its HTTP client: the request carries
   a token, and your API answers `200`.

When it does not:

| What you see                                                     | What to do                                                                                                                                                                                     |
|------------------------------------------------------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `/oauth/logout` answers `401` or `404`                           | set `authorization-server: okta`, as in [step 2](#_2-sign-your-users-out)                                                                                                                      |
| the application stops at startup with a `NonUniqueBeanException` | name the JWKS otherwise than the OpenID client, as in [step 3](#_3-protect-your-api)                                                                                                           |
| your API answers `401` to every token                            | check the issuer and the audience it validates, as in [step 3](#_3-protect-your-api), that the calling client is in that audience, and that the API does not also sign users in with `idtoken` |
| your API answers `403` to a token holding several scopes         | set `roles-separator: " "`, as in [step 3](#_3-protect-your-api)                                                                                                                               |
| `invalid_dpop_proof` from the token endpoint                     | the server requires DPoP, which Micronaut Security does not send: ask the operator                                                                                                             |
| `invalid_scope` from the token endpoint                          | ask only for the client scopes the operator granted your service, as in [step 4](#_4-call-an-api-as-your-application)                                                                          |
