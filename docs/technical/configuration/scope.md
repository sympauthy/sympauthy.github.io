# Scope

The scopes a deployment declares, and the defaults they inherit. A deployment declares its custom scopes and the
OpenID Connect scopes `profile`, `email`, `address` and `phone`. The scopes every deployment serves as they are —
`openid`, [`offline_access`](/functional/scope#offline-access), the [admin](/functional/scope#admin-scopes) and the
[client](/functional/scope#client-scope) scopes — cannot be declared here, take no template, and a key naming one is
refused at startup.

## ```scopes.<id>```

| Key                | Type    | Description                                                                                                                                                                                                                                                                                                                              | Required<br>Default       |
|--------------------|---------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------------|
| ```audience```     | string  | The [audience](/functional/audience) this scope is scoped to. When set, the scope only applies within that audience — clients in other audiences cannot request it. When `null`, the scope is shared across all audiences. Built-in OpenID Connect and client scopes are always unscoped, and admin scopes are bound to [`admin.audience`](/technical/configuration/admin).                                                                          | NO<br>```null```          |
| ```enabled```      | boolean | Enable the scope.                                                                                                                                                                                                                                                                                                                        | NO<br>```false```         |
| ```published-in``` | array   | Where this scope is exposed. `discovery` advertises it in `scopes_supported` on the discovery document; an empty list keeps the server serving the scope without advertising it. See [where a scope is exposed](/functional/scope#where-a-scope-is-exposed).                                                                             | NO<br>```[ discovery ]``` |
| ```template```     | string  | Name of a custom [scope template](#templates-scopes-id) to apply. The referenced template provides default values for fields not explicitly set on this scope. Default template names (`default_openid`, `default_admin`, `default_client`, `default_custom`) cannot be referenced here — they are auto-applied based on scope category. | NO                        |
| ```type```         | string  | The scope type. Either [`consentable`](/functional/scope#consentable-scope) or [`grantable`](/functional/scope#grantable-scope). Custom [`client`](/functional/scope#client-scope) scopes are not supported.                                                                                                                             | NO<br>```grantable```     |

## ```templates.scopes.<id>```

Scope templates provide default field values that are inherited by scopes. The following default templates are auto-applied based on scope category:

| Template name    | Auto-applied to            |
|------------------|----------------------------|
| `default_openid` | The OpenID Connect scopes a deployment declares: `profile`, `email`, `address`, `phone` |
| `default_custom` | Custom scopes              |
| `default_admin`  | None: the name is reserved, as admin scopes cannot be declared |
| `default_client` | None: the name is reserved, as client scopes cannot be declared |

Custom templates (any name not in the list above) must be explicitly referenced by a scope via its `template` field.

When a scope references a custom template, the matching default template is **not** applied — only the referenced template's values are used as defaults.

Fields set directly on a scope always override the corresponding template value.

| Key                | Type    | Description                                                                 | Required<br>Default |
|--------------------|---------|-----------------------------------------------------------------------------|---------------------|
| ```<id>```         | string  | Unique identifier of the template.                                          | **YES**             |
| ```audience```     | string  | Default [audience](/functional/audience) for scopes using this template.    | NO                  |
| ```enabled```      | boolean | Default value for the scope's `enabled` field.                              | NO                  |
| ```published-in``` | array   | Default value for the scope's [`published-in`](#scopes-id) field.           | NO                  |
| ```type```         | string  | Default scope type (`consentable`, `grantable`, or `client`).               | NO                  |

**Constraints:**

- Default template names (`default_openid`, `default_admin`, `default_client`, `default_custom`) **cannot** be referenced explicitly via the `template` directive — they are auto-applied.

**Example:**

```yaml
templates:
  scopes:
    default_custom:
      enabled: true
      type: grantable

    my-admin-scopes:
      enabled: true
      type: grantable

scopes:
  my-custom-scope:
    # Auto-inherits from templates.scopes.default_custom

  special-admin-scope:
    template: my-admin-scopes
    # Inherits from templates.scopes.my-admin-scopes (default_custom is NOT applied)
```
