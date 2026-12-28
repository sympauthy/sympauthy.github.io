# Authentication

Authentication is the process of verifying who a user is. SympAuthy handles this on behalf of your applications so
they do not have to manage it themselves.

There are two kinds of authentication depending on who is trying to connect:

- **End-user authentication** — A person signs into a client application.
- **Service account authentication** — A non-interactive service authenticates itself to access protected resources.

## End-user authentication

When an end-user wants to access a client application, they go through an authentication flow:

1. The client application redirects the user to SympAuthy.
2. The user proves their identity (see [authentication methods](#authentication-methods) below).
3. SympAuthy redirects the user back to the client application with proof of successful authentication.

For a detailed walkthrough of each step from the user's perspective, see [How an Interactive Flow Works](/concepts/authentication/interactive_flow).

### Asking for a recent authentication

A client that needs the user to have authenticated recently can add `max_age` to the authorization request
([OpenID Connect Core section 3.1.2.1](https://openid.net/specs/openid-connect-core-1_0.html#AuthRequest)): the number
of seconds the authentication behind the issued tokens may be old. A value that is not a non-negative integer is
refused.

**SympAuthy satisfies any `max_age` by construction.** It keeps no session between authorizations, so step 2 above is
never skipped — every authorization signs the user in anew, and the authentication behind an authorization code is
always younger than the flow that produced it. There is no "already signed in" state for a maximum age to invalidate.

What the client observes is what section 3.1.2.1 asks of a server answering `max_age`: an ID token stating
[`auth_time`](/concepts/grants/tokens#when-the-user-authenticated), the moment the user proved a credential. SympAuthy
states it on every ID token, whether or not the client asked.

### Choosing the first page: `prompt`

A client may add `prompt` to the authorization request
([OpenID Connect Core section 3.1.2.1](https://openid.net/specs/openid-connect-core-1_0.html#AuthRequest)), one or
more values separated by spaces. Since SympAuthy keeps no session between authorizations, each value is answered as
follows:

| Value                       | What SympAuthy does                                                                                                                                        |
|-----------------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `create`                    | The user is shown the sign-up page rather than the sign-in page, where it offers a way to sign up — see [below](#sending-the-user-to-sign-up).             |
| `login`, `select_account`   | Nothing more: every authorization already signs the user in anew, with whichever account they choose.                                                      |
| `none`                      | The user is sent straight back to the application with the error `login_required`, since nobody can be signed in without showing a page.                  |
| `consent`                   | After signing in, the user is shown the [consent page](/concepts/authorization/consent#prompt-consent) with every consentable scope requested, those already accepted included. |
| any other value             | Ignored.                                                                                                                                                   |

`none` beside any other value is refused with `invalid_request`. Both errors reach the client's `redirect_uri` with
its `state`, as any refused authorization does, unless the client or the `redirect_uri` itself was refused.
`consent` asking a consentable scope where the client's flow declares no consent page is refused with
`consent_required`: the user is shown the error page, and leaving it sends them back to the client with that error and
its `state`. A client
wanting to renew its tokens without showing a page uses a [refresh token](/concepts/authorization/scope#offline-access) instead,
and otherwise sends the user through an ordinary authorization.

#### Sending the user to sign up: `create` {#sending-the-user-to-sign-up}

`create` ([OpenID Connect Prompt Create 1.0](https://openid.net/specs/openid-connect-prompt-create-1_0.html)) suits a
"Sign up" button. Only the first page changes: from the sign-up page the user may still go to the sign-in page and
sign in to an account they already hold, and a user who goes back past a completed sign-up, deleting the account it
created, lands on the sign-in page. It is served where all of these hold:

- the client's [audience](/concepts/clients/audience) lets anyone sign up:
  [`sign-up-enabled`](/reference/configuration/audience#audiences-id);
- the client's [flow](/reference/configuration/authorization#flows-id) declares a `sign-up` page;
- the user can sign up with a password — [`auth.by-password.enabled`](/reference/configuration/authorization#auth-by-password)
  — or with a [third-party provider](/reference/configuration/provider), at least one being configured.

Elsewhere the sign-in page is shown and nothing is refused. A user arriving with an
[invitation](/concepts/accounts/invitation) starts on the sign-up page whether or not the client sent `prompt=create`.

### Authentication methods

An end-user proves their identity with a password or through a third-party provider, either of which may be followed
by a [second factor](#multi-factor-authentication-mfa). Where the deployment enables them, they may also sign in with a
[passkey](#passkeys), a key their phone or computer keeps and unlocks with a fingerprint, their face or a PIN, which
proves who they are and stands for their second factor at once.

#### Identifier and password

The user proves who they are with a password, preceded by an **identifier** that says which account the password
belongs to. The identifier is not necessarily an email address: it is whichever [claims](/concepts/claims/) the
deployment lists in [`auth.identifier-claims`](/reference/configuration/authorization#auth) — an email address in most
deployments, but a username, an employee number or any other claim that singles out one person will do just as well.
Whatever they are, the same claims are collected at sign-up, so the user signs in with what they registered with.

A deployment may list more than one, and the user still types a **single value**: it is matched against every claim in
the list. With `identifier-claims: [email, phone_number]` the sign-in form still asks for one field, the address reaches
the account and so does the number, and which of the two matched is not remembered — the person who signed in with their
number is the person who signed in with their address. Because one typed value has to reach one account, that value
[belongs to a single account across the whole list](/concepts/claims/#identifier-claims) rather than within the claim it
was entered under.

Password authentication is off unless a deployment turns it on with
[`auth.by-password.enabled`](/reference/configuration/authorization#auth-by-password). The
[`mail` environment](/reference/configuration/environments) is a shortcut for the common case: it enables password
authentication, makes the email address the identifier, and turns on email validation, account merging and mail
sending, so it needs an SMTP server.

##### Choosing a password

A password the user chooses — when they sign up, or when they [reset a forgotten
one](#resetting-a-forgotten-password) — must be long enough: 15 characters at least as the `default` environment ships
it, or the minimum the deployment sets with
[`auth.by-password.min-length`](/reference/configuration/authorization#auth-by-password). A deployment may also set a
maximum with [`auth.by-password.max-length`](/reference/configuration/authorization#auth-by-password); there is none
otherwise. One set of rules holds for every application, since an account has one password wherever it signs in.

Length is the only rule. No digit, capital or symbol is asked for, as
[NIST SP 800-63B](https://pages.nist.gov/800-63-4/sp800-63b.html) recommends: such rules lead people to `Password1!`,
and add less strength than a few more characters would. SympAuthy departs from NIST twice: it does not check a password
against lists of breached or common passwords, which NIST also asks for, and it refuses a password that is empty or
made only of whitespace, whatever its length, since sign-in refuses one and the account could never be signed in to.
[Password rules](/reference/security#password-rules) says what each choice costs.

An accented letter can be typed two ways — as one character, or as a letter followed by an accent — and two devices
may not type it the same. SympAuthy puts every password into one form, Unicode NFC, before it checks or stores it, as
NIST asks, so the same text typed on another device is the same password. A password holding a character too recent
for the server to know, or more than 30 accents or marks stacked on one letter, is refused where it is chosen.

Length is counted per Unicode code point of that form, which is usually one per character the user sees, though many
emoji count more than once. Spaces count like any other character, and nothing is trimmed.

The flow's sign-up and new-password pages receive the rules from the
[Flow API](/reference/api/flow#password-rules), so they can show them before the user submits; a password that breaks
one is refused with a message giving the limit.

The rules are checked only when a password is chosen, never when the user signs in. A deployment that raises its
minimum locks nobody out: a password already set keeps working until its user replaces it. Nothing makes existing
users choose a new one, since a password changes only through a [reset](#resetting-a-forgotten-password).

#### Third-party providers

The user authenticates through an external service — such as Google — that SympAuthy trusts. This is often shown to
users as a "Sign in with Google" button.

When the user chooses this method:

1. SympAuthy redirects them to the provider's login page.
2. The user authenticates on the provider's side.
3. The provider confirms the authentication to SympAuthy and shares basic user information (name, email, etc.).
4. SympAuthy redirects the user back to the client application.

The user never shares their provider password with SympAuthy or with the client application.

##### Supported providers

SympAuthy ships with built-in configurations for the following providers, which can be enabled directly from their
Micronaut environment:

| Provider | Environment |
|----------|-------------|
| Google   | `google`    |
| Discord  | `discord`   |

Any other OAuth 2-compatible service can also be configured manually. OpenID Connect (OIDC) providers — such as
Google, Microsoft, Auth0, or Keycloak — can be configured with just an issuer URL and client credentials thanks to
[OIDC Discovery](/reference/configuration/provider#oidc-keys). Other OAuth2 providers require explicit endpoint URLs and claim
mappings via the [OAuth2 configuration](/reference/configuration/provider#oauth2-keys).

For the full list of options, refer to the [provider configuration](/reference/configuration/provider) section.
For providers with built-in presets, see the [well-known providers](/reference/well-known_providers) page.

##### Linking a provider to an existing account

Authenticating and registering are two of the three things a provider does. The third is being **added** to an account
that already exists: a user who signed up with an email and a password can link their Google account and afterwards use
either one. The link is made through an
[interactive flow](/concepts/authentication/interactive_flow#linking-a-third-party-provider) that an application or an administrator
starts on the user's behalf, or that a sign-in with the provider starts when
[account merging](#account-merging) finds the account it belongs to.

Because a link mints a **durable credential** for that account — from then on, whoever can authenticate with the
provider reaches the account — the flow first makes the user
[prove they still own it](/concepts/authentication/interactive_flow#proving-you-still-own-the-account). That is why linking asks a
user to sign in again even though they already are.

Linking is explicit: the user is told which provider is about to be attached and approves it, and the link is refused
if the provider identity already belongs to another account.

##### Account merging

A user may authenticate with multiple methods over time — for example, first with email and password, then later with
Google — while using the same email address for both.

When account merging is enabled, a sign-in with a provider that asserts the identifier claim values of an existing
account — its email address — leads to that account rather than to a new one, once the user has proved it is theirs.
Instead of being signed in, they are shown the sign-in page of that account, naming the provider about to be attached:
it offers only the account's own methods, its password, the providers already linked to it and its passkeys, with no
way to register or to reset a password, and asks for its second factor if one is enrolled, unless the user signed in
with a passkey. Once signed in, they go through the provider
a second time and it is [linked](#linking-a-provider-to-an-existing-account) to the account; the sign-in then carries on
as that account, and from then on either method reaches it. Signing in is the approval: a user who does not want the
provider attached leaves the flow instead. On the second trip the provider must return the identity they first signed
in with, and another account at that provider is refused until they come back with the right one.

The proof is the point. Without it, a provider that does not verify the addresses it asserts, or somebody who
registered an address belonging to someone else, would reach that person's account. Since an account is reached and
none is created, this works even where registration is closed.

Merging matches **every** configured identifier claim, not any one of them: the account asked for is the one holding
the same value for all of them. With `identifier-claims: [email, phone_number]`, a provider asserting a known address
but a different number is refused, as if merging were off — the address on its own does not name an account, and it
already belongs to one. Matching all of them is deliberate rather than an oversight: merging has to answer *one*
account instead of a choice between several.

When account merging is disabled, a provider sign-in asserting a value an existing account already holds is refused:
the user has an account and signs in with it. This behavior is controlled by the `auth.user-merging-enabled`
configuration key. Refer to the [configuration](/reference/configuration/authorization#auth) section for details.

##### A provider that asserts only some identifier claims

A provider asserts what it knows: Google carries an email address and no phone number. A deployment that configures
`identifier-claims: [email, phone_number]` therefore hands the provider a set it cannot fill, and the two things a
provider can then do with that partial set differ:

| The user is                                                                                        | What happens                                                                                                                         |
|----------------------------------------------------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------|
| **signing up** through the provider                                                                | Refused — creating an account needs every configured identifier claim, because those values are written onto the account being created. |
| **[linking](#linking-a-provider-to-an-existing-account)** the provider to an account they already have | Allowed — linking writes no claim, so what the provider asserts is the whole of what there is to check, and the link is refused if any of those values already belongs to another account. |

A deployment that configures more than one identifier claim alongside a provider that cannot assert them all therefore
has no working sign-up through that provider; users who already have an account can still link it. Listing a single
identifier claim — the common case — avoids the question entirely.

With [account merging](#account-merging) enabled, the server checks what it can of this when it starts, since a provider
sign-in must assert every identifier claim to find the account it belongs to: a provider configured with no way to
return one — an OAuth 2 provider with no [`user-info.paths`](/reference/configuration/provider#user-info-keys) entry
for it, or an OpenID Connect provider not asking for the scope that returns it — is refused at startup, leaving the
server [unready](/deploy/run/monitoring/conditions#on-health).

##### Reading what a provider asserts

A provider that answers with an ID token — a signed statement about the user it hands over at sign-in — has its claims
read from that token. That holds for an OAuth 2 provider too: its ID token is then read without checking its
signature, and its [`user-info.paths`](/reference/configuration/provider#user-info-keys) are not read. An OAuth 2
provider that answers without one is asked its [`user-info.url`](/reference/configuration/provider#user-info-keys),
and each claim is read from the field of that JSON answer its `user-info.paths` entry points to. An OpenID Connect
provider never is: one answering without an ID token is refused with `provider.user_info.not_configured`.

Both are read the same way:

| The provider sends                                                                                      | The claim                                                       |
|---------------------------------------------------------------------------------------------------------|-----------------------------------------------------------------|
| nothing, or `null`                                                                                      | is left empty: the provider did not assert it                   |
| for `email_verified` or `phone_number_verified`, anything but a JSON boolean, the string `"true"` included | is left empty                                                |
| for `birthdate`, anything but a date written `YYYY-MM-DD`, the year alone [OpenID Connect Core](https://openid.net/specs/openid-connect-core-1_0.html#StandardClaims) allows included | is left empty |
| for `updated_at`, anything but a JSON number of seconds since 1 January 1970 UTC, as OpenID Connect Core defines it | is left empty                                       |
| for any other claim, a string, a number or a boolean                                                    | holds it as text, so a `sub: $.id` path works against a numeric `id` |
| for any other claim, a list or an object                                                                | is left empty                                                   |

An ID token's `street_address`, `locality`, `region`, `postal_code` and `country` are read from its `address`
object. A `user-info.paths` entry ending in a function, such as `first()`, that finds nothing to compute from —
`first()` on an empty list — leaves its claim empty.

A claim left empty is one the provider did not assert. An empty [identifier claim](/concepts/claims/#identifier-claims)
refuses a sign-up through the provider, as [above](#a-provider-that-asserts-only-some-identifier-claims); any other is
left out. A provider's `email_verified` and `phone_number_verified` are read, but do not mark the user's email address
or phone number verified.

The provider's `sub` is the identifier it knows the user by, which SympAuthy recognises them by on every later sign-in
through it — not the `sub` of the tokens SympAuthy issues. Going through the provider is refused when no `sub` can be
read from what it sends: from an OpenID Connect provider's ID token missing one, or holding a list or an object there,
with `provider.openid_connect.invalid_id_token`, and otherwise with `provider.user_info.missing_subject`. The user is
sent to the flow's [error page](/reference/api/flow#_9-error-endpoint); an application that sent them through an
authorization request receives `access_denied` once they [leave it](/reference/api/flow#_7-cancel-endpoint). Trying
again fails the same way until the provider sends a `sub`, or the deployment's `user-info.paths.sub` points to one.

### Resetting a forgotten password

A user who forgot their password can reset it from the sign-in page, without leaving the application that sent them
there. They type the identifier they sign in with, then a code SympAuthy emails to their account, then a
[new password](#choosing-a-password); the sign-in then carries on as if they had signed in with that password, and they
are returned to the application signed in. The application sees nothing different from an ordinary sign-in.

A reset is the only way a password changes: a signed-in user cannot change a password they still know, and no
administrator can set one.

#### When it is offered

The sign-in page, and the sign-up page, offer the reset when all of these hold:

- the flow names the three pages a reset goes through: the [built-in interface](/concepts/authentication/interactive_flow) does,
  and a [custom one](/reference/configuration/authorization#flows-id) names them with `reset-password`,
  `reset-password-validate` and `reset-password-choose`;
- [mail](/reference/configuration/mail) is enabled, since the code travels by email;
- [password authentication](#identifier-and-password) is enabled.

It is never offered while a user is [proving they still own their
account](/concepts/authentication/interactive_flow#proving-you-still-own-the-account): that step is about an account already known.

#### What the user is sent

Whatever identifier the user types, they are taken to the same page asking for a code, so the page never says whether
an account exists. What differs is what reaches an inbox:

| The identifier typed belongs to                                                       | What is sent                                                     |
|---------------------------------------------------------------------------------------|------------------------------------------------------------------|
| an enabled account with a password and a verified email address                       | a code, to that address                                          |
| an enabled account with a verified email address but no password                      | a notice there, naming the providers the account signs in with  |
| no account, and is an email address (when `email` is an identifier claim)              | a notice to that address, saying no account uses it              |
| anything else — a disabled account, an account whose email address is not verified    | nothing                                                          |

The code always goes to the account's **verified** email address, even when the user typed a username or a phone
number: an address nobody proved may be a typo, and a code sent there would hand the account to its owner. A reset
gives no password to an account created through a [provider](#third-party-providers); the notice tells the user to
sign in with it instead.

A code that does not match, has expired, or was typed for an identifier no code was sent to is refused the same way,
and the user can try again. A new code can be asked for once
[`advanced.validation-code.resend-delay`](/reference/configuration/advanced#advanced-validation-code) has passed; the
same delay holds the user back from asking again for another identifier.

#### What a reset changes

The code proves the account the way a password does: it is the moment the user
[authenticated](/concepts/grants/tokens#when-the-user-authenticated), and a [second factor](#multi-factor-authentication-mfa)
the account is enrolled in is still asked for after the new password is chosen.

Nothing changes until the whole sign-in completes. Then:

- the new password becomes the account's only password; the old one stops working;
- every [grant](/concepts/grants/grant#what-takes-a-grant-out-of-service) opened by signing in with the old password is
  revoked, which signs the user out of the applications it reached; grants opened through a provider are not touched;
- the account's verified email address is told its password was changed.

A user who abandons the sign-in after typing the code — at the second factor, say — leaves the account exactly as it
was. A sign-in in another browser that proved the old password before the reset completed fails rather than open a
grant, and its user is asked to sign in again with the new password.

### Multi-factor authentication (MFA)

After proving their identity with a password or a provider, a user can be asked to complete an additional verification
step — multi-factor authentication. This adds a second layer of security by requiring something the user *has* (a
device) on top of something they *know* (a password) or *trust* (a provider).

SympAuthy offers [TOTP](#totp) and [passkeys](#passkeys) as second factors, each enabled on its own. These
configuration keys control MFA behavior:

- `mfa.totp.enabled` — enables TOTP as an available MFA method.
- `mfa.passkey.enabled` — enables passkeys, as an MFA method and as a way to sign in.
- `mfa.required` — when `true`, every user must complete MFA before the flow can proceed. When `false`, a user who has
  not enrolled is offered enrollment only right after signing up, and may skip it; users who have already enrolled in
  an MFA method must complete it.

A user who has not enrolled goes through an **enrollment**: at their next sign-in when MFA is required, and only right
after signing up when it is optional. Where more than one method their browser can use is enabled, or the enrollment
may be skipped, they pick one on a selection screen first, then set it up. Once they have set one up, the selection
screen comes back right away, in the same flow, with the methods left, and they may skip it even when MFA is required, since the account now has a second factor. On subsequent
sign-ins, they are presented with a **challenge**, which they answer with any method they hold.

Enrollment does not have to wait for the user's next sign-in. An application can start one on its own from an
account-settings or security screen ([Client API](/reference/api/client#start-mfa-enrollment)), and so can an
administrator ([Admin API](/reference/api/admin#start-mfa-enrollment)). The user is sent to an
[interactive flow](/concepts/authentication/interactive_flow#an-action-started-on-the-user-s-behalf) that asks them to approve the
action and then walks them through the TOTP enrollment screen. An enrollment started this way cannot be skipped, and
offers TOTP alone, never a passkey: the link may be opened by someone other than the user, and while a TOTP they set up
is useless to them without the password, a passkey would let them sign in on its own. It cannot be started while TOTP
is disabled.

For a step-by-step description of how MFA fits into the authentication flow, see
[How an Interactive Flow Works](/concepts/authentication/interactive_flow). Refer to the
[configuration](/reference/configuration/authorization#mfa) section for the full list of MFA options.

#### TOTP

SympAuthy supports **TOTP** (Time-based One-Time Password, [RFC 6238](https://datatracker.ietf.org/doc/html/rfc6238))
as an MFA method. The user registers a TOTP secret with an authenticator app — such as Google Authenticator or Authy —
and then enters a 6-digit code generated by that app each time they sign in. To enroll, they scan a QR code (or enter
a secret manually), then confirm the setup by entering a first valid code.

#### Passkeys

A **passkey** is a credential the user's device keeps — a phone, a computer, a security key — and unlocks with a
fingerprint, their face or a PIN. It follows the [WebAuthn](https://www.w3.org/TR/webauthn-3/) standard browsers
implement: the device proves it holds the passkey without the secret ever leaving it, so there is nothing to type,
phish or leak from SympAuthy's database.

A passkey is both a second factor and a way to sign in:

- **As a second factor.** After a password or a provider sign-in, the user answers the challenge by unlocking a passkey
  of their account instead of typing a TOTP code.
- **As a way to sign in.** The sign-in page offers the passkeys the browser holds for this server before anything is
  typed, and the passkey says which account it belongs to. Unlocking it proves the account and the second factor at
  once — the device held, and the fingerprint, face or PIN unlocking it — so no challenge follows, even where the
  account also holds TOTP and MFA is required.

A user registers a passkey only in the flow where their account enrolls its first second factor — right after
signing up, or at a sign-in where MFA is required and the account has none — either as that factor, or on the
selection screen that comes back once the first one is set up. An account that already holds a second factor cannot
add a passkey, so an account holds at most one, and one signing in while MFA is optional is never offered one. Turning
passkeys on for an existing deployment therefore reaches new accounts, and accounts with no second factor while MFA is
required. No account is created with a passkey alone, and a user cannot list or remove their own passkeys: an
administrator removes one through the [Admin API](/reference/api/admin#revoke-mfa-method).

##### The domain a passkey belongs to

A passkey is created for one domain, [`mfa.passkey.rp-id`](/reference/configuration/authorization#mfa) — by default the
host of [`urls.root`](/reference/configuration/#urls) — and the browser offers it only on a page of that domain or of a
subdomain of it. Every page a passkey is used on, the sign-in page included, must therefore be served from there, and
a configuration that does otherwise is refused at startup, leaving the server [unready](/deploy/run/monitoring/conditions#on-health). A passkey registered on the pages of one
[configured flow](/reference/configuration/authorization#flows-id) signs in on the pages of any other. Browsers use
passkeys only on `https://` pages and on `localhost`, and never for an IP address in place of a domain.

Changing the domain leaves every passkey already registered unusable, as the browser no longer offers them. While
`rp-id` is not set, moving SympAuthy to another host in `urls.root` changes it too: setting `rp-id` to the parent
domain, such as `example.com`, before passkeys are registered keeps them across such a move and shares them between
`login.example.com` and `auth.example.com`. An account whose only second factor is a passkey still counts as enrolled
in it, so after a change it is asked for a passkey no browser offers, and the user cannot sign in until an
administrator [removes it](#removing-a-passkey).

Turning passkeys off keeps them but accepts none: an account whose only second factor is a passkey then counts as
enrolled in none, so it signs in with its password alone while MFA is optional, and is asked to enroll another factor
at its next sign-in while MFA is required. Turning passkeys back on makes every one usable again.

##### A browser that cannot use one

Some browsers cannot use a passkey. The sign-in pages
[tell SympAuthy so](/reference/api/flow#saying-the-browser-cannot-use-a-passkey) once per flow, and the browser is then
offered none: the sign-in page offers no passkey, and the selection screens list none. What the account holds is
unchanged, since the user may use their passkey from another device:

- an account whose only second factor is a passkey cannot pass its challenge in that browser, and the flow fails,
  asking the user to try again from another browser or device;
- an enrollment MFA requires, where passkeys are the only method enabled, fails the same way;
- an optional enrollment with nothing left to offer is skipped, as if the user had skipped it;
- proving an account again before a provider is linked to it, as [account merging](#account-merging) asks, fails
  where the account has no password and no provider linked to it, its passkey being its only way in.

##### Removing a passkey

An administrator removes a passkey — a lost phone, a stolen security key — through the
[Admin API](/reference/api/admin#revoke-mfa-method). Removing it also revokes every
[grant](/concepts/grants/grant#what-takes-a-grant-out-of-service) opened by signing in with it, which signs the user out of
the applications it reached, so that whoever holds the device loses them too. A grant opened with a password or a
provider, whose challenge the passkey answered, is not touched: whoever holds the device still lacks the password.
Where the password may be known too, revoke the user's grants through the
[Admin API](/reference/api/admin#revoke-grants) as well.

## Service account authentication

A service account is used by a non-interactive service — such as a background job or a micro-service — that needs to
authenticate itself to access protected resources, without any human user involved.

Service accounts authenticate using their client credentials (a client ID and a client secret) and receive a token that
grants them the requested access.

For setup details, see the [Client](/concepts/clients/client) page.