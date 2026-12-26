# SympAuthy

**SympAuthy** is an open source authentication & authorization server. It provides:
- authentication of end-users and applications.
- authorization of end-users and applications.
- end-user account management.

It is designed to be an open-source, on premise alternative to commercial solutions like Firebase Authentication, Microsoft AzureAD B2C and Amazon Cognito.

Its main design concepts are:
- **[audience](/concepts/audience)-based grouping**: SympAuthy groups clients into audiences. An audience represents a logical application or a set of related services sharing the same end-users and consents.
- **on premise**: SympAuthy is designed to be deployed alongside your applications and used only by your applications.
- **OAuth2 & OpenID compliant**: you can interface your app to your SympAuhty instance using any compliant OAuth2 or OpenID client library. **Ex.** Spring security OAuth2.
- **easy to configure**: all the configuration can be done through configuration files or environment variables.
- **easy to deploy**: you are able to deploy your own instances of SympAuthy in your infrastructure in a matter of minutes.

## Typography

- ```<param>```: Refers to the value of a configuration parameter. You can find more details about it in the [configuration](/reference/configuration/) section of this documentation.

## Table of Contents

- [How it works](/getting-started/how_it_works)

**Clients & Audiences**
- [Audience](/concepts/audience)
- [Client](/concepts/client)

**Authentication**
- [Authentication](/concepts/authentication)
- [Interactive Flow](/concepts/interactive_flow)

**User Accounts**
- [Invitation](/concepts/invitation)
- [End-User Management](/concepts/end-user_management)

**Authorization**
- [Scopes](/concepts/scope)
- [Consent](/concepts/consent)
- [User Authorization](/concepts/user_authorization)
- [Client Authorization](/concepts/client_authorization)
- [Delegation](/concepts/delegation)

**Claims**
- [Overview](/concepts/claims)
- [Kinds of claims](/concepts/claim_kinds)
- [Access Control](/concepts/claim_access)

**Grants & Tokens**
- [Grant](/concepts/grant)
- [Tokens](/concepts/tokens)

**Branding**
- [Branding](/concepts/branding)
