# Reference

This part of the documentation is looked up rather than read through: the configuration keys, the APIs and the
expressions of SympAuthy, and what it implements of the standards.

## Security

SympAuthy is designed with security as a first-class concern. See the [Security](/reference/security) documentation for a detailed
description of the measures in place, including password hashing, token signing, OAuth 2.1 flow protections, and safe
configuration defaults.

## Monitoring

SympAuthy reports whether it is healthy on its console and its `/health` endpoint, and, once you turn telemetry on,
sends metrics and log records to an OpenTelemetry collector you run, and traces once you turn them on too. See the
[Monitoring](/deploy/monitoring/) documentation for how to turn it on and which readings show an instance
struggling, [Logs](/deploy/monitoring/logs) for what each log level means,
[Conditions](/deploy/monitoring/conditions) for a dependency that stops answering,
[Metrics](/deploy/monitoring/metrics) for every metric the server exports, and
[Traces](/deploy/monitoring/traces) for how to turn traces on and what one holds.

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

## APIs

SympAuthy exposes several APIs for different use cases: standard OAuth 2.1 & OpenID Connect endpoints, plus custom APIs
for building authentication flows, querying user data, and administering the server. See the [API](/reference/api/) documentation
for a complete overview.

## Expressions

[Scope granting rules](/concepts/user_authorization#scope-granting-rules),
[act-as rules](/concepts/delegation#act-as-rules) and the [doors](/concepts/claim_access#doors) of a claim's
[ACL](/concepts/claim_access) are driven by expressions you write in configuration. See the
[Expressions](/reference/expressions/) documentation for the functions available in those
expressions and where each one can be used.
