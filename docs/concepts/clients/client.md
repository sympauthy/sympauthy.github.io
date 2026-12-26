# Client

A **client** is a software that delegates the authentication and authorization of its users to SympAuthy. This page
covers:

- the kinds of client, confidential and public clients, and first-party and third-party clients;
- how a client is registered;
- the receivers a client's callbacks are sent to, and the risk platform that may watch its users;
- what a client can do through the Client API: look up its users, read and write their claims, manage invitations,
  and start MFA enrollment or provider linking on demand.

Every client belongs to an **[audience](/concepts/clients/audience)**. The audience determines the consent grouping
boundary — the [first-party](#first-party-and-third-party-clients) clients of an audience share end-user
[consents](/concepts/authorization/consent), while a third-party client holds its own — and the
[`aud` claim](/concepts/grants/tokens#structure-of-an-access-token) in access tokens.

Clients interact with SympAuthy through the [OAuth 2.1](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1) protocol. SympAuthy supports two kinds of clients:

- **End-user clients**: Applications that authenticate human users through the [authorization code grant flow](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1#section-4.1). **Ex.** a web application, a mobile application.
- **Service accounts**: Non-interactive services that authenticate themselves through the [client credentials grant flow](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1#section-4.2). **Ex.** a background job, a micro-service.

## Confidential and public clients

SympAuthy distinguishes between two categories of clients based on their ability to keep a secret:

- **Confidential clients** can securely store a shared secret. They authenticate to SympAuthy using a `client_id` and a `client_secret`. **Ex.** a server-side web application, a backend service.
- **Public clients** cannot safely store a secret — their code is exposed to the end-user. They authenticate using only their `client_id`. **Ex.** a single-page application (SPA), a mobile application, a CLI tool.

Public clients can only use the authorization code grant flow. The client credentials grant — which requires a shared secret — is not available to them.

Both confidential and public clients must use [PKCE](/reference/security#pkce-proof-key-for-code-exchange) when using the authorization code flow, as required by OAuth 2.1.

## First-party and third-party clients

Every client is declared either **first-party** or **third-party** to its audience, and nothing decides it for the
operator:

- A **first-party** client is one of the audience's own applications. **Ex.** the web app and the mobile app of the
  same service. The first-party clients of an audience share the end-user's [consent](/concepts/authorization/consent#who-shares-a-consent):
  what the end-user consented to through one of them serves them all. The audience decides whether that consent is
  asked on a [consent page](/concepts/authorization/consent#the-consent-page) or given automatically.
- A **third-party** client is an outside party the audience lets in. **Ex.** a partner's application reading the
  end-user's profile. It holds a consent of its own, never shared with another client, and the end-user is always
  asked for it on the consent page.

The kind is set by the client's [`kind`](/reference/configuration/client#clients-id). A client declared first-party
by mistake would be handed every consent the audience's applications hold, which is why no default exists.

## Registration

Each client must be registered in SympAuthy before it can authenticate users. Registration is done through configuration and consists of:

- **client id**: A unique identifier for the client.
- **display name** *(optional)*: The name end-users read on the sign-in pages to know which application is asking,
  and administrators read beside the client id. One name for every language, as a product's name is not translated.
  A client without one is shown by its client id.
- **audience**: The [audience](/concepts/clients/audience) this client belongs to. Set explicitly or inherited from a client template.
- **kind**: Whether the client is [first-party or third-party](#first-party-and-third-party-clients). Set on the
  client itself; no template sets it.
- **public** *(optional)*: Set to `true` to declare the client as a public client. Defaults to `false`.
- **client secret**: A secret shared only between SympAuthy and the client, used to verify the authenticity of authentication requests. Required for confidential clients; omitted for public clients.
- **allowed redirect URIs**: The list of URIs the client is allowed to redirect end-users to after authentication. At least one URI must be configured.

Refer to the [configuration](/reference/configuration/client) section for the full list of options and an example.

## Receivers

A **receiver** is a server SympAuthy calls about a client, such as the client's own backend or a
[risk platform](#risk-platforms) watching its users. Each call is a **callback**, named after what it is for:

- `authorization`, the [authorization webhook](/concepts/authorization/user_authorization#delegating-to-a-third-party-through-webhook)
  asked which scopes to grant while an end-user authorizes the client;
- `backchannel-logout`, the [logout token](/concepts/grants/grant#telling-the-client) posted when a
  [grant](/concepts/grants/grant) of the client that issued it an ID token is revoked, so that the client's application
  ends its own session with the end-user;
- `shared-signals`, the [events](#risk-platforms) pushed to a risk platform watching the client's users: a grant of
  the client that issued it an ID token revoked, a password reset, a second factor enrolled or revoked.

A receiver is declared once, with the callbacks it receives and where each is sent, and a client lists the receivers
its callbacks go to. Several clients served by one backend reference one receiver:

- moving that backend is one edit, and serving one more client from it is one line;
- they share its credentials — the secret the authorization webhook is signed with, the `Authorization` header
  events are pushed to a risk platform with — and each call names the client it is made for, by its id;
- SympAuthy watches it as one [condition](/deploy/run/monitoring/conditions): a call that fails for one of its clients
  degrades it for all of them, and `/health` lists it by its id.

A client has at most one receiver of `authorization`, since an authorization waits on one answer, but may reference
several receivers of `backchannel-logout`, each posted every logout token. It has at most one receiver of
`shared-signals`, since its events form one [stream](#risk-platforms). Every callback of one receiver shares its
condition: a logout or risk platform endpoint that keeps failing also stops its authorization webhook calls. Refer to
the [receivers configuration](/reference/configuration/receiver) to declare one.

### Risk platforms

A **risk platform** is a security service, often a product of its own, that watches the users of an application for
signs of an account taken over or misused, and acts on them — signing a person out elsewhere, asking them to prove
who they are again. To do so it needs to hear when something happens to an account, and SympAuthy tells it, through a
receiver declaring the `shared-signals` callback:

- when a grant of the client that issued it an ID token is revoked, a `session-revoked` event naming the end-user and
  the grant, beside the client's [logout token](/concepts/grants/grant#telling-the-client) if it has one;
- when a password is [reset](/concepts/authentication/#resetting-a-forgotten-password), or a
  [second factor](/concepts/authentication/#multi-factor-authentication-mfa) is enrolled or revoked, a
  `credential-change` event, to every client acting under a consent the end-user holds: each first-party client of
  an audience they consented to, and each third-party client they consented to.

Each event is a short message signed by SympAuthy, pushed to the platform shortly after the change. Everything pushed
about one client is that client's **stream**: the platform tells the clients it watches apart by it. A receiver
chooses which of the events it is pushed, every one by default. This is
[OpenID Shared Signals](/reference/security#shared-signals), which says what each event carries and how the client
reads its stream.

## What a client can do

Beyond delegating sign-in, a client can act on the users of its [audience](/concepts/clients/audience) through the
[Client API](/reference/api/client) — a set of endpoints the client calls as itself, authenticated with the
[client credentials grant](/concepts/authentication/#service-account-authentication). Most of what a given client
is allowed to do depends on the [client scopes](/concepts/authorization/scope#client-scope) it has been
[granted](/concepts/authorization/client_authorization); what it reads and writes of a claim depends on that claim's
[access control list](/concepts/claims/access) instead:

- **Look up its users** — list the end-users holding the [consent](/concepts/authorization/consent) it acts under — its
  audience's for a first-party client, its own for a third-party client — and read their identity information.
  Requires `users:read`.
- **Read and write claims** — read the [claims](/concepts/claims/) it is authorized to see and update the ones it is
  authorized to modify. Calling these endpoints requires no scope: each claim's access control list decides. A
  personal claim such as `email` is read once the consent the client acts under holds its scope; an
  [application claim](/concepts/claims/kinds#an-application-claim) on the shipped `application`
  [claim template](/reference/configuration/claim#templates-claims-id), whose
  [doors](/concepts/claims/access#doors) ask for them, is read with `users:claims:read` and written with
  `users:claims:write`. A claim the client may not read is simply absent from the answer.
- **Manage invitations** — create, list, and revoke [invitations](/concepts/accounts/invitation) for audiences where open
  sign-up is disabled. Requires `invitations:read` / `invitations:write`.
- **Start MFA enrollment on demand** — let a signed-in user add a second factor from within the application
  (see [below](#enrolling-mfa-on-demand)). Requires `users:mfa:write`.
- **Link an identity provider on demand** — let a signed-in user connect an additional identity provider to their
  account (see [below](#linking-an-identity-provider-on-demand)). Requires `users:providers:write`.

For the request and response details of every operation, see the [Client API](/reference/api/client) reference.

### Enrolling MFA on demand

Normally an end-user enrolls in [multi-factor authentication](/concepts/authentication/#multi-factor-authentication-mfa)
right after signing up, or at their next sign-in while MFA is required. A client can also let an **already-signed-in**
user enroll a second factor **on their own initiative** — for example, from an account-settings or security screen —
without sending them through a full sign-in.

The client asks SympAuthy to start an enrollment on behalf of one of its users and gets back a URL to send that user
to. The user goes through the same TOTP enrollment step as during sign-in, and once finished, or if they decline, is
redirected back to the application. An enrollment started this way cannot be skipped, and offers TOTP alone; a user
who already holds TOTP adds another authenticator app beside the first, and a code from either passes. Your application
cannot offer a [passkey](/concepts/authentication/#passkeys): one is registered only in the flow where an account
enrolls its first second factor, right after signing up or at a sign-in while MFA is required.

Because the action is performed for a specific user, the client identifies **both itself and the user** when making the
request. The address the user is returned to must be one the client declared for that purpose in its
[configuration](/reference/configuration/client) — never one of the redirect URIs it receives authorization codes
at — so users can only ever be sent back to the application they came from.

This is exposed through the [Start MFA Enrollment](/reference/api/client#multi-factor-authentication-mfa) endpoint of
the Client API.

### Linking an identity provider on demand

An account can be associated with one or more external [identity providers](/reference/configuration/provider), letting
the user sign in through them. A client can let an **already-signed-in** user connect an **additional** provider to
their account — for example, adding a "Sign in with Google" option to an account they originally created with a
password — from an account-settings or security screen, without sending them through a full sign-in.

The client asks SympAuthy to start a link on behalf of one of its users and gets back a URL to send that user to. The
user is asked to **confirm** the action and to **re-authenticate**, then authorizes the target provider; once the link
is created, or if they decline, they are redirected back to the application. The provider identity is attached to their
existing account — it never creates a new one.

Re-authentication is required and cannot be skipped: linking a provider mints a **durable login credential**, so the
user must prove they own the account before the link is created. This prevents a leaked access token from silently
attaching a new way to sign in.

Because the action is performed for a specific user, the client identifies **both itself and the user** when making the
request. The address the user is returned to must be one the client declared for that purpose in its
[configuration](/reference/configuration/client) — never one of the redirect URIs it receives authorization codes
at — so users can only ever be sent back to the application they came from.

This is exposed through the [Start Provider Link](/reference/api/client#provider-linking) endpoint of the Client API.