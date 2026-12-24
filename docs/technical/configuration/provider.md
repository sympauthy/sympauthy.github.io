# Provider

This section holds the configuration of a third-party provider (identified by ```<id>```) the end-user can go through to
authenticate itself.

## ```providers.<id>```

| Key             | Type   | Description                                                                                                                   | Required<br>Default                         |
|-----------------|--------|-------------------------------------------------------------------------------------------------------------------------------|---------------------------------------------|
| ```<id>```      | string | Identifier of the provider: the key it is written under in `providers`, not a key inside it. [`/health`](/technical/monitoring/conditions#on-health) lists a provider by it while the provider is failing. Refused at startup when it is `impact`, a key `/health` publishes beside the providers it lists, or `capabilities`, in any case. **ex.** ```google``` | **YES**                                     |
| ```name```      | string | Name of the provider that will be displayed to users by UI. **ex.** ```Google```                                              | **YES**                                     |
| ```oauth2```    | object | Info to initiate an OAuth2 authorization code grant flow with the provider. See [OAuth2 keys](#oauth2-keys) for more details. | NO                                          |
| ```oidc```      | object | Info to initiate an OpenID Connect flow with the provider. See [OIDC keys](#oidc-keys) for more details.                      | NO                                          |
| ```ui```        | object | Accepts `button-background` and `button-text`, CSS colours for the provider's sign-in button. The server reads neither today. | NO                                          |
| ```user-info``` | object | Endpoint called to obtain end-user info from an OAuth2 provider. An OpenID Connect provider never calls one, and ignores this key. See [user info keys](#user-info-keys) for more details. | - OAuth2: ***YES***<br>- OpenID Connect: NO |

> Each provider must have exactly one of `oauth2` or `oidc` configured — not both.
> OIDC providers use [OpenID Connect Discovery](https://openid.net/specs/openid-connect-discovery-1_0.html) to
> automatically resolve endpoints from the `issuer` URL. This means you do not need to specify endpoint URLs or claim
> mappings manually.

### ```providers.<id>.oidc```  {#oidc-keys}

| Key                    | Type     | Description                                                                                                                                         | Required<br>Default  |
|------------------------|----------|-----------------------------------------------------------------------------------------------------------------------------------------------------|----------------------|
| ```issuer```           | url      | The OpenID Connect issuer URL. SympAuthy will fetch the discovery document at `{issuer}/.well-known/openid-configuration` to resolve all endpoints. | **YES**              |
| ```client-id```        | string   | An identifier provided by the provider to identify authentication initiated by this authorization server.                                           | **YES**              |
| ```client-secret```    | string   | A secret provided by the provider. It must only be shared between the provider and this authorization server.                                       | **YES**              |
| ```scopes```           | string[] | Scopes requested to the provider. The `openid` scope is always included automatically. While [`auth.user-merging-enabled`](/technical/configuration/authorization#auth) is `true`, must include the scope [OpenID Connect Core](https://openid.net/specs/openid-connect-core-1_0.html#ScopeClaims) returns each [identifier claim](/functional/claims#identifier-claims) under — `email` for `email`. | NO<br>```[openid]``` |

> The discovery document is fetched at startup. While it cannot be fetched, that provider is disabled and the rest of
> the server keeps running; the server tries again every 30 seconds, and enables the provider once it gets the
> document. A document it cannot use leaves the provider disabled until the server restarts. See
> [conditions](/technical/monitoring/conditions#what-counts-as-a-failure) for how this is reported.

> SympAuthy reads an OpenID Connect provider's claims from the ID token it returns, and never calls its UserInfo
> endpoint. See [reading what a provider asserts](/functional/authentication#reading-what-a-provider-asserts).

### ```providers.<id>.oauth2```  {#oauth2-keys}

| Key               | Type   | Description                                                                                                   | Required<br>Default |
|-------------------|--------|---------------------------------------------------------------------------------------------------------------|---------------------|
| client-id         | string | An identifier provided by the provider to identify authentication initiated by this authorization server.     | **YES**             |
| client-secret     | string | A secret provided by the provider. It must only be shared between the provider and this authorization server. | **YES**             |
| scopes            | string | Scope requested to the provider to access the info of the user.                                               | **YES**             |
| authorization-url | url    | The OAuth2 authorize url where to redirect the end-user to initiate an authentication with this provider.     | **YES**             |
| token-url         | url    | The OAuth2 token endpoint this authorization server should contact to obtain an access tokens                 | **YES**             |
| token-auth-method | string | How this authorization server should pass the client id and the client secret to the token endpoint.          | **YES**             |

### ```providers.<id>.user-info```  {#user-info-keys}

| Key         | Type   | Description                                                                                                                                                                                                                                                                                                                                                                                                                                  | Required<br>Default |
|-------------|--------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```url```   | url    | Endpoint URL to get end-user information from the provider.                                                                                                                                                                                                                                                                                                                                                                                  | **YES**             |
| ```paths``` | object | Object containing [JSONPath](https://goessner.net/articles/JsonPath/) to use to extract the end-user info from the response of the [UserInfo endpoint](https://openid.net/specs/openid-connect-core-1_0.html#UserInfo) of the provider. The **key** is one of the [OpenID defined claims](https://openid.net/specs/openid-connect-core-1_0.html#StandardClaims), except `address`, whose members `street_address`, `locality`, `region`, `postal_code` and `country` are keys of their own. The **value** is the [JSONPath](https://goessner.net/articles/JsonPath/) used to extract the claim value from the response. Must contain `sub` and, while [`auth.user-merging-enabled`](/technical/configuration/authorization#auth) is `true`, every [identifier claim](/functional/claims#identifier-claims). Each path must lead to a single field of the answer, which it may end by passing to a function such as `first()`: one that may lead to several, such as a wildcard (`$.emails[*]`), a filter (`$.emails[?(@.primary)].value`), a deep scan (`$..id`), a list of indexes (`$.emails[0,1]`) or a slice (`$.emails[0:2]`), is refused at startup. Not read while the provider answers with an ID token. See [reading what a provider asserts](/functional/authentication#reading-what-a-provider-asserts) for what the value found becomes. | **YES**             |

## Example

```yaml
providers:
  example-idp:
    name: Example IdP
    oidc:
      issuer: https://idp.example.com
      client-id: ${EXAMPLE_IDP_CLIENT_ID}
      client-secret: ${EXAMPLE_IDP_CLIENT_SECRET}
```

`example-idp` is the provider's `<id>`. For providers SympAuthy already knows, such as Google, see
[well-known providers](/technical/well-known_providers).
