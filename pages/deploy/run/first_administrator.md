# Sign in as the first administrator

The admin console, served by SympAuthy under `/admin`, is where you look up users, their grants and their consents,
and invite people. Nobody can sign up to it: the first administrator comes in through an invitation the server
creates and writes in its log. This guide turns the console on, finds that invitation, and signs you in.

## Before you start

You need:

- SympAuthy running at its public URL, with [`urls.root`](/reference/configuration/#urls) set to it: the invitation
  is a link built from it;
- a way for a person to sign up, such as a password with their email address, which [the production
  checklist](/deploy/production/checklist#_4-give-your-users-a-way-to-sign-in) has you choose;
- access to the server's log.

## 1. Turn on the admin environment

Add `admin` to the `MICRONAUT_ENVIRONMENTS` environment variable, beside `default`:

```
MICRONAUT_ENVIRONMENTS=default,admin
```

The `admin` [environment](/reference/configuration/environments) turns on the console and the
[Admin API](/reference/api/admin) it calls, registers the console as a client, and declares the invitation
`first-admin`, which makes whoever accepts it an administrator. [Admin](/reference/configuration/admin) lists the keys
it sets.

## 2. Find the invitation in the log

At startup, while nobody has signed in to the console yet, the server creates the invitation and logs the link that
accepts it:

```
INFO  c.s.b.i.BootstrapInvitationManager - Bootstrap invitation 'first-admin' created for audience 'admin'. Registration URL: https://auth.example.com/admin/register?invitation_token=<token>
```

**Each start creates a new invitation, and revokes the one before.** Use the link of the latest start; if you cannot
find it, restart the server to get another. [Invitation](/reference/configuration/invitation#startup-behavior) says
when the server stops creating it.

**The link is a secret until you use it.** Whoever opens it first becomes an administrator, so do it right after the
start, and keep the log where only administrators read it. Unused, the invitation expires after
[`advanced.invitation.default-expiration`](/reference/configuration/advanced), seven days unless you changed it.

## 3. Create your account

Open the link in your browser: the console's sign-up page shows with the invitation's code filled in. Choose
**Sign up**, then create your account with the identifier and password you will sign in with. The account is created
with the administrator's rights the invitation carries.

## 4. Check that you are an administrator

Once your account is created, the browser lands in the console, on its list of users, and you are in it. Later, sign
in at `https://auth.example.com/admin`.

Restart the server: its log now says the invitation is skipped, since an administrator has signed in:

```
INFO  c.s.b.i.BootstrapInvitationManager - Bootstrap invitation 'first-admin': skipping — 1 user(s) already consented for audience 'admin'.
```

The next administrators are invited from the console itself, as [Invitation](/concepts/accounts/invitation) explains.
