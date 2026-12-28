# Claims

A **claim** is a piece of information this authorization server holds about a person — their name, their
email address, a subscription tier, a score a backend computed. When a [client](/concepts/clients/client) — an
application that signs its users in through this server — needs to know something
about the person who just signed in, it reads it from the claims SympAuthy provides.

SympAuthy acts as a central repository for these claims: a value is held once, and every client sharing
the same authorization server reads it without asking the person again.

A deployment answers these questions about every claim it declares:

- **Whose is the value?** The person's, or an application's. That is
  [the kind of the claim](/concepts/claims/kinds), and it decides who may write it.
- **Who may read and write it?** The claim's access control list, party by party and direction by
  direction — [claim access control](/concepts/claims/access).
- **What can the value be?** A date, an email address, a whole number, a JSON document — that is
  [what a claim can hold](#what-a-claim-can-hold) below, and it decides which values are accepted.
- **How is it presented to the person?** Under a heading of the sign-in pages, which is its
  [group](#claim-groups) below.
- **Where does the value travel?** The tokens and endpoints that carry it, which is
  [where a claim is exposed](#where-a-claim-is-exposed) below.

## Standard and custom claim names

Out of the box, SympAuthy supports every claim standardized in the
[OpenID Connect specification](https://openid.net/specs/openid-connect-core-1_0.html#StandardClaims) —
`name`, `email`, `phone_number`, `birthdate`, `locale` and the rest. Because they follow a shared
specification, any OpenID Connect-compatible library understands them with no integration work on your
part. They ship disabled: a deployment enables the ones its applications ask for.

Where the specification covers nothing you need, declare a claim of your own — a subscription plan, an
internal role, a `discord_id` — and centralize it between the clients of this authorization server the
same way.

This is a claim's **origin**, which the [Admin API](/reference/api/admin) publishes as `openid` or
`custom`. It says nothing about [whose the value is](/concepts/claims/kinds#the-kind-is-not-the-origin):
a claim of your own can be the person's, and a standard-named one can be an application's.

## Identifier claims

Any enabled claim a deployment lists in [`auth.identifier-claims`](/reference/configuration/authorization#auth) becomes
an **identifier claim** — one of the values a person
[signs in with](/concepts/authentication/#identifier-and-password). An email address is the usual choice, but a
username, an employee number or any other claim that singles out one person does the job as well. These claims are
collected at sign-up, and an account keeps them.

An identifier claim is a [personal claim](/concepts/claims/kinds#a-personal-claim), because it is what the
account signs in with and nobody but the person ever types it. Declaring one an application's is refused at
startup, and no client writes one whatever its scopes.

A user signs in with **any one** of them, never with all of them at once: a single typed value is matched against every
claim in the list. That is what makes the uniqueness rule span the list rather than each claim in it — **a value belongs
to one account across the whole set of identifier claims, not within the claim it was entered under.** With
`identifier-claims: [email, preferred_username]`, no account may take as its username a value another account already
holds as its email address, or the other way round; sign-up refuses it, exactly as it refuses an email address somebody
else has registered.

The rule is not tidiness, and what it keeps out is worth spelling out. Let one account hold `email = a` and
`preferred_username = b`, and another hold `email = b` and `preferred_username = a`. Neither account is malformed on its
own — but a login is one value matched against every claim, so typing `a` matches a row of each. The server resolves to
one of them, and the person who owns `a` has their password checked against an account that is not theirs.

One account holding a single value under two of its **own** identifier claims — its address as its username as well — is
a different thing, and it is allowed: both rows name that account, so the login reaches it whichever one matched.

Only completed sign-ups hold a value, though: an
[abandoned one leaves its identifier claims free](/concepts/accounts/end-user_management#a-sign-up-counts-only-once-the-flow-completes).

## What a claim can hold

Every claim has a **type**, which decides what its value can be. A value that does not fit is
[refused when it is written](/reference/api/client#update-user-claims), whoever writes it. The OpenID Connect claims
come with their type; a claim of your own declares one in its [`type`](/reference/configuration/claim#claims-id-type).

| Type           | A value is                                                                            | A client reads it as | Can be an identifier claim |
|----------------|---------------------------------------------------------------------------------------|----------------------|----------------------------|
| `boolean`      | `true` or `false`, in any letter case                                                 | a boolean            | No                         |
| `date`         | a calendar date written `YYYY-MM-DD`, such as `1990-01-15`                            | a string             | No                         |
| `email`        | an email address, checked only for one `@` between two non-empty parts                | a string             | Yes                        |
| `json`         | a JSON object, such as `{"theme": "dark"}` — see [below](#a-document-as-a-claim)      | an object            | No                         |
| `locale`       | a language, as a [BCP 47](https://www.rfc-editor.org/info/bcp47) tag whose language is a two- or three-letter code, such as `fr` or `en-US`. It is stored in the form the standard makes canonical: `en-us` as `en-US`, and `iw` as `he` | a string | No |
| `number`       | a whole number from −9,223,372,036,854,775,808 to 9,223,372,036,854,775,807; `42.0` is read as `42` | a number | Yes                     |
| `phone-number` | a phone number in E.164 form: `+` and up to 15 digits, such as `+15551234567`         | a string             | Yes                        |
| `string`       | any text                                                                              | a string             | Yes                        |
| `timezone`     | an [IANA time zone](https://www.iana.org/time-zones) name such as `Europe/Paris`, or an offset such as `+01:00` | a string | No              |

Spaces around a text value are removed before it is checked, and a blank one clears the claim. A date, a time
zone or a language is shared by everyone who has it, so only the types a person is known by can be an
[identifier claim](#identifier-claims): naming any other in
[`auth.identifier-claims`](/reference/configuration/authorization#auth) is refused at startup, leaving the server
[unready](/deploy/run/monitoring/conditions#on-health).

### A document as a claim

A `json` claim keeps what no other type models — an application's preferences for the person, say — as a whole
JSON object, stored and published as written and never looked inside: no [expression](/reference/expressions/)
reads a field of it, and no [search of the users](/reference/api/admin#list-users) reaches into it. Nothing can
type one in during sign-in, so a client writes it through the [Client API](/reference/api/client#update-user-claims),
the person's own application with their token, or an [invitation](/concepts/accounts/invitation) presets it — usually as
an [application claim](/concepts/claims/kinds#an-application-claim). Each write replaces the whole document,
capped by [`max-size`](/reference/configuration/claim#claims-id), 8 KiB by default, and a document
[in a token](/concepts/grants/tokens#id-token) travels with every request that token authorizes.

## Claim groups

When the sign-in pages ask a person for several claims, they show them under headings — their name together, their
contact details together. A claim's **group** is the heading it goes under, set by its
[`group`](/reference/configuration/claim#claims-id) key. A claim in no group is shown on its own.

The pages name and order the standard groups themselves, and the claims of the OpenID Connect specification ship in
them:

| Group      | Shipped claims                                              |
|------------|-------------------------------------------------------------|
| `identity` | `name`, `given_name`, `family_name`, `middle_name`          |
| `about`    | `nickname`, `preferred_username`, `gender`, `birthdate`     |
| `contact`  | `email`, `phone_number`                                     |
| `links`    | `profile`, `picture`, `website`                             |
| `address`  | `street_address`, `locality`, `region`, `postal_code`, `country` |
| `locale`   | `zoneinfo`, `locale`                                        |

A deployment declares a group of its own by naming it in a claim's `group`, such as `employment_details`: every claim
naming it is in that group, and the pages show the group's identifier as its heading.

A group changes how the pages present a claim and, with one exception, nothing a client receives. The claims of
`address` are published together, as the `address` object
[OpenID Connect defines](https://openid.net/specs/openid-connect-core-1_0.html#AddressClaim), with a `formatted` line
assembled from them, rather than each under its own name. Put only the address components that object defines in it.

## Where a claim is exposed

[Access control](/concepts/claims/access) decides **who** may know a claim's value. Where that value
travels is a separate decision, and
[`published-in`](/reference/configuration/claim#claims-id-published-in) is the key that answers it for every
authorization alike —
[`published-in-when-requested`](/reference/configuration/claim#claims-id-published-in-when-requested) answers it
for the ones that [ask by name](#asking-for-a-claim-in-the-request). The places are:

| Place                                                                | Carries        |
|----------------------------------------------------------------------|----------------|
| The [ID token](/concepts/grants/tokens#id-token)                          | the value      |
| The `/api/openid/userinfo` response                                  | the value      |
| The [access token](/concepts/grants/tokens#a-claim-in-an-access-token)    | the value      |
| The [introspection response](/concepts/grants/tokens#token-introspection) | the value      |
| `claims_supported` on the discovery document                         | the name alone |

A claim is exposed in the places its configuration names and in no other: one naming none never leaves
through a token, `/userinfo` or introspection, though the [Client API](/reference/api/client) still reads
it where the ACL allows. The shipped `personal` template names the ID token, `/userinfo` and the discovery
document, so a claim taking it travels where a client expects it; a claim on the `application` template
names nothing until you say so.

**Naming a place is not being allowed to reach it.** Publication only narrows what the ACL already
permits — a claim the ACL refuses the caller is exposed nowhere, whatever it names, and a claim restricted
to another [audience](/concepts/clients/audience) is left out everywhere.

Advertising and serving come apart in both directions. `claims_supported` lists exactly the claims naming
`discovery`, so a deployment may serve a claim it does not advertise — and advertise a claim of its own. The
opposite is refused at startup: a claim advertised in no place that carries its value would be a name no
client could ever obtain a value for. A place a client can ask the claim into counts as carrying it here.

## Asking for a claim in the request

A client can ask for a claim in the ID token or in `/userinfo` with the `claims` parameter of its
authorization request, as
[OpenID Connect Core section 5.5](https://openid.net/specs/openid-connect-core-1_0.html#ClaimsParameter)
defines it:

```
GET /api/oauth2/authorize?...&claims={"id_token":{"phone_number":null},"userinfo":{"birthdate":null}}
```

The request **only ever adds**, and only where the deployment has opened a door. The rules:

- A claim reaches a place on the strength of
  [`published-in-when-requested`](/reference/configuration/claim#claims-id-published-in-when-requested)
  naming it, never on the strength of the request alone. A deployment that names nothing there answers
  every request as if it had asked for nothing.
- Only `id_token` and `userinfo` can be asked for — they are the two members section 5.5 defines.
- The request is asked **last**: access control, the audience and publication all decide first, and a
  claim they withhold stays withheld whatever the request asks for. So the parameter cannot be used to
  ask for a *smaller* ID token either.
- A name the deployment has not opened is **ignored**, not refused.
- The `essential`, `value` and `values` members of section 5.5.1 are ignored, as are `claims_locales`.
- A `claims` parameter that cannot be read sends the end-user to the flow's error page.
- The ask is remembered for the whole authorization: a refresh reissues the ID token with the same
  claims, and `/userinfo` answers with them for as long as the token lives.

`claims_parameter_supported` on the discovery document is `true`. The `request` and `request_uri` JWT
request objects of section 6 are the other way to send the parameter, and an authorization request
carrying either is [refused](/reference/oauth2_compatibility) — this server reads `claims` from the query
alone.

## Changing a claim's configuration

What a deployment changes about a claim applies from then on, and leaves the values already collected alone. A
value stored before [`allowed-values`](/reference/configuration/claim#claims-id) changed stays as it is, and a claim that is disabled keeps the values
collected for it, which are served again once it is re-enabled. Only a write changes a value, and a write that
changes one [clears its verification](/concepts/claims/access#a-write-clears-verification).

## Configuration

A claim must be enabled in the configuration before SympAuthy uses it. Refer to the
[configuration](/reference/configuration/claim) section for the full list of options, including
[`kind`](/reference/configuration/claim#claims-id-kind),
[claim templates](/reference/configuration/claim#templates-claims-id) and
[ACL settings](/reference/configuration/claim#claims-id-acl).
