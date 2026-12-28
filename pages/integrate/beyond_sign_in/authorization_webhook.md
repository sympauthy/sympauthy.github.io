# Authorization Webhook

When the built-in [scope granting rules](/concepts/authorization/user_authorization#scope-granting-rules) are not sufficient, you
can delegate [grantable scope](/concepts/authorization/scope#grantable-scope) decisions to an external HTTP server — typically the
client application's own backend. The external server is a [receiver](/concepts/clients/client#receivers) declaring the
`authorization` callback, and when one of a client's receivers declares it, SympAuthy calls that receiver during the
client's authorization requests. The external server responds with per-scope grant/deny decisions, which
SympAuthy uses to issue the token.

The webhook receives the grantable scopes requested by the client, but is not limited to them. It may grant additional
grantable scopes that the client did not request, as long as the client may hold them: the scope is
[enabled](/reference/configuration/scope#scopes-id), belongs to no [audience](/reference/configuration/scope#scopes-id)
or to the client's, and is within the client's `allowed-scopes` where that is
set. Any other scope answered `grant` is ignored, and so are [`openid`](/concepts/authorization/scope#openid-connect-scopes) and
[`offline_access`](/concepts/authorization/scope#offline-access): each is granted only because the client asked for it, so a client
that did not ask for `openid` is never issued an ID token, nor one that did not ask for `offline_access` a refresh
token. This is consistent with
[RFC 6749 Section 3.3](https://datatracker.ietf.org/doc/html/rfc6749#section-3.3), which allows the authorization
server to issue a scope different from the one requested by the client.

See [User Authorization](/concepts/authorization/user_authorization#delegating-to-a-third-party-through-webhook) for how the
webhook fits into the authorization flow, [Receiver](/reference/configuration/receiver) for how to declare the receiver
and [Client](/reference/configuration/client#clients-id-webhooks-authorization) for how a client references it.

## Request

SympAuthy sends the following request to the receiver's `url`:

```http
POST https://my-app.example.com/sympauthy/authorize
Content-Type: application/json
X-SympAuthy-Signature: sha256=<hmac-hex>
traceparent: 00-<trace id>-<span id>-00

{
  "user_id": "550e8400-e29b-41d4-a716-446655440000",
  "client_id": "my-app",
  "requested_scopes": ["read:orders", "write:orders"],
  "claims": {
    "email": "user@example.com",
    "name": "Jane Doe",
    "custom_plan": "premium"
  }
}
```

The `traceparent` header is sent only when [telemetry](/deploy/run/monitoring/) is on: it carries the trace of the
request that made the call, so a webhook that is traced too can continue it. Its last field, the trace flags, is `01`
when that request is [traced](/deploy/run/monitoring/traces#turning-traces-on), and `00` when it is not, which is every
request while traces are off, the default. A webhook whose tracer follows its caller's flags, as an OpenTelemetry SDK
does by default, records no span for a call flagged `00`.

### Properties

- `user_id`: Unique identifier of the end-user attempting authorization.
- `client_id`: Identifier of the client application that initiated the authorization request. A receiver serving
  several clients tells them apart by it, since every call to it is signed with the same secret.
- `requested_scopes`: The grantable scopes to evaluate: those the authorization asks for, `openid` and
  `offline_access` aside, which are granted whenever asked for. A request naming a scope outside the client's
  `allowed-scopes` is refused with `invalid_scope` before the webhook is called, so the external server can trust that
  every scope in this list is a legitimate scope for this client.
- `claims`: Every claim of the client's [audience](/concepts/clients/audience) the user holds a value for — those
  restricted to that audience and those shared across audiences — keyed by claim identifier. They are sent
  **regardless of consent and of each claim's [ACL](/concepts/claims/access)**, so the external server can decide on
  information the user never agreed to disclose to the client: treat it as a trusted backend of the deployment. A
  claim's [`verified-id`](/reference/configuration/claim#claims-id) companion, such as `email_verified`, is not sent.

### Signature

The `X-SympAuthy-Signature` header contains the HMAC-SHA256 of the raw request body, formatted as
`sha256=<hex-digest>`. The receiver's [`secret`](/reference/configuration/receiver) is used as the HMAC key, whichever
client the call is made for.

The external server **should** verify this signature before processing the request, to ensure it originates from
SympAuthy and the payload has not been tampered with.

## Response

The external server must respond with HTTP 2xx and a JSON body:

```json
{
  "scopes": {
    "read:orders": "grant",
    "write:orders": "deny"
  }
}
```

### Properties

- `scopes`: An object mapping scope names to decisions. Each value must be either `"grant"` or `"deny"`; any other
  string, `"Grant"` included, is treated as `deny`.

Any scope present in `requested_scopes` but absent from the response is treated as `deny`.

To refuse a person, answer `2xx` with `deny` decisions. A `4xx` is not a refusal: it is a failure of the webhook,
handled as the next section describes.

## Failure behavior

If the external server is unreachable, does not answer within its
[`timeout`](/reference/configuration/advanced#advanced-webhooks-authorization) (five seconds by default), returns a
non-2xx status, or returns a `2xx` whose body is not the JSON described in [Response](#response), SympAuthy applies the [`on-failure`](/reference/configuration/client#clients-id-webhooks-authorization)
policy configured on the client the call was made for:

| Value                  | Behavior                                                                                                                                                                                                |
|------------------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `deny-all` *(default)* | All requested grantable scopes are denied, `openid` and `offline_access` aside. The authorization flow completes but no other grantable scope is granted: the client receives tokens whose `scope` lacks them, with no error saying why. Fail-safe: users may lose access but the system does not grant unintended permissions. |
| `fallback-to-rules`    | SympAuthy evaluates scope granting rules as if no webhook were configured. Keeps users working during outages, but may grant permissions that the external server would have denied.                    |

The first failure degrades the receiver's [condition](/deploy/run/monitoring/conditions), one for the receiver whichever
client a call is made for: the console gets one ERROR line, and `/health` lists the receiver until it has answered again and 30 seconds have
passed without a new failure. Once
[`failure-threshold`](/reference/configuration/advanced#advanced-circuit-breakers) calls in a row have failed, counted
across every client referencing the receiver, the server stops calling it for `open-duration`, and each authorization
meanwhile follows its client's `on-failure` policy at once.

The webhook is called only while the end-user authorizes the client. Refreshing a token keeps the scopes its grant was
given, so scopes denied during an outage come back only when the end-user authorizes the client again once the
receiver answers.

A receiver that also declares `backchannel-logout` or `shared-signals` counts the
[logout tokens](/integrate/beyond_sign_in/sign_out#what-your-answer-does) and [Shared Signals events](/reference/security#shared-signals)
its endpoints fail to take among those failures, a `4xx` included: an endpoint refusing them opens the breaker the
webhook shares, and the client's authorizations then follow `on-failure`. Where that matters, declare those endpoints
on a receiver of their own.
