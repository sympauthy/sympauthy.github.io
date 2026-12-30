# Conditions

A **condition** is something SympAuthy watches because it cannot fully work while it fails: a dependency outside the
server, such as the database, a [provider](/reference/configuration/provider) people sign in with or the mail server,
two of the server's own outputs, its console and its telemetry, and the certificate it serves HTTPS with. At any moment
a condition is either **operational** or **degraded**. When one degrades, the server does not stop: it keeps answering
every request that does not need what failed, and says what is wrong on its console (the container's log output), on its
`/health` endpoint and, once [telemetry](/deploy/run/monitoring/) is on, as a metric.

This page covers:

- [which conditions the server watches](#the-conditions), and what a caller gets while each is degraded,
- [how a condition degrades and recovers](#how-a-condition-degrades-and-recovers), and what counts as a failure,
- [what `/health` answers](#on-health), and the readiness and liveness probes,
- [the metric an alert can watch](#as-a-metric).

## The conditions

| Condition                | What it is                                                                                              | While it is degraded                                                                                                                                                                                                                                       |
|--------------------------|---------------------------------------------------------------------------------------------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| the database             | the database the server stores its data in                                                              | a request that needs it is answered with a server error (`500`: `server_error` on the [OAuth 2 endpoints](/reference/oauth2_compatibility#error-responses), `internal_server_error` on the [APIs](/reference/api/client#error-format)), and a retry succeeds once the database answers again; discovery and the key set need no database and keep answering. While its [circuit breaker](/reference/configuration/advanced#advanced-circuit-breakers) is open — after `failure-threshold` failures in a row, five by default — or making its test call, such a request is refused at once with `503` and the error `temporarily_unavailable`, and the response's `Retry-After` header gives the seconds to wait before sending it again. An authorization request whose [client](/concepts/clients/client) and `redirect_uri` are valid is sent back to that `redirect_uri` with `error=temporarily_unavailable` and its `state`, with no retry delay, and the client starts it again later; one whose client or `redirect_uri` is not, or that is cut once the person reached the sign-in pages, shows the `503` in the browser. |
| the mail server          | the server mail is sent through, when [mail](/reference/configuration/mail) is configured               | the request that sends a mail, such as a validation code, still succeeds, but the mail is tried once and dropped: the person does not receive it, and can ask for it again with [Resend Validation Code](/reference/api/flow#resend-validation-code). |
| a provider               | a provider people sign in with, one condition per provider                                              | signing in with that provider fails, and the person sees the flow's error page; every other way to sign in keeps working.                                                                                                                                 |
| a receiver               | a [receiver](/concepts/clients/client#receivers), such as the server answering the [authorization webhook](/integrate/beyond_sign_in/authorization_webhook), one condition per receiver whichever clients reference it | each authorization whose call to it fails, for any client referencing it, follows that client's [`on-failure` policy](/integrate/beyond_sign_in/authorization_webhook#failure-behavior): `deny-all` by default, which completes the authorization without any of the scopes the receiver decides. A [logout token](/reference/security#backchannel-logout) it fails to take is [retried or given up](/integrate/beyond_sign_in/sign_out#what-your-answer-does) as its answer decides; while its [breaker](/reference/configuration/advanced#advanced-circuit-breakers) is open, its logout tokens wait and are posted once it lets calls through again, unless the grant they are for would have lapsed first. A [Shared Signals event](/reference/security#shared-signals) is retried, given up and held as a logout token is, for as long as [its type allows](/reference/security#shared-signals-answer) — without end for a `credential-change`. A failing logout or Shared Signals endpoint opens the breaker its authorization webhook shares. |
| a brand image            | the host of an [image of the brand](/concepts/branding#images) configured as a URL, one condition per image | the image answers as if it were not configured: SympAuthy's, or for `logo-dark` the deployment's `logo` when it has one; nothing else changes for callers.                                                                                                                             |
| the collector            | the OpenTelemetry collector, when [telemetry](/deploy/run/monitoring/#turning-telemetry-on) is on         | nothing changes for callers; the spans and log records sent meanwhile are lost.                                                                                                                                                                           |
| the console              | the queue the server's log lines go through on their way to the console                                 | nothing changes for callers; log lines below ERROR are dropped.                                                                                                                                                                                           |
| the certificate          | the certificate files the server reads again on a period, when [TLS ends at the server](/deploy/tls/)  | nothing changes for callers: the files read last failed their checks, and the certificate read before them is still served, until a later read passes. |

Each condition has a name, used both on `/health` and on the metric:

| Condition                | On `/health`                                                    | On the metric         |
|--------------------------|-----------------------------------------------------------------|-----------------------|
| the database             | `database`                                                      | `database`            |
| the mail server          | `mail`                                                          | `mail`                |
| a provider               | `<provider id>`, nested under `providers`                       | `provider:<id>`       |
| a receiver               | `<receiver id>`, nested under `receivers`                       | `receiver:<id>`       |
| a brand image            | `icon`, `logo` or `logo-dark`, nested under `brand-images`      | `icon`, `logo` or `logo-dark` |
| the collector            | `collector`                                                     | `collector`           |
| the console              | `console`                                                       | `console`             |
| the certificate          | `certificate`                                                   | `certificate`         |

A provider and a receiver may share an id, which is why each is named under its kind.

## How a condition degrades and recovers

**The first failure degrades a condition and writes one ERROR line** naming it. Every failure after that, while it is
still degraded, is counted and writes nothing. However long an outage lasts and however much traffic meets it, the
console gets one line for it, not one per failed request.

**A condition recovers once its dependency answers again and 30 seconds pass without a new failure.** The server checks
every second, so the recovery lands within a second after the 30. One INFO line then says how long the condition was
degraded and how many failures it absorbed, and, where something was lost, how much: the lines the console dropped,
the spans and log records the collector did not receive. The 30 seconds keep a dependency that fails one call in two
from flipping back and forth, so a condition writes at most one ERROR line every 30 seconds.

**Each instance — each running copy of the server, where several serve one deployment — watches its conditions on
its own.** Two instances of one deployment may disagree for up to the
30 seconds of a recovery, each answering for the calls it made.

### What counts as a failure

Only a failure that says the dependency itself is unwell degrades its condition: a connection refused, a timeout, a
`5xx` status (the dependency saying it failed), a database connection that cannot be opened or is lost, or the
dependency refusing the server's own credentials, such as a changed database or mail server password. A query that
fails on a working connection does not.

**An answer turning down what was sent is not a failure.** A provider refusing a sign-in code somebody replayed, with a
`4xx` status (the dependency saying the request was wrong), says nothing about the provider, and counting it would let
anybody degrade the server by sending bad input. The same goes for the mail server refusing one mail. While a provider
or the mail server is degraded, such an answer starts its 30 seconds of recovery just as a success does.

**For a receiver and for the collector, every answer other than a success counts**, a `4xx` included, and for a
receiver's logout and Shared Signals endpoints a redirect, which is never followed; the authorization webhook's redirects are followed, and
the answer they lead to counts.
The server composes their requests alone, so a refusal says the receiver or the collector, or the secret or address the
server reaches it with, is wrong. A failure of a call made for one client degrades the receiver for every client
referencing it. An authorization webhook that wants to refuse a person answers `2xx` with `deny` decisions, as
[its response](/integrate/beyond_sign_in/authorization_webhook#response) describes, never a `4xx`. A webhook that does not answer
within [`advanced.webhooks.authorization.timeout`](/reference/configuration/advanced#advanced-webhooks-authorization),
and a logout or Shared Signals endpoint that does not take what is posted within
[`advanced.client-events.timeout`](/reference/configuration/advanced#advanced-client-events), five seconds by default
each, fail too. A logout endpoint answers `2xx` to every logout token it can read, as
[Sign your users out](/integrate/beyond_sign_in/sign_out#check-it-and-end-the-session) says: a `400` degrades the receiver like any other `4xx`.

**An OpenID Connect provider that cannot be reached at startup starts degraded.** Its discovery document is fetched at
startup, and while it cannot be, the provider is disabled: signing in with it, or linking it from the Client API, is
refused with `provider.disabled`. The server tries again every 30 seconds until it gets the document, and the provider
is then enabled without a restart. If what it gets cannot be used, the provider's condition recovers, since the
provider answered, but the provider stays disabled until the server restarts, and an ERROR line says so. A provider
configured without discovery makes no call at startup.

**A brand image whose host cannot be reached at startup starts degraded.** The server tries again every 30 seconds until
it gets the image, which is then answered without a restart. A `408` and a `429` count as failures here, unlike for a
provider, since each says the host will not answer yet. If what it gets is not a usable image, the condition recovers,
since the host answered, but the deployment's image stays unused until the server restarts, and an ERROR line says so.

**The console degrades on the first line it drops.** Lines go through a queue of 1,024 lines on their way to the
console, so that a slow log reader never slows a request. An INFO line or below is dropped once the queue is four
fifths full, a WARN once it is full. The cause is on the reading side: whatever consumes the container's output, such
as a log driver or agent, is not keeping up. An ERROR line never goes through the queue, so the line saying the console
is dropping lines always reaches it.

**The certificate degrades when the files it is read again from fail the checks of the startup**, such as a key that is
not the certificate's or a file the server cannot read. They are read only every
[`server.ssl.refresh-interval`](/reference/configuration/server#server-ssl), so it recovers 30 seconds after the next
read that passes: up to `refresh-interval` and 30 seconds after the files are put right.

## On `/health`

**`/health` is the endpoint at the root of the server, on the same port as every other request**
(`http://localhost:8080/health` in the [Run SympAuthy locally](/getting-started/run_locally) guide), and anybody may read it.
On Kubernetes, the Helm chart moves it to a port of its own, read as [Deploy on
Kubernetes](/deploy/platforms/kubernetes#reading-health) says. It lists
each kind of condition as an **indicator** of its own: `database`, `mail`, `console`, `collector` and `certificate`
under the names the table above gives them, and `providers`, `receivers` and `brand-images` for the kinds the table
nests by name. `database` and `console` always appear, and every other once the configuration declares a dependency
of its kind: `certificate` once the server serves the certificate its configuration names, and not while it answers
with the one it signs itself. One
more indicator, `config`, is not a condition: always present, it reports `DOWN` while the
[configuration is invalid](/reference/configuration/#a-key-that-binds-to-nothing), `UP` otherwise, and carries no
`impact`.

**Each condition's indicator says, under `impact`, what an outage of its kind does to serving.** The server sets it
for each indicator; no configuration changes it:

| `impact`   | Indicators                                       | While one of them is degraded                                                                              |
|------------|--------------------------------------------------|------------------------------------------------------------------------------------------------------------|
| `none`     | `collector`, `console`, `certificate`            | requests are served as before                                                                              |
| `feature`  | `mail`, `providers`, `receivers`, `brand-images` | a feature that uses it stops working as configured; [the conditions](#the-conditions) say what each does instead |
| `requests` | `database`                                       | the requests that need it fail                                                                             |

`database`, `mail`, `console`, `collector` and `certificate`, each a single dependency, carry `degraded-since` in their `details`,
beside `impact`, while degraded. `providers`, `receivers` and `brand-images` list each degraded one by its id, or by
the name the image is configured under, with its own `degraded-since`. A provider or a receiver named `impact` would be
hidden by the indicator's own key, so the configuration refuses that id.

**An indicator reports one of these statuses, and every one but `DOWN` is answered with a `200`:**

| Status        | When                                                                                                                                                                                | HTTP  |
|---------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|-------|
| `UP`          | every condition of its kind is operational, or for `config`, the configuration is valid                                                                                            | `200` |
| `DEGRADED`    | one of them is degraded, or for `providers` and `receivers`, its breaker is open; the server keeps answering, though a request needing that dependency may fail as [the conditions](#the-conditions) describe | `200` |
| `UNAVAILABLE` | `database` alone: its breaker is open or making its test call, and the requests that need it are refused with `temporarily_unavailable`, as [its row](#the-conditions) describes | `200` |
| `DOWN`        | `config` alone: the configuration is invalid                                                                                                                                        | `503` |

`/health` reports the most severe status among its indicators: `DOWN`, then `UNAVAILABLE`, then `DEGRADED`.
`DEGRADED` and `UNAVAILABLE` are SympAuthy's own, beside the usual `UP` and `DOWN`, so a check that reads the body must
accept them. Trimmed to two indicators, with a provider degraded, the answer reads:

```json
{
  "status": "DEGRADED",
  "details": {
    "database": {
      "status": "UP",
      "details": { "impact": "requests" }
    },
    "providers": {
      "status": "DEGRADED",
      "details": {
        "google": { "degraded-since": "2026-10-29T09:14:02.511Z" },
        "impact": "feature"
      }
    }
  }
}
```

**A degraded condition takes no instance out of service, the database's included.** Two probes are answered beside
`/health`:

- **readiness**, `/health/readiness`, which a load balancer or Kubernetes polls to decide whether to send the instance
  traffic. It reports what `/health` reports: `DEGRADED` and `UNAVAILABLE` with a `200` too, so the instance keeps
  receiving traffic, and `DOWN` with a `503`.
- **liveness**, `/health/liveness`, which Kubernetes polls to decide whether to restart the instance. It does not report
  conditions at all, so the instance is not restarted.

A dependency that is down — a provider, the database every instance shares — is down for every instance at once:
taking readiness down would pull them all out of the load balancer and turn one broken dependency into an outage, and
a restart fixes nothing. What takes readiness down is an invalid configuration, which no restart without a fix can
recover from.

A deployment that would rather have its load balancer stop sending traffic while `database` is `UNAVAILABLE` writes
Micronaut's own mapping, in its [configuration](/reference/configuration/) like any other key:

```yaml
endpoints:
  health:
    status:
      http-mapping:
        unavailable: 503
```

`/health` and readiness then both answer `503` while the database cuts requests, and every instance is taken out at
once: callers get the load balancer's error instead of `temporarily_unavailable`, and an authorization request is no
longer sent back to its client. An instance receiving no traffic still makes the database's test call through its own
background work, and is put back once the database answers it.

**The failure itself is not published.** `/health` is visible to anonymous callers, and a failure carries hostnames,
internal addresses and response bodies. The names say nothing the sign-in pages do not, except which kinds of
dependency the deployment configures — a mail server, telemetry, an image fetched from a host — and a receiver's id,
which the deployment chooses as a name it publishes; what went wrong is in the ERROR line.

## As a metric

Once [telemetry is on](/deploy/run/monitoring/#turning-telemetry-on), `sympauthy.condition.degraded` is `1` exactly
while a condition is degraded — while `/health` gives it a `degraded-since` — and `0` otherwise, one series per condition, with the condition's name in its
`condition` attribute. A condition gets its series once its dependency has first answered or failed: the console,
an OpenID Connect provider and a brand image configured as a URL at startup, the collector at its first export, the database at its first connection, the
certificate at the first time it is read again, and a provider without discovery once somebody signs in with it.

**The collector's own series cannot be relied on to alert.** While the collector is degraded, the series saying so is
sent to the collector that is failing, and arrives, if at all, once it answers again. Watch the console's ERROR line,
or `/health`, for the collector.

`sympauthy.remote_call.duration` times each call that reports to a provider's, a receiver's, the mail server's or a
brand image's condition, and says how it ended. Both are listed with the other [metrics](/deploy/run/monitoring/metrics).
