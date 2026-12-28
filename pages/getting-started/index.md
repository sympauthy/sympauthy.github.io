# Get started

SympAuthy is an open-source authentication and authorization server. Your applications send their users to it to
sign in, and it tells them who the user is and what the user may do. [How it works](/getting-started/how_it_works)
explains the parties involved and what happens when a user signs in.

What to read next depends on what you do with SympAuthy.

## I run SympAuthy

You install SympAuthy, configure it and keep it running for the applications that sign their users in through it.

1. [Run SympAuthy locally](/getting-started/run_locally) with Docker, to have a server answering on your machine.
2. Go on to [Deploy & Operate](/deploy/), for running it in your own infrastructure and watching it.

## I build an app

You develop an application that signs its users in through a SympAuthy server, reads the tokens it issues and calls
its APIs. Someone else deploys the server and sets its configuration.

1. [Run SympAuthy locally](/getting-started/run_locally) if you need a server of your own to develop against.
2. Go on to [Integrate](/integrate/), for connecting your application and testing it against SympAuthy.

## Both

- [Concepts](/concepts/) explains what SympAuthy does: [clients](/concepts/clients/client), [scopes](/concepts/authorization/scope),
  [consent](/concepts/authorization/consent), [claims](/concepts/claims/), [tokens](/concepts/grants/tokens) and the rest.
- [Reference](/reference/) holds what you look up: every configuration key, the APIs, and what SympAuthy implements
  of OAuth 2.1 and OpenID Connect.
