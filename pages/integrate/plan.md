# Plan your integration

Your application relies on a SympAuthy server someone else runs, the operator: to sign its users in, to obtain tokens
for itself, or to accept the tokens other applications obtained. Before it can, the operator registers it in the
server's configuration, which you cannot change. This guide takes you through what to decide about your application
and what to ask the operator for, so that the registration fits it the first time.

## Before you start

You need:

- to know the kind of application you build: a server-side web application, a single-page application, a mobile,
  desktop or command-line application, a service calling APIs with no user signed in, or an API;
- the URLs your application is served at, for each SympAuthy server it will use: often one for development, one for
  staging and one for production;
- a way to reach the operator of each of those servers. To try things out before asking,
  [run SympAuthy locally](/getting-started/run_locally): you are then the operator.

Your application talks to SympAuthy through an OAuth 2.1 and OpenID Connect client library of your choice, which
must support [PKCE](/reference/security#pkce-proof-key-for-code-exchange): SympAuthy requires it on every
authorization request.

## 1. Find the kind of application you build

The kind of application decides two things the operator writes down:

- whether it is a [confidential or a public client](/concepts/clients/client#confidential-and-public-clients): a
  confidential client keeps a secret where its users cannot read it, a public client cannot. The operator sets it with
  the client's [`public`](/reference/configuration/client#clients-id) setting.
- which grant types it uses, the ways it asks for its [tokens](/concepts/grants/tokens), set in its
  [`allowed-grant-types`](/reference/configuration/client#clients-id-allowed-grant-types): `authorization_code` sends
  the user through SympAuthy's sign-in pages and back to your application with a code it exchanges for tokens,
  `refresh_token` keeps the user signed in, and `client_credentials` obtains a token with no user at all.

Only you know where your application's code runs, so you tell the operator.

| You build                                     | Client                                       | Grant types                                                       | Guide                                                              |
|-----------------------------------------------|----------------------------------------------|-------------------------------------------------------------------|--------------------------------------------------------------------|
| A server-side web application                 | confidential: its secret stays on its server | `authorization_code`, and `refresh_token` to keep users signed in | [Web application](/integrate/applications/web_app)                 |
| A single-page application                     | public: its code runs in the user's browser  | `authorization_code`, and `refresh_token` to keep users signed in | [Single-page application](/integrate/applications/single_page_app) |
| A mobile, desktop or command-line application | public: its code runs on the user's device   | `authorization_code`, and `refresh_token` to keep users signed in | [Native application](/integrate/applications/native_app)           |
| A service calling APIs with no user signed in | confidential                                 | `client_credentials`                                              | [Machine to machine](/integrate/applications/machine_to_machine)   |
| An API that receives access tokens            | none: it needs no registration of its own    | none                                                              | [Protecting an API](/integrate/applications/api)                   |

A confidential client is given a secret, which your application sends when it exchanges a code or asks for a token:
keep it on your server, never in code shipped to a browser or a device. An application with a browser front and a
server back that holds the tokens is a server-side web application: what counts is where the tokens are handled.

An API checks each access token it receives itself: the token is a JWT, signed with keys SympAuthy publishes, that
names its issuer and its audience. The API needs nothing from the operator but the issuer and the audience it checks,
which steps 4 and 5 give.

## 2. List your redirect URIs

A redirect URI is where SympAuthy sends the user's browser back to with an authorization code, once they have signed
in. The operator lists each one your application uses in its
[`allowed-redirect-uris`](/reference/configuration/client#clients-id-allowed-redirect-uris), and SympAuthy compares the
one your application sends with that list character for character, with
[exact string matching](/reference/configuration/client#exact-string-matching): a trailing `/`, another port or `http`
instead of `https` is a different URI.

List them per SympAuthy server, so that each server lists only its own environment's URIs, for example:

```
development server:  http://localhost:3000/callback
production server:   https://app.example.com/callback
```

A URI on `localhost` belongs on the development server only: on the production server, any program running on a
user's machine could receive their codes.

A native application that receives the code on a loopback address asks for `http://127.0.0.1/callback` or
`http://[::1]/callback` to be listed, and sends it with whatever port it listens on, such as
`http://127.0.0.1:51234/callback`: for those two hosts, the port is not compared. `localhost` and a custom scheme
such as `com.example.app:/callback` are compared exactly, port included.

A service calling APIs with no user signed in, and an API, have no redirect URI.

## 3. List the scopes and the claims your application asks for

A [scope](/concepts/authorization/scope) is a permission your application asks for: to read the user's email address,
to keep them signed in, to call one of your APIs. A [claim](/concepts/claims/) is a piece of information about the
user, such as `email` or `name`, that a scope lets your application read. List both.

- `openid`, to sign the user in with OpenID Connect and receive an ID token.
- The [OpenID Connect scopes](/concepts/authorization/scope#openid-connect-scopes) `profile`, `email`, `address` and
  `phone`, and **the claims your application reads** through them. The claims ship disabled and the operator enables
  each one: allowing `profile` alone delivers no `name`.
- [`offline_access`](/concepts/authorization/scope#offline-access), to be issued a refresh token. The operator must
  also allow the `refresh_token` grant type, and the server must issue refresh tokens at all, or the scope is
  [left out rather than refused](/concepts/authorization/scope#when-no-refresh-token-can-be-issued): your application
  learns whether it holds one from the `refresh_token` of the token response.
- The scopes of your own API, which the operator declares. For each, say what it protects, so the operator can
  declare it [consentable](/concepts/authorization/scope#consentable-scope), when it protects data about the user, who
  consents to it, or [grantable](/concepts/authorization/scope#grantable-scope), when it is a permission granted by
  [rules](/concepts/authorization/user_authorization#scope-granting-rules) or by your backend through the
  [authorization webhook](/integrate/beyond_sign_in/authorization_webhook).
- For a service calling APIs with no user signed in, the [client scopes](/concepts/authorization/scope#client-scope)
  it needs, such as `users:read` to call the [Client API](/reference/api/client), which the operator grants by
  [client authorization](/concepts/authorization/client_authorization) rules. Such a service obtains SympAuthy's
  client scopes only, never the scopes of your own API: your API recognizes it by the `client_id` of its tokens.

The operator may also restrict the client to the scopes you list, in its
[`allowed-scopes`](/reference/configuration/client#clients-id); left unset, the client may ask for every scope of its
audience. A scope your application asks for and is not allowed fails the whole request rather than being left out,
so list each one now rather than finding them one at a time in production.

## 4. Settle the audience your application belongs to

Every client belongs to one [audience](/concepts/clients/audience), a group of applications whose own applications
share their users' [consent](/concepts/authorization/consent). The operator sets it with the client's
[`audience`](/reference/configuration/client#clients-id), and what it decides reaches your application:

- **The `aud` of its access tokens.** Every access token issued to a client of the audience carries the audience's
  [`token-audience`](/reference/configuration/audience#audiences-id-token-audience) as its `aud` claim. An API checks
  this value in each token it receives.
- **Whether your users see a consent page.** The operator declares your client
  [first-party or third-party](/concepts/clients/client#first-party-and-third-party-clients) with its
  [`kind`](/reference/configuration/client#clients-id), and no default exists. A first-party client is one of the
  audience's own applications: it shares one consent with them, which the audience's
  [`first-party-consent`](/reference/configuration/audience#audiences-id) asks on a page or gives without one. A
  third-party client is an outside party the audience lets in: the user is always asked for their consent to it.
- **Whether new users can create an account** from your sign-in pages, or only through an
  [invitation](/concepts/accounts/invitation): the audience's
  [`sign-up-enabled` and `invitation-enabled`](/reference/configuration/audience#audiences-id).

Tell the operator which applications yours belongs with, and whether it is theirs or a partner's. When yours is the
first of its group, the operator creates its audience: say then whether users should see a consent page, whether
anyone may sign up, and the `aud` value your API expects, such as its URL.

## 5. Send the operator your request

Send the operator of each SympAuthy server what the steps above decided:

- the kind of application, and so whether it is a confidential or a public client;
- the grant types it uses;
- its redirect URIs on that server, and, if it signs its users out, the URLs a sign-out sends them back to, which the
  operator lists in its
  [`allowed-post-logout-redirect-uris`](/reference/configuration/client#clients-id);
- the scopes it asks for, what each of your own protects, and the claims it reads;
- the applications it belongs with, whether it is the audience's own or a partner's, and, for a new audience, what
  step 4 says to settle;
- the endpoints of your backend SympAuthy calls, if any: the [authorization
  webhook](/integrate/beyond_sign_in/authorization_webhook), the endpoint that
  [receives logout tokens](/integrate/beyond_sign_in/sign_out#_4-end-the-session-when-sympauthy-tells-you), and the one
  that [receives security events](/integrate/beyond_sign_in/security_events). The operator declares each on a
  [receiver](/reference/configuration/receiver) your client references.

And ask them back for:

- the **issuer**, the [URL of the server](/reference/configuration/authorization#auth) your library is configured
  with. It reads everything else it needs from `<issuer>/.well-known/openid-configuration`;
- the **client id** of your application, unless it is an API;
- its **client secret**, if it is a confidential client, sent by a channel that keeps it secret;
- the **`token-audience`** of its audience, if you build an API;
- whether the server **requires DPoP**, with
  [`auth.token.dpop-required`](/reference/configuration/authorization#auth-token): your library must then send a
  [DPoP](/reference/security#dpop-demonstrating-proof-of-possession) proof with every token request.

The client has other settings, such as the name users read on the sign-in pages: the [client configuration](/reference/configuration/client#clients-id) lists them, and the guide for your kind
of application says which ones it needs.

## 6. Check the registration

Once the operator has registered your application, check it before writing any code.

1. Open `<issuer>/.well-known/openid-configuration` in a browser. SympAuthy answers a JSON document whose `issuer` is
   the issuer the operator gave you. It also gives the `authorization_endpoint` users are sent to, the
   `token_endpoint` tokens are asked for, and the `jwks_uri` holding the keys tokens are signed with. For an API, this
   is the whole check: the guide for protecting an API checks the `aud`.
2. For an application that signs its users in, open the following URL in a browser, on one line, with your client
   id, one of your redirect URIs and the scopes you listed:

   ```
   <authorization_endpoint>?response_type=code
     &client_id=<client id>
     &redirect_uri=<redirect URI, URL-encoded>
     &scope=<scopes, separated by %20>
     &code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t2URWmyUBdLOwTXM
     &code_challenge_method=S256
   ```

   such as `…&redirect_uri=https%3A%2F%2Fapp.example.com%2Fcallback&scope=openid%20profile…`. The code challenge is
   the example of [RFC 7636](https://datatracker.ietf.org/doc/html/rfc7636#appendix-B): any will do to reach the
   sign-in page, and your library makes a new one for each real request.

   When the registration fits, SympAuthy shows its sign-in page. When it does not, it shows its error page, which
   names the first problem it finds, in the order of this table. Correct it and open the URL again:

   | The error page says                                                              | What to do                                                    |
   |----------------------------------------------------------------------------------|---------------------------------------------------------------|
   | *The application that initiated the sign-in is not recognized*                  | check the client id, or ask for the client to be registered   |
   | *The application is not configured to use this authentication method*           | ask for the `authorization_code` grant type                   |
   | *The application requested a permission that is not recognized*                 | ask for the scope to be declared or enabled                   |
   | *The application requested permissions that it is not allowed to use*           | ask for the scope to be allowed                               |
   | *The application requested a permission that cannot be given through a sign-in* | remove the client scope from your request                     |
   | *The calling application does not conform to the authentication protocol*       | for a scope of another audience: ask for it in yours          |
   | *The application provided a callback address that is not authorized*            | ask for the redirect URI to be listed, exactly as you sent it |

   Reaching the sign-in page proves the client, its grant type, its redirect URI and that its scopes may be asked
   for. Whether your grantable scopes are granted, and which claims come back, shows only once a user has signed in:
   in the `scope` of the token response and the claims of the ID token.
3. For a service calling APIs with no user signed in, ask for a token at the `token_endpoint`:

   ```sh
   curl <token_endpoint> \
     -d grant_type=client_credentials \
     --data-urlencode 'client_id=<client id>' \
     --data-urlencode 'client_secret=<client secret>' \
     --data-urlencode 'scope=<scopes, separated by spaces>'
   ```

   When the registration fits, SympAuthy answers a JSON document holding an `access_token`, and a `scope` listing
   every scope you asked for. A scope missing from `scope` is one no rule grants your client: ask the operator for
   the rule. When it does not fit, the document holds an `error` instead:

   | `error`               | What to do                                                             |
   |-----------------------|------------------------------------------------------------------------|
   | `invalid_client`      | check the client id and secret, or ask for the client to be registered |
   | `unauthorized_client` | ask for the `client_credentials` grant type                            |
   | `invalid_scope`       | check each scope is a client scope, then ask for it to be allowed      |

Then follow the guide for your kind of application, from the table of step 1. Until it is written, an application
that signs its users in configures its OpenID Connect library as [Any OpenID Connect library](/integrate/libraries/)
describes, or follows the guide of its library: [Micronaut Security](/integrate/libraries/micronaut_security), or
[oidc-client-ts](/integrate/libraries/oidc_client_ts) for a single-page application.
