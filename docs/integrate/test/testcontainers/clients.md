# Clients

An [interactive flow](/integrate/test/testcontainers/interactive_flow) runs against a client you own: you
create a `Client`, declare a matching `clients.<id>` configuration on the container, and wire it to
the mock frontend with `registry.clientId()`, `registry.flowId()` and `registry.redirectUri()`.

## Public client

A public client (PKCE only, no secret):

```java
Client client = Client.publicClient("test-app");
Map<String, Object> clientConfig = Map.of(
    "kind", "first-party",
    "public", true,
    "authorization-flow", registry.flowId(),
    "allowed-grant-types", List.of("authorization_code"),
    "allowed-scopes", List.of("openid"),
    "allowed-redirect-uris", List.of(registry.redirectUri()));
```

## Confidential client

Authenticates at the token endpoint with a secret (`client_secret_post`, or `client_secret_basic`):

```java
Client client = Client.confidentialClient("test-app", "s3cr3t");  // + Client.ClientAuthMethod.BASIC for HTTP Basic
Map<String, Object> clientConfig = Map.of(
    "kind", "first-party",
    "public", false,
    "secret", client.secret(),
    "authorization-flow", registry.flowId(),
    "allowed-grant-types", List.of("authorization_code"),
    "allowed-scopes", List.of("openid"),
    "allowed-redirect-uris", List.of(registry.redirectUri()));
```

A test that refreshes tokens adds `refresh_token` to `allowed-grant-types` and `offline_access` to `allowed-scopes`, and
asks for it with `withScopes("openid", "offline_access")`: a client is issued a refresh token only for
[`offline_access`](/concepts/authorization/scope#offline-access).

A test that [exchanges the code itself](/integrate/test/testcontainers/interactive_flow#exchanging-the-code-yourself)
must send `registry.clientSecret()` the same way: as a `client_secret` form field
(`client_secret_post`), or in an HTTP Basic `Authorization` header (`client_secret_basic`). A public
client sends `client_id` alone with the verifier.
