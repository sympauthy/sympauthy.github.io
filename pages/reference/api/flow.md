# Flow API

The Flow API provides a set of endpoints to implement custom authentication flows. Each endpoint represents a step in
the authentication process and follows consistent patterns for state management, error handling, and flow progression.

### Core Concepts

#### CORS

The Flow API enforces a strict CORS policy. Cross-origin requests are only allowed from origins (`scheme://host:port`)
that match a URI registered in a configured [flow](/reference/configuration/authorization#flows-id). Any other origin receives no CORS headers
and the browser blocks the request.

This means that if you serve your custom flow from a different server than SympAuthy, you must declare its URL in the
`flows.<id>` configuration. OPTIONS preflight requests from an allowed origin are handled automatically before
authentication, so no additional setup is needed on your side.

A passkey is held to a narrower rule: it is accepted only from the origin of a page the flow serving the session
declares, so a UI that serves several flows passes CORS for all of them, yet a passkey answered on the pages of one is
refused in a session of another — see [Passkeys](/reference/security#passkeys).

See the [Security](/reference/security#cors-restriction-on-the-flow-api) page for a full description of this policy.

#### State Management

All Flow API endpoints require a state token that identifies the ongoing interactive flow session.

Every URL the server returns in a response — `redirect_url`, cross-links such as `sign_up_redirect_url` and
`sign_in_redirect_url`, and provider `authorize_url` — already includes the `state`, so you can follow it directly. You
only attach the `state` yourself to the requests your UI originates.

How you transmit the state on those requests depends on the HTTP method:

| Request type                     | State location                      |
|----------------------------------|-------------------------------------|
| `GET /flow/**` (page navigation) | `?state=` query parameter           |
| `GET /api/v1/flow/**` (AJAX)     | `?state=` query parameter           |
| `POST /api/v1/flow/**` (AJAX)    | `Authorization: State <jwt>` header |
| `PATCH /api/v1/flow/**` (AJAX)   | `Authorization: State <jwt>` header |

For GET requests, the state is passed as a URL query parameter so that browsers can follow server-side redirects and
single-page applications can read it on page load.

For POST and PATCH requests, the state must be sent in the `Authorization` header using the custom `State` scheme:

```http
Authorization: State <jwt>
```

Sending the state in a custom `Authorization` header rather than the URL provides CSRF protection: this header cannot be
included in a cross-origin request without triggering a CORS preflight. Combined with the
strict [CORS policy](/reference/security#cors-restriction-on-the-flow-api) that allows only registered flow origins, a forged
cross-origin POST is rejected before it can execute.

See the [Security](/reference/security#csrf-protection-on-flow-post-and-patch-endpoints) page for a full description of this mechanism.

#### Redirect Pattern

All endpoints follow a consistent redirect pattern:

```
Operation Complete → Determine Next Step → Return redirect_url
```

The `redirect_url` property will be present in responses when:

- The user has completed the current step and should proceed to the next one
- The session stands on another step than the one the request was sent to — see
  [The Step the Session Stands On](#the-step-the-session-stands-on)
- An unrecoverable error occurred (e.g., the session expired)
- The flow is complete and the user should be redirected back to the client application

> All server-side redirects use HTTP 303 (See Other), never 307 (Temporary Redirect).
> [OAuth 2.1 (section 7.5.3)](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-v2-1#section-7.5.3) prohibits 307
> because it preserves the original HTTP method and request body — a POST carrying user credentials would be forwarded
> as-is to the redirect target, risking credential leakage. HTTP 303 forces the browser to issue a GET, which strips the
> request body and prevents this class of vulnerability.

#### Response Patterns

Endpoints return one of two response patterns:

1. **Simple Response** - Contains only `redirect_url` (used when operation always redirects to next step)
2. **Complex Response** - Contains data AND optionally `redirect_url`:
    - When `redirect_url` is **present**: User must be redirected (step can be skipped)
    - When `redirect_url` is **absent**: User must complete an action on the current step

Every step's `GET` returns either the step's config **or** a `redirect_url`. When `redirect_url` is present every config
field is absent, so check `redirect_url` first and only read the config fields when it is absent. Throughout this API,
a field with no value is left out of the response rather than sent as `null`.

#### The Step the Session Stands On

A running session stands on one step at a time: the first one the end-user has yet to complete. An endpoint answers it
only while it stands on that endpoint's own step, or on a step the endpoint is served beside — the links a page offers
while its step is still open, such as the sign-in page's "Create an account". Anywhere else the endpoint applies
nothing, and sends the end-user to the step the session stands on:

| Endpoint                                                                                    | Answers off its step                                                                                         |
|---------------------------------------------------------------------------------------------|--------------------------------------------------------------------------------------------------------------|
| A `GET`                                                                                     | Only the `redirect_url` of the step the session stands on; every other field is absent                       |
| A `POST`                                                                                    | That `redirect_url`, having written nothing, sent nothing, checked no credential and counted no sign-in attempt |
| The [MFA skip](#mfa-skip) and a provider's [authorize endpoint](#authorize-endpoint)        | A **303** to the page of the step the session stands on                                                       |
| The resends of a [validation code](#resend-validation-code) and of [a reset code](#resend-the-code) | `resent: false`                                                                                       |
| The [Back Endpoint](#_11-back-endpoint), for the step its `back_url` was issued on          | That `redirect_url`, having undone nothing                                                                    |

A stale tab, a form submitted twice or a page opened out of order is therefore sent where the session stands rather
than refused. Follow the `redirect_url` a `POST` answers as you follow a `GET`'s: it may lead to the step the end-user
already completed the form for.

The endpoints served beside a step:

| The session stands on                                    | Also served                                                                                                                                        |
|----------------------------------------------------------|----------------------------------------------------------------------------------------------------------------------------------------------------|
| [Sign-in](#_1-sign-in-endpoint)                          | [Sign-up](#_2-sign-up-endpoint); [Request a Code](#request-a-code); a provider's [authorize endpoint](#authorize-endpoint)                          |
| [Re-authentication](#re-authentication)                  | A provider's authorize endpoint                                                                                                                    |
| [Sign-up](#_2-sign-up-endpoint)                          | Sign-in, where the flow declares no [`sign-up`](/reference/configuration/authorization#flows-id) page; Request a Code; a provider's authorize endpoint |
| [Enter the Code](#enter-the-code) of a password reset    | Sign-in, except under an [invitation](/concepts/accounts/invitation) whose flow declares a `sign-up` page; sign-up; Request a Code; a provider's authorize endpoint |
| The [MFA enrollment selection](#mfa-enrollment-selection) | The enrollment of each method it may offer: [TOTP Enrollment](#totp-enrollment), [Passkey Enrollment](#passkey-enrollment); [MFA Skip](#mfa-skip) |
| The [MFA challenge selection](#mfa-challenge-selection)  | The challenge of each method it may offer: [TOTP Challenge](#totp-challenge), [Passkey Challenge](#passkey-challenge)                              |
| [Claims validation](#_6-claims-validation-endpoints)     | The [claims endpoint](#_5-claims-endpoint)                                                                                                         |

A method is served beside a selection only while it is enabled and the browser [can use it](#session-context). Beside
the enrollment selection, it is also served only until it is enrolled in the session, and a passkey is never served in
an enrollment a client or an administrator started.
Every other step serves its own endpoint only, so a page left behind once its step is completed is sent on too.

An endpoint's own refusals still apply on its step: a sign-up the client's [audience](/concepts/clients/audience) does not
allow, a reset the flow does not offer. A `media` the [claims validation endpoints](#_6-claims-validation-endpoints) do
not know is refused on any step. A session that has ended is answered as the endpoint describes, not sent to a step: a
redirect, or a **400** `ctrl.flow.not_ongoing` from the resends and the `GET`s of the MFA enrollment and challenge
selections, and the TOTP and passkey enrollments and challenges.

#### Error Format

A request a step refuses for a reason the end-user can correct — a wrong password, a refused claim value — is answered
with a **4xx** and the body below. The session survives: show the message on the same step and let the end-user try
again.

```json
{
  "status": 400,
  "error_code": "flow.password.too_short",
  "description": "Your password must be at least 15 characters long. Please choose a longer one."
}
```

- `status`: The HTTP status
- `error_code`: Stable, machine-readable code; each step lists the codes it refuses with
- `description`: A message for the end-user, which the page may show as it stands
- `details`: A technical message, for troubleshooting. Absent unless the `print-details-in-error` feature is enabled
- `properties`: Present on an error refusing several values at once — `flow.claims.invalid` — as a list with one entry
  per refused value: its `path`, the claim identifier, and its own `error_code`, `description` and `details`

A failure the end-user cannot correct fails the session instead, and the end-user is sent to the
[error page](#_9-error-endpoint) — see [Error Handling](#error-handling).

#### Session Context

What frames every page of a flow — the application asking, the language to show it in — is not repeated on each
step. A page reads it once, before drawing any step, from `GET /api/v1/flow/context?state=...`:

```json
{
  "client": {
    "id": "my-app",
    "display_name": "My App"
  },
  "ui_locales": ["fr-CA", "fr", "en"],
  "passkey": false
}
```

- `client`: The client the session was started for, so the page can tell the end-user which application is asking —
  on the claims step above all, where it asks for their phone number or address. Absent on a session no client
  started, such as an MFA enrollment an administrator asked for: name a generic initiator such as "an administrator"
  instead
    - `id`: The client's identifier
    - `display_name`: The [`display-name`](/reference/configuration/client) the configuration gives the client, one
      name for every language. Absent when it gives none, or no longer declares the client: show `id` instead
- `ui_locales`: The languages the end-user prefers the flow in, most preferred first: the well-formed tags of the
  `ui_locales` the [authorization request](/reference/oauth2_compatibility#features) sent, as the client wrote them
  and in its order. Absent when it sent none, and on a session no authorization request started, such as a provider
  link — see [Choosing the Language](#choosing-the-language)
- `passkey`: Whether the browser can use a [passkey](/concepts/authentication/#passkeys), as the page last said it —
  see below. Absent when no page said it, which is taken as a browser that can

The context answers whatever the session has become — running, completed, cancelled, expired or failed — so the
[error page](#_9-error-endpoint) reads it as much as any step does, and a `state` resolving to no session is answered
with `{}` rather than refused. It advances nothing and never answers a `redirect_url`. A request with no `state` is
refused with **401** `unauthorized`.

##### Saying the browser cannot use a passkey

Only the page knows whether its browser can use a passkey: one without WebAuthn, or without any of
`PublicKeyCredential.parseRequestOptionsFromJSON`, `PublicKeyCredential.parseCreationOptionsFromJSON` and the
credential's `toJSON()`, cannot. A page not served over `https://` or from `localhost` cannot either. Say it once per session, before drawing the first step, with
`PATCH /api/v1/flow/context` and the state in the `Authorization: State` header:

```json
{
  "passkey": false
}
```

The answer is the context as it now stands. `{}`, or `{"passkey": null}`, changes nothing, `{"passkey": true}` says
the browser can again, and a session that has ended is refused with **400** `ctrl.flow.not_ongoing`. A session whose
pages never say is offered passkeys.

Where `passkey` is `false`, no step decided afterwards offers one: the [sign-in](#_1-sign-in-endpoint) carries no
`passkey`, the [MFA selections](#_4-mfa-endpoints) list none, and the passkey enrollment and challenge are never put
on the session. A passkey enrollment or challenge the session already stands on stays. What the account counts as enrolled in does not change,
so an account whose only second factor is a passkey fails the session with `flow.mfa.no_method_for_browser` — see
[MFA Endpoints](#_4-mfa-endpoints).

#### Choosing the Language

The server picks no language from `ui_locales`. It writes its own text — an error's `description`, a claim's `name` —
in the language each request names in `Accept-Language`. Show the page in the first language of `ui_locales` you
translate, falling back on the browser's, and send that language as `Accept-Language` on every Flow API call, so the
page and the server's text on it are in one language. A page sending no `Accept-Language` of its own is answered in
the browser's.

#### Leaving the Flow

Every `GET` step carries a `cancel_url` the page offers as a plain link — a "Cancel" or "Back to the application"
link:

```json
"cancel_url": "https://auth.example.com/api/v1/flow/cancel?state=..."
```

Following it [leaves the flow](#_7-cancel-endpoint): the browser is sent back to whoever started the session, and the
session ends as cancelled if it was still running. The [error page](#_9-error-endpoint) carries it too, so a failed
flow can still send the end-user back.

`cancel_url` is absent where leaving has nowhere to go: the `state` resolves to no session, the request that started
the session named nowhere the server may send the end-user (an authorization from an unknown client, or naming a
redirect URI the client does not declare), or the session is an authorization that has already completed. Like every
other field, it is also absent beside a `redirect_url`.

#### Going Back

A step whose page may lead [back to the step before](/concepts/authentication/interactive_flow#going-back-to-the-step-before) carries
a `back_url`, for a "Back" button:

```json
"back_url": "https://auth.example.com/api/v1/flow/back?page=claims&state=..."
```

It is not a link to follow: going back undoes on the session what the end-user did on the step before, so
a browser loading the URL for a preview must not trigger it. When the end-user asks to go back, `POST` to `back_url`
as it was given, with the `Authorization: State` header, and follow the `redirect_url` the
[Back Endpoint](#_11-back-endpoint) answers.

`back_url` is carried by the sign-in, the MFA enrollment and challenge selections, the TOTP and passkey enrollments and
challenges, the consent, the claims, the claims validation and the three password reset steps. It is absent where there is no step to go back to:
the first step of the session, a sign-in or a password reset reached by a link from the page before, and a step after
a change to the account, such as an MFA method enrolled or a provider linked. Like every other field, it is also absent
beside a `redirect_url`.

#### Password Rules

The steps where the end-user [chooses a password](/concepts/authentication/#choosing-a-password) — the
[sign-up](#_2-sign-up-endpoint) and [the new password of a reset](#choose-the-new-password) — carry the rules it is
held to, so the page can show them and check a password before it is sent. Sign-up carries them as
`password.password_rules`, and the reset's new-password step as `password_rules` at the top level:

```json
"password_rules": [
  {
    "code": "min_length",
    "type": "integer",
    "value": 15
  }
]
```

- `code`: What the rule is: `min_length`, the fewest characters a password holds, or `max_length`, the most.
  `min_length` is always present, `max_length` only when the deployment sets one
- `type`: How `value` is written. `integer`, a whole number, is the only type today; others may be added
- `value`: The value the deployment configured

A length counts Unicode code points, not the UTF-16 units most languages count: 😀 is one character to the server but
two to JavaScript's `password.length`. The server counts the password once put into Unicode NFC, the form it checks,
hashes and compares, so count with `[...password.normalize("NFC")].length` instead.

`password_rules` carries no sentence: the page words each rule in the end-user's language, keyed on `code`. A rule's
`code` is never renamed, and new ones may appear in any release, so skip a rule whose `code` the page does not know
rather than fail — the server still enforces it. A password breaking a rule is refused whatever the page checked, with
a recoverable **400** whose `description` the page may show as it stands: `flow.password.too_short` or
`flow.password.too_long` today, and a code of its own for a rule added later. Before any rule, a password NFC cannot
take is refused the same way: `flow.password.unpaired_surrogate` for a UTF-16 surrogate that is not half of a pair,
which only a JSON escape such as `\ud800` produces, `flow.password.unassigned_code_point` for a code point the server's
Unicode version leaves unassigned, such as a very recent emoji, and `flow.password.too_many_combining_marks` for more
than 30 combining marks in a row. None has a rule in `password_rules`.

#### Describing a Claim

Every step asking the end-user for a claim — the identifier claims of [sign-in](#get-request),
[sign-up](#get-request-1) and [the password reset](#request-a-code), and each claim of the
[claims step](#_5-claims-endpoint) — describes it with the same fields, from which the page draws its input:

- `id`: The claim's identifier, which the `POST` sends its value under
- `required`: Whether the end-user must give a value
- `name`: The claim's name, in the language the request asks for. The claims the OpenID Connect specification defines
  are named in plain words — `birthdate` is "Date of birth", `zoneinfo` "Time zone" — and a claim the deployment
  declares is named by its identifier
- `hint`: A sentence to show under the input, saying what is asked for where the name cannot — `picture` carries "A web
  address of an image of you." Absent where the server defines none, as it does for most standard claims and for
  every claim the deployment declares
- `type`: What the value is, which decides the input: `boolean`, `date`, `email`, `locale`, `number`, `phone_number`,
  `string` or `timezone`. A `timezone` or a `locale` is picked from a list — see
  [Picking a Time Zone or a Language](#picking-a-time-zone-or-a-language)
- `group`: The [group](/concepts/claims/#claim-groups) to show the claim under: one of the standard groups
  `identity`, `about`, `contact`, `links`, `address` and `locale`, which the page names and orders itself, or a group
  the deployment declares. Absent when the claim belongs to none
- `group_name`: The name to show for a group the deployment declares, in the language the request asks for, or the
  group's identifier where the server holds no name for it, as it holds none today. Absent for a standard group, and
  for a claim in none

Each step adds `locked`, and the sign-up and claims steps the values they hold and suggest, as described on each
step.

#### Invitation Token

When [invitation](/concepts/accounts/invitation)-based registration is enabled, the OAuth 2 authorize endpoint
(`GET /api/v1/flow/authorize`) accepts an optional `invitation_token` query parameter. When present, SympAuthy
validates the token (exists, not expired, not revoked, not used, client belongs to the invitation's audience) and
binds the invitation to the flow state. If validation fails, an OAuth error response (`invalid_request`) is
returned.

When an invitation is bound and the user is not yet registered, the flow redirects to the sign-up page instead of
the sign-in page. Since the invitation is bound at the authorize step, both password and provider sign-up paths
work seamlessly — no further token handling is needed by the flow UI.

## Flow Endpoints

### 1. Sign-In Endpoint

**Path**: `/api/v1/flow/sign-in`

**Authentication**: GET requires `?state=` query parameter; POST requires `Authorization: State <jwt>` header

**Purpose**: Renders the sign-in step and authenticates existing users with login and password credentials, or with a
[passkey](#passkey-sign-in). The same
endpoint also serves the **re-authentication** step, which makes the end-user prove one account the flow names — see
[Re-authentication](#re-authentication) below.

#### GET Request

Returns the configuration needed to render the sign-in screen — the available password, provider and passkey sign-in
methods and the cross-link to sign-up — **or** a `redirect_url` when the user does not belong on the sign-in step. The response is
specific to the client that initiated the authorize flow and to the current interactive flow session.

**Response Format**:

```json
{
  "password": {
    "identifier_claims": [
      {
        "id": "email",
        "required": true,
        "name": "Email",
        "type": "email",
        "locked": false
      }
    ]
  },
  "providers": [
    {
      "id": "google",
      "name": "Google",
      "authorize_url": "/api/v1/flow/providers/google/authorize?state=..."
    }
  ],
  "passkey": {
    "challenge": "c2lnbi1pbi1jaGFsbGVuZ2U",
    "rpId": "example.com",
    "userVerification": "required"
  },
  "sign_up_redirect_url": "/sign-up?state=...",
  "reset_password_redirect_url": "/reset-password?state=...",
  "cancel_url": "https://auth.example.com/api/v1/flow/cancel?state=..."
}
```

**Properties**:

- `password`: Password sign-in configuration, absent when password sign-in is disabled. It carries no
  `password_rules`: a password is held to them only where it is [chosen](/concepts/authentication/#choosing-a-password),
  so do not check a sign-in password against them
    - `identifier_claims`: Claims accepted as the login identifier (typically `email`). Each entry describes one claim
      as [Describing a Claim](#describing-a-claim) says, and adds:
        - `locked`: Always `false` here and on the [password reset step](#request-a-code): a claim is
          answered locked only on the [sign-up step](#_2-sign-up-endpoint) and the [claims step](#_5-claims-endpoint)
- `providers`: Third-party identity providers to offer, absent or empty when none are configured
    - `id`: Provider identifier
    - `name`: Localized display name
    - `authorize_url`: URL that starts the provider's OAuth flow (already includes `state`)
- `passkey`: The [request options](#passkey-request-options) asking the browser for a passkey to sign in with, before
  any identifier is typed: any passkey the browser holds for this server, so `allowCredentials` is absent. Absent when
  [`mfa.passkey.enabled`](/reference/configuration/authorization#mfa) is not `true`, when the page said its browser
  [cannot use a passkey](#saying-the-browser-cannot-use-a-passkey), and in a [re-authentication](#re-authentication)
  of an account holding none
- `sign_up_redirect_url`: Link to the sign-up step, used to render the "Create an account" link. Present only when
  all of these hold, and absent otherwise:
    - the client's [audience](/concepts/clients/audience) lets the end-user sign up: its
      [`sign-up-enabled`](/reference/configuration/audience#audiences-id), or its `invitation-enabled` when an
      invitation started the flow;
    - the flow declares a [`sign-up`](/reference/configuration/authorization#flows-id) page;
    - [`auth.by-password.enabled`](/reference/configuration/authorization#auth-by-password) is `true`, or at least one
      [provider](/reference/configuration/provider) is configured
- `reset_password_redirect_url`: Link to the flow's [`reset-password`](/reference/configuration/authorization#flows-id)
  page, used to render the "Forgot your password?" link — see [Password Reset Endpoints](#_10-password-reset-endpoints).
  Absent when the flow names no reset pages, when mail is not enabled, when password sign-in is disabled, and in a
  [re-authentication](#re-authentication)
- `link_provider`: The provider the flow will link to the account once the end-user has signed in to it, present only
  in a [re-authentication](#re-authentication) with a provider link still ahead — see below
    - `id`: Provider identifier
    - `name`: Display name of the provider, as configured
- `cancel_url`: The link leaving the flow — see [Leaving the Flow](#leaving-the-flow)
- `back_url`: The way back to the step before — see [Going Back](#going-back)
- `redirect_url`: Set when the session [stands on a step](#the-step-the-session-stands-on) the sign-in is not served
  on — e.g. the sign-up of an [invitation](/concepts/accounts/invitation) flow, or a step after the end-user signed in. When
  set, every other field is absent; follow it instead of rendering the form. A [re-authentication](#re-authentication)
  stands on this step although the session may already hold an account: the config is returned and the form must be
  rendered

#### POST Request

Validates user credentials and establishes an authenticated session.

**Request Format**:

```json
{
  "login": "user@example.com",
  "password": "securePassword123"
}
```

**Properties**:

- `login`: User identifier (matched against the claims listed in `password.identifier_claims`)
- `password`: User's password

**Response Format**:

```json
{
  "redirect_url": "https://auth.example.com/flow/claims?state=..."
}
```

**Workflow**:

1. Validates login/password combination
2. Identifies user by matching login against the configured `identifier_claims`
3. Returns redirect to next step (typically claims collection or flow completion)

A password posted while the session [stands on a step](#the-step-the-session-stands-on) the sign-in is not served on is
not checked: it is neither refused nor counted as a sign-in attempt, and the answer is the `redirect_url` of that step.

#### Passkey Sign-In

**Path**: `/api/v1/flow/sign-in/passkey`

**Method**: POST, with the `Authorization: State <jwt>` header

Signs the end-user in with the [passkey](/concepts/authentication/#passkeys) the browser answered the sign-in's
`passkey` options with. Hand those options to `PublicKeyCredential.parseRequestOptionsFromJSON`, pass the result to
`navigator.credentials.get`, and post what the credential's `toJSON()` returns, untouched. The server asks for neither
way of calling it: from a "Sign in with a passkey" button, or with `mediation: "conditional"` and
`autocomplete="username webauthn"` on the identifier field, so the browser lists the passkeys among its autofill
suggestions. Where the browser call is rejected — the end-user cancelled or let it time out (`NotAllowedError`) —
nothing is posted: keep the end-user on the page, free to try again or sign in another way.

The example leaves out members `toJSON()` adds, such as `clientExtensionResults` and `authenticatorAttachment`, which
the server ignores:

```json
{
  "id": "Xx1c2VyLXBhc3NrZXk",
  "rawId": "Xx1c2VyLXBhc3NrZXk",
  "type": "public-key",
  "response": {
    "clientDataJSON": "eyJ0eXBlIjoid2ViYXV0aG4uZ2V0Ii...",
    "authenticatorData": "SZYN5YgOjGh0NBcPZHZgW4_krrmihjLHmVzzuoMdl2MFAAAAAQ",
    "signature": "MEUCIQDf...",
    "userHandle": "AZPa1b2c3d4e5f6a7b8c9d0e1f"
  }
}
```

**Response Format**: `{"redirect_url": "..."}`, as the password `POST` answers. The passkey names the account, so no
identifier is sent, and it passes the second factor too: the `redirect_url` never leads to the
[MFA challenge](#_4-mfa-endpoints), even where the account also holds TOTP and `mfa.required` is `true`.

**Errors**, each a recoverable **400** — show the message and let the end-user try again or sign in another way:

| Error code                            | When                                                                                                                                 |
|---------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------|
| `flow.passkey.disabled`               | `mfa.passkey.enabled` is not `true`                                                                                                  |
| `flow.passkey.sign_in.invalid`        | The passkey is not one the server holds for an enabled account, or it does not verify: used from a page [outside the flow](#cors), without user verification, or for another challenge; or the body misses a member or holds one not in base64url |
| `flow.reauthentication.wrong_account` | In a [re-authentication](#re-authentication), the passkey belongs to another account. Its challenge is spent: `GET` the sign-in again for fresh `passkey` options before the end-user retries |

Every refusal of a passkey the server does not accept answers `flow.passkey.sign_in.invalid` alike, so the page says
nothing of which accounts exist. A passkey posted while the session stands on a step the sign-in is not served on is not
checked, as a password is not.

#### Passkey Request Options

The `passkey` the sign-in and the [passkey challenge](#passkey-challenge) answer asks the browser for a passkey. Its
members are those of WebAuthn's JSON serialization, spelled as it spells them rather than in this API's `snake_case`,
and every binary value is base64url without padding, so the page hands it to the browser untouched:

- `challenge`: What the passkey signs. The session keeps one challenge until a passkey verifies with it, so a reload or
  a second tab is answered the same one
- `rpId`: The domain passkeys are created for, [`mfa.passkey.rp-id`](/reference/configuration/authorization#mfa)
- `allowCredentials`: The passkeys the browser may use, each a `type` and an `id`. Absent where it may use any it holds
  for this server
- `userVerification`: Always `required`: the end-user unlocks the passkey with a fingerprint, their face or a PIN, and
  a passkey used without it is refused

#### Re-authentication

This endpoint does not only sign in whoever comes. It also renders the **re-authentication** step — the gate that
makes the end-user prove they own one account the flow names before a provider is linked to it. It is reached two ways:

- **A link a client or an administrator started** — [Client API](/reference/api/client#provider-linking),
  [Admin API](/reference/api/admin#start-provider-link) — after the [confirm step](#_8-confirm-endpoint). The end-user
  is already signed in to the account.
- **A provider sign-in that found an existing account**, where
  [`auth.user-merging-enabled`](/reference/configuration/authorization#auth) is `true` and the identity the provider
  returned carries the values that account holds for every [identifier claim](/concepts/claims/#identifier-claims).
  The provider's [callback](#callback-endpoint) redirects here instead of signing anyone in or up, and nobody is
  signed in until the account is proven. There is no confirm step: signing in is the approval, and `cancel_url` the refusal.
  [`back_url`](#going-back) takes the link out and returns the end-user to the sign-in, to sign in another way.

Do not build the screen from what the end-user did before reaching it; build it from the `GET` response, which differs
in a re-authentication:

- **Only the named account's own methods are returned.** `password` is absent unless that account has a password,
  `providers` lists only the providers **already linked** to it — not every provider the server offers, and not the
  one about to be linked — and `passkey` asks for that account's passkeys alone, listed in `allowCredentials`.
- **`link_provider` names the provider about to be linked**, while the link is still ahead. Say on the screen that
  signing in attaches it to the account: on a sign-in that found an existing account, nothing else tells the end-user
  why they are asked for a password after choosing the provider.
- **`sign_up_redirect_url` is always absent.** Registering is not an option under a re-authentication gate, so render
  no "Create an account" link.
- **`reset_password_redirect_url` is always absent.** The account is already known, so render no "Forgot your
  password?" link.
- **`POST` refuses a different account.** Credentials that are valid for another user, a passkey included, are
  rejected with a
  **recoverable** **400** `flow.reauthentication.wrong_account` rather than switching the session to that user, and the
  [provider endpoints](#_3-providers-endpoints) refuse a provider identity not linked to it with
  `provider.not_linked`. Handle it like a wrong password: show the message on the same screen and
  let the end-user retry as the account the flow is about — after a passkey, with the `passkey` of a fresh `GET`, since
  the one refused spent its challenge.
- **An enrolled second factor is challenged again.** When the account has an MFA method enrolled, the `redirect_url`
  returned by a successful password `POST` leads to the [MFA challenge](#_4-mfa-endpoints), so the proof is at least as
  strong as an ordinary sign-in to that account. A passkey passes it at once.
- **An account with no method left fails the session.** An account with no password, no passkey offered and no enabled
  provider linked fails it with `flow.reauthentication.no_method`.

On a link a client or an administrator started, the [Confirm Endpoint](#_8-confirm-endpoint) announces the gate up
front through `requires_reauthentication`, so a UI rendering the confirmation step can warn the end-user that a
sign-in follows.

---

### 2. Sign-Up Endpoint

**Path**: `/api/v1/flow/sign-up`

**Authentication**: GET requires `?state=` query parameter; POST requires `Authorization: State <jwt>` header

**Purpose**: Renders the sign-up step and handles new user registration with password-based authentication.

#### GET Request

Returns the configuration needed to render the sign-up screen — the password requirements and the identifier claims to
collect, the third-party providers to sign up with, and the cross-links to sign-in and to the password reset — **or** a
`redirect_url` when the user does not belong on the sign-up step.

**Response Format**, in a flow started with an [invitation](/concepts/accounts/invitation) that locks `email` — which is
why it carries no `sign_in_redirect_url` — on a deployment with no provider configured and no mail, which is why it
carries neither `providers` nor `reset_password_redirect_url`:

```json
{
  "password": {
    "identifier_claims": [
      {
        "id": "email",
        "required": true,
        "name": "Email",
        "type": "email",
        "locked": true,
        "value": "jane@enterprise.com"
      }
    ],
    "password_rules": [
      {
        "code": "min_length",
        "type": "integer",
        "value": 15
      }
    ]
  },
  "cancel_url": "https://auth.example.com/api/v1/flow/cancel?state=..."
}
```

**Properties**:

- `password`: Password sign-up configuration, absent when password sign-up is disabled
    - `identifier_claims`: Claims that uniquely identify the account and are collected on the sign-up form. Each entry
      describes one claim as [Describing a Claim](#describing-a-claim) says, and adds:
        - `locked`: Whether the [invitation](/concepts/accounts/invitation#locking-a-pre-assigned-value) the flow was started
          with locks this claim. Draw a locked claim filled in with `value` and not editable
        - `value`: The value the invitation locks the claim to, which the account will hold. Present only where
          `locked` is `true`
        - `suggested_value`: The value the [invitation](/concepts/accounts/invitation#proposing-a-pre-assigned-value) the
          flow was started with proposes, to offer as a default the end-user may change. The account holds what the
          end-user submits, not this value. Absent when the invitation proposes none, and when `locked` is `true`
    - `password_rules`: The rules the chosen password is held to — see [Password Rules](#password-rules)
- `providers`: Third-party identity providers to sign up with, as on the [sign-in step](#_1-sign-in-endpoint), absent
  when none are configured. Where [`auth.by-password.enabled`](/reference/configuration/authorization#auth-by-password)
  is `false`, they are the only way to sign up
    - `id`: Provider identifier
    - `name`: Localized display name
    - `authorize_url`: URL that starts the provider's OAuth flow (already includes `state`)
- `reset_password_redirect_url`: Link to the flow's [`reset-password`](/reference/configuration/authorization#flows-id)
  page, for a user who already holds an account — see [Password Reset Endpoints](#_10-password-reset-endpoints). Absent
  when the flow names no reset pages, when mail is not enabled, and when password sign-in is disabled. Present during
  an [invitation](/concepts/accounts/invitation) flow too: a user who resets their password there is signed in to the account
  they already hold, and the invitation is consumed by that account when the authorization completes
- `sign_in_redirect_url`: Link to the sign-in step, used to render the "Already have an account?" link. Present only
  when sign-in is allowed, and therefore **absent during an [invitation](/concepts/accounts/invitation) flow** (invitations do
  not allow signing into an existing account)
- `cancel_url`: The link leaving the flow — see [Leaving the Flow](#leaving-the-flow)
- `redirect_url`: Set when the client's [audience](/concepts/clients/audience) does not allow signing up, or the session
  [stands on a step](#the-step-the-session-stands-on) the sign-up is not served on, such as a step after the end-user
  signed in. It leads to the step the session stands on. When set, every other field is absent

#### POST Request

Creates a new user account with the provided password and identifier claims.

**Request Format**:

```json
{
  "password": "securePassword123",
  "email": "user@example.com"
}
```

The request accepts:

- `password`: User's chosen password (required), held to the published `password_rules`
- The identifier claims from `password.identifier_claims`, as dynamic properties. A claim the `GET` answers `locked`
  may be left out, sent empty or `null`, or sent as any spelling the claim takes for the same value — other upper- and
  lower-case letters, surrounding whitespace: the account holds `value` either way. Another value is refused. A
  claim the `GET` answers with a `suggested_value` is held to what is sent, like any other: left out, it is refused
  with `flow.password.sign_up.missing_claim`

Only identifier claims are saved on the created account. Any other claim present in the request is **discarded** —
additional information is gathered later, at the [claims collection step](#_5-claims-endpoint) — but its value is
still checked: one its claim refuses fails the request with `flow.claims.invalid`. Send only the identifier claims.

Each refusal below is answered with a recoverable **400** in the [error format](#error-format), and the end-user stays
on the step. A request refused for several reasons is answered with the first of them, in this order:

| Code                                     | Refused because                                                                                   |
|------------------------------------------|---------------------------------------------------------------------------------------------------|
| `flow.claims.invalid`                    | one or more claim values are refused; `properties` holds one entry per refused claim              |
| `flow.sign_up.disabled`                  | the client's [audience](/concepts/clients/audience) allows neither signing up nor invitations           |
| `flow.sign_up.invitation_required`       | the client's audience allows signing up only with an invitation, and none is bound to the flow    |
| `flow.password.sign_up.missing_claim`    | an identifier claim has no value                                                                  |
| `flow.password.sign_up.missing_password` | `password` is absent, empty or made only of whitespace                                            |
| `flow.password.unpaired_surrogate`       | `password` holds a UTF-16 surrogate that is not half of a pair                                    |
| `flow.password.unassigned_code_point`    | `password` holds a code point the server's Unicode version leaves unassigned                      |
| `flow.password.too_many_combining_marks` | `password` holds more than 30 combining marks in a row                                            |
| `flow.password.too_short`                | `password` is shorter than its `min_length` rule                                                  |
| `flow.password.too_long`                 | `password` is longer than its `max_length` rule                                                   |
| `flow.password.sign_up.existing`         | another account already holds one of the identifier claim values                                  |

The password is checked before the identifier is looked up, so a refused password says nothing about which accounts
exist. A body that is not JSON is refused with `body.malformed`, and one too large with a **413** `body.too_large`.
While password sign-up is disabled — the `GET` carries no `password` — a `POST` is not a refusal the end-user can
correct: it fails the session with `flow.password.sign_up.disabled`, and the end-user reaches the error page.

In `flow.claims.invalid`, a `locked` claim sent with another value is an entry whose `path` is the claim and whose
`error_code` is `flow.claims.locked`; its `description` ("This value was set by your invitation and cannot be
changed.") can be shown as it stands. A value the claim itself refuses carries the claim's own code instead.

Where another account already holds the value a `locked` claim holds, nothing on the step can get the end-user past
it. Once every refusal above `flow.password.sign_up.existing` has passed, the session fails with
`flow.sign_up.locked_claim_taken` in its place, even where a typed value is taken too, and the end-user reaches the
[error page](#_9-error-endpoint). Its description tells them to sign in to that account, or to ask whoever invited
them for a new invitation. Signing in means starting a new authorization request without the `invitation_token`; the
invitation itself stays pending, and reusing it fails the same way, so whoever created it revokes it.

**Response Format**:

```json
{
  "redirect_url": "https://auth.example.com/flow/claims?state=..."
}
```

**Workflow**:

1. Validates the identifier claims and the password, in the order above
2. Creates the user account (saving only the identifier claims)
3. If an [invitation](/concepts/accounts/invitation) is bound to the flow state, the values it pre-assigns are written to
   the new account, except the ones it [proposes](/concepts/accounts/invitation#proposing-a-pre-assigned-value): an
   identifier claim's, which the `GET` suggested, and those the [claims step](#_5-claims-endpoint) suggests instead;
   the invitation is marked as used once the flow completes
4. Returns redirect to the next step (typically claims collection or validation)

**Invitation behavior**:

- When `sign-up-enabled: false` and `invitation-enabled: true` on the [audience](/concepts/clients/audience): sign-up
  requires a bound invitation (from the `invitation_token` on the authorize endpoint). Returns a recoverable **400**
  `flow.sign_up.invitation_required` if no invitation is bound.
- When `sign-up-enabled: true` and `invitation-enabled: true`: sign-up works normally. If an invitation is bound,
  its pre-assigned claims are written or proposed, as above.
- An identifier claim the invitation [locks](/concepts/accounts/invitation#locking-a-pre-assigned-value) is answered
  `locked` with its `value`, and the account is created holding that value, as described above. Any other claim it
  locks appears on the [claims step](#_5-claims-endpoint), where that step asks for it.
- An identifier claim the invitation pre-assigns without locking it is answered `locked: false` with its
  `suggested_value`, and the account is created holding the value sent, which may be another one.
- The same audience setting applies when a user signs up through a third-party provider (if no account exists and
  `sign-up-enabled` is `false`, an invitation must be bound), but the refusal is not one the end-user can correct: the
  session fails and the end-user reaches the error page with `flow.sign_up.invitation_required`.

---

### 3. Providers Endpoints

**Base Path**: `/api/v1/flow/providers/{providerId}`

**Purpose**: Handles OAuth 2 authorization with third-party identity providers.

#### Authorize Endpoint

**Path**: `/api/v1/flow/providers/{providerId}/authorize`

**Method**: GET

**Authentication**: Requires valid `state` parameter

**Response**: HTTP 303 redirect to the provider's authorization page. The end-user is sent to a provider only from the
sign-in, the sign-up, the code of a password reset, a [re-authentication](#re-authentication) and the provider link a
flow carries; from any other step — a step after the end-user signed in, for one — the 303 leads to the page of the
step the session stands on, and nothing is authorized. See
[The Step the Session Stands On](#the-step-the-session-stands-on).

**Parameters**:

- `providerId`: Identifier of the OAuth provider (from configuration)

**Errors**: a **400** in the [error format](#error-format) with

- `provider.not_linked` — the end-user is [re-authenticating](#re-authentication), and `providerId` is not linked to
  the account they must prove
- `flow.link_provider.wrong_provider` — the flow links a provider, and `providerId` is not the one it links

#### Callback Endpoint

**Path**: `/api/v1/flow/providers/{providerId}/callback`

**Method**: GET

**Authentication**: None required (anonymous access)

**Query Parameters**:

- `code`: OAuth authorization code (provided by the provider)
- `state`: Flow state parameter

**Response**: HTTP 303 redirect to the next flow step

**Workflow**:

1. **Authorize**: User clicks provider button → redirected to provider's authorization page
2. **Provider Authentication**: User authenticates with the third-party provider
3. **Callback**: Provider redirects back with authorization code
4. **Token Exchange**: Server exchanges code for user information
5. **Redirect**: User redirected to next step in the flow

Where [`auth.user-merging-enabled`](/reference/configuration/authorization#auth) is `true` and the identity carries the
values an existing account holds for every identifier claim, the next step is the [sign-in
step](#re-authentication) for that account, with `link_provider` naming this provider: nobody is signed in or up yet.
Once the end-user has proved the account, they are sent through this provider again, and the identity it returns is
linked to the account. Only what the provider asserts matches the identity to an existing account; a value an
invitation locks never does.

A sign-up through a provider under an invitation that [locks](/concepts/accounts/invitation#locking-a-pre-assigned-value) an
identifier claim creates the account holding the invitation's value for it, whatever the provider asserts — another
value, one the claim refuses, or none. Where another account holds the locked value, the session fails with
`user.create_with_provider.existing_user` and the end-user reaches the [error page](#_9-error-endpoint), to recover as
from [`flow.sign_up.locked_claim_taken`](#post-request-1).

Under an invitation that [proposes](/concepts/accounts/invitation#proposing-a-pre-assigned-value) an identifier claim rather
than locking it, the account holds the value the provider asserts, and a provider asserting none, or one the claim
refuses, fails the sign-up as it would with no invitation.

**Errors**: a **400** in the [error format](#error-format) with

- `provider.not_linked` — the end-user is [re-authenticating](#re-authentication), and the identity the provider
  returned is not linked to the account they must prove
- `flow.link_provider.wrong_subject` — the flow links the identity the end-user first signed in with, and the provider
  returned another account; going through the provider again with the first one carries on
- `user.create_with_provider.subject_taken` — the identity was linked to another account meanwhile; signing in with the
  provider again reaches that account

`user.create_with_provider.existing_user` is not among them: it fails the session, as described above.

---

### 4. MFA Endpoints

**Base Path**: `/api/v1/flow/mfa`

**Purpose**: Handles multi-factor authentication during the interactive flow. These endpoints are only active when at
least one MFA method is enabled in the [configuration](/reference/configuration/authorization#mfa). The second factor
comes right after the sign-in or the sign-up that settled the account, before the [claims](#_5-claims-endpoint).

A session reaches its second factor on one of two selection steps. The server sends the browser to the page the
[flow](/reference/configuration/authorization#flows-id) declares for the step, and that page calls the step's route:

| Step                                                   | Flow page                      | The session stands on it when                                                                                                                                   |
|--------------------------------------------------------|--------------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------|
| [MFA enrollment selection](#mfa-enrollment-selection)  | `mfa-selection-for-enrollment` | The account has no MFA method enrolled, and it signed up in this flow or `mfa.required` is `true`; the flow is an [MFA enrollment](/reference/api/client#start-mfa-enrollment) a client or an administrator started, whatever the account holds; and again once a method is enrolled in the session, while another is left to offer |
| [MFA challenge selection](#mfa-challenge-selection)    | `mfa-selection-for-challenge`  | The account has an MFA method enrolled, once it is signed in or [re-authenticated](#re-authentication) with a password, a provider or a [password reset](#_10-password-reset-endpoints) code |

An account signing in with no method enrolled while `mfa.required` is `false` stands on neither, and neither does one
signing in with a [passkey](#passkey-sign-in), which passes the second factor itself: the flow goes on to the next
step.

An account counts as enrolled only in the methods enabled: one whose only second factor is a passkey counts as
enrolled in none while `mfa.passkey.enabled` is `false`. Which methods the browser can use does not change it, so
where the page said its browser [cannot use a passkey](#saying-the-browser-cannot-use-a-passkey), the selection of an
account whose only second factor is a passkey — or of a required enrollment where passkeys are the only method enabled
— fails the session, and the browser is sent to the [error page](#_9-error-endpoint) with
`flow.mfa.no_method_for_browser`.

#### MFA Enrollment Selection

**Path**: `/api/v1/flow/mfa/enrollment`

**Method**: GET

**Authentication**: Requires `?state=` query parameter

**Purpose**: Returns the MFA methods the end-user can enroll, or the `redirect_url` of the one method to enroll.

**Routing Logic**: The methods offered are those enabled that the browser can use — TOTP alone in an enrollment a
client or an administrator started, which never offers a passkey.

| The enrollment                                                                                       | Response                                                                       |
|------------------------------------------------------------------------------------------------------|--------------------------------------------------------------------------------|
| Is optional: `mfa.required` is `false`, and no client or administrator started the flow              | `methods`, `skip_redirect_url` and `cancel_url`                                |
| Is not optional, with one method to offer                                                            | Only `redirect_url`, to that method's enrollment page: `mfa-totp-enroll` or `mfa-passkey-enroll` |
| Is not optional, with several                                                                        | `methods` and `cancel_url`                                                     |
| Comes back once a method is enrolled — the **second choice**                                         | The methods not enrolled yet, `skip_redirect_url` and `cancel_url`, whatever `mfa.required` says |
| Is optional, or the second choice, with nothing the browser can use                                  | Only `redirect_url`, to the next step: it is skipped                           |
| Is not optional, with nothing the browser can use                                                    | The session fails: the browser is sent to the [error page](#_9-error-endpoint) with `flow.mfa.no_method_for_browser` |

**Response Format**:

When the enrollment is optional:

```json
{
  "methods": [
    {
      "method": "totp",
      "redirect_url": "https://auth.example.com/flow/mfa/totp/enroll?state=..."
    },
    {
      "method": "passkey",
      "redirect_url": "https://auth.example.com/flow/mfa/passkey/enroll?state=..."
    }
  ],
  "skip_redirect_url": "https://auth.example.com/api/v1/flow/mfa/enrollment/skip?state=...",
  "cancel_url": "https://auth.example.com/api/v1/flow/cancel?state=..."
}
```

When it is not, with one method to offer:

```json
{
  "redirect_url": "https://auth.example.com/flow/mfa/totp/enroll?state=..."
}
```

**Properties**:

- `redirect_url`: The page to send the browser to instead of rendering a choice: the one method's enrollment page, the
  next step when the enrollment is skipped, or the step the session [stands on](#the-step-the-session-stands-on) when
  it is not this one. When set, every other property is absent.
- `methods`: The MFA methods the end-user can choose between. Each entry carries the method's `method` — `totp` or
  `passkey` — and the `redirect_url` of its enrollment page.
- `skip_redirect_url`: The [MFA Skip](#mfa-skip) URL. Present only when the enrollment is optional, or on the second
  choice.
- `cancel_url`: The link leaving the flow, beside `methods` — see [Leaving the Flow](#leaving-the-flow)
- `back_url`: The way back to the step before, beside `methods` — see [Going Back](#going-back)

#### MFA Challenge Selection

**Path**: `/api/v1/flow/mfa/challenge`

**Method**: GET

**Authentication**: Requires `?state=` query parameter

**Purpose**: Returns the MFA methods the end-user can prove themselves with, or the `redirect_url` of the one method
they hold. The challenge cannot be skipped: the response never carries `skip_redirect_url`.

**Routing Logic**: The methods counted are those the account holds among the methods enabled, that the browser can use.

| Methods enrolled | Response                                                                                          |
|------------------|---------------------------------------------------------------------------------------------------|
| None the browser can use | The session fails: the browser is sent to the [error page](#_9-error-endpoint) with `flow.mfa.no_method_for_browser` |
| One              | Only `redirect_url`, to that method's challenge page: `mfa-totp-challenge` or `mfa-passkey-challenge` |
| More than one    | `methods` and `cancel_url`                                                                        |

**Response Format**: The same properties as the [MFA enrollment selection](#mfa-enrollment-selection), without
`skip_redirect_url`; each entry of `methods` carries the `redirect_url` of its challenge page.

```json
{
  "redirect_url": "https://auth.example.com/flow/mfa/totp?state=..."
}
```

#### TOTP Enrollment

**Path**: `/api/v1/flow/mfa/totp/enroll`

**Authentication**: GET requires `?state=` query parameter; POST requires `Authorization: State <jwt>` header

**Purpose**: Handles first-time TOTP setup. The user scans a QR code or enters the secret manually into their
authenticator app, then confirms by entering the first valid code.

##### GET Request

Returns the enrollment data needed to register the TOTP secret with an authenticator app, **or** a `redirect_url`.

**Response Format**:

```json
{
  "uri": "otpauth://totp/SympAuthy:user@example.com?secret=JBSWY3DPEHPK3PXP&issuer=SympAuthy",
  "secret": "JBSWY3DPEHPK3PXP",
  "cancel_url": "https://auth.example.com/api/v1/flow/cancel?state=..."
}
```

**Properties**:

- `uri`: A URI following the `otpauth://` scheme that can be rendered as a QR code. Scanning this QR code with
  an authenticator app registers the secret automatically.
- `secret`: The base32-encoded TOTP secret, displayed for users who prefer to enter it manually.
- `cancel_url`: The link leaving the flow — see [Leaving the Flow](#leaving-the-flow).
- `back_url`: The way back to the step before — see [Going Back](#going-back).
- `redirect_url`: Set when the session [stands on a step](#the-step-the-session-stands-on) the enrollment is not served
  on, such as the [TOTP challenge](#totp-challenge) of an account already enrolled. When set, `uri`, `secret`,
  `cancel_url` and `back_url` are absent: no secret is handed out, so follow it.

##### POST Request

Confirms the TOTP enrollment by validating the first code entered by the user. A successful confirmation also marks MFA
as passed for the current session.

**Request Format**:

```json
{
  "code": "123456"
}
```

**Response Format**:

```json
{
  "redirect_url": "https://auth.example.com/flow/claims?state=..."
}
```

**Workflow**:

1. User scans QR code or enters secret into their authenticator app
2. User enters the 6-digit code shown by the app
3. Server validates the code against the pending enrollment
4. On success: enrollment is confirmed, MFA is marked as passed, redirect to next step
5. On failure: recoverable error, user can retry

A code posted while the session stands on a step the enrollment is not served on confirms nothing and passes no second
factor: the answer is the `redirect_url` of the step the session stands on.

#### TOTP Challenge

**Path**: `/api/v1/flow/mfa/totp`

**Authentication**: GET requires `?state=` query parameter; POST requires `Authorization: State <jwt>` header

**Purpose**: Validates a TOTP code for users who have already enrolled. This is the screen returning users see on
subsequent sign-ins.

##### GET Request

Returns what the challenge screen shows beside the code input: the link leaving the flow, **or** a `redirect_url`.

**Response Format**:

```json
{
  "cancel_url": "https://auth.example.com/api/v1/flow/cancel?state=..."
}
```

**Properties**:

- `cancel_url`: The link leaving the flow — see [Leaving the Flow](#leaving-the-flow).
- `back_url`: The way back to the step before — see [Going Back](#going-back).
- `redirect_url`: Set when the session [stands on a step](#the-step-the-session-stands-on) the challenge is not served
  on, such as one after the second factor was passed. When set, `cancel_url` and `back_url` are absent; follow it.

##### POST Request

**Request Format**:

```json
{
  "code": "123456"
}
```

**Response Format**:

```json
{
  "redirect_url": "https://auth.example.com/flow/claims?state=..."
}
```

**Workflow**:

1. User enters the 6-digit code from their authenticator app
2. Server validates the code against the user's enrolled TOTP secret
3. On success: MFA is marked as passed, redirect to next step
4. On failure: recoverable error, user can retry

A code posted while the session stands on a step the challenge is not served on is not checked, nor counted as an
attempt: the answer is the `redirect_url` of the step the session stands on.

#### Passkey Enrollment

**Path**: `/api/v1/flow/mfa/passkey/enroll`

**Authentication**: GET requires `?state=` query parameter; POST requires `Authorization: State <jwt>` header

**Purpose**: Registers a [passkey](/concepts/authentication/#passkeys) as the end-user's second factor. The browser
creates it on their device, and the end-user unlocks it to confirm.

##### GET Request

Returns the options creating a passkey, **or** a `redirect_url`.

**Response Format**:

```json
{
  "passkey": {
    "rp": { "id": "example.com", "name": "auth.example.com" },
    "user": { "id": "AZPa1b2c3d4e5f6a7b8c9d0e1f", "name": "user@example.com", "displayName": "user@example.com" },
    "challenge": "ZW5yb2xsbWVudC1jaGFsbGVuZ2U",
    "pubKeyCredParams": [
      { "type": "public-key", "alg": -7 },
      { "type": "public-key", "alg": -8 },
      { "type": "public-key", "alg": -257 }
    ],
    "excludeCredentials": [],
    "authenticatorSelection": {
      "residentKey": "required",
      "requireResidentKey": true,
      "userVerification": "required"
    },
    "attestation": "none"
  },
  "cancel_url": "https://auth.example.com/api/v1/flow/cancel?state=..."
}
```

**Properties**:

- `passkey`: The options to hand to `PublicKeyCredential.parseCreationOptionsFromJSON`, then to
  `navigator.credentials.create`, untouched. They are spelled as the [request options](#passkey-request-options) are,
  and ask for a discoverable passkey, unlocked by the end-user, with ES256 (`-7`), EdDSA (`-8`) or RS256 (`-257`):
    - `rp`: This server: `id` is [`mfa.passkey.rp-id`](/reference/configuration/authorization#mfa), and `name` the host
      of `auth.issuer`, which the device shows
    - `user`: The account: `id` is an opaque identifier the device hands back at every sign-in, and `name` and
      `displayName` the first value it holds among the
      [identifier claims](/reference/configuration/authorization#auth), or its id
    - `excludeCredentials`: The passkeys the account already holds, which the device does not create again
- `cancel_url`: The link leaving the flow — see [Leaving the Flow](#leaving-the-flow).
- `back_url`: The way back to the step before — see [Going Back](#going-back).
- `redirect_url`: Set when the session [stands on a step](#the-step-the-session-stands-on) the enrollment is not served
  on. When set, every other property is absent; follow it.

A **400** `flow.passkey.disabled` answers a session still standing on this step once `mfa.passkey.enabled` is no
longer `true`, as after a restart that turned passkeys off; a session standing elsewhere gets its `redirect_url`.

##### POST Request

Registers the passkey the browser created. Post what the credential's `toJSON()` returns, untouched. The example
leaves out members `toJSON()` adds, such as `clientExtensionResults`, `response.publicKey` and
`response.authenticatorData`, which the server ignores. Where the browser call is rejected — the end-user cancelled
(`NotAllowedError`), or the device already holds one of `excludeCredentials` (`InvalidStateError`) — nothing is
posted: keep the end-user on the page, free to try again, [go back](#going-back) or skip where they may.

```json
{
  "id": "Xx1c2VyLXBhc3NrZXk",
  "rawId": "Xx1c2VyLXBhc3NrZXk",
  "type": "public-key",
  "authenticatorAttachment": "platform",
  "response": {
    "clientDataJSON": "eyJ0eXBlIjoid2ViYXV0aG4uY3JlYXRlIi...",
    "attestationObject": "o2NmbXRkbm9uZWdhdHRTdG10oGhhdXRoRGF0YVi...",
    "transports": ["internal", "hybrid"]
  }
}
```

**Response Format**: `{"redirect_url": "..."}`. A registration passes the second factor of the session too, as a
confirmed TOTP enrollment does; the `redirect_url` may lead back to the
[MFA enrollment selection](#mfa-enrollment-selection), offering the methods left.

A registration that does not verify is refused with a recoverable **400** `flow.passkey.enrollment.invalid`, and the
end-user stays on the page to try again: created for another domain, from a page [outside the flow](#cors), without
user verification, with another algorithm or for another challenge, a passkey the account already holds, or a body
missing a member, holding one not in base64url, or an `authenticatorAttachment` other than `platform` and
`cross-platform`. Attestation is
not verified: the server trusts no authenticator more than another. A passkey posted while the session stands on a step
the enrollment is not served on registers nothing.

#### Passkey Challenge

**Path**: `/api/v1/flow/mfa/passkey`

**Authentication**: GET requires `?state=` query parameter; POST requires `Authorization: State <jwt>` header

**Purpose**: Passes the second factor with one of the passkeys the account holds, after a password or a provider
sign-in.

##### GET Request

Returns the options asking for a passkey, **or** a `redirect_url`.

```json
{
  "passkey": {
    "challenge": "Y2hhbGxlbmdlLW9mLXNlc3Npb24",
    "rpId": "example.com",
    "allowCredentials": [
      { "type": "public-key", "id": "Xx1c2VyLXBhc3NrZXk" }
    ],
    "userVerification": "required"
  },
  "cancel_url": "https://auth.example.com/api/v1/flow/cancel?state=..."
}
```

- `passkey`: The [request options](#passkey-request-options), listing the account's own passkeys in `allowCredentials`.
- `cancel_url`, `back_url` and `redirect_url`: as on the [Passkey Enrollment](#passkey-enrollment) `GET`.

A **400** `flow.passkey.disabled` answers a session still standing on this step once `mfa.passkey.enabled` is no
longer `true`, as after a restart that turned passkeys off; a session standing elsewhere gets its `redirect_url`.

##### POST Request

Post the credential's `toJSON()` as the [Passkey Sign-In](#passkey-sign-in) does. The answer is the `redirect_url` of
the next step. A passkey that is not one of the account's, or does not verify — used from a page
[outside the flow](#cors), without user verification, or for another challenge — or a body missing a member or holding
one not in base64url, is refused with a recoverable **400**
`flow.passkey.challenge.invalid`, and the end-user can try again. A passkey posted while the session stands on a step
the challenge is not served on is not checked.

#### MFA Skip

**Path**: `/api/v1/flow/mfa/enrollment/skip`

**Method**: GET

**Authentication**: Requires `?state=` query parameter

**Purpose**: Marks MFA as passed without enrolling a method. The page offers it as the `skip_redirect_url` of the
[MFA enrollment selection](#mfa-enrollment-selection) and the browser navigates to it.

**Response**: HTTP 303 redirect to the next step. It skips only while the session stands on the MFA enrollment
selection. On the second choice, offered once a method is enrolled in the session, the skip always succeeds, whatever
`mfa.required` says. On the first choice, the flow fails and the browser is sent to the
[error page](#_9-error-endpoint) when `mfa.required` is `true`, or when the flow is an
[MFA enrollment](/reference/api/client#start-mfa-enrollment) a client or an administrator started. Anywhere else it
skips nothing, and the 303 leads to the page of the step the session [stands on](#the-step-the-session-stands-on).

---

### 5. Claims Endpoint

**Path**: `/api/v1/flow/claims`

**Authentication**: GET requires `?state=` query parameter; POST requires `Authorization: State <jwt>` header

**Purpose**: Handles collection of additional user information (claims) during the authentication flow.

**Before the second factor**: the page shows and changes the values the account holds, so a person holding its password
and not its second factor neither reads nor writes them. Until the end-user passes the [second
factor](#_4-mfa-endpoints) the account calls for, the session [stands on](#the-step-the-session-stands-on) the MFA step:
the `GET` answers only `redirect_url`, and the `POST` saves nothing and answers the same `redirect_url`.

#### GET Request

Returns all collectable claims with their metadata, any already-collected values, and suggested values from external
providers or from the [invitation](/concepts/accounts/invitation) the flow was started with. Only claims within the user's
consented scopes are returned; identifier claims (used for sign-in/sign-up) are excluded.

This single endpoint provides everything needed to build the claims collection form — the claim metadata is included in
the response, so there is nothing else to fetch.

**Response Format**:

When claims need to be collected:

```json
{
  "claims": [
    {
      "id": "phone_number",
      "required": true,
      "name": "Phone number",
      "type": "phone_number",
      "group": "contact",
      "collected": false,
      "suggested_value": "+1234567890",
      "locked": false
    },
    {
      "id": "birthdate",
      "required": false,
      "name": "Date of birth",
      "type": "date",
      "group": "about",
      "collected": true,
      "value": "1990-01-15",
      "locked": false
    },
    {
      "id": "picture",
      "required": false,
      "name": "Profile picture",
      "hint": "A web address of an image of you.",
      "type": "string",
      "group": "links",
      "collected": false,
      "locked": false
    }
  ],
  "cancel_url": "https://auth.example.com/api/v1/flow/cancel?state=..."
}
```

When no claims need collection (auto-skip):

```json
{
  "redirect_url": "/client/callback?code=..."
}
```

**Claim Properties**:

- `id`, `required`, `name`, `hint`, `type`, `group`, `group_name`: see [Describing a Claim](#describing-a-claim)
- `collected`: Whether the user has already been presented with this claim during a previous flow step
- `value`: Current value provided by the user, absent if not yet collected or the user declined; for a `locked`
  claim, the value the invitation locks it to
- `suggested_value`: Value to offer as a default the end-user may change: the one a third-party provider linked to the
  account asserts, the most recently refreshed provider winning, or else the one the
  [invitation](/concepts/accounts/invitation#proposing-a-pre-assigned-value) the flow was started with proposes. The account
  holds no proposed value until the end-user submits the step. Absent when neither suggests one, and when the claim is
  `locked`
- `locked`: Whether the [invitation](/concepts/accounts/invitation#locking-a-pre-assigned-value) the flow was started with
  locks this claim. Draw a locked claim filled in with `value` and not editable. A claim can be locked here only for
  the account this flow's invitation signed up; an account the end-user signed in to has none locked

Beside `claims`, `cancel_url` lets the end-user leave — see [Leaving the Flow](#leaving-the-flow) — and `back_url`
leads back to the step before — see [Going Back](#going-back). Name the client
asking for them from the [session context](#session-context).

**Behavior**:

- If `redirect_url` is present: No collectable claims, proceed to next step automatically
- If `claims` array is present: User must provide or confirm the listed claims

The flow leads the end-user to this step while a required claim holds no value, and while the invitation proposes a
value the end-user has not answered yet. A proposal is answered once the step is submitted, with a value for the claim
or without one, and it is no longer suggested after that.

#### POST Request

Saves claims collected from the user.

**Request Format**:

```json
{
  "phone_number": "+1234567890",
  "birthdate": "1990-01-15",
  "picture": null
}
```

The request accepts dynamic claim properties. Set a claim to `null` or empty to record that the user chose not to
provide it. A claim left out keeps what the account holds for it, except one the invitation proposes a value for that
has not been answered yet: leaving it out answers it as `null` does, and the account holds no value for it.

A claim the `GET` answers `locked` keeps its value whatever is sent: leaving it out, sending it `null` or empty, or
sending any spelling the claim takes for the same value changes nothing. Another value is refused with a recoverable
**400** `flow.claims.invalid`, whose `properties` entry for the claim carries `flow.claims.locked`, as on the
[sign-up step](#post-request-1).

**Response Format**:

```json
{
  "redirect_url": "https://auth.example.com/flow/claims/validation?media=email&state=..."
}
```

**Workflow**:

1. **GET**: Check if claims need collection
    - If no collectable claims: Returns `redirect_url` to skip this step
    - If claims needed: Returns all collectable claims with metadata, collected values, and suggested values
2. **POST**: Save claim values
    - The server filters updates to only collectable claims (user-inputted, non-identifier, within consented scopes)
    - Null/empty values indicate claim not provided
    - Returns redirect to next step

**Notes**:

- Identifier claims are excluded (already collected during sign-in/sign-up)
- Only claims within the user's consented scopes are returned
- Pre-filled values from providers or the invitation can be edited by the user; a `locked` claim's value cannot

#### Picking a Time Zone or a Language

A claim of type `timezone` or `locale` is picked from a list rather than typed. Both lists are read with the flow's
`state`, like every other `GET` of this API, for one claim at a time:

```http
GET /api/v1/flow/claims/{claimId}/timezones?state=...
GET /api/v1/flow/claims/{claimId}/locales?state=...
```

`timezones` answers the time zones the end-user may pick, ordered by `id`:

```json
[
  { "id": "Europe/Paris", "offset": "+01:00" }
]
```

- `id`: The time zone, as the [IANA database](https://www.iana.org/time-zones) names it. Send it as the claim's value
- `offset`: Its offset from UTC at the time of the request, written `+HH:mm` or `-HH:mm`

`locales` answers the languages the end-user may pick, ordered by `id`:

```json
[
  { "id": "en-US", "name": "English (United States)" },
  { "id": "fr", "name": "français" }
]
```

- `id`: The language's BCP 47 tag, in the form the server stores it — `iw` is listed as `he`, and a language is listed
  once. Send it as the claim's value
- `name`: The language's name in the language itself, with its region where the tag names one, so the end-user finds
  theirs whatever language the page is in. A language whose own name the server does not know is named in English

Each list is the claim's [`allowed-values`](/reference/configuration/claim#claims-id) where it has some — for
`timezones`, the ones the IANA database names, so an allowed offset such as `+01:00` is not listed. Otherwise
`timezones` lists every time zone the server knows, and `locales` every language ISO 639-1 gives a two-letter code to,
without a region. A `claimId` naming no enabled claim of the type is answered **404** `not_found`.

---

### 6. Claims Validation Endpoints

**Base Path**: `/api/v1/flow/claims/validation`

**Authentication**: GET requires `?state=` query parameter; POST requires `Authorization: State <jwt>` header

**Purpose**: Handles validation of user claims (e.g., email verification) via codes sent through various media channels.

**Before the second factor**: as on the [claims endpoint](#_5-claims-endpoint), until the end-user passes the second
factor the account calls for, the `GET` sends no code and answers only `redirect_url`, the `POST` validates nothing and
checks no code, and the [resend](#resend-validation-code) answers `resent: false`.

#### Get Validation Code

**Path**: `/api/v1/flow/claims/validation/{media}`

**Method**: GET

**Parameters**:

- `media`: Media type for code delivery: `email` or `sms`. The `redirect_url` leading to the flow's
  [`validate-claims`](/reference/configuration/authorization#flows-id) page carries it as its `media` query
  parameter, beside the `state`: `https://auth.example.com/flow/claims/validation?media=email&state=...`

**Response Format**:

When validation is needed:

```json
{
  "media": "email",
  "code": {
    "id": "abc123",
    "media": "email",
    "reasons": [
      "email_claim"
    ],
    "resend_date": "2026-02-14T10:43:30"
  },
  "code_length": 6,
  "cancel_url": "https://auth.example.com/api/v1/flow/cancel?state=..."
}
```

When no validation needed (auto-skip):

```json
{
  "redirect_url": "/client/callback?code=..."
}
```

**Code Properties**:

- `id`: Unique identifier for this validation code
- `media`: Media through which code was sent
- `reasons`: Why validation is required: `email_claim` confirms the end-user receives mail at the value of their
  `email` claim, and `phone_number_claim` that they receive messages at the value of their `phone_number` claim
- `resend_date`: ISO 8601 timestamp when the code can be resent. UTC, written with no zone offset

Beside `code`:

- `code_length`: How many digits the code has, as
  [`advanced.validation-code.length`](/reference/configuration/advanced#advanced-validation-code) sets it, so the page
  can draw one box per digit. A code sent before that setting changed keeps the length it was sent with: a new code
  fits the boxes
- `cancel_url`: lets the end-user leave — see [Leaving the Flow](#leaving-the-flow)
- `back_url`: leads back to the step before — see [Going Back](#going-back)

**Behavior**:

- First call: Sends validation code to user, at the value the claim holds
- Subsequent calls: Returns existing code info without resending (anti-spam)
- A value written since the last code, such as an email address the end-user changed: a code is sent to it at once if
  the last one has reached its `resend_date` or expired; otherwise the last code is returned, and
  [resending](#resend-validation-code) sends one to the new value
- If `redirect_url` is present: No validation needed, skip this step

#### Validate Code

**Path**: `/api/v1/flow/claims/validation`

**Method**: POST

**Request Format**:

```json
{
  "media": "email",
  "code": "123456"
}
```

**Properties**:

- `media`: Media through which code was received
- `code`: Code entered by the user

**Response Format**:

```json
{
  "redirect_url": "/client/callback?code=..."
}
```

**Workflow**:

1. Validates the provided code matches what was sent
2. Marks the associated claim(s) as validated
3. Returns redirect to next step

**Errors**: a recoverable **400** in the [error format](#error-format) with

- `flow.claim_validation.invalid_code` — `code` matches no code sent through `media` in this flow, or one sent to a
  value the claim no longer holds
- `flow.claim_validation.expired_code` — `code` matches a code that has expired

#### Resend Validation Code

**Path**: `/api/v1/flow/claims/validation/resend`

**Method**: POST

**Request Format**:

```json
{
  "media": "email"
}
```

**Response Format**:

When code was resent:

```json
{
  "media": "email",
  "resent": true,
  "code": {
    "id": "def456",
    "media": "email",
    "reasons": [
      "email_claim"
    ],
    "resend_date": "2026-02-14T10:48:30"
  }
}
```

When resend was blocked (anti-spam):

```json
{
  "media": "email",
  "resent": false
}
```

**Properties**:

- `media`: Media type for the resent code
- `resent`: Whether a new code was actually sent. Always `false` while the session
  [stands on another step](#the-step-the-session-stands-on) than claims validation
- `code`: New code information (only present if `resent` is `true`)

**Workflow**:

1. Check if enough time has passed since last send (based on `resend_date`)
2. If allowed: Send new code, to the value the claim holds now, and return new code information
3. If blocked: Return `resent: false` to prevent spam

**Supported Media Types**: `email`, `sms`. The values are case-sensitive: any other `media` — including an
uppercase `EMAIL` — is refused with a recoverable **400** `flow.claim_validation.unknown_media`, whatever step the
session stands on, and the flow session stays on its current step so the caller can submit a supported one.

---

### 7. Cancel Endpoint

**Path**: `/api/v1/flow/cancel`

**Method**: GET

**Authentication**: Requires `?state=` query parameter

**Purpose**: Lets the end-user leave the flow from any page. The UI does not build this URL or call it: it offers the
[`cancel_url`](#leaving-the-flow) a step answered with as a plain link, and the browser follows it. A session still
running ends as cancelled; one that has already ended keeps how it ended. Either way the endpoint answers with a
**303** sending the browser back to whoever started the session:

- **An authorization** (a flow started by an OAuth 2 authorization request): the client's `redirect_uri`, with the
  OAuth 2 `error`, the client's `state` echoed when its request carried one, and no authorization code. It carries no
  `sympauthy_*` parameter.
- **A flow a client or an administrator started** (an
  [MFA enrollment](/reference/api/client#start-mfa-enrollment), a
  [provider link](/reference/api/client#provider-linking)):
  the page of the client it returns to, with `sympauthy_flow`, `sympauthy_flow_error` and `sympauthy_return_state` —
  see [Returning to the client](/reference/api/client#returning-to-the-client).

A session is answered by what ended it: one that completed or was cancelled before its expiration passed is never
answered as expired.

**The error an authorization answers with**:

| `error`                                                 | When                                                                                                                                               |
|---------------------------------------------------------|----------------------------------------------------------------------------------------------------------------------------------------------------|
| `access_denied`                                         | The end-user left, or the flow failed or expired once they were going through it.                                                                  |
| `invalid_scope`                                         | The authorization request was refused for a scope.                                                                                                 |
| `unauthorized_client`                                   | The authorization request was refused because the client may not use the `authorization_code` grant.                                               |
| `request_not_supported`, `request_uri_not_supported`    | The authorization request was refused for carrying a `request` or `request_uri` parameter.                                                         |
| `server_error`                                          | The authorization request was refused because the client's authorization flow is no longer in the configuration.                                   |
| `invalid_request`                                       | The authorization request was refused for any other parameter.                                                                                     |

A refused request reaches the flow's [error page](#_9-error-endpoint), whose `cancel_url` hands the refusal to the
client this way.

**Where leaving has nowhere to go** — the step carried no `cancel_url` — the endpoint changes nothing: a session
still running is shown the step it stands on, and any other is sent to the error page. A `state` that resolves to no session
is sent to the error page, which shows why it was refused.

---

### 8. Confirm Endpoint

**Base Path**: `/api/v1/flow/confirm`

**Purpose**: Drives the **confirmation gate** at the start of a flow that a client or an administrator initiated on a
signed-in end-user's behalf — for example a client-initiated [MFA enrollment](/reference/api/client#start-mfa-enrollment)
or a [provider link](/reference/api/client#provider-linking). Before the rest of the flow runs, the end-user must
explicitly approve the action. This gate is present only in initiated flows; a normal sign-in has no confirmation step.

The end-user **approves** by calling `POST`, or **denies** by following the step's `cancel_url` — see
[Leaving the Flow](#leaving-the-flow).

#### GET Request

**Path**: `/api/v1/flow/confirm`

**Method**: GET

**Authentication**: Requires `?state=` query parameter

**Purpose**: Returns the action the custom UI asks the end-user to approve, or a `redirect_url` to continue the flow
when there is nothing to confirm (the confirmation was already given, or the session carries no confirmation step).
Who requested it — the client, or an administrator when there is none — is read from the
[session context](#session-context).

**Response Format**:

Confirmation required:

```json
{
  "action": "link_provider",
  "requires_reauthentication": true,
  "cancel_url": "https://auth.example.com/api/v1/flow/cancel?state=..."
}
```

Nothing to confirm — follow the redirect:

```json
{
  "redirect_url": "https://auth.example.com/flow/...?state=..."
}
```

**Properties**:

- `action`: Machine-readable code of the action the end-user is asked to approve; turn it into localized copy in your
  UI. Possible values: `enroll_mfa` (a [MFA enrollment](/reference/api/client#start-mfa-enrollment)) and `link_provider`
  (a [provider link](/reference/api/client#provider-linking)). Absent when a `redirect_url` is returned.
- `requires_reauthentication`: Whether the end-user will be asked to **re-authenticate** (prove they own the account)
  after approving — so the UI can warn them up front. `true` for a provider link (which mints a durable login credential
  and so requires proof of account ownership first), `false` for MFA enrollment. Always `false` and irrelevant when a
  `redirect_url` is returned.
- `cancel_url`: The link that denies the action and leaves the flow — see [Leaving the Flow](#leaving-the-flow).
  Absent when a `redirect_url` is returned.
- `redirect_url`: URL to redirect the end-user to instead of rendering the confirmation step. When present, all other
  fields are absent (except `requires_reauthentication`, which is `false`).

#### POST Request

**Path**: `/api/v1/flow/confirm`

**Method**: POST

**Authentication**: Requires `Authorization: State <jwt>` header

**Purpose**: Records the end-user's approval of the action and advances the flow to its next step. Takes no request
body — the flow is identified solely by the `state`.

To **deny** the action instead of approving it, do not call this endpoint; send the browser to the `cancel_url` the
`GET` answered with.

**Response Format**:

```json
{
  "redirect_url": "https://auth.example.com/flow/...?state=..."
}
```

**Properties**:

- `redirect_url`: URL to redirect the end-user's browser to in order to continue the flow — the next step after the
  confirmation (e.g. the re-authentication step for a provider link, or the enrollment step for an MFA enrollment).

**Workflow**:

1. The UI calls `GET /api/v1/flow/confirm` and renders the action (and, when `requires_reauthentication` is `true`, a
   notice that a re-authentication step follows)
2. The end-user activates the "Confirm" control
3. The UI calls `POST /api/v1/flow/confirm`
4. The server records the approval and returns the `redirect_url` for the next step
5. The UI redirects the end-user's browser to `redirect_url`

---

### 9. Error Endpoint

**Path**: `/api/v1/flow/errors`

**Method**: GET

**Authentication**: Requires `?state=` query parameter. Without one, or with an empty one, it answers **401**
`unauthorized`.

**Purpose**: Returns what the error page shows: why the flow failed, and the way back to whoever started it. The server
sends the browser to the flow's [`error`](/reference/configuration/authorization#flows-id) page, with the `state`,
when the flow fails or expires and when an authorization request is refused; the
[Cancel Endpoint](#_7-cancel-endpoint) sends a `state` it cannot use there too.

**Response Format**:

```json
{
  "error_code": "auth.interactive_flow_session.validate.expired",
  "description": "For security reasons, this had to be completed within a limited time, and that time has passed. Please go back to your application and start again.",
  "cancel_url": "https://auth.example.com/api/v1/flow/cancel?state=..."
}
```

**Properties**:

- `error_code`: Code of the failure — the same code a
  [page the client declares](/reference/api/client#returning-to-the-client) receives as `sympauthy_flow_error` when
  the end-user follows `cancel_url`
- `description`: Message explaining the failure to the end-user, in the language the request asks for
- `details`: Technical message, for troubleshooting. Absent unless the `print-details-in-error` feature is enabled
- `cancel_url`: The link sending the end-user back to whoever started the session — see
  [Leaving the Flow](#leaving-the-flow). Render it: for a failed flow, it is the only way back
- `redirect_url`: Set instead of every other field when the session has not failed; follow it

**What it answers**:

- **A failed or expired session**: its failure.
- **An authorization that has already completed**: `auth.interactive_flow_session.already_completed`, with no
  `cancel_url` — see [Error Handling](#error-handling).
- **A `state` that resolves to no session** — signed by another server, or for a session since collected: the code it
  was refused with, and no `cancel_url`.
- **Any other session**: only `redirect_url`, to the step it stands on.

---

### 10. Password Reset Endpoints

**Base Path**: `/api/v1/flow/password-reset`

**Authentication**: GET requires `?state=` query parameter; POST requires `Authorization: State <jwt>` header

**Purpose**: Lets an end-user who forgot their password
[reset it](/concepts/authentication/#resetting-a-forgotten-password) from the sign-in step, then carry on signed in.
The sign-in step links to the first page through `reset_password_redirect_url`; from there the end-user goes through
the flow's three [reset pages](/reference/configuration/authorization#flows-id) in order — the identifier, the code,
the new password — and the last `redirect_url` leads on as after a password sign-in: to the
[MFA challenge](#_4-mfa-endpoints) when the account has a second factor enrolled, then the remaining steps.

The pages answer every identifier alike, so build none of them to tell the end-user whether an account exists. A
reset step reached in a flow that offers no reset fails the flow with `flow.password.reset.disabled`.

#### Request a Code

**Path**: `/api/v1/flow/password-reset`

`GET` returns what the `reset-password` page renders:

```json
{
  "identifier_claims": [
    {
      "id": "email",
      "required": true,
      "name": "Email",
      "type": "email",
      "locked": false
    }
  ],
  "cancel_url": "https://auth.example.com/api/v1/flow/cancel?state=..."
}
```

- `identifier_claims`: The claims whose value the end-user may type, described as on the
  [sign-in step](#get-request)
- `cancel_url`: see [Leaving the Flow](#leaving-the-flow)
- `back_url`: see [Going Back](#going-back)
- `redirect_url`: Set instead of every other field once the end-user is signed in; follow it

`POST` asks for a code:

```json
{
  "login": "user@example.com"
}
```

- `login`: The identifier the end-user signs in with. Absent or blank, it is refused with a recoverable **400**
  `flow.password.reset.missing_login`

It answers with the `redirect_url` of the `reset-password-validate` page whichever identifier was typed, and whether
or not a code was sent. Asked again before
[`advanced.validation-code.resend-delay`](/reference/configuration/advanced#advanced-validation-code) has passed, it
sends nothing.

#### Enter the Code

**Path**: `/api/v1/flow/password-reset/validation`

`GET` returns what the `reset-password-validate` page renders:

```json
{
  "login": "user@example.com",
  "resend_date": "2026-02-14T10:43:30",
  "code_length": 6,
  "cancel_url": "https://auth.example.com/api/v1/flow/cancel?state=..."
}
```

- `login`: The identifier the end-user typed, as they typed it
- `resend_date`: When a new code can be asked for. UTC, written with no zone offset. Absent when
  `advanced.validation-code.resend-delay` is not configured: a new code can then be asked for once the last one has
  expired
- `code_length`: How many digits the code has, as on the
  [claims validation step](#get-validation-code). It is the same whether or not a code was sent
- `cancel_url`: see [Leaving the Flow](#leaving-the-flow)
- `back_url`: see [Going Back](#going-back)
- `redirect_url`: Set instead of every other field once a code has been accepted, or when no reset was asked for;
  follow it

`POST` submits the code:

```json
{
  "code": "123456"
}
```

- `code`: The code the end-user received. A code that is absent, matches no code sent in this flow, has expired, or
  was typed for an identifier no code was sent to is refused with a recoverable **400**
  `flow.password.reset.invalid_code`: show the message and let the end-user try again

An accepted code signs the end-user in, and the `redirect_url` leads to the `reset-password-choose` page.

#### Resend the Code

**Path**: `/api/v1/flow/password-reset/validation/resend`

**Method**: POST, with no body

```json
{
  "resent": true,
  "resend_date": "2026-02-14T10:48:30"
}
```

- `resent`: Whether a new code was asked for. `false` before `resend_date`, once a code has been accepted, and when
  no reset was asked for. It is the same whether or not an account holds the identifier. While the session
  [stands on another step](#the-step-the-session-stands-on) than this one, it is `false` and `resend_date` is absent
- `resend_date`: When another can be asked for, as on `GET`

#### Choose the New Password

**Path**: `/api/v1/flow/password-reset/password`

`GET` returns what the `reset-password-choose` page renders:

```json
{
  "login": "user@example.com",
  "password_rules": [
    {
      "code": "min_length",
      "type": "integer",
      "value": 15
    }
  ],
  "cancel_url": "https://auth.example.com/api/v1/flow/cancel?state=..."
}
```

- `login`: The identifier the end-user typed, for the page to offer a password manager beside the new password
- `password_rules`: The rules the new password is held to — see [Password Rules](#password-rules)
- `cancel_url`: see [Leaving the Flow](#leaving-the-flow)
- `back_url`: see [Going Back](#going-back)
- `redirect_url`: Set instead of every other field before a code has been accepted, and once a password has been
  chosen; follow it

`POST` chooses the password:

```json
{
  "password": "newSecurePassword123"
}
```

- `password`: The new password. Absent, empty or made only of whitespace, it is refused with a recoverable **400**
  `flow.password.reset.missing_password`; holding what NFC cannot take, with a recoverable **400**
  `flow.password.unpaired_surrogate`, `flow.password.unassigned_code_point` or
  `flow.password.too_many_combining_marks`; breaking a rule of
  [`password_rules`](#password-rules), with a recoverable **400** `flow.password.too_short` or `flow.password.too_long`

It answers with the `redirect_url` of the next step. The new password replaces the account's others, and the grants
they opened are revoked, only once the whole flow completes.

---

### 11. Back Endpoint

**Path**: `/api/v1/flow/back`

**Method**: POST, with no body

**Authentication**: Requires `Authorization: State <jwt>` header

**Purpose**: Takes the end-user [back to the step before](/concepts/authentication/interactive_flow#going-back-to-the-step-before)
the one they are on. The UI does not build this URL: it sends a `POST` to the [`back_url`](#going-back) a step answered
with, whose `page` query parameter names the step it was issued on.

```json
{
  "redirect_url": "https://auth.example.com/flow/claims?state=..."
}
```

- `redirect_url`: The step the session now stands on: the step before, with what the end-user did there undone. From
  a page reached by a link from the step the session stands on, such as TOTP enrollment from the
  [MFA enrollment selection](#mfa-enrollment-selection), it is that step, and nothing is undone

What is undone is the account the end-user signed in to, the confirmation they approved, the second factor they
passed, the scopes they accepted on the consent page, or the password reset they asked for, with what it brought in
behind it. Going back past a sign-up deletes the
account it created. The claims the end-user submitted stay on the account, and the claims step is shown with them
until it is submitted again.

Where the step `page` names no longer offers a way back — the session has moved on since, from another tab or an
earlier `POST` — or `page` is absent or names no step, nothing is undone, and `redirect_url` leads to the step the session
stands on. A session that has ended is answered as by every other step's `POST`.

---

### 12. Consent Endpoint

**Base Path**: `/api/v1/flow/consent`

**Purpose**: Drives the [consent page](/concepts/authorization/consent#the-consent-page) of a sign-in, where the end-user accepts
the [consentable scopes](/concepts/authorization/scope#consentable-scope) the client asks for. The step comes after the sign-in and
the second factor, and before the [claims](#_5-claims-endpoint). It is shown only where the end-user
[is asked](/concepts/authorization/consent#when-the-end-user-is-asked); elsewhere the session never stands on it. Its page is the
flow's [`consent`](/reference/configuration/authorization#flows-id) URL.

The end-user **accepts** every scope listed by calling `POST`, or **declines** by following the step's `cancel_url` —
see [Leaving the Flow](#leaving-the-flow). There is no accepting some scopes and not others.

#### GET Request

**Path**: `/api/v1/flow/consent`

**Method**: GET

**Authentication**: Requires `?state=` query parameter

**Purpose**: Returns the scopes the UI asks the end-user to accept, or a `redirect_url` to continue the flow when there
is nothing to ask. Which client asks is read from the [session context](#session-context).

**Response Format**:

Consent required:

```json
{
  "scopes": ["profile", "email"],
  "cancel_url": "https://auth.example.com/api/v1/flow/cancel?state=...",
  "back_url": "https://auth.example.com/api/v1/flow/back?page=consent&state=..."
}
```

Nothing to ask — follow the redirect:

```json
{
  "redirect_url": "https://auth.example.com/flow/...?state=..."
}
```

**Properties**:

- `scopes`: Identifiers of the scopes the end-user is asked to accept, all at once; turn each into localized copy in
  your UI. Only those the end-user has not accepted on a consent page before, or every consentable scope requested
  under [`prompt=consent`](/concepts/authorization/consent#prompt-consent). [`offline_access`](/concepts/authorization/scope#offline-access) is
  never among them
- `cancel_url`: Where to send the browser when the end-user declines — see [Leaving the Flow](#leaving-the-flow)
- `back_url`: Where to `POST` to [go back](#going-back) to the step before, when there is one
- `redirect_url`: URL to redirect the end-user's browser to instead. Absent while scopes wait for the end-user's
  answer

#### POST Request

**Path**: `/api/v1/flow/consent`

**Method**: POST

**Authentication**: Requires `Authorization: State <jwt>` header

**Purpose**: Accepts every scope the step asks about and advances the flow. What the end-user accepts is recorded in
their [consent](/concepts/authorization/consent) only once the sign-in completes: a session that is left, expires or fails on a
later step records nothing.

**Request Body**:

```json
{
  "scopes": ["profile", "email"]
}
```

- `scopes`: The scopes the page showed the end-user, as the `GET` listed them. Required

**Response Format**:

```json
{
  "redirect_url": "https://auth.example.com/flow/...?state=..."
}
```

**Error Responses** (see [Error Format](#error-format)):

| Code                           | When                                                                                                                             |
|--------------------------------|----------------------------------------------------------------------------------------------------------------------------------|
| `flow.consent.missing_scopes`  | The body carries no `scopes`.                                                                                                    |
| `flow.consent.scopes_changed`  | The step now asks about a scope the page did not show — a consent revoked since the page was read. Call the `GET` again and show the new list. |

**Workflow**:

1. The UI calls `GET /api/v1/flow/consent` and renders the scopes, naming the client from the session context
2. The end-user accepts, or declines by following `cancel_url`
3. On accept, the UI calls `POST /api/v1/flow/consent` with the scopes it showed
4. The UI redirects the end-user's browser to the `redirect_url` returned

An end-user who goes back from the claims page is shown the consent page again, and what they accepted is withdrawn
until they submit it again.

---

## Implementing a Custom Flow

The steps below cover the **sign-in** path — the flow an OAuth 2 authorization request starts. They are not the only
path a flow can take: a flow's steps follow from the [type](/concepts/authentication/interactive_flow#types-and-steps) its session
runs, so a flow that a client or an administrator started on a signed-in end-user's behalf (an
[MFA enrollment](/reference/api/client#start-mfa-enrollment), a [provider link](/reference/api/client#provider-linking))
opens on the [Confirm Endpoint](#_8-confirm-endpoint), may route through the sign-in endpoint as a
[re-authentication](#re-authentication) step and through MFA and a provider authorization, and ends by returning the
end-user to a [page the client declares](/reference/api/client#returning-to-the-client) instead of minting an
authorization code. **A UI that implements only the
sign-in path cannot serve those flows**: implement the confirm step too, and follow every `redirect_url` wherever it
points rather than assuming the next screen.

### Recommended Implementation Steps

0. **Say Whether the Browser Can Use a Passkey**, before any step's `GET`
   ```http
   PATCH /api/v1/flow/context
   Authorization: State {state}
   ```
    - Only where it cannot: send `{"passkey": false}` — see
      [Saying the browser cannot use a passkey](#saying-the-browser-cannot-use-a-passkey)

1. **Render the Sign-In Step**
   ```http
   GET /api/v1/flow/sign-in?state={state}
   ```
    - Requires the `state` obtained from the authorize redirect
    - Returns the sign-in config (`password`, `providers`, `passkey`, `sign_up_redirect_url`) **or** a `redirect_url`
    - If `redirect_url` is set, follow it — e.g. an invitation flow sends the user to the sign-up step
    - Otherwise build the UI from the returned config and determine the available authentication methods

2. **Authenticate User** (choose one path)

   **Option A - Password Sign-In**:
   ```http
   POST /api/v1/flow/sign-in
   Authorization: State {state}
   ```

   **Option B - Password Sign-Up**:
   ```http
   POST /api/v1/flow/sign-up
   Authorization: State {state}
   ```

   **Option C - Provider Authentication**:
   ```
   Redirect to the provider's authorize_url from the sign-in response
   (the URL already includes the state)
   ```

   **Option D - Passkey Sign-In** (when the sign-in response carries `passkey`):
   ```http
   POST /api/v1/flow/sign-in/passkey
   Authorization: State {state}
   ```
    - Hand `passkey` to `navigator.credentials.get` and post the credential — see
      [Passkey Sign-In](#passkey-sign-in)
    - The second factor is passed: the flow continues at step 4

   **Option E - Password Reset** (when the sign-in response carries `reset_password_redirect_url`):
   ```http
   POST /api/v1/flow/password-reset
   POST /api/v1/flow/password-reset/validation
   POST /api/v1/flow/password-reset/password
   Authorization: State {state}
   ```
    - The three [Password Reset Endpoints](#_10-password-reset-endpoints), in that order, each from its own page
    - The flow then continues at step 3, as after a password sign-in

3. **Multi-Factor Authentication** (if MFA is enabled)

   ```http
   GET /api/v1/flow/mfa/enrollment?state={state}
   GET /api/v1/flow/mfa/challenge?state={state}
   ```
    - When the account calls for a second factor, the step that signed it in answers the `redirect_url` of the flow's
      `mfa-selection-for-enrollment` or `mfa-selection-for-challenge` page; each calls its own route above
    - Follow the returned `redirect_url` — it points to the TOTP or passkey enrollment or challenge page
    - On the TOTP enrollment page: display QR code and secret from `GET /api/v1/flow/mfa/totp/enroll`, then POST the
      confirmation code
    - On the TOTP challenge page: display code input, POST to `/api/v1/flow/mfa/totp`
    - On the passkey pages: hand the `passkey` options of `GET /api/v1/flow/mfa/passkey/enroll` or
      `GET /api/v1/flow/mfa/passkey` to the browser, then POST the credential it answers
    - If `methods` is returned: show the available methods, and a skip button when `skip_redirect_url` is present

4. **Ask for Consent** (where the end-user [is asked](/concepts/authorization/consent#when-the-end-user-is-asked))
   ```http
   GET /api/v1/flow/consent?state={state}

   POST /api/v1/flow/consent
   Authorization: State {state}
   ```
    - GET returns the `scopes` to accept; show them with the client's name from the session context
    - POST the scopes shown to accept them, or follow `cancel_url` to decline
    - On `flow.consent.scopes_changed`, GET again and show the new list

5. **Collect Additional Claims**
   ```http
   GET /api/v1/flow/claims?state={state}

   POST /api/v1/flow/claims
   Authorization: State {state}
   ```
    - GET returns all collectable claims with full metadata (`required`, `name`, `hint`, `type`, `group`,
      `group_name`), collected values, and suggested values — build the entire form from this single response
    - May auto-redirect if no claims need collection
    - Pre-fill with `value` or `suggested_value` from GET response
    - POST collected values

6. **Validate Claims** (for each required media)
   ```http
   GET /api/v1/flow/claims/validation/{media}?state={state}

   POST /api/v1/flow/claims/validation
   Authorization: State {state}

   POST /api/v1/flow/claims/validation/resend    (if needed)
   Authorization: State {state}
   ```
    - GET to trigger code sending
    - Display code input form with resend option
    - POST code for validation
    - Use resend endpoint if user didn't receive code

7. **Follow Redirects**

   After each step, check the `redirect_url` property:
    - If it points to another page of the flow (one of its [`flows.<id>`](/reference/configuration/authorization#flows-id)
      URLs): Continue to that step, whose page calls its own endpoint
    - If it points to the client application: Flow complete, handle success
    - If it points to the flow's `error` page: Handle error appropriately

### Example Flow Sequence

**A sign-in requested by a client application** (started by `GET /api/v1/flow/authorize`, which redirects the end-user
to the sign-in page):

```
1. GET /api/v1/flow/sign-in?state=abc123
   → Returns: {"password": {...}, "providers": [...], "sign_up_redirect_url": "/sign-up?state=abc123"}
   ↓
2. POST /api/v1/flow/sign-in   [Authorization: State abc123]
   → Returns: {"redirect_url": "/flow/mfa?state=abc123"}   (the flow's mfa-selection-for-challenge page)
   ↓
3. GET /api/v1/flow/mfa/challenge?state=abc123
   → Returns: {"redirect_url": "/flow/mfa/totp?state=abc123"}   (the flow's mfa-totp-challenge page)
   ↓
4. POST /api/v1/flow/mfa/totp   [Authorization: State abc123]   {"code": "123456"}
   → Returns: {"redirect_url": "/flow/claims?state=abc123"}   (the flow's collect-claims page)
   ↓
5. GET /api/v1/flow/claims?state=abc123
   → Returns: {"claims": [...]}
   ↓
6. POST /api/v1/flow/claims   [Authorization: State abc123]
   → Returns: {"redirect_url": "/flow/claims/validation?media=email&state=abc123"}   (the flow's validate-claims page)
   ↓
7. GET /api/v1/flow/claims/validation/email?state=abc123
   → Returns: {"media": "email", "code": {...}}
   ↓
8. POST /api/v1/flow/claims/validation   [Authorization: State abc123]
   → Returns: {"redirect_url": "https://client.app/callback?code=xyz789"}
   ↓
9. Redirect to client application (flow complete)
```

**A provider link started by a client** (started by
[`POST /api/v1/client/providers/google/link`](/reference/api/client#provider-linking), whose `redirect_url` lands the
end-user on step 1). The end-user is already signed into the application, so the flow opens on the confirmation and
ends at the client's return page:

```
1. GET /api/v1/flow/confirm?state=def456
   → Returns: {"action": "link_provider", "requires_reauthentication": true}
     (render the action, and warn that a sign-in follows)
   ↓
2. POST /api/v1/flow/confirm   [Authorization: State def456]
   → Returns: {"redirect_url": "/flow/sign-in?state=def456"}   (the flow's sign-in page)
   ↓
3. GET /api/v1/flow/sign-in?state=def456
   → Returns: {"password": {...}, "providers": [...]}
     (re-authentication: only this account's own methods, and no "Create an account" link)
   ↓
4. POST /api/v1/flow/sign-in   [Authorization: State def456]
   → Returns: {"redirect_url": "/flow/mfa?state=def456"}   (the flow's mfa-selection-for-challenge page)
     (credentials for a different account would be rejected here with a recoverable error)
   ↓
5. GET /api/v1/flow/mfa/challenge?state=def456
   → Returns: {"redirect_url": "/flow/mfa/totp?state=def456"}   (the flow's mfa-totp-challenge page)
   ↓
6. POST /api/v1/flow/mfa/totp   [Authorization: State def456]   {"code": "123456"}
   → Returns: {"redirect_url": "/api/v1/flow/providers/google/authorize?state=def456"}
     (no page of the flow: the provider's authorize endpoint, which the browser is sent to)
   ↓
7. GET /api/v1/flow/providers/google/authorize?state=def456
   → 303 to Google; the end-user authorizes there
   ↓
8. GET /api/v1/flow/providers/google/callback?code=...&state=def456
   → 303 to https://app.example.com/account/security?sympauthy_flow=link_provider   (the client's return page)
   ↓
9. Back in the application (flow complete — the provider is linked, no authorization code is issued)
```

An [MFA enrollment started by a client or an administrator](/reference/api/client#start-mfa-enrollment) has the same
shape with fewer steps: confirm (`requires_reauthentication` is `false`), the enrollment screens, then the client's
return page with `sympauthy_flow=mfa_enrollment`.

### Error Handling

The Flow API implements two types of error handling:

**Recoverable Errors** (HTTP 4xx):

- User can modify their request and retry
- Example: Invalid password, validation code incorrect
- Display the error's `description` to the user and allow retry — see [Error Format](#error-format)

**Unrecoverable Errors** (HTTP 303 redirect):

- Session expired, configuration error, etc.
- Two requests applying the same step at the same moment, such as a form submitted twice before the first answer came
  back: the one that loses fails the session — see
  [Replay protection on the interactive flow](/reference/security#replay-protection-on-the-interactive-flow). A
  request reaching a step the session has already left is not an error: it is
  [sent to the step the session stands on](#the-step-the-session-stands-on)
- A request on an authorization that already completed — a reload, the back button, a second tab. The authorization
  code went to the request that completed the authorization and is never handed out again, so the later request reaches
  the error page with `auth.interactive_flow_session.already_completed`, and the flow restarts from the client
- A sign-in whose password a [password reset](/concepts/authentication/#resetting-a-forgotten-password) in another
  flow replaced before this one completed: `flow.authorization_flow.complete.password_replaced`, and the end-user signs
  in again with the new password
- A sign-in whose passkey an administrator [removed](/reference/api/admin#revoke-mfa-method) before it completed:
  `flow.authorization_flow.complete.passkey_removed`, and the end-user signs in again another way
- A second factor the browser cannot use: `flow.mfa.no_method_for_browser` — see [MFA Endpoints](#_4-mfa-endpoints)
- User automatically redirected to error page
- Flow must be restarted from the beginning

### Best Practices

1. **Always follow redirects**: The server controls flow progression through `redirect_url`, on every answer, a
   `POST`'s included: one sent from a page the session has [left](#the-step-the-session-stands-on) is answered with
   the step it stands on
2. **Check for auto-skip**: Some GET endpoints may return only `redirect_url` if the step can be skipped
3. **Preserve state**: Attach the state token to every request your UI originates — as `?state=` query parameter for
   GET requests, and as `Authorization: State <jwt>` header for POST and PATCH requests. URLs the server returns
   (`redirect_url`, cross-links, provider `authorize_url`) already include the state, so follow them as-is
4. **Handle dynamic claims**: Claims are configuration-driven; don't hardcode which claims to collect
5. **Respect resend limits**: Honor the `resend_date` to prevent spam and improve deliverability
6. **Pre-fill values**: Use `value` and `suggested_value` from responses to improve user experience
7. **Localization**: Read the [session context](#session-context) before drawing the first page, and send the
   language you [chose from its `ui_locales`](#choosing-the-language) as `Accept-Language` on every call, for claim
   names and messages in that language
8. **Offer a way out**: Render every step's `cancel_url` as a link, the error page's included, so the end-user can
   [leave the flow](#leaving-the-flow) from any page
9. **Offer a way back**: Render a step's `back_url`, when it carries one, as a button sending a `POST` to it, so the
   end-user can [go back](#going-back) to the step before
10. **Say what the browser cannot do**: Before drawing the first page, send `PATCH /api/v1/flow/context` with
    `{"passkey": false}` where the browser [cannot use a passkey](#saying-the-browser-cannot-use-a-passkey), so no
    step offers one
