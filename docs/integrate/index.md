# Integrate

This section is for the developer of an application that signs its users in through SympAuthy: your application is
one of its [clients](/concepts/clients/client). It sends authorization requests, exchanges codes for
[tokens](/concepts/grants/tokens), calls SympAuthy's APIs, and is tested against a real SympAuthy server.

## What is here today

- [Plan your integration](/integrate/plan): what to decide about your application and what to ask the operator for,
  before writing any code.
- [Authorization Webhook](/integrate/beyond_sign_in/authorization_webhook): let your application's backend decide which
  [scopes](/concepts/authorization/scope) a user is granted, when the rules a deployment can write in its configuration are not
  enough.
- [Testcontainers](/integrate/test/testcontainers/): run a real SympAuthy server in your JVM tests, and script its sign-in
  flow from test code, without a browser, to obtain real authorization codes and tokens.

## What is still to be written

Guides that take you through an integration step by step are still being written: using any OpenID Connect library, a server-side web application, a single-page application with `oidc-client-ts`, and
protecting an API with Micronaut Security.

Until they are: SympAuthy speaks standard OAuth 2.1 and OpenID Connect, so any compliant client library can sign your
users in. The [compatibility matrix](/reference/oauth2_compatibility) says which parts of the standards SympAuthy
implements, and the [API overview](/reference/api/) lists the endpoints your application can call.
