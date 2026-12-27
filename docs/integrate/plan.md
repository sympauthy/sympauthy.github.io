# Plan your integration

Your application signs its users in through a SympAuthy server someone else runs: the operator. Before your
application can send a single user there, the operator registers it as a [client](/concepts/clients/client) in the
server's configuration, which you cannot change. This guide takes you through what to decide about your application
and what to ask the operator for, so that the registration fits it the first time.

## Before you start

You need:

- to know the kind of application you build: a server-side web application, a single-page application, a mobile,
  desktop or command-line application, a service calling APIs on its own behalf, or an API;
- the URLs your application is served at, in each environment it runs in;
- a way to reach the operator of the SympAuthy server your application will use. To try things out before asking,
  [run SympAuthy locally](/getting-started/run_locally): you are then the operator.

## 1. Find the kind of application you build

The kind of application decides whether it can keep a secret, which is the operator's
[`public`](/reference/configuration/client#clients-id) key, and which grants it uses, their
[`allowed-grant-types`](/reference/configuration/client#clients-id-allowed-grant-types). Only you know where its code
runs, so you tell the operator; they write it down.

| You build                                    | Client                                                         | Grant types it uses                                                     | Guide                                                            |
|----------------------------------------------|----------------------------------------------------------------|-------------------------------------------------------------------------|------------------------------------------------------------------|
| A server-side web application                | confidential: its secret stays on its server                   | `authorization_code`, and `refresh_token` to keep its users signed in   | [Web application](/integrate/applications/web_app)               |
| A single-page application                    | public: its code runs in the user's browser                    | `authorization_code`, and `refresh_token` to keep its users signed in   | [Single-page application](/integrate/applications/single_page_app) |
| A mobile, desktop or command-line application | public: its code runs on the user's device                    | `authorization_code`, and `refresh_token` to keep its users signed in   | [Native application](/integrate/applications/native_app)         |
| A service calling APIs on its own behalf     | confidential                                                   | `client_credentials`                                                    | [Machine to machine](/integrate/applications/machine_to_machine) |
| An API that receives access tokens           | none, unless it asks SympAuthy about each token through [introspection](/reference/security#token-introspection), which takes a confidential client | none | [Protecting an API](/integrate/applications/api) |

A confidential client is given a secret by the operator, which your application sends when it exchanges a code or
asks for a token; keep it on your server, never in code shipped to a browser or a device. A public client has no
secret. Both use [PKCE](/reference/security#pkce-proof-key-for-code-exchange) on every authorization request, so
your library must support it.

An application with a browser front and a server back that holds the tokens is a server-side web application: what
counts is where the tokens are handled.

## 2. List your redirect URIs

A redirect URI is where SympAuthy sends the user's browser back to with an authorization code, once they have signed
in. The operator lists every one your application uses in its
[`allowed-redirect-uris`](/reference/configuration/client#clients-id-allowed-redirect-uris), and SympAuthy compares the
one your application sends with that list character for character, with
[exact string matching](/reference/configuration/client#exact-string-matching): a trailing `/`, another port or `http`
instead of `https` is a different URI.

List one per environment your application runs in, for example:

```
https://app.example.com/callback
https://staging.app.example.com/callback
http://localhost:3000/callback
```

A native application that receives the code on a loopback address uses `http://127.0.0.1/callback` or
`http://[::1]/callback`: the port is ignored for those two hosts, so your application may listen on any free one. The
exception does not cover `localhost`, nor a custom scheme such as `com.example.app:/callback`.

A service calling APIs on its own behalf never sends a user to SympAuthy and has no redirect URI.

## 3. List the scopes your application asks for

A [scope](/concepts/authorization/scope) is a permission your application asks for in its authorization request: to
read the user's email address, to keep them signed in, to call one of your APIs. List the ones it asks for, and the
operator allows them in the client's [`allowed-scopes`](/reference/configuration/client#clients-id), declaring any of
your own that the server does not hold yet.

- `openid`, to sign the user in with OpenID Connect and receive an ID token, and the
  [OpenID Connect scopes](/concepts/authorization/scope#openid-connect-scopes) for the claims your application reads:
  `profile`, `email`, `address`, `phone`.
- [`offline_access`](/concepts/authorization/scope#offline-access), to be issued a refresh token and keep the user
  signed in. The operator must then also allow the `refresh_token` grant type.
- The scopes of your own API, which the operator declares and grants by
  [rules](/concepts/authorization/user_authorization). Say what each one lets the application do, so the operator can
  decide who is granted it.
- For a service calling APIs on its own behalf, the [client scopes](/concepts/authorization/scope#client-scope) it
  needs, such as `users:read` to call the [Client API](/reference/api/client). The operator grants them by
  [client authorization](/concepts/authorization/client_authorization) rules.

A scope your application asks for and the client is not allowed fails the whole authorization request: the user
sees SympAuthy's error page instead of the sign-in page. List every scope now, rather than finding them one at a time
in production.

## 4. Settle the audience your application belongs to

Every client belongs to one [audience](/concepts/clients/audience), a group of applications that share their users'
[consent](/concepts/authorization/consent), and the operator declares which one. Two things it decides reach your
application:

- **The `aud` of its access tokens.** Every access token issued to a client of the audience carries the audience's
  [`token-audience`](/reference/configuration/audience#audiences-id-token-audience) as its `aud` claim. An API that
  checks the tokens it receives checks this value, so ask for it if you build one.
- **Whether your users are asked to consent again.** The operator declares your client
  [first-party or third-party](/concepts/clients/client#first-party-and-third-party-clients) with its
  [`kind`](/reference/configuration/client#clients-id), and no default exists. A first-party client is one of the
  audience's own applications: what the user consented to through another of them serves yours too. A third-party
  client is an outside party the audience lets in: the user is always asked for their consent to it, on its own.

Tell the operator which applications yours belongs with, and whether it is theirs or a partner's; they choose the
audience and the kind from it.

## 5. Send the operator your request

Send the operator what the steps above decided:

- the kind of application, and so whether it is a confidential or a public client;
- the grant types it uses;
- its redirect URIs, one per environment;
- the scopes it asks for, with what your own scopes let it do;
- the applications it belongs with, and whether it is the audience's own or a partner's.

And ask them back for:

- the **issuer**, the URL of the server your library is configured with. It reads everything else it needs from
  `<issuer>/.well-known/openid-configuration`;
- the **client id** of your application;
- its **client secret**, if it is a confidential client, sent by a channel that keeps it secret;
- the **audience**, and its `token-audience` if you build an API.

## 6. Check the registration

Once the operator has registered your application, check it before writing any code.

1. Open `<issuer>/.well-known/openid-configuration` in a browser. SympAuthy answers a JSON document whose `issuer` is
   the issuer the operator gave you, and whose `authorization_endpoint` is where your application sends its users.
2. Unless your application is a service calling APIs on its own behalf, open the following URL in a browser, with
   the `authorization_endpoint` from the step before, your client id, one of your redirect URIs and the scopes you
   listed, each URL-encoded, on one line:

   ```
   <authorization_endpoint>?response_type=code
     &client_id=<client id>
     &redirect_uri=<redirect URI>
     &scope=<scopes, separated by spaces>
     &code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t2URWmyUBdLOwTXM
     &code_challenge_method=S256
   ```

   The code challenge is the example of [RFC 7636](https://datatracker.ietf.org/doc/html/rfc7636#appendix-B): any
   will do to reach the sign-in page, and your library makes a new one for each real request.
3. If your application is a service calling APIs on its own behalf, ask for a token with its client id and secret,
   at the `token_endpoint` of the first step:

   ```sh
   curl -u '<client id>:<client secret>' \
     -d grant_type=client_credentials \
     -d 'scope=<scopes, separated by spaces>' \
     <token_endpoint>
   ```

   When the registration fits, SympAuthy answers a JSON document holding an `access_token`; when it does not, one
   holding an `error` and its `error_description`, saying what to ask the operator to correct.

When the registration of an application that signs its users in fits it, SympAuthy shows its sign-in page. When it does not, it shows its error page
instead, whose message names what to ask the operator to correct:

| SympAuthy's error page says                                                  | What to ask the operator                          |
|------------------------------------------------------------------------------|---------------------------------------------------|
| *The application that initiated the sign-in is not recognized*               | the client id, or to register the client          |
| *The application provided a callback address that is not authorized*         | to add the redirect URI, exactly as you sent it   |
| *The application requested permissions that it is not allowed to use*        | to allow the scopes                               |
| *The application requested a permission that is not recognized*              | to declare the scope                              |
| *The application is not configured to use this authentication method*        | to allow the `authorization_code` grant type      |

Then follow the guide for your kind of application, from the table of step 1.
