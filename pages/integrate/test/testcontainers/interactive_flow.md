# Interactive Flow

The `com.sympauthy.testcontainers.flow` package drives SympAuthy's
[interactive login flow](/concepts/authentication/interactive_flow) programmatically — from the OAuth authorize
endpoint to an authorization code and tokens — without a browser. A flow that a client or an
administrator starts for a user, and that does not begin at `/authorize`, is driven with
`driveFrom(...)` and `drive()` instead: see [Server-initiated Flows](/integrate/test/testcontainers/server_initiated_flows).

`InteractiveFlowRegistry` is a **mock of the flow frontend** — the pages a user sees while signing
in, which SympAuthy's own UI or one you build would otherwise serve. It stands up a small local HTTP
server that plays those pages (sign-in, [collect-claims](/concepts/authentication/interactive_flow#collecting-additional-information-optional),
…) plus the client's callback, the redirect URI where the authorization code arrives. One registry
hosts one **flow definition** — the [`flows.<id>`](/reference/configuration/authorization#flows-id)
entry naming those pages' URLs — and one client, but any number of **runs**: `InteractiveFlow`s,
each a single scripted sign-up, sign-in, … minted with `registry.newFlow()`. SympAuthy still owns the
orchestration — it decides, through the redirects it issues, which page comes next — while your
callbacks "render" each page by submitting to the [Flow API](/reference/api/flow).

## Running a flow

Create the registry first (it binds a local port immediately), hand it to the container with
`withFlows`, then mint a flow, start, and `run()`:

```java
Client client = ...;                       // a public or confidential client — see Clients
InteractiveFlowRegistry registry = InteractiveFlowRegistry.forClient(client).withScopes("openid");
Map<String, Object> clientConfig = ...;    // the matching clients.<id> config — see Clients

try (registry;
     SympauthyContainer sympauthy = new SympauthyContainer()
        .withConfig(Map.of(
            "auth",    Map.of("by-password", Map.of("enabled", true), "identifier-claims", List.of("email")),
            "claims",  Map.of("email", Map.of("enabled", true)),
            "clients", Map.of(client.id(), clientConfig)))   // you own the client (see Clients)
        .withFlows(registry)) {   // contributes only the flows.<id> definition

    InteractiveFlow signUp = registry.newFlow()
        .withSignUpHandler(config -> Map.of("email", "ada@example.com", "password", "Str0ngP@ssw0rd!"))
        .withStepListener(step -> System.out.println("reached " + step.type()));  // optional, react live

    sympauthy.start();

    TokenResponse tokens = signUp.run()   // -> AuthorizationResult (holds the authorization code)
        .exchange();                      // -> TokenResponse (access_token, id_token, …)

    // Assert on the path taken, no listener needed:
    assertEquals(List.of(SIGN_UP, COMPLETED), signUp.stepTypes());
}
```

`withFlows(registry)` applies that definition as program-argument overrides, so it wins over any
flow config you set elsewhere (see [Precedence](/integrate/test/testcontainers/configuration#precedence)), and tells
the frontend the container's URLs.

**You own the client:** give it `registry.clientId()` and the
[`kind`](/concepts/clients/client#first-party-and-third-party-clients) every client must state, `first-party`
or `third-party`; set its `authorization-flow` to `registry.flowId()`, and include
`registry.redirectUri()` in its `allowed-redirect-uris` (see [Clients](/integrate/test/testcontainers/clients)). Then `/authorize` redirects the driver's browser through the
mock frontend's pages to its `/callback`, which captures the code.

## Handlers

Register only the pages a flow reaches — each callback is an independent functional interface:

| Callback | Purpose |
| ------------------------------------------- | ------------------------------------------------------------------ |
| `withSignInHandler(SignInHandler)`          | supply credentials for an existing user |
| `withSignUpHandler(SignUpHandler)`          | supply sign-up fields (password + [identifier claims](/concepts/claims/#identifier-claims)) for a new user. The password must meet the container's [password rules](/concepts/authentication/#choosing-a-password) — 15 characters at least unless you set `auth.by-password.min-length` — or the server refuses it with `flow.password.too_short` and the run throws a `FlowException` |
| `withConsentHandler(ConsentHandler)`        | accept (`ConsentDecision.ACCEPT`) or decline (`DECLINE`) the scopes the [consent page](/concepts/authorization/consent#the-consent-page) lists. Accepting sends back exactly the scopes the page listed. Declining leaves the flow through the step's [`cancel_url`](/reference/api/flow#leaving-the-flow), so the client gets `access_denied` instead of a code and `run()` throws a `FlowException`. No default: a run reaching the page without it throws `UnsupportedFlowStepException`. A consent page with nothing waiting on consent, which the server answers with a `redirect_url` alone, is followed even with no consent handler registered. See [Reaching the consent page](#reaching-the-consent-page) |
| `withClaimsHandler(ClaimsHandler)`          | supply values when the collect-claims page is reached |
| `withStepListener(StepListener)`            | react to each step the run records, as it records it (read its `type()` and `data()`) — does not influence it |

[Multi-factor authentication](/integrate/test/testcontainers/mfa) adds the callbacks for the
[confirm](/concepts/authentication/interactive_flow#an-action-started-on-the-user-s-behalf) and TOTP steps.

The sign-in handler receives a `SignInFlowResource`, the sign-up handler a `SignUpFlowResource`, the
consent handler a `ConsentFlowResource`, and the claims handler the `List<Claim>` the page asks for.
`ConsentFlowResource` holds `scopes()`, the scopes the user is asked to consent to, in the server's
order; `backUrl()`, the step's [`back_url`](/reference/api/flow#going-back), there to assert on since
the driver never goes back, and `null` where there is no step before; and `raw()`, the whole response
as a `Map<String, Object>`.

`SignInFlowResource`, `SignUpFlowResource`, `ConfirmFlowResource`, `ConsentFlowResource` and
`TotpEnrollData` all expose `cancelUrl()` and `client()`. `cancelUrl()` is the step's
[`cancel_url`](/reference/api/flow#leaving-the-flow), the URL that leaves the flow from that step, or
`null` where the server offers no way out of it. It is there to assert on: a sign-in, sign-up or
TOTP handler returns a value and cannot decline, so the only steps the driver leaves are a confirm step
declined with `ConfirmDecision.CANCEL` and a consent step declined with `ConsentDecision.DECLINE`. A
confirm or consent handler that returns `null` fails the run with a `FlowException`. `client()` is the
client the session was
started for — its `id()` and `displayName()`, the latter `null` when the client has no `display-name` —
or `null` when the session's context names none, as when an administrator started it. The server no
longer names the client on each step, so the driver reads it from the session's context
(`GET /api/v1/flow/context`), once per run, the first time a step needs it; a run whose context the server
refuses throws a `FlowException`.

`run()` returns an `AuthorizationResult`: the authorization `code()`, the `state()` echoed back on
the client redirect, the PKCE `codeVerifier()` the run sent, and `exchange()` to trade the code for
tokens (or [exchange it yourself](#exchanging-the-code-yourself)). A run the server sends to the
flow's error page — an authorization request it refuses, or a flow that fails — throws a
`FlowException` naming the page's query, which carries only the `state`; a run that reaches the
callback with an OAuth 2 `error` instead of a code throws one naming the error and the `state`. A
consent step the server refuses, on reading the page or on accepting the scopes —
`flow.consent.scopes_changed` when a consent was revoked meanwhile — throws one naming the HTTP status
and the error body, without retrying. To
assert on the path a flow took, read `flow.stepTypes()` — the `List<FlowStep.Type>` it traversed
(e.g. `[SIGN_UP, COMPLETED]`), still readable once `run()` has thrown — instead of accumulating them
through a `StepListener`. The types are
`SIGN_IN`, `SIGN_UP`, `CLAIMS`, `VALIDATION`, `CONFIRM`, `CONSENT` and `MFA` for the pages a handler
or a default answered — an MFA method the driver picks itself, or a claims page with nothing to ask,
records none, while a `CLAIMS`, `VALIDATION`, `CONFIRM` or `CONSENT` page is recorded as soon as it is
reached, so a run that throws there for want of a handler records it too — plus `CANCEL` when the run
declined a confirm or a consent step and `COMPLETED` when it reached the callback. For
lower-level access, `new FlowApiClient(sympauthy.getBaseUrl(), httpClient)` wraps the endpoints the
mock frontend's pages call, and `getUrl(url)` fetches any other; it has no call for leaving a flow,
which is a browser following the step's `cancelUrl()`. `getContext(state)` reads the session's context:
the `client` it was started for and the `ui_locales` the authorization request sent.
`getConsent(state)` reads the [consent step](/reference/api/flow#_12-consent-endpoint), and
`acceptConsent(state, scopes)` sends whatever list it is given — not necessarily the one the page
listed — for a test driving the API by hand. Both return the `FlowResponse` the server answered rather
than throwing: a list leaving out a scope the step asks is refused with `flow.consent.scopes_changed`,
and a `null` one, sent with no `scopes`, with `flow.consent.missing_scopes`.

### Reaching the consent page

A run reaches the consent page only when it asks a
[consentable scope](/concepts/authorization/scope#consentable-scope), such as `email` — in the registry's
`withScopes(...)` and in the client's `allowed-scopes` — and
[the user is asked](/concepts/authorization/consent#when-the-end-user-is-asked): always for a
[third-party](/concepts/clients/client#first-party-and-third-party-clients) client, for a first-party one when
its [audience](/concepts/clients/audience)'s
[`first-party-consent`](/reference/configuration/audience#audiences-id) is `prompted`, and whenever the
run sends [`prompt=consent`](#authorization-request-parameters). The audiences SympAuthy ships consent
automatically, so the first-party clients on [Clients](/integrate/test/testcontainers/clients) reach the page only
with `prompt=consent`. A third-party client reaches it without:

```java
InteractiveFlowRegistry registry = InteractiveFlowRegistry.forClient(Client.publicClient("third-party-app"))
    .withScopes("openid", "email");                         // email is consentable, openid is not
Map<String, Object> clientConfig = Map.of(
    "kind", "third-party",                                  // always asked for consent
    "public", true,
    "authorization-flow", registry.flowId(),
    "allowed-grant-types", List.of("authorization_code"),
    "allowed-scopes", List.of("openid", "email"),
    "allowed-redirect-uris", List.of(registry.redirectUri()));

InteractiveFlow signUp = registry.newFlow()
    .withSignUpHandler(cfg -> Map.of("email", email, "password", password))
    .withConsentHandler(consent -> ConsentDecision.ACCEPT);  // or DECLINE
```

Accepted, `CONSENT` follows the sign-in or sign-up in `stepTypes()`, before any `CLAIMS`. Declined,
`run()` throws a `FlowException` naming the `access_denied` the client received, and a sign-in run's
`stepTypes()` are `[SIGN_IN, CONSENT, CANCEL]`.

The page lists only the consentable scopes the user has not accepted on a consent page before, under
the same [consent](/concepts/authorization/consent#who-shares-a-consent) — a third-party client's own, or the one
the first-party clients of an audience share — so a later run asking nothing new shows no page. A run
that declined, or did not reach the callback, recorded nothing, and the next is asked again.
`prompt=consent` lists every consentable scope the run asks, those already accepted included.

## Authorization request parameters

The driver assembles the `/authorize` request that starts a run.
`withAuthorizationParam(name, value)` adds an extra query parameter to it — the escape hatch for a
parameter the module does not model, such as [`max_age`](/concepts/authentication/#asking-for-a-recent-authentication)
or [`claims`](/concepts/claims/). Call it once per parameter; the value is url-encoded, so one that
needs it — a JSON object, a space-separated list — reaches the server intact. A parameter the server
does not support, such as `login_hint` or `acr_values`, reaches it too and is ignored (see
[OAuth 2 compatibility](/reference/oauth2_compatibility)). [`prompt`](/concepts/authentication/#choosing-the-first-page-prompt)
is served: `prompt=create` starts the run on the sign-up page where the container's configuration offers one, so the
sign-up handler answers it, `prompt=consent` sends it to the [consent page](#reaching-the-consent-page)
whatever the client's kind, so the consent handler answers it, and `prompt=none` sends it to the callback with `login_required`, so `run()` throws. One whose value the server refuses — a
negative `max_age`, a `claims` it cannot read — sends the run to the error page, so `run()` throws. The
run stays an ordinary `run()`: the driver still generates the PKCE pair and the `AuthorizationResult`
still `exchange()`s.

```java
TokenResponse tokens = registry.newFlow()
    .withSignInHandler(cfg -> Credentials.of(email, password))
    .withAuthorizationParam("max_age", "60")
    .withAuthorizationParam("claims", "{\"id_token\":{\"email\":null}}")
    .run()
    .exchange();
```

The parameters the driver computes — `response_type`, `client_id`, `redirect_uri`, `scope`
(from the registry's `withScopes(...)`), `state`, `code_challenge` and `code_challenge_method` —
are what make that exchange possible, so setting one raises `IllegalArgumentException` rather than
being honoured; a test that needs one of them malformed has to issue the authorization request
itself. A test that only needs to send the token request itself does not: it reads
[`codeVerifier()`](#exchanging-the-code-yourself) instead. `nonce` and `invitation_token` may be set
this way too, but `withNonce(...)` and [`withInvitationToken(...)`](/integrate/test/testcontainers/invitation) spell
them better; set both ways, the value given here wins.

## Exchanging the code yourself

`exchange()` sends the token request through the module's own client. A test that has to prove
something about that request sends it through a client of its own instead — a client generated from
the server's OpenAPI document, for example. The result answers the `code()` and its
`codeVerifier()`; the registry answers `clientId()`, `redirectUri()` and, for a
[confidential client](/integrate/test/testcontainers/clients#confidential-client), `clientSecret()`:

```java
AuthorizationResult result = registry.newFlow()
    .withSignInHandler(cfg -> Credentials.of(email, password))
    .run();

// grant_type=authorization_code, sent through the test's own client
Map<String, String> form = Map.of(
    "grant_type", "authorization_code",
    "code", result.code(),
    "redirect_uri", registry.redirectUri(),
    "code_verifier", result.codeVerifier(),
    "client_id", registry.clientId());
```

The token endpoint refuses the code without that verifier: it is the secret behind the `S256`
`code_challenge` the run sent on `/authorize`. Reading it beats issuing `/authorize` by hand, because
the run keeps everything it adds to the authorization request — the registry's scopes,
`withNonce(...)`, `withAuthorizationParam(...)`, the invitation token.

## Chaining scenarios

Register a flow per run and run them in order to chain scenarios against one container — for example
a sign-up that creates a user, then a sign-in as that same user (both runs share the registry's one
client and flow definition):

```java
InteractiveFlow signUp = registry.newFlow().withSignUpHandler(cfg -> Map.of("email", email, "password", password));
InteractiveFlow signIn = registry.newFlow().withSignInHandler(cfg -> Credentials.of(email, password));
sympauthy.start();
signUp.run().exchange();                          // creates the user
TokenResponse tokens = signIn.run().exchange();   // signs in as that user
```

::: tip
The frontend covers the password happy path (sign-in/sign-up → consent, where asked → collect
claims → code), the confirm step, and [TOTP multi-factor auth](/integrate/test/testcontainers/mfa).
`withFlows(registry)` always declares the flow's consent page
([`flows.<id>.consent`](/reference/configuration/authorization#flows-id)), overriding one you
configured for the same flow. That page is what lets a container start whose flow serves a third-party
client, or a first-party client of a `prompted` audience, and what an authorization sent with
`prompt=consent` and a consentable scope reaches, where a flow without one answers `consent_required`.
It does not drive
[claim validation](/concepts/authentication/interactive_flow#verifying-the-user-s-contact-details-optional) — turned
on by [`features.email-validation`](/reference/configuration/authorization#features), so leave it off
for driven runs: a run reaching it raises `UnsupportedFlowStepException`, and
`withValidationCodeHandler(...)` exists but the driver does not call it yet. Nor does it take a
third-party provider's sign-in or a password reset: a sign-in handler always answers with a password.
:::
