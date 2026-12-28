# API

SympAuthy implements four distinct APIs to support different use cases:

## OAuth 2.1 & OpenID Connect API

Standard OAuth 2.1 and OpenID Connect endpoints for authorization and authentication:

- **Authorization Endpoint**: `/api/oauth2/authorize` - Initiates OAuth 2.1 authorization flows
- **Token Endpoint**: `/api/oauth2/token` - Issues access tokens, refresh tokens, and ID tokens
- **UserInfo Endpoint**: `/api/openid/userinfo` - Returns user profile claims
- **Introspection Endpoint**: `/api/oauth2/introspect` - Validates tokens and returns metadata
- **End Session Endpoint**: `/api/openid/logout` - [Signs the end-user out](/reference/security#logout) of a client
- **Discovery Endpoint**: `/.well-known/openid-configuration` - OpenID Connect metadata
- **Shared Signals Endpoints**: `/.well-known/ssf-configuration` and `/api/ssf/` - A client's
  [Shared Signals stream](/reference/security#shared-signals-stream), served while some client has one, and read with
  the client's own `client_credentials` token

This API supports the Authorization Code Grant and Refresh Token flows, with Client Secret Basic and Client Secret Post
authentication methods. See the [OAuth 2.1 & OpenID Compatibility Matrix](/reference/oauth2_compatibility) for full
specification compliance details.

## Flow API

Low-level endpoints for building custom authentication flows, providing fine-grained control over the authentication
experience. All endpoints are under `/api/v1/flow/`:

- **Sign-In/Sign-Up**: Password and passkey sign-in, and password registration
- **Provider OAuth**: Third-party authentication via OAuth providers
- **Claims Collection**: Gather additional user information
- **Claim Validation**: Verify claims via EMAIL/SMS validation codes
- **MFA**: TOTP and passkey enrollment, challenge, and method routing
- **Cancellation**: Let the end-user abandon the flow and hand them back to the initiator

The Flow API uses state-based session management and a redirect-driven pattern where each step returns a `redirect_url`
to guide flow progression. Steps can auto-skip when no user interaction is required.
See the [Flow API](/reference/api/flow) documentation for detailed information on all available endpoints.

## Client API

Endpoints allowing client applications to query the authorization server for information about end-users. This API
enables client applications to retrieve user data and manage user sessions. All endpoints require client authentication.

See the [Client API](/reference/api/client) documentation for detailed information on available endpoints.

## Admin API

Endpoints for administering the authorization server, including client management, user administration, access control,
and monitoring. The Admin API requires activation of the `admin` Micronaut environment and uses OAuth 2.1 Client
Credentials authentication with fine-grained admin scopes.

See the [Admin API](/reference/api/admin) documentation for detailed information on authentication, scopes, and available
endpoints.

## Collections

Every endpoint of the Client API and the Admin API that returns a collection accepts the same grammar: a page to read,
criteria that narrow it, an order to read it in, and a free text to search it with. Each collection of the Admin API
also publishes a document saying exactly which of its fields are filterable, under which operators, and which values
those fields admit — built from this deployment's own configuration, so it names the claims, clients, audiences and
scopes this server actually serves.

See [Collections](/reference/api/collections) for the grammar, the operators, the error codes and the capability document.

## Tracing a call

Every endpoint but `/health` reads a W3C `traceparent` header, so a call your application traces joins its trace.
Whether the server records its part depends on the deployment, which ships traces off:
[A caller's trace](/deploy/run/monitoring/traces#a-caller-s-trace) says how a deployment's sampler treats the header.
