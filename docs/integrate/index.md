# Integrate

This section is for the developer of an application that signs its users in through SympAuthy, or of an API that
accepts the tokens SympAuthy issues. An application that signs its users in is one of SympAuthy's
[clients](/concepts/clients/client): it sends authorization requests, exchanges codes for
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

The guides for each kind of application are still being written: a server-side web application, a single-page
application, a mobile, desktop or command-line application, a service calling APIs with no user signed in, and
protecting an API. So are the guides for libraries: any OpenID Connect library, `oidc-client-ts` and Micronaut
Security.

Until they are: SympAuthy speaks standard OAuth 2.1 and OpenID Connect, so any compliant client library can sign your
users in, provided it sends [PKCE](/reference/security#pkce-proof-key-for-code-exchange) on every authorization
request, and asks for [`offline_access`](/concepts/authorization/scope#offline-access) when it wants a refresh
token. The [compatibility matrix](/reference/oauth2_compatibility) says which parts of the standards SympAuthy
implements, and the [API overview](/reference/api/) lists the endpoints your application can call.
