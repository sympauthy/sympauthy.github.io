# Reference

This part of the documentation is looked up rather than read through: the configuration keys, the APIs and the
expressions of SympAuthy, and what it implements of the standards.

## Security

SympAuthy is designed with security as a first-class concern. See the [Security](/reference/security) documentation for a detailed
description of the measures in place, including password hashing, token signing, OAuth 2.1 flow protections, and safe
configuration defaults.

## Configuration

Sympauthy is configured through a configuration file that defines how the authorization server behaves. The
configuration controls authentication methods, OAuth providers, claim collection, validation requirements, and various
security settings. It allows you to customize the authentication experience without modifying code. See
the [Configuration](/reference/configuration/) documentation for detailed information on all available configuration options
and [Well-known providers](/reference/well-known_providers) for pre-configured OAuth provider templates.

## Branding

A deployment sets the [brand](/concepts/branding) of its sign-in pages and admin, their name, images and colours, in
the [`ui` configuration](/reference/configuration/ui), and the server serves it under `/branding`. See [Branding Assets](/reference/branding_assets) for what a reverse proxy
has to forward and what a custom UI can link.

## OAuth 2.1 & OpenID Connect compatibility

The [compatibility matrix](/reference/oauth2_compatibility) lists what OAuth 2.1 and OpenID Connect define — grant
types, token types, client authentication methods, endpoints — and whether SympAuthy supports each one or plans to.

## APIs

SympAuthy exposes several APIs for different use cases: standard OAuth 2.1 & OpenID Connect endpoints, plus custom APIs
for building authentication flows, querying user data, and administering the server. See the [API](/reference/api/) documentation
for a complete overview.

## Expressions

[Scope granting rules](/concepts/authorization/user_authorization#scope-granting-rules),
[act-as rules](/concepts/authorization/delegation#act-as-rules) and the [doors](/concepts/claims/access#doors) of a claim's
[ACL](/concepts/claims/access) are driven by expressions you write in configuration. See the
[Expressions](/reference/expressions/) documentation for the functions available in those
expressions and where each one can be used.
