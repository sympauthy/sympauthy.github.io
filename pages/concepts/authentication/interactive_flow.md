# How an Interactive Flow Works

An interactive flow is the sequence of steps a user goes through in an authentication interface — the one SympAuthy
ships with, or a custom one built on the [Flow API](/reference/api/flow). This page explains the concepts behind that
sequence and how the different parts fit together.

## What is an interactive flow?

A flow runs one **type**: what the user came to do, something that can only be settled with them in person, in a
browser, because only they can settle it. Signing a user in for an application is the most common type, but it is not
the only one. The user gets there through **steps**, each one page: signing in, giving the information the application
needs, checking a second factor.

When a client application (a website, a mobile app, etc.) needs to authenticate a user, it redirects them to the
authorization server, which then presents an authentication interface to the user. That flow runs the sign-in type,
through the steps it needs. The steps are not a fixed list: the server can add more while the flow runs — approving an
action, then signing in to prove ownership of the account, then a second factor, then the provider, all in one visit —
and the user can add some too, by asking to reset their password from the sign-in page. Every type and step is listed
under [Types and steps](#types-and-steps).

SympAuthy ships with a built-in authentication UI that is used by default. It handles all the steps described on this
page out of the box, so no additional setup is required to get a working authentication experience.

Its name, images and colours can be changed from the configuration: see [Branding](/concepts/branding). If the
built-in interface still does not fit the needs of your application — for example, because you want a different layout
— you can replace it with your own custom UI. This is done by configuring the `flows.<id>` key in the
[configuration](/reference/configuration/authorization#flows-id) to point to your own pages instead of the built-in one. A custom UI can still
[link the brand](/reference/branding_assets#in-a-custom-ui).

A custom UI communicates with the [Flow API](/reference/api/flow) to guide the user through
the flow step by step. The Flow API drives the experience: after each action the user takes, the server tells the
UI which screen to show next. The UI never decides on its own what comes after — it always follows the server's
instructions. That rule is what allows one interface to serve every type of flow: the UI does not have to know why it
is showing a screen, only which screen the server pointed it at.

### Types and steps

A **type** is what a flow is for. Whoever starts the flow decides it, and it never changes:

- **signing a user in** so a client application can act on their behalf, started by the application's authorization
  request;
- **setting up a second factor**, started by an application or an administrator
  [on the user's behalf](#an-action-started-on-the-user-s-behalf);
- **linking a third-party provider** to an account that already exists, started the same way.

A **step** is one page the user goes through on the way. Signing in, signing up and giving claims are steps any type
can list. So are approving an action, proving the account again, a second factor and a password reset: a type lists
them where it always needs them — setting up a second factor starts with approving it — and the server or the user
adds them where something on the way calls for them. Work that spans two pages is two steps: giving claims, then
validating them; picking a second factor, then answering it. A password reset is three: asking for one, typing the
code, choosing the new password.

A flow stands on one step at a time: the first one the user has yet to complete. Operators read the type and the
steps of every flow in flight on the [admin API](/reference/api/admin#interactive-flow-session-management), and count
them in the [metrics](/deploy/run/monitoring/metrics#interactive-flow).

## The session state

When the user arrives on the authentication page, the URL contains a `state` token. This token identifies the ongoing
flow session and must be passed along with every subsequent call. It is what allows the server to keep track of
where this particular user is in the flow and what has already been completed.

The token is in the URL whichever way the flow was started — whether the user landed there because an application
redirected them to sign in, or because an application or an administrator
[started an action on their behalf](#an-action-started-on-the-user-s-behalf) and handed them the resulting link.

## How the flow progresses

Each step in the flow ends with the server returning a pointer to the next step. The UI simply follows those pointers
until it reaches the end of the flow.

Those pointers come from the flow's steps: its type starts it with the steps it needs, and a step can pull further
ones in behind it. A gate always runs before the thing it protects — [proving ownership of the
account](#proving-you-still-own-the-account) comes before a provider is linked, and if that account has a second factor
enrolled, the challenge for it is added too. A sign-in can gain both: one with a provider that turns out to belong to an
existing account is [followed by a proof and a link](#linking-a-third-party-provider). So the number of screens ahead of
the user is not settled when the flow starts, and the application that started the flow does not get to say what they
are.

Some steps can be skipped automatically. For instance, if the user signed in via a third-party provider that already
supplied their email address, there is nothing to collect — the server skips straight past the claim collection screen.
The UI does not need any logic to decide this: it just follows the pointer and ends up at the right place.

The user leaves that order only by a way the page they stand on offers: a link it offers while its step is still
open, such as "Create an account" on the sign-in page, or its way [back to the step
before](#going-back-to-the-step-before). The [Flow API](/reference/api/flow#the-step-the-session-stands-on) lists the
links. Any other page opened out of order — a stale tab, a form submitted twice, a page the browser's Back button
shows again — sends them to the step they stand on, and what was sent from the wrong page is not applied: a password
typed there is not checked, a code is not sent.

### Going back to the step before

Most pages offer the user a way back to the step before. Going back undoes what they did on that step, and shows them
its page again: the account they signed in to, the approval they gave, the second factor they passed, the scopes they
accepted on the consent page, the password reset they asked for. What that action brought into the flow goes with it — the second factor a sign-in called for,
the [proof and the link](#linking-a-third-party-provider) a provider sign-in added when it met an existing account —
and what the next action calls for is worked out afresh. A step the user did nothing on, such as a choice of second
factor that was never shown because there was only one, or an optional enrollment skipped because the browser could
use none of its methods, is passed over.

Going back past a sign-up deletes the account it created, and the user can sign up again with the same identifier.
What the user gave on the claims page stays on the account: going back to that page shows it filled in, to be
submitted again.

No way back is offered:

- **On the first step of the flow.** Before it there is only whoever started the flow, and
  [leaving](#cancelling-the-flow) is the way back to them.
- **Between the sign-in, the sign-up and the password reset reached from either of them.** They are a choice between
  ways in, and each page links to the others.
- **Past a change to the account**: a second factor enrolled, or a provider linked. Undoing either is not a page's way
  back; a user who wants out cancels.

Going back never changes the account a flow started [on the user's
behalf](#an-action-started-on-the-user-s-behalf) is for. A way back sent from a page the flow has since left — a
second tab, or a click sent twice — undoes nothing, and the user is sent to the step they stand on. A custom UI is
handed the way back by the [Flow API](/reference/api/flow#going-back).

## The steps of a sign-in

Signing a user in for an application is the type most flows run, and these are its steps. They are presented in the
order a sign-in runs through them, but that order belongs to this type rather than to flows in general: another type
lists different steps, in a different order, and may add more once the flow is already running.

### Loading the sign-in options

Before showing anything, the UI asks the server what the current step offers. Each step describes itself rather than
relying on one global configuration call: the sign-in screen advertises whether password sign-in is enabled, which
third-party providers (Google, GitHub, etc.) are configured, and whether new users can register. The later steps do the
same — the sign-up screen lists the information to collect, and the multi-factor step decides which verification to
show.

The UI uses this information to decide which buttons and forms to display. An instance with only Google sign-in
configured will not show a password form.

### Authenticating the user

The user chooses how they want to authenticate, among the options the configuration offers. A user who arrives with
an [invitation](/concepts/accounts/invitation) starts at signing up rather than signing in:

**Sign in with a password** — The user provides the identifier they registered with (typically their email address) and
their password. If the credentials are valid, the flow moves to the next step.

**Create a new account** — The user provides a password and the basic information required to create an account (e.g.
their email address). An identifier the [invitation](/concepts/accounts/invitation#proposing-a-pre-assigned-value) proposes is
pre-filled, and the user may keep it or type another. Once the account is created, the flow continues. The sign-up
screen also offers the third-party providers to sign up with, and the password reset for a user who already holds an
account. The sign-in screen links to the sign-up screen only where the sign-up screen offers a way to sign up, and a
client can open the flow on it with [`prompt=create`](/concepts/authentication/#sending-the-user-to-sign-up).

**Sign in with a third-party provider** — The user is redirected to an external service (such as Google) to authenticate
there. Once they return, the flow resumes automatically from where it left off.

**Sign in with a passkey** — Where [passkeys](/concepts/authentication/#passkeys) are enabled, the browser offers the
passkeys it holds for the server before anything is typed, and the user unlocks one. The passkey names the account and
passes its second factor too, so the flow goes on past the multi-factor step.

**Reset a forgotten password** — The user types their identifier, then the code emailed to their account, then a new
password, each on a screen of its own. They are then signed in, and the flow continues as after a password sign-in. See
[Resetting a forgotten password](/concepts/authentication/#resetting-a-forgotten-password).

### Multi-factor authentication (optional)

Right after the sign-in or the sign-up that settled the account, the server may require an additional verification
step if multi-factor authentication (MFA) is enabled. It comes before anything else the flow asks: the information
collected next shows and changes what the account holds, so a user who has its password but not its second factor
neither sees nor changes it. The server decides what happens next based on the MFA configuration, the user's
enrollment state, and whether the account was created in this flow:

- If no MFA method is enabled, or the user signed in with a [passkey](/concepts/authentication/#passkeys), this step is
  **skipped automatically**.
- If the user has already enrolled in an MFA method, they are **challenged** — regardless of whether MFA is required or
  optional — and the challenge cannot be skipped. With exactly one method they can use, they are **redirected directly
  to its challenge screen**, where they enter the code from their authenticator app or unlock their passkey; with more
  than one, a **method selection screen** lets them pick which one to answer.
- If MFA is required and the user has not yet enrolled, they are shown an **enrollment screen**, which cannot be
  skipped: the one method their browser can use, or a method selection screen with no option to skip when there are
  several. For TOTP, this means scanning a QR code with an authenticator app and confirming the setup by entering a
  first valid code; for a passkey, creating one on their device.
- If MFA is optional and the user has not enrolled, enrollment is offered only **right after a sign-up** — with a
  password or with a third-party provider — on a **method selection screen** with the option to skip. An existing account signing in with no method enrolled is not asked to enroll: the flow goes straight on to
  the next step. Such a user enrolls when an application or an administrator
  [starts an enrollment on their behalf](#an-action-started-on-the-user-s-behalf), which offers TOTP alone, never a
  passkey.

As with every other step, the UI does not decide which screen to show — it follows the pointer returned by the server.
The [Flow API](/reference/api/flow#_4-mfa-endpoints) lists which screen the server points to in each case.

#### Adding a second method right after the first

Right after the user enrolls one method, in the same flow, the method selection screen comes back with the methods
they have not enrolled, and the option to skip — even when MFA is required, since the account now has a second factor.
A user who set up an authenticator app can add a passkey there, and the other way round. A later sign-in does not
offer it again: it only challenges the account.

#### A browser that cannot use a passkey

The UI [tells the server](/reference/api/flow#saying-the-browser-cannot-use-a-passkey) once per flow whether its
browser can use a passkey, and where it cannot, the sign-in page and
the selection screens offer none. A user whose only second factor is a passkey cannot go on in that browser, and the
flow fails — [Authentication](/concepts/authentication/#a-browser-that-cannot-use-one) says what else changes.

### Consenting to share information (optional)

Once the user is known, the application may need their [consent](/concepts/authorization/consent) to read some of their
information — their profile, their email address. The user is shown a page listing what the application asks for, and
accepts all of it or leaves the flow, which sends them back to the application with nothing shared.

The page is shown only where the user [is asked](/concepts/authorization/consent#when-the-end-user-is-asked) — always for a
[third-party](/concepts/clients/client#first-party-and-third-party-clients) application, and for one of the deployment's own
where its audience asks — and lists only what they have not accepted before. An application asking with
[`prompt=consent`](/concepts/authorization/consent#prompt-consent) is shown it whatever its kind, with everything it asks for.
Otherwise this step is skipped.

### Collecting additional information (optional)

After authentication (and MFA and consent, if applicable), the server may still need information about the user that wasn't provided
during sign-up or wasn't available from the third-party provider. The user is presented with a form to fill in the
missing details.

If the third-party provider already supplied some of this information (for example, a name or a profile picture URL),
the form is pre-filled with those values so the user just has to confirm them. A value the
[invitation](/concepts/accounts/invitation#proposing-a-pre-assigned-value) the user signed up with proposes is pre-filled
the same way, and the account holds it only once the user has submitted the form.

If no additional information is needed, this step is skipped entirely. It is shown whenever an invitation proposes a
value the user has not answered yet, even when nothing it asks for is required.

### Verifying the user's contact details (optional)

Some pieces of information must be verified before they can be trusted. A common example is an email address: the server
sends a one-time code to that address, and the user must enter it to prove they have access to it.

If the configuration requires this kind of verification, the user is shown a screen where they can enter the code they
received. They can also request a new code if they did not receive the first one. A code proves the address it was
sent to and no other: a user who changes their email address before entering it is sent a code for the new one, and
the old code no longer works.

If no verification is required (for instance because the email was already confirmed by a trusted third-party provider),
this step is skipped.

### Returning to the application

Once all required steps have been completed, the user is redirected back to the client application. The client
application receives an authorization code that it exchanges for tokens to access the user's account.

From the user's perspective, they are simply sent back to wherever they came from, now signed in.

A flow that an application or an administrator started on the user's behalf ends differently: no authorization code is
issued, and the user is returned to a page the application declares.

## An action started on the user's behalf

Not every flow begins with an application asking someone to sign in. An application can start one for a user who is
already signed into it — "add a second factor", "connect your Google account", offered from an account-settings or
security screen — and so can an administrator, from an admin dashboard or during a support interaction. In both cases
the initiator receives a link and sends the user to it; the flow opens there rather than on a sign-in page, and the
user is already identified.

What the user meets first is a **confirmation**: a screen naming the action and saying who asked for it. When an
application started it, that application is named. When an administrator started it, the screen says an administrator
did — an administrator is identified as such, never dressed up as an application.

From there the user either approves, and the flow continues into whatever steps the action needs, or declines. Declining
is a [cancellation](#cancelling-the-flow), not an error: nothing went wrong, the user simply chose not to go ahead.

Such a flow does not end with an authorization code. It ends by returning the user to a page of the application —
typically the screen they came from — whether they completed it or declined it. If it fails, the user is shown the
error page first, which offers them the way back to that page. The application declares the pages it may be returned
to in its [configuration](/reference/configuration/client), and the request starting the flow may only pick one of
those, so every such flow has somewhere to return to; when an administrator started it, the user returns to the
application the administrator named. The page is
[told which action the user is coming back from](/reference/api/client#returning-to-the-client) and, when it did not
complete, why, so it can say so.

Two actions can be started this way today: enrolling in
[multi-factor authentication](/concepts/authentication/#multi-factor-authentication-mfa), and
[linking a third-party provider](#linking-a-third-party-provider). Note that an enrollment started this way cannot be
skipped, even when MFA is optional, unlike the enrollment offered right after a sign-up, and that it offers TOTP alone:
a passkey is never enrolled through it.

## Proving you still own the account

Some actions are too consequential to run on the strength of "this browser signed in a while ago", or of a provider
asserting an email address. Before them, the server inserts a **re-authentication** step: the user signs in, on the
screen they already know, to prove they control the account.

It looks like a sign-in, but it confirms rather than establishes — the account is named before the step runs, and the
step cannot change it:

- **Only that account's own methods are offered** — its password if it has one, the providers already linked to it,
  and its [passkeys](/concepts/authentication/#passkeys) if it holds any. Nothing else appears.
- **There is no way to register.** The "create an account" link is absent, because creating an account would be
  answering a different question.
- **Authenticating as a different account is refused.** Valid credentials belonging to somebody else do not switch the
  flow over to that account: they are rejected on the same screen, like a wrong password, and the user can try again as
  the right one.
- **A second factor is asked for again** when the account has one enrolled, so the proof is at least as strong as an
  ordinary sign-in to that account. A passkey passes it at once, as it does at sign-in.

Users are asked for this while they are already signed in, or just after signing in with a provider, which is
surprising unless it is explained: an interface should say that the action ahead is one only the account holder should
be able to take.

## Linking a third-party provider

A [third-party provider](/concepts/authentication/#third-party-providers) is normally a way to sign in, or a way to
register. It is also a way to add a sign-in method to an account that already exists. The user authorizes Google,
Discord or whichever provider exactly as they would when signing in with it, but the outcome is a **link** to the
account they already have, not a sign-in and not a new account. From then on, that provider is another way into the
same account.

A link is always preceded by [proof that the user still owns the account](#proving-you-still-own-the-account), because
it mints a durable credential: from that point on, anyone who can authenticate with that provider reaches the account.
When an application or an administrator started the link, the [confirmation](#an-action-started-on-the-user-s-behalf)
comes first as well — so a single visit can run confirmation, then sign-in, then a second factor, then the provider,
before returning the user to the application.

A link also starts on its own, in the middle of a sign-in, where
[account merging](/concepts/authentication/#account-merging) is enabled and the user signs in with a provider whose
identifier claims belong to an existing account. There is no confirmation then: the sign-in step names the provider
about to be linked, signing in to the account is the approval, and leaving the flow the refusal; going back drops the
link and returns the user to the sign-in, to sign in another way. The user goes through
the provider a second time, and it must return the identity they first signed in with — another account at that
provider is refused, and they can try again with the right one. The sign-in then carries on as that account.

Linking can fail, and when it does it fails outright. If the provider identity the user authorized — or an
[identifier claim](/concepts/claims/) it carries, such as an email address — already belongs to a different account,
the link is refused and the flow ends without it. Nothing is merged and nothing is moved: the user keeps the two
separate accounts they had.

## Cancelling the flow

A user does not have to see the flow through to the end. SympAuthy gives every page of a flow a way out, for the
interface to show as a link — "Cancel" on the sign-in page, for example, or "Back to the application" on the error
page — and the user can deliberately abandon the flow from any page that shows it. A custom UI is handed that link on
every step by the [Flow API](/reference/api/flow#leaving-the-flow), and must show it for its users to have a way out.
This is different from an error: nothing went wrong, the user simply chose to stop.

Where the user ends up depends on how the flow was started:

- **A sign-in requested by an application** — the user is sent back to the application that asked them to authenticate,
  which is told that the user declined. No authorization code is issued, so the application does not gain access to the
  user's account. This is the standard way to report that a user backed out of signing in.
- **[An action started on the user's behalf](#an-action-started-on-the-user-s-behalf)** — for example, enrolling in
  [multi-factor authentication](/concepts/authentication/#multi-factor-authentication-mfa) from an account-settings
  screen. Here the user is returned to the page the application declares, which is told the user left. Declining the
  confirmation that opens such a flow is a cancellation of this kind.

A user leaving a flow that has already ended — from the error page of a failed flow, or a tab left open after it
completed — changes nothing about how it ended; they are only sent back. Two sign-ins offer no way out:

- **A sign-in that has already completed**: the application already received its authorization code, and there is
  nothing left to cancel.
- **A sign-in whose request named nowhere the user may be sent back to** — from an application SympAuthy does not
  know, or asking to return to an address the application did not declare. Sending the user there could hand them to
  anyone, so they stay on the error page.

## Error handling

If the user makes a mistake at any step — entering a wrong password, typing an incorrect verification code — they
receive an error message on the same screen and can try again. The session remains active and the flow does not restart.

In more serious situations (for example if the session has expired, the password the user signed in with was
[reset](/concepts/authentication/#resetting-a-forgotten-password) elsewhere before the flow completed, or the passkey
they signed in with was [removed](/concepts/authentication/#removing-a-passkey) meanwhile), the user is
automatically redirected to an error page. The flow must then be restarted from the beginning. A session expires once
[`auth.interactive-flow.expiration`](/reference/configuration/authorization#auth-interactive-flow) has passed since it
started, 30 minutes by default.
