# User Authorization

SympAuthy controls what a user can access and what information is shared about them through
[consentable](/concepts/authorization/scope#consentable-scope) and
[grantable](/concepts/authorization/scope#grantable-scope) scopes, granted during `authorization_code` flows.

## Consentable scopes

[Consentable scopes](/concepts/authorization/scope#consentable-scope) are granted through end-user consent during the
authorization flow. When a client requests consentable scopes, the end-user approves the personal information shared
on a [consent page](/concepts/authorization/consent#the-consent-page) — always for a
[third-party client](/concepts/clients/client#first-party-and-third-party-clients), and for a first-party client where its
audience asks — or the scopes are consented automatically for the audience's own applications.

No scope granting rule or API call can substitute for consent: consentable scopes are only ever obtained through an
authorization the end-user goes through.

## Grantable scopes

[Grantable scopes](/concepts/authorization/scope#grantable-scope) are granted by the authorization server through
scope granting rules or by delegating to a third-party through webhook.

The built-in [`openid`](/concepts/authorization/scope#grantable-scope) and [`offline_access`](/concepts/authorization/scope#offline-access)
are granted otherwise: each whenever the authorization asks for it and the client's
[`allowed-scopes`](/reference/configuration/client#clients-id) permits it, and `offline_access` only where the client
can be issued a refresh token. A request naming either outside a set `allowed-scopes` is refused with `invalid_scope`,
as for any scope. No rule decides either, and neither is sent to a webhook.

### Scope granting rules

Scope granting rules are conditions evaluated during an authorization request to automatically grant or deny grantable
scopes. Their expressions evaluate **user claims** to determine whether a scope should be granted, using the
```CLAIM(...)``` and ```CLAIM_IS_VERIFIED(...)``` functions. See [Functions](/reference/expressions/functions) for the
full list of functions and which rule types they are available in.

They are declared in the [Configuration](/reference/configuration/authorization#rules) under ```rules.user``` of the
authorization server and look like the following:

```
- scopes:
    - scope
  behavior: grant
  order: 0
  expressions:
    - CLAIM("email") = "test@example.com" && CLAIM_IS_VERIFIED("email")
```

The ```scopes``` is the list of scopes that will be affected by the rule. A rule may not list `openid` or
`offline_access`, which no rule can decide since each is granted on the request alone: a deployment whose rule lists
either is refused at startup. If multiple rules affect the same scopes, the
order in which they will be applied will be determined by the ```behavior``` and the ```order```.

A rule is **applicable** if one of the listed ```scopes``` is requested during an authorization request. However the
ones that are listed in ```scopes``` but not requested will not be granted or denied.

The ```behavior``` is one of the following:

- ```grant```: The ```scopes``` will be included in tokens emitted to the user.
- ```deny```: The ```scopes``` will not be included in tokens emitted to the user.

A rule is **matched** if all the ```expressions``` return ```true``` for a given authorization request.

The ```order``` helps you to control how the rules are applied when they have conflicting scopes:

- A **matched** rule with greater ```order``` will override any **matched** rules of lower ```order```.
- A **matched** ```deny``` rule will always win over any number of ```grant``` rules of same or lower ```order```.

> There are no scope granting rules defined in the out-of-the-box configuration.

### Delegating to a third-party through webhook

When the built-in scope granting rules are not sufficient, you can delegate grantable scope decisions to an external
HTTP server — typically the client application's own backend. That server is one of the client's
[receivers](/concepts/clients/client#receivers), declaring the `authorization` callback, and SympAuthy calls it during the
authorization request. The external server responds with per-scope
grant/deny decisions, which SympAuthy uses to issue the token.

When one of a client's receivers declares the `authorization` callback:

1. The user completes authentication and consent normally.
2. SympAuthy determines the set of grantable scopes to evaluate: the grantable scopes the authorization asks for,
   `openid` and `offline_access` aside. Each is within the client's `allowed-scopes`, since a request naming any other
   is refused with `invalid_scope`.
3. SympAuthy makes a synchronous HTTP POST to the receiver's `url`, forwarding that scope list along with
   context about the user.
4. The external server evaluates its own business logic and responds with a grant or deny decision for each scope.
5. SympAuthy issues the token using those decisions.

The webhook **replaces** the scope granting rules for that client. If a webhook is configured, rules are not evaluated.

The webhook is not limited to the scopes requested by the client. It may grant additional grantable scopes, as long as
the client may hold them: [enabled](/reference/configuration/scope#scopes-id), of no
[audience](/concepts/authorization/scope#custom-scopes) or of the client's, and within the client's `allowed-scopes` where that is
set. `openid` and `offline_access` are not among the scopes it is sent, and either
answered `grant` is ignored: a client is issued an ID token only because it asked for `openid`, and a refresh token
only because it asked for `offline_access`.

Only grantable scopes are sent to the webhook. [Consentable scopes](/concepts/authorization/scope#consentable-scope) are handled
entirely by the consent flow and are never affected by the webhook.

See the [Authorization Webhook](/integrate/beyond_sign_in/authorization_webhook) documentation for the full protocol specification
(request/response format, signature verification, failure behaviour), and the
[receiver](/reference/configuration/receiver) and [client](/reference/configuration/client#clients-id-webhooks-authorization)
configuration for how to configure it.
