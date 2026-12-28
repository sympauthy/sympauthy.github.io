# Integrate

This section is for the developer of an application that signs its users in through SympAuthy, or of an API that
accepts the tokens SympAuthy issues. An application that signs its users in is one of SympAuthy's
[clients](/concepts/clients/client): it sends authorization requests, exchanges codes for
[tokens](/concepts/grants/tokens), calls SympAuthy's APIs, and is tested against a real SympAuthy server.

## What is here today

- [Plan your integration](/integrate/plan): what to decide about your application and what to ask the operator for,
  before writing any code.
- [Any OpenID Connect library](/integrate/libraries/): the settings any OpenID Connect library needs to sign your users
  in through SympAuthy, which has no SDK of its own.
- [Protect an API](/integrate/applications/api): check the access tokens SympAuthy issues to the applications that
  call your API.
- [Micronaut Security](/integrate/libraries/micronaut_security): configure Micronaut Security to call SympAuthy's APIs
  as your application, protect your API, and sign your users in.
- [oidc-client-ts](/integrate/libraries/oidc_client_ts): configure oidc-client-ts to sign your users in from a browser
  application, keep them signed in, call APIs with their access token, and sign them out.
- [Authorization Webhook](/integrate/beyond_sign_in/authorization_webhook): let your application's backend decide which
  [scopes](/concepts/authorization/scope) a user is granted, when the rules a deployment can write in its configuration are not
  enough.
- [Sign your users out](/integrate/beyond_sign_in/sign_out): sign a user out of your application and of SympAuthy,
  and end their session when SympAuthy tells your backend their grant was revoked.
- [Security Events](/integrate/beyond_sign_in/security_events): receive the events SympAuthy pushes when a session of
  your application's users is revoked or one of their credentials changes, and check that they reach you.
- [Client API](/integrate/beyond_sign_in/client_api): read the users who signed in to your application, and write the
  values your backend answers for onto them.
- [Testcontainers](/integrate/test/testcontainers/): run a real SympAuthy server in your JVM tests, and script its sign-in
  flow from test code, without a browser, to obtain real authorization codes and tokens.

## What is still to be written

The guides for each kind of application are still being written: a server-side web application, a single-page
application, a mobile, desktop or command-line application, and a service calling APIs with no user signed in. The
single-page application guide will add, whatever the library, where such an application keeps its tokens and whether a
backend should hold them instead.

Until they are, an application that signs its users in configures its library as
[Any OpenID Connect library](/integrate/libraries/) describes, and a service starts from the checks of
[Plan your integration](/integrate/plan#_6-check-the-registration). An application built with Micronaut follows
[Micronaut Security](/integrate/libraries/micronaut_security), which covers calling SympAuthy's APIs, protecting an
API and signing users in, and a browser application built with oidc-client-ts follows
[oidc-client-ts](/integrate/libraries/oidc_client_ts). The
[compatibility matrix](/reference/oauth2_compatibility) says which parts of the standards SympAuthy implements, and
the [API overview](/reference/api/) lists the endpoints your application can call.
