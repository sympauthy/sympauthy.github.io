# Micronaut Security

[Micronaut Security](https://micronaut-projects.github.io/micronaut-security/latest/guide/) is the security module of
the Micronaut framework. Against SympAuthy, your Micronaut application uses it in up to three ways:

- **to call SympAuthy's APIs as itself**, with a [token](/concepts/grants/tokens) it obtains for itself, no user signed
  in: the client credentials grant. A service with no user does [step 1](#_1-call-sympauthy-s-apis-as-your-application).
- **to protect its own API**, by checking the access token each request to it carries. An API does
  [step 2](#_2-protect-your-api).
- **to sign its users in**, by sending them to SympAuthy's sign-in page and back. A server-side web application does
  [step 3](#_3-use-sympauthy-as-a-provider), and step 1 too if it also calls SympAuthy's APIs.

Steps 2 and 3 do not go in the same application. Follow the steps for what your application does, and skip the
others. For step 2, [Protect an API](/integrate/applications/api) explains what each check is for, whatever the
library; for step 3, [Any OpenID Connect library](/integrate/libraries/) explains why each setting holds for any
library.

The samples below were checked with Micronaut 5.2 and Micronaut Security 5.4.

## Before you start

You need:

- a Micronaut application, with these modules of the `io.micronaut.security` group in its build:
  - `micronaut-security-jwt`, always;
  - `micronaut-security-oauth2` too, for steps 1 and 3;
  - `micronaut-security-annotations` as an annotation processor (`annotationProcessor` in Gradle), to use `@Secured`;
- the **issuer** of the SympAuthy server, from its operator: the URL its tokens name in their `iss`, such as
  `https://auth.example.com`. Its discovery document, at `<issuer>/.well-known/openid-configuration`, lists the
  endpoints and keys Micronaut reads; [Check the registration](/integrate/plan#_6-check-the-registration) opens it;
- a server that does not require DPoP: Micronaut Security does not send or check
  [DPoP](/reference/security#dpop-demonstrating-proof-of-possession) proofs, so it cannot obtain a token from a server
  whose [`auth.token.dpop-required`](/reference/configuration/authorization#auth-token) is `true`. It is `false`
  unless the operator changed it; if they must keep it on, use a library that sends DPoP proofs;
- what the operator registered for your application, as [Plan your integration](/integrate/plan) describes:
  - to **call SympAuthy's APIs**: the **client id** and **client secret** of a client allowed the `client_credentials`
    grant type, and the [client scopes](/concepts/authorization/scope#client-scope) it is allowed;
  - to **protect an API**: the [`token-audience`](/reference/configuration/audience#audiences-id-token-audience) of the
    [audience](/concepts/clients/audience) whose clients call your API, which is the audience's id unless the operator
    set another value, such as a URL; and the scopes of your API, which the operator declares;
  - to **sign users in**: the client id and client secret of a
    [confidential client](/concepts/clients/client#confidential-and-public-clients) allowed the `authorization_code`
    grant type, with `<your application>/oauth/callback/sympauthy` among its
    [redirect URIs](/reference/configuration/client#clients-id-allowed-redirect-uris), and, to sign users out,
    `<your application>/logout` among its
    [`allowed-post-logout-redirect-uris`](/reference/configuration/client#clients-id). `sympauthy` in the first path
    is the name your configuration gives SympAuthy in step 1 and step 3: registered with another name, it is that
    name. Ask for neither `refresh_token` nor `offline_access`, which this setup does not use, and have a user who
    may sign in: when the audience does not let anyone sign up, an
    [invitation](/concepts/accounts/invitation#how-invitations-work) from the operator. This page uses one client for
    steps 1 and 3, so an application doing both asks for one client allowed both grant types.

## 1. Call SympAuthy's APIs as your application

Your application obtains a token for itself through the client credentials grant. Micronaut asks for it, keeps it,
and adds it to the requests of the Micronaut HTTP clients you name. Declare SympAuthy under
`micronaut.security.oauth2.clients`, Micronaut's list of the providers your application is a client of, here under
the name `sympauthy`, and SympAuthy's APIs as an HTTP service, here `sympauthy-api`:

```yaml [application.yml]
micronaut:
  http:
    services:
      sympauthy-api:
        url: https://auth.example.com
  security:
    oauth2:
      clients:
        sympauthy:
          client-id: my-application
          client-secret: ${SYMPAUTHY_CLIENT_SECRET}
          openid:
            issuer: https://auth.example.com
          client-credentials:
            scope: users:read
            service-id-regex: sympauthy-api
```

- **`sympauthy`** is a name of your choosing, local to your configuration: only **`client-id`** and
  **`client-secret`** must be what the operator registered.
- **`openid.issuer`** is the issuer, written exactly as the `issuer` of the discovery document: with a trailing `/` if
  it ends with one, and without one if it does not. Micronaut reads the token endpoint from that document, and sends
  the client secret to it by `client_secret_basic`.
- **`client-credentials.scope`** is the client scopes your application asks for, separated by spaces: here
  `users:read`, to list users through the [Client API](/reference/api/client). The operator must allow each one, or
  the token request is refused; a scope allowed but granted by no rule of the operator is left out of the token, with
  no error.
- **`client-credentials.service-id-regex`** names the HTTP clients the token is added to. Micronaut asks for another
  token when the one it keeps expires.
- **`url`** of `sympauthy-api` is the address SympAuthy is served at, the start of every endpoint of the discovery
  document. It is the issuer unless the operator gave the issuer another value.

An HTTP client declared with that id then calls the Client API, its token added:

```java
@Client(id = "sympauthy-api")
public interface SympAuthyClientApi {
    @Get("/api/v1/client/users")
    String users();
}
```

When SympAuthy refuses the token request, the call throws an `HttpClientResponseException` whose message holds the
`error` of the token endpoint, such as `error: invalid_scope`.

The same token calls your own APIs: add the id of their HTTP service to `service-id-regex`, such as
`sympauthy-api|orders`. Your API recognizes your application by the token's `client_id` rather than by a scope, as
[step 2](#_2-protect-your-api) shows, and accepts the token only when its `aud` is the `token-audience` your API
validates: when the operator put your application's client in that audience.

## 2. Protect your API

Your API checks each request's access token itself, with no call to SympAuthy: its signature against the
[keys SympAuthy publishes](/reference/security#token-signing), its issuer and its audience.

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

- **`jwks.sympauthy-access-tokens.url`** is the `jwks_uri` of the discovery document. Name it otherwise than an entry
  of `micronaut.security.oauth2.clients` in the same application: a JWKS named like one stops the application at
  startup, with a `NonUniqueBeanException` on a duplicate key.
- **`claims-validators.issuer`** is the issuer, written as in [step 1](#_1-call-sympauthy-s-apis-as-your-application),
  and **`claims-validators.audience`** the `token-audience` of the audience whose clients call your API: a token
  issued to a client of another audience is refused, although SympAuthy signed it. Ask the operator for a
  `token-audience` no client id takes, such as your API's URL: Micronaut does not check that a token is an access
  token, and an ID token, signed by a key of the same set, names its client id as its `aud`.
- **`roles-name`** makes each scope in the token's [`scope`](/concepts/grants/tokens#structure-of-an-access-token) claim
  a role, and **`roles-separator`** splits that claim, which holds the scopes separated by spaces. Without the
  separator, the whole claim is one role, and a token holding several scopes is refused by every `@Secured` naming
  one of them.

Micronaut checks no [DPoP](/reference/security#dpop-demonstrating-proof-of-possession) proof. It refuses a token
bound to a client's key sent as `Authorization: DPoP`, with `401`, but accepts it sent as `Bearer`, which is how
whoever stole it sends it. Refuse every token holding the `cnf` claim of a bound token, with a validator Micronaut
applies beside the issuer and the audience, and have the applications calling your API leave DPoP off:

```java
@Singleton
public class NoBoundTokenValidator<T> implements GenericJwtClaimsValidator<T> {
    @Override
    public boolean validate(Claims claims, T request) {
        return claims.get("cnf") == null; // a DPoP-bound token, whose proof Micronaut cannot check
    }
}
```

Your API accepts an access token until it expires, the grant it was issued under revoked or not, as
[Protect an API](/integrate/applications/api#a-revoked-token-is-accepted-until-it-expires) explains.

Each operation a user's token reaches names the scope it requires:

```java
@Secured("orders:read")
@Get("/orders")
public List<Order> orders(Authentication authentication) {
    return orderRepository.findByOwner(authentication.getName()); // the sub of the user the token was issued for
}
```

A token issued with the client credentials grant carries [client scopes](/concepts/authorization/scope#client-scope)
only, never those of your API, and its `sub`, which `getName()` returns, is the client id. Recognize the application
that sent it by its `client_id`:

```java
@Secured(SecurityRule.IS_AUTHENTICATED)
@Post("/orders/import")
public HttpResponse<?> importOrders(Authentication authentication) {
    if (!"my-service".equals(authentication.getAttributes().get("client_id"))) {
        return HttpResponse.status(HttpStatus.FORBIDDEN);
    }
    // ...
}
```

## 3. Use SympAuthy as a provider

Your application signs its users in through SympAuthy, and signs them out of it.

::: warning Not with step 2
An application that uses SympAuthy as a provider does not also protect an API with the configuration of
[step 2](#_2-protect-your-api). Micronaut keeps the [ID token](/concepts/grants/tokens#id-token) SympAuthy issues as
the session, and then accepts only tokens issued to the application's own client id: it refuses every access token
with `401`. Run the API as a separate Micronaut application, configured with step 2 only. This setup keeps no access
token of the user's, so it does not call that API, or `/userinfo`, as the user.
:::

### Sign your users in

Add to the `sympauthy` entry of [step 1](#_1-call-sympauthy-s-apis-as-your-application) what the authorization code
flow needs, or declare it with them if your application skipped that step:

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

- **`openid.issuer`** is written as in [step 1](#_1-call-sympauthy-s-apis-as-your-application), and nothing else is
  needed for [the settings any library needs](/integrate/libraries/#_3-use-the-authorization-code-flow-with-pkce):
  from the discovery document's `code_challenge_methods_supported`, Micronaut turns on
  [PKCE](/reference/security#pkce-proof-key-for-code-exchange) with `S256`, which SympAuthy requires; it verifies the ID
  token with the keys at `jwks_uri`, in the algorithm the discovery document lists; and it leaves the response mode to
  `query`.
- **`scopes`** are the [OpenID Connect scopes](/concepts/authorization/scope#openid-connect-scopes) your application
  reads claims by. Micronaut asks for `openid` alone when the list is left out. The scopes of an API bring nothing,
  since this setup keeps no access token, and a claim reaches your application only when the operator publishes it in
  the ID token.
- **`authentication: idtoken`** keeps the ID token as the session, in a cookie, for as long as the ID token is valid:
  [`auth.token.id-expiration`](/reference/configuration/authorization#auth-token), which is the access token's lifetime,
  one hour, unless the operator changed it, set for every client of the server, and never past the end of the
  [grant](/concepts/grants/grant). A grant revoked at SympAuthy does not end the session before then. Once it ends,
  Micronaut treats the user as signed out: a browser asking for a secured page is sent to `/`, or to the URL of
  [`micronaut.security.redirect.unauthorized.url`](https://micronaut-projects.github.io/micronaut-security/latest/guide/#redirection),
  and other requests are answered `401`. Since SympAuthy keeps no session of its own, signing in again means
  entering their credentials again.

The name of the entry is part of two paths Micronaut serves: a link to `/oauth/login/sympauthy` sends the user to
SympAuthy's sign-in page, and SympAuthy sends them back to `/oauth/callback/sympauthy`, the redirect URI the operator
listed. Micronaut then sends the user to `/`, or to the URL set by
[`micronaut.security.redirect.login-success`](https://micronaut-projects.github.io/micronaut-security/latest/guide/#redirection).

Micronaut builds the redirect URI from the request it answers. Behind a reverse proxy, it reads the address your
users reach from the `X-Forwarded-Host` and `X-Forwarded-Proto` headers the proxy sends. Micronaut 5.2 reads them as
it is; [later versions](https://docs.micronaut.io/latest/guide/#hostResolution) read them only with
`micronaut.server.host-resolution.allow-xforwarded: true`. A proxy sending other headers names them:

```yaml [application.yml]
micronaut:
  server:
    host-resolution:
      host-header: X-Original-Host
      protocol-header: X-Original-Proto
```

When the address is wrong, SympAuthy refuses the redirect URI on its error page, and the `post_logout_redirect_uri`
of the sign-out with a `400`.

A controller reads the user who signed in from the `Authentication`: `getName()` is their `sub`, and
`getAttributes()` holds the claims of the ID token. A claim missing there is missing from the ID token, for one of the
reasons [Any OpenID Connect library](/integrate/libraries/#_8-check-it-works) lists.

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

### Sign your users out

Micronaut sends a user to the end session endpoint, the provider's sign-out address, only for the providers it
recognizes by their issuer, and SympAuthy is not one of them. Tell it to sign out as it does with Okta: `okta` only
names the standard sign-out request, which sends the `id_token_hint` and the `post_logout_redirect_uri` that
[SympAuthy's logout](/integrate/beyond_sign_in/sign_out#_2-send-the-user-to-sympauthy-to-sign-out) requires, and nothing is sent to Okta.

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

A link to `/oauth/logout` then sends a signed-in user to SympAuthy, which revokes the grant their ID token was issued
under and sends them back to `/logout`, where Micronaut deletes its cookie. Your application's other users, and the
user's sign-ins to other applications, are left as they were. `get-allowed` lets `/logout` answer that redirect, which
is a `GET`. Without `authorization-server`, Micronaut serves no `/oauth/logout`. A user whose session already ended
holds no ID token to send: `/oauth/logout` treats them as any signed-out request, and their grant stays until it
lapses.

## 4. Check it works

1. **Call SympAuthy's APIs.** Call `users()` on the HTTP client of
   [step 1](#_1-call-sympauthy-s-apis-as-your-application), from a test or a controller: it returns the
   [users your client may list](/reference/api/client#list-users), such as `{"users":[],"page":0,"size":20,"total":0}`
   on a server no user of its audience has signed in to yet, rather than throwing.
2. **Protect your API.** Call an operation of your API with no token: it answers `401`. Ask for a client credentials
   token as [Check the registration](/integrate/plan#_6-check-the-registration) shows, with no scope, and call again
   with `Authorization: Bearer <token>`: an operation that checks the `client_id` answers `200` to your client's id,
   and one secured with a scope of your API answers `403`, since such a token never holds one. A token holding a scope
   of your API comes from a user signing in to an application of the same audience; once one exists, check that the
   scope's operation answers it `200`.
3. **Use SympAuthy as a provider.** Open `/oauth/login/sympauthy` in your application. Your browser is sent to
   SympAuthy's sign-in page; sign in, and accept the [consent page](/concepts/authorization/consent#the-consent-page)
   if SympAuthy shows one: it is sent back to `/`. An operation secured with `SecurityRule.IS_AUTHENTICATED` now
   answers, and its `Authentication` holds the `sub` of the user who signed in. When SympAuthy shows its error page
   instead, [Check the registration](/integrate/plan#_6-check-the-registration) says what it refused. Then open
   `/oauth/logout`: your browser goes through SympAuthy and back to your application, and the same operation now
   treats you as anonymous.

When it does not:

| What you see                                                                        | What to do                                                                                                                                                                                                                                           |
|-------------------------------------------------------------------------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `error: invalid_dpop_proof` from the token endpoint                                 | the server requires DPoP, which Micronaut Security does not send: ask the operator to turn `dpop-required` off                                                                                                                                       |
| `error: invalid_client` from the token endpoint                                     | check the client id and secret, as [Check the registration](/integrate/plan#_6-check-the-registration) says                                                                                                                                          |
| `error: unauthorized_client` from the token endpoint                                | ask for the grant type your step uses: `client_credentials`, or `authorization_code`                                                                                                                                                                 |
| `error: invalid_scope` from the token endpoint                                      | check each scope is a client scope, then ask for it to be allowed, as in [step 1](#_1-call-sympauthy-s-apis-as-your-application)                                                                                                                     |
| SympAuthy's API answers `401`                                                       | read [why an access token is refused](/reference/api/client#why-an-access-token-is-refused)                                                                                                                                                          |
| SympAuthy's API answers `403` `forbidden`                                           | the token lacks the scope: no rule grants it, so ask the operator for one, as [Authorization](/reference/api/client#authorization) says                                                                                                              |
| the application stops at startup with a `NonUniqueBeanException`                    | name the JWKS otherwise than the entry of `micronaut.security.oauth2.clients`, as in [step 2](#_2-protect-your-api)                                                                                                                                  |
| your API answers `401` to every token                                               | check the issuer and the audience it validates, as in [step 2](#_2-protect-your-api), that the calling client is in that audience and leaves DPoP off, and that the API does not also [use SympAuthy as a provider](#_3-use-sympauthy-as-a-provider) |
| your API answers `403` to a token holding several scopes                            | set `roles-separator: " "`, as in [step 2](#_2-protect-your-api)                                                                                                                                                                                     |
| the browser comes back to `/` signed out                                            | the user left the sign-in, or took too long over it: SympAuthy sent back `access_denied`, and Micronaut sent the browser to `micronaut.security.redirect.login-failure`; offer them to start again                                                   |
| `/oauth/callback/sympauthy` answers `500`, and the log holds `error: invalid_grant` | the code expired or was already exchanged: start a new sign-in                                                                                                                                                                                       |
| `/oauth/callback/sympauthy` answers `500`, and the log holds another `error`        | read it in the rows above, from the token endpoint                                                                                                                                                                                                   |
| `/oauth/logout` answers `401` or `404` to a signed-in user                          | set `authorization-server: okta`, as in [Sign your users out](#sign-your-users-out)                                                                                                                                                                  |
