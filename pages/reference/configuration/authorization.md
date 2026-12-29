# Authorization

This page covers authentication and authorization configuration: identity settings, token behaviour, feature flags, MFA, interactive flows, third-party providers, and scope granting rules.

Every lifetime the server configures, here and on other pages, is gathered in [one table](/reference/security#lifetimes).

## ```auth```

| Key                        | Type            | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Required<br>Default      |
|----------------------------|-----------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|--------------------------|
| ```authorization-code```   | object          | Configuration of the [authorization code](/concepts/authentication/interactive_flow#returning-to-the-application) a completed flow hands the client. See [auth.authorization-code](#auth-authorization-code) for more details.                                                                                                                                                                                                                                                                                                                                                                               | NO                       |
| ```grant```                | object          | Configuration of the [grants](/concepts/grants/grant) tokens are issued under. See [auth.grant](#auth-grant) for more details.                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | NO                       |
| ```identifier-claims```    | array of string | List of [claim](/reference/configuration/claim) identifiers a person signs in with. A user types a single value and it is matched against every claim listed, so a value must be unique across the whole list rather than within one claim: no two accounts may hold the same value, under the same claim or under different ones. These claims are used as the login identifier for password authentication and, when [`user-merging-enabled`](#auth) is `true`, to find the existing account a third-party provider sign-in belongs to. See [identifier claims](/concepts/claims/#identifier-claims). | NO<br>```[]```           |
| ```interactive-flow```     | object          | Configuration of the [interactive flow](/concepts/authentication/interactive_flow) a person goes through. See [auth.interactive-flow](#auth-interactive-flow) for more details.                                                                                                                                                                                                                                                                                                                                                                                                                              | NO                       |
| ```issuer```               | string          | The public URL of this authorization server, embedded as the [`iss`](https://datatracker.ietf.org/doc/html/rfc7519#section-4.1.1) claim in every JWT token it issues. Clients use it to verify that a token was issued by the expected server and to discover the OpenID Connect configuration at `<issuer>/.well-known/openid-configuration`. Must be an `http` or `https` URL naming a host, and `https` unless [`server.ssl.termination`](/reference/configuration/server#server-ssl) is `none`, whatever its host. Must also be an `https` URL naming a host with no path, query or fragment, a lone trailing `/` aside, while a [receiver](/reference/configuration/receiver) declares the `shared-signals` callback: every [Shared Signals event](/reference/security#shared-signals) names it as its issuer, and its transmitter metadata is served at `<issuer>/.well-known/ssf-configuration`, never under a path.                                                                                                                                                                                                                                                  | **YES**                  |
| ```token```                | object          | Configuration related to authentication tokens issued by this app. See [auth.token](#auth-token) for more details.                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | NO                       |
| ```user-merging-enabled``` | boolean         | When `true`, a third-party provider sign-in asserting the value an existing account holds for **every** configured `identifier-claims` signs the person in to that account and links the provider to it, once they have proved the account is theirs; a partial match is refused. Every [provider](/reference/configuration/provider) must then be able to return every identifier claim. When `false`, such a sign-in is refused. See [account merging](/concepts/authentication/#account-merging).                                                                                                                                             | YES<br>```false```       |

### ```auth.authorization-code```

| Key              | Type     | Description                                                                                                                                                              | Required<br>Default |
|------------------|----------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```expiration``` | duration | How long an authorization code can be exchanged for tokens, counted from when it is handed to the client. It does not depend on the interactive flow that issued the code, whose time is [`auth.interactive-flow.expiration`](#auth-interactive-flow). Must be greater than zero. | YES<br>```1m```     |

### ```auth.by-password```

| Key              | Type    | Description                                                                                                                                                                                                                                                                                               | Required<br>Default |
|------------------|---------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```enabled```    | boolean | Enable password-based authentication.                                                                                                                                                                                                                                                                     | YES<br>```false```  |
| ```max-length``` | integer | The most characters a password a person [chooses](/concepts/authentication/#choosing-a-password) may hold, counted in Unicode code points. Must be 1 or more and no less than `min-length`, and must not be set while `enabled` is `false`. A chosen password has no maximum if this key is not present. | NO                  |
| ```min-length``` | integer | The fewest characters a password a person [chooses](/concepts/authentication/#choosing-a-password) must hold, counted in Unicode code points. Must be 1 or more.                                                                                                                                         | YES<br>```15```     |

**Example**:

```yaml
auth:
  by-password:
    enabled: true
    max-length: 128
```

### ```auth.grant```

| Key              | Type     | Description                                                                                                                                                                         | Required<br>Default |
|------------------|----------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```expiration``` | duration | Absolute lifetime of a [grant](/concepts/grants/grant), counted from the moment it is opened. Must be greater than zero. A grant has no lifetime of its own if this key is not present. | NO                  |

### ```auth.interactive-flow```

| Key              | Type     | Description                                                                                                                                                                                     | Required<br>Default |
|------------------|----------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```expiration``` | duration | How long a person has to get through a whole [interactive flow](/concepts/authentication/interactive_flow) (sign-in, claims collection, MFA, etc.), counted from when it starts, whatever started it. Must be greater than zero. | YES<br>```30m```    |

### ```auth.token```

| Key                      | Type     | Description                                                                                                                                                                                                                                                  | Required<br>Default |
|--------------------------|----------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```access-expiration```  | duration | Amount of time the end-user can be considered authenticated after the access token has been issued. Must be greater than zero.                                                                                                                                       | YES<br>```1h```     |
| ```dpop-required```      | boolean  | When `true`, all token requests must include a [DPoP](/reference/security#dpop-demonstrating-proof-of-possession) proof. When `false`, DPoP is opt-in: clients may send a proof to receive a sender-constrained token, or omit it to receive a bearer token. | YES<br>```false```  |
| ```id-expiration```      | duration | Amount of time an ID token is valid after it has been issued. Must be greater than zero. | NO<br>```<access-expiration>``` |
| ```refresh-enabled```    | boolean  | If set to ```true```, this app will issue refresh tokens that can be used to obtain a new access token without the end-user having to go through the authentication flow, to a client allowed the `refresh_token` grant type whose authorization was granted the [`offline_access`](/concepts/authorization/scope#offline-access) scope. | YES<br>```true```   |
| ```refresh-expiration``` | duration | Amount of time the refresh token can be used to obtain an access token after it has been issued. Must be greater than zero. Refused when a deployment's own file writes it while `refresh-enabled` is `false`; the `30d` the `default` environment ships is not. | NO<br>```30d```     |

## ```features```

This section holds configuration related to features that can be enabled or disabled.

| Key                                        | Type    | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Required<br>Default |
|--------------------------------------------|---------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```allow-access-to-client-without-scope``` | boolean | Allow the end-user to be redirected back to the client application even when none of the requested authorization scopes have been granted                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | YES<br>```false```  |
| ```email-validation```                     | boolean | Enforce the validation of the end-user's emails. A SMTP must be configured (see [Mail](/reference/configuration/mail)) to enable this feature.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | YES<br>```false```  |
| ```grant-unhandled-scopes```               | boolean | ⚠️ **UNSAFE - DEVELOPMENT ONLY**. Automatically grant ALL [grantable scopes](/concepts/authorization/scope#grantable-scope) a client requests for an end-user, and ALL [client scopes](/concepts/authorization/scope#client-scope) a client requests for itself, that no scope granting rule explicitly grants or declines. `openid` and [`offline_access`](/concepts/authorization/scope#offline-access) are granted without it.<br>When enabled: Any such scope is automatically granted.<br>When disabled: Such scopes are rejected (secure default).<br>[Consentable scopes](/concepts/authorization/scope#consentable-scope) always require end-user consent. Client scopes are first decided by their own [granting rules](/concepts/authorization/client_authorization#scope-granting-rules).<br>To know more about scope granting rules, see this [documentation](/concepts/authorization/user_authorization#scope-granting-rules). | YES<br>```false```  |
| ```print-details-in-error```               | boolean | Add a technical `details` message to the body of every error the server answers, beside its `error_code` and `description`, for troubleshooting.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | YES<br>```false```  |

## ```mfa```

This section controls multi-factor authentication (MFA). MFA adds an extra verification step after the user has
authenticated with their primary method (password or third-party provider). A
[passkey](/concepts/authentication/#passkeys) is both a second factor and a way to sign in, so `passkey.enabled` also
offers one on the sign-in page. The built-in interface serves every page MFA needs, so a deployment using it sets only
the keys below; a [`flows.<id>`](#flows-id) of its own names the pages itself.

| Key                 | Type    | Description                                                                                                                                                                                                                                                                                                                                                                                                  | Required<br>Default             |
|---------------------|---------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------------------|
| ```passkey.enabled``` | boolean | Enable [passkeys](/concepts/authentication/#passkeys) as an MFA method and as a way to sign in. When `true`, the `mfa-selection-for-enrollment`, `mfa-selection-for-challenge`, `mfa-passkey-enroll` and `mfa-passkey-challenge` URLs of every [`flows.<id>`](#flows-id) must be set.                     | YES<br>```false```              |
| ```passkey.rp-id```   | string  | The domain every passkey is created for — the WebAuthn *relying party ID* — as a bare host name with no scheme, port or path, such as `example.com`. Browsers refuse an IP address here, the default included where `urls.root` names one. A passkey is used only from a page on that domain or under it, so the `sign-in`, `mfa-passkey-enroll` and `mfa-passkey-challenge` pages of every [`flows.<id>`](#flows-id), the built-in one included, must be served from it or a subdomain of it. Must not be set while `passkey.enabled` is `false`. | NO<br>The host of [`urls.root`](/reference/configuration/#urls) |
| ```required```        | boolean | When ```true```, every user must complete MFA before the flow can proceed. When ```false```, enrollment is offered only right after signing up, and may be skipped; an account enrolled in a method is still challenged. Cannot be `true` while neither `totp.enabled` nor `passkey.enabled` is.                                                                                                                                                                                                                       | YES<br>```false```              |
| ```totp.enabled```    | boolean | Enable TOTP (Time-based One-Time Password, [RFC 6238](https://datatracker.ietf.org/doc/html/rfc6238)) as an MFA method. When `true`, the `mfa-selection-for-enrollment`, `mfa-selection-for-challenge`, `mfa-totp-enroll` and `mfa-totp-challenge` URLs of every [`flows.<id>`](#flows-id) must be set.                                                                                                       | YES<br>```false```              |

**Example**: passkeys on the built-in interface, served from `https://auth.example.com`, with passkeys created for
`example.com` so that they keep working if SympAuthy moves to another subdomain:

```yaml
mfa:
  passkey:
    enabled: true
    rp-id: example.com
```

## ```flows.<id>```

This configuration holds the URL where the end-user will be redirected during its authentication. Sympathy already
includes a complete [authentication flow](https://github.com/sympauthy/sympauthy-flow).

### Web

The flow may be completely customized and served by a completely different server than the authorization server.

> SympAuthy derives the allowed CORS origins for the Flow API (`/api/v1/flow/**`) from the URIs declared here. For each
> URI, the origin (`scheme://host:port`) is extracted and whitelisted. Requests from any other origin get no CORS headers,
> so the browser blocks them. See
> the [Security](/reference/security#cors-restriction-on-the-flow-api) documentation for details.

| Key                      | Type | Description                                                                                                                                                                                                       | Required<br>Default |
|--------------------------|------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```collect-claims```     | uri  | The URL of the page where the end-user provides the claims the flow still needs ([collecting additional information](/concepts/authentication/interactive_flow#collecting-additional-information-optional)). | YES |
| ```confirm```            | uri  | The URL of the page where the end-user approves or declines an [action a client or an administrator started](/concepts/authentication/interactive_flow#an-action-started-on-the-user-s-behalf) for them. | NO |
| ```consent```            | uri  | The URL of the [consent page](/concepts/authorization/consent#the-consent-page), where the end-user accepts or declines the scopes a client asks for. Required when the flow serves, for `authorization_code`, a [third-party](/concepts/clients/client#first-party-and-third-party-clients) client, or a first-party client of an audience whose [`first-party-consent`](/reference/configuration/audience#audiences-id) is `prompted`. | NO |
| ```error```              | uri  | The URL where the end-user will be redirected if an error occurs during the authentication.                                                                                                                       | YES<br>/error       |
| ```mfa-passkey-challenge``` | uri | The URL of the page where the end-user answers a challenge with a passkey. Required when [`mfa.passkey.enabled`](#mfa) is `true`, and then served from the domain of [`mfa.passkey.rp-id`](#mfa) or under it. | NO |
| ```mfa-passkey-enroll``` | uri | The URL of the page where the end-user registers a passkey. Required when [`mfa.passkey.enabled`](#mfa) is `true`, and then served from the domain of [`mfa.passkey.rp-id`](#mfa) or under it. | NO |
| ```mfa-selection-for-challenge``` | uri | The URL of the page where the end-user picks the second factor answering a challenge. Required when [`mfa.totp.enabled`](#mfa) or [`mfa.passkey.enabled`](#mfa) is `true`. | NO |
| ```mfa-selection-for-enrollment``` | uri | The URL of the page where the end-user picks the second factor to enrol. Required when [`mfa.totp.enabled`](#mfa) or [`mfa.passkey.enabled`](#mfa) is `true`. | NO |
| ```mfa-totp-challenge``` | uri  | The URL of the TOTP challenge page. Required when [`mfa.totp.enabled`](#mfa) is `true`. | NO                  |
| ```mfa-totp-enroll```    | uri  | The URL of the TOTP enrollment page. Required when [`mfa.totp.enabled`](#mfa) is `true`. | NO                  |
| ```reset-password```     | uri  | The URL of the page where the end-user types the identifier of the account whose [password they forgot](/concepts/authentication/#resetting-a-forgotten-password). Named with `reset-password-choose` and `reset-password-validate`, or not at all. | NO                  |
| ```reset-password-choose``` | uri | The URL of the page where the end-user chooses the new password of a reset. Named with `reset-password` and `reset-password-validate`, or not at all. | NO                  |
| ```reset-password-validate``` | uri | The URL of the page where the end-user types the code a reset emailed them. Named with `reset-password` and `reset-password-choose`, or not at all. | NO                  |
| ```root```               | uri  | The URL the flow's relative URLs are resolved against. When absent, the server's own [`urls.root`](/reference/configuration/#urls). | NO |
| ```sign-in```            | uri  | The URL where the end-user will be enabled to sign-in using any supported methods (password, third party providers or passkey). Served from the domain of [`mfa.passkey.rp-id`](#mfa) or under it when `mfa.passkey.enabled` is `true`. | YES<br>/sign-in     |
| ```sign-up```            | uri  | The URL of the sign-up page. Required when [`sign-up-enabled`](/reference/configuration/audience) or [`invitation-enabled`](/reference/configuration/audience) is `true` on any [audience](/concepts/clients/audience). | NO                  |
| ```type```               | string | The kind of flow: `web`. | YES |
| ```validate-claims```    | uri  | The URL of the page where the end-user enters the code sent to [verify an email address or a phone number](/concepts/authentication/interactive_flow#verifying-the-user-s-contact-details-optional). | YES |

## ```rules```

This section holds the configuration of scope granting rules and act-as rules.

The ```expressions``` in every rule are evaluated with the same engine. See
[Functions](/reference/expressions/functions) for what an expression may call
(```CLAIM```, ```CLAIM_IS_VERIFIED```, ```CLIENT```) and which rule types each one can be used in.

| Key          | Type            | Description                                                                                                                                                                                                                                                                                   | Required<br>Default |
|--------------|-----------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```act_as``` | array of object | [Act-as rules](/concepts/authorization/delegation#act-as-rules) evaluated during [OAuth 2.0 Token Exchange (RFC 8693)](https://datatracker.ietf.org/doc/html/rfc8693) to authorize a confidential client to obtain a token acting on behalf of a target user. Permission-only — they grant no scope. Expressions evaluate the acting client using ```CLIENT(...)``` and the target user's claims using ```CLAIM(...)``` and ```CLAIM_IS_VERIFIED(...)```. | NO |
| ```client``` | array of object | [Scope granting rules](/concepts/authorization/client_authorization#scope-granting-rules) evaluated during `client_credentials` flows to grant or deny [client scopes](/concepts/authorization/scope#client-scope). Expressions evaluate **client attributes** using ```CLIENT(...)```.                               | NO                  |
| ```user```   | array of object | [Scope granting rules](/concepts/authorization/user_authorization#scope-granting-rules) evaluated during `authorization_code` flows to grant or deny [grantable scopes](/concepts/authorization/scope#grantable-scope). Expressions evaluate **user claims** using ```CLAIM(...)``` and ```CLAIM_IS_VERIFIED(...)```. | NO                  |

### ```rules.user``` / ```rules.client```

Both ```user``` and ```client``` arrays share the same rule structure:

| Key               | Type            | Description                                                                                                                                                                                                          | Required<br>Default |
|-------------------|-----------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```behavior```    | string          | ```grant``` to include the scopes in tokens, ```deny``` to exclude them.                                                                                                                                             | **YES**             |
| ```expressions``` | array of string | Conditions that must all evaluate to ```true``` for the rule to match.                                                                                                                                               | **YES**             |
| ```order```       | int             | Precedence when multiple rules affect the same scope. A matched rule with greater order overrides matched rules of lower order. A matched ```deny``` rule always wins over ```grant``` rules of same or lower order. | NO<br>```0```       |
| ```scopes```      | array of string | Scopes affected by this rule. Only requested scopes that appear in this list are granted or denied. A ```user``` rule may not list `openid` or [`offline_access`](/concepts/authorization/scope#offline-access), each granted on the request alone: a deployment whose rule lists either is refused at startup. | **YES**             |

**Example**:

```yaml
rules:
  user:
    - scopes:
        - admin:config:read
        - admin:users:read
        - admin:users:write
      behavior: grant
      order: 0
      expressions:
        - CLAIM("email") = "admin@example.com" && CLAIM_IS_VERIFIED("email")
  client:
    - scopes:
        - users:claims:write
      behavior: grant
      order: 0
      expressions:
        - CLIENT("client_id") = "backoffice"
```

### ```rules.act_as```

Act-as rules authorize a [confidential client](/concepts/clients/client#confidential-and-public-clients) to
obtain an access token that acts **on behalf of a user**, via
[OAuth 2.0 Token Exchange (RFC 8693)](https://datatracker.ietf.org/doc/html/rfc8693). Unlike scope
granting rules, they are **permission-only**: they carry no ```scopes``` and grant nothing — they only
```allow``` or ```deny``` the delegation. See [Delegation](/concepts/authorization/delegation#act-as-rules) for the
functional overview.

| Key               | Type            | Description                                                                                                                                                                                                                          | Required<br>Default |
|-------------------|-----------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```behavior```    | string          | ```allow``` to permit the delegation, ```deny``` to forbid it.                                                                                                                                                                      | NO<br>```allow```   |
| ```expressions``` | array of string | Conditions that must all evaluate to ```true``` for the rule to match. Reference the acting client with ```CLIENT(...)``` and the target user's claims with ```CLAIM(...)``` / ```CLAIM_IS_VERIFIED(...)```.                        | **YES**             |
| ```name```        | string          | Display name used in logs to refer to this rule. Defaults to a generated ```<order> - <BEHAVIOR>```.                                                                                                                                | NO                  |
| ```order```       | int             | Precedence when multiple rules match. A matched rule with greater order overrides matched rules of lower order. A matched ```deny``` always wins over ```allow``` of same or lower order. If no rule matches, the request is denied (fail-closed). | NO<br>```0```       |

**Example**:

```yaml
rules:
  act_as:
    # A specific bot may act as users who have a verified Discord identity.
    - behavior: allow
      order: 0
      expressions:
        - CLIENT("client_id") = "discord-bot" && CLAIM_IS_VERIFIED("discord_id")
    # Admin clients may act as any user (no per-user condition).
    - behavior: allow
      order: 0
      expressions:
        - CLIENT("audience") = "admin"
```

> There are no act-as rules defined in the out-of-the-box configuration.
