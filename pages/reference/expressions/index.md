# Expressions

SympAuthy makes several authorization decisions — whether to grant a scope, to allow a delegation, or to
open a [door](/concepts/claims/access#doors) of a [claim's ACL](/concepts/claims/access) — by evaluating
**expressions** that you write in configuration. Expressions are evaluated with
[EvalEx](https://github.com/ezylang/EvalEx), a lightweight expression engine, and must return a **boolean**.

On top of EvalEx's built-in operators and functions, SympAuthy provides custom
[functions](/reference/expressions/functions) that expose the current context — the end-user's
[claims](/concepts/claims/), the [client](/concepts/clients/client) involved, and the scopes and the token a claim
is read or written through.

## Where expressions are used

Each place below takes expressions and exposes its own set of [functions](/reference/expressions/functions).
Its functional documentation explains what it decides, and its configuration documentation how to write it.

| Where                      | Decides                                                                                                                                       | Functional documentation                                                      | Configuration                                                                          |
|----------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------|-------------------------------------------------------------------------------|----------------------------------------------------------------------------------------|
| User scope granting rule   | Grant or deny [grantable scopes](/concepts/authorization/scope#grantable-scope) when an end-user signs in to an application (an `authorization_code` flow), based on the end-user. | [User Authorization](/concepts/authorization/user_authorization#scope-granting-rules)     | [```rules.user```](/reference/configuration/authorization#rules-user-rules-client)     |
| Client scope granting rule | Grant or deny [client scopes](/concepts/authorization/scope#client-scope) when an application authenticates as itself (a `client_credentials` flow), based on that client. | [Client Authorization](/concepts/authorization/client_authorization#scope-granting-rules) | [```rules.client```](/reference/configuration/authorization#rules-user-rules-client)   |
| Act-as rule                | Allow or deny a client to [act on behalf of a user](/concepts/authorization/delegation) through token exchange.                                           | [Delegation](/concepts/authorization/delegation#act-as-rules)                             | [```rules.act_as```](/reference/configuration/authorization#rules-act-as)              |
| Claim ACL door             | Let a caller read or write a [claim](/concepts/claims/) through one [door](/concepts/claims/access#doors) of its ACL.                       | [Claim Access Control](/concepts/claims/access)                              | [```claims.<id>.acl```](/reference/configuration/claim#claims-id-acl)                  |

## Built-in operators and functions

Because every rule starts from the default EvalEx configuration, all of EvalEx's built-in operators and
functions are available in addition to SympAuthy's [functions](/reference/expressions/functions). The
operators most useful in rules are:

- Comparison: `=` (equality), `!=`, `>`, `>=`, `<`, `<=`
- Boolean: `&&` (and), `||` (or), `!` (not)

`&&` binds tighter than `||`, so `A || B && C` reads `A || (B && C)`. Write the parentheses whenever both appear.

See the [EvalEx documentation](https://ezylang.github.io/EvalEx/) for the full list of operators and
functions.

Two rules apply to every expression, regardless of type:

- An expression must evaluate to a **boolean**. An expression that returns anything else is rejected as
  invalid configuration.
- A rule is **matched** only when **all** of its ```expressions``` evaluate to `true`; a door of a claim's
  ACL holds one expression, and is open when it does.

## Writing an expression in YAML

An expression is a YAML string, and most need no quotes. Quote one that YAML would otherwise read as something
else: an expression that starts with `!`, which YAML reads as a tag, and the literals `"true"` and `"false"`.

```yaml
acl:
  readable-by-person: SCOPE_IS_CONSENTED("profile")
  readable-by-client: '!CLIENT("public")'
  collected-in-flow: "false"
```

Single quotes keep the double quotes of a function's argument as they are.

## Examples

A user scope granting rule that grants an admin scope to a specific verified email:

```yaml
rules:
  user:
    - scopes:
        - admin:users:read
      behavior: grant
      order: 0
      expressions:
        - CLAIM("email") = "admin@example.com" && CLAIM_IS_VERIFIED("email")
```

A client scope granting rule that grants a client scope to a specific client:

```yaml
rules:
  client:
    - scopes:
        - users:claims:write
      behavior: grant
      order: 0
      expressions:
        - CLIENT("client_id") = "backoffice"
```

An act-as rule that lets a bot act on behalf of users with a verified Discord identity — combining
```CLIENT``` and ```CLAIM_IS_VERIFIED```:

```yaml
rules:
  act_as:
    - behavior: allow
      order: 0
      expressions:
        - CLIENT("client_id") = "discord-bot" && CLAIM_IS_VERIFIED("discord_id")
```

A claim a client is told by its own scope, or by the end-user's consent through a bound token behind a recent
authentication:

```yaml
claims:
  phone_number:
    template: personal
    acl:
      readable-by-client: (SCOPE_IS_CONSENTED("phone") && TOKEN_IS_BOUND() && AUTHENTICATION_IS_YOUNGER_THAN("1h")) || SCOPE_IS_GRANTED("users:claims:read")
```
