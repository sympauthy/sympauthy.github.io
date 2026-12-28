# Advanced

This page covers configuration that is not necessary for a regular operator but allows fine-tuning of server behaviour.

## ```advanced```

This section holds configuration that will change the general behavior of the server.

| Key                            | Type   | Description                                                                                                                                                                                                                                                                                                                                         | Required<br>Default         |
|--------------------------------|--------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|-----------------------------|
| ```circuit-breakers```     | object | When the server stops calling a dependency that keeps failing, and for how long. See [advanced.circuit-breakers](#advanced-circuit-breakers).                                                                                                                                                                                                       | YES                         |
| ```client-events```        | object | Timeout bounding every post of a [logout token](/reference/security#backchannel-logout) or a [Shared Signals event](/reference/security#shared-signals) to a receiver. See [advanced.client-events](#advanced-client-events).                                                                                                                                                                                       | NO                          |
| ```hash```                     | object | Scrypt parameters used when hashing secrets. See [advanced.hash](#advanced-hash).                                                                                                                                                                                                                                                                   | YES                         |
| ```invitation```               | object | [Invitation](/concepts/accounts/invitation) token settings. See [advanced.invitation](#advanced-invitation).                                                                                                                                                                                                                                               | YES                         |
| ```jwt```                      | object |                                                                                                                                                                                                                                                                                                                                                     | YES                         |
| ```keys-generation-strategy``` | string | How the instances of a deployment agree on the cryptographic keys they share. `auto-increment`, the only strategy published, negotiates through the database: an instance needing a key looks for an existing one, inserts a newly generated key if there is none, and every instance then settles on the row with the lowest auto-increment index. | YES<br>```auto-increment``` |
| ```pagination```               | object | Bounds every paged endpoint applies to the `page` and `size` query parameters. See [advanced.pagination](#advanced-pagination).                                                                                                                                                                                                                     | YES                         |
| ```queue```                    | object | How the server delivers the mail, the logout tokens and the Shared Signals events it sends. See [advanced.queue](#advanced-queue).                                                                                                                                                                                                                                                                   | NO                          |
| ```security-context```         | object | What the server reads off a request about where it came from, how long a [place](/concepts/grants/grant#the-places-a-grant-is-used-from) a person signs in from is kept, and how many one grant holds. See [advanced.security-context](#advanced-security-context).                                                                                      | NO                          |
| ```validation-code```          | object | See [advanced.validation-code](#advanced-validation-code).                                                                                                                                                                                                                                                                                          | YES                         |
| ```webhooks```                 | object | Timeout bounding every call to the [authorization webhook](/integrate/beyond_sign_in/authorization_webhook). See [advanced.webhooks.authorization](#advanced-webhooks-authorization).                                                                                                                                                                                | NO                          |

### ```advanced.circuit-breakers```

The database, each [provider](/reference/configuration/provider) and each
[receiver](/reference/configuration/receiver) has a circuit breaker. Once `failure-threshold` calls to it have failed
in a row, the server stops calling it for `open-duration`: the calls a request waits on fail at once without being
sent, and the [logout tokens](/reference/security#backchannel-logout) and
[Shared Signals events](/reference/security#shared-signals) waiting for a receiver are held until it is called again. The first call after `open-duration` is a test: a failure stops the calls for another
`open-duration`, a success lets them through again. The values under `providers` hold for every provider's breaker,
and those under `receivers` for every receiver's, whichever client a call to it is made for and whichever callback
it is: a receiver's authorization webhook, its logout endpoint and its Shared Signals endpoint share one breaker.

| Key                                 | Type     | Description                                                                                         | Required<br>Default |
|-------------------------------------|----------|-----------------------------------------------------------------------------------------------------|---------------------|
| ```database.failure-threshold```    | int      | Failures in a row after which the server stops calling the database. Must be greater than zero.     | YES<br>```5```      |
| ```database.open-duration```        | duration | How long the server stops calling the database before its test call. Must be greater than zero.     | YES<br>```30s```    |
| ```providers.failure-threshold```   | int      | Failures in a row after which the server stops calling a provider. Must be greater than zero.       | YES<br>```5```      |
| ```providers.open-duration```       | duration | How long the server stops calling a provider before its test call. Must be greater than zero.       | YES<br>```30s```    |
| ```receivers.failure-threshold```   | int      | Failures in a row after which the server stops calling a receiver, counted across every client referencing it and every callback it declares. Must be greater than zero. | YES<br>```5```      |
| ```receivers.open-duration```       | duration | How long the server stops calling a receiver before its test call. Must be greater than zero.       | YES<br>```30s```    |

### ```advanced.client-events```

| Key           | Type     | Description                                                                                                                                                                   | Required<br>Default |
|---------------|----------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```timeout``` | duration | Time a receiver has to answer a [logout token](/reference/security#backchannel-logout) or a [Shared Signals event](/reference/security#shared-signals) before the post is abandoned and retried. Applies to every post, whichever receiver and client it is for. Must be greater than zero. | YES<br>```5s```     |

The endpoints themselves are configured on the [receiver](/reference/configuration/receiver), as
`backchannel-logout.uri` and `shared-signals.endpoint`. The authorization webhook's timeout is
[`advanced.webhooks.authorization.timeout`](#advanced-webhooks-authorization).

### ```advanced.hash```

| Key                             | Type | Description                                                                          | Required<br>Default |
|---------------------------------|------|--------------------------------------------------------------------------------------|---------------------|
| ```block-size```                | int  |                                                                                      | YES<br>```8```      |
| ```cost-parameter```            | int  |                                                                                      | YES<br>```16384```  |
| ```key-length```                | int  | Number of bytes generated as output of the hashing algorithm.                        | YES<br>```32```     |
| ```parallelization-parameter``` | int  |                                                                                      | YES<br>```1```      |
| ```salt-length```               | int  | Length of the random salt the hashing algorithm uses, in bits. Must be greater than zero and a multiple of 8. | YES<br>```256```    |

### ```advanced.invitation```

Configuration for [invitation](/concepts/accounts/invitation) token generation and expiration.

| Key                        | Type     | Description                                                                                 | Required<br>Default |
|----------------------------|----------|---------------------------------------------------------------------------------------------|---------------------|
| ```default-expiration```   | duration | Default validity period when no `expires_at` is provided at creation. Must be greater than zero. | YES<br>```7d```     |
| ```max-expiration```       | duration | Maximum allowed validity period. `expires_at` values beyond this limit are capped. Must be greater than zero. | YES<br>```30d```    |
| ```token-length```         | int      | Number of random bytes for token generation (before base64url encoding).                    | YES<br>```32```     |

### ```advanced.invitation.hash```

Scrypt parameters for hashing invitation tokens. Follows the same structure as [`advanced.hash`](#advanced-hash).

| Key                             | Type | Description                                                                          | Required<br>Default |
|---------------------------------|------|--------------------------------------------------------------------------------------|---------------------|
| ```block-size```                | int  | Scrypt block size parameter (r).                                                     | YES<br>```8```      |
| ```cost-parameter```            | int  | Scrypt CPU/memory cost parameter (N).                                                | YES<br>```16384```  |
| ```key-length```                | int  | Number of bytes generated as output of the hashing algorithm.                        | YES<br>```32```     |
| ```parallelization-parameter``` | int  | Scrypt parallelization parameter (p).                                                | YES<br>```1```      |
| ```salt-length```               | int  | Length of the random salt the hashing algorithm uses, in bits. Must be greater than zero and a multiple of 8. | YES<br>```256```    |

### ```advanced.jwt```

| Key               | Type   | Description                                                                                                                                                                                                                                                                                            | Required<br>Default |
|-------------------|--------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```access-alg```  | string | Algorithm used to sign access tokens. The algorithm **MUST** be asymmetric and support a public key, which leaves `rs256`, `ps256` and `es256`. Access tokens are signed with a dedicated key, separate from ID tokens per [RFC 9068](https://datatracker.ietf.org/doc/html/rfc9068).                    | YES<br>```es256```  |
| ```private-alg``` | string | Algorithm used to sign the JWTs the server keeps to itself: refresh tokens, provider nonces and the flow state token. Only `hs256` is accepted. | YES<br>```hs256```  |
| ```public-alg```  | string | Algorithm used to sign ID tokens and other keys shared publicly. The algorithm **MUST** be asymmetric and support a public key, which leaves `rs256`, `ps256` and `es256`.                                                                                                                              | YES<br>```es256```  |

### ```advanced.pagination```

Bounds applied to the `page` and `size` query parameters of every paged endpoint of
the [Admin API](/reference/api/admin#collections) and the [Client API](/reference/api/client#collections). See
[Collections](/reference/api/collections#paging) for how a caller pages through one.

| Key                | Type | Description                                                                                                      | Required<br>Default |
|--------------------|------|------------------------------------------------------------------------------------------------------------------|---------------------|
| ```default-size``` | int  | Number of items returned when the caller sends no `size`. Must be greater than 0 and no greater than `max-size`. | YES<br>```20```     |
| ```max-size```     | int  | Largest `size` a caller may ask for. A larger one is refused with a `400`, not reduced. Must be greater than 0.  | YES<br>```100```    |

Without a maximum, `?size=100000` is a request to serialize a whole collection into a single response, and the
endpoints that page in memory will do it. Where the ceiling belongs depends on how large the collections a deployment
holds, which is why it is configuration rather than a fixed value.

### ```advanced.queue```

The mail the server sends, and the [logout tokens](/reference/security#backchannel-logout) and
[Shared Signals events](/reference/security#shared-signals) it posts to receivers, go through a queue rather than the
request that asked for them. A mail is attempted as soon as the change it reports is saved, by the instance that saved
it; a logout token or an event waits for the next poll. Each item is retried until it goes through or until its next
attempt would fall after its expiry, which each item sets for itself — a validation code's mail expires with the code,
a logout token when its grant [would have lapsed on its own](/integrate/beyond_sign_in/sign_out#what-your-answer-does) (or never), and
a Shared Signals event [as its type allows](/reference/security#shared-signals-answer). Every instance of a deployment takes part, so an item an
instance left when it stopped is picked up by another.

| Key                  | Type     | Description                                                                                                                                                                            | Required<br>Default |
|----------------------|----------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```batch-size```     | int      | Most items one instance attempts at once against one destination, whether just queued or found by a poll. Must be greater than zero.                                                   | YES<br>```50```     |
| ```poll-interval```  | duration | How often each instance looks for items that are due: a logout token or a Shared Signals event just queued, a retry whose time has come, or an item another instance left. Must be greater than zero and no longer than `retry.first-delay`. | YES<br>```5s```     |
| ```retry```          | object   | How long a failed attempt waits before the next. See [advanced.queue.retry](#advanced-queue-retry).                                                                                    | NO                  |
| ```shutdown-grace``` | duration | How long an instance shutting down lets the attempts under way finish before handing the items it still holds back to the other instances. Must be greater than zero.                  | YES<br>```5s```     |

### ```advanced.queue.retry```

| Key               | Type     | Description                                                                                                                                                                                    | Required<br>Default |
|-------------------|----------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```first-delay``` | duration | How long the first retry waits after a failed attempt; each retry after it waits twice as long as the one before, up to `max-delay`. Must be greater than zero and no longer than `max-delay`. | YES<br>```10s```    |
| ```max-delay```   | duration | Longest wait between two attempts. Must be greater than zero.                                                                                                                                  | YES<br>```2m```     |

### ```advanced.security-context```

What the server reads off a request about where it came from, and how long a place a person signs in from is
kept. The trust model behind these keys, the edges that may be named and what each of them publishes
are on the [Security Context](/reference/configuration/security-context) page.

| Key                        | Type     | Description                                                                                                                                         | Required<br>Default |
|----------------------------|----------|-----------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```geo```                  | object   | Where that address is. See [advanced.security-context.geo](#advanced-security-context-geo).                                                         | NO                  |
| ```ip```                   | object   | Where the address comes from. See [advanced.security-context.ip](#advanced-security-context-ip).                                                    | NO                  |
| ```known-user-retention``` | duration | How long a place a person signs in from is kept, measured from the last time they were seen there rather than the first. Must be greater than zero. | YES<br>```180d```   |

### ```advanced.security-context.geo```

| Key                 | Type        | Description                                                                                                                                                                    | Required<br>Default |
|---------------------|-------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```auto-detect```   | boolean     | Read every edge that publishes a location, sorted by name, before the ones `providers` lists; a listed edge still overrides the fields a detected one answered.                                                                               | YES<br>```false```  |
| ```headers```       | object      | Header each location field is read from, overriding every edge for that field. See [advanced.security-context.geo.headers](#advanced-security-context-geo-headers).             | NO                  |
| ```providers```     | string list | Edges whose location headers are read, applied in order; each overrides the fields the ones before it answered. Only an edge publishing a location may be named, and only once. | NO<br>```[]```      |

### ```advanced.security-context.geo.headers```

Every key is a header name, read as it stands.

| Key                   | Type   | Description                        | Required<br>Default |
|-----------------------|--------|------------------------------------|---------------------|
| ```city```            | string | Header holding the city.           | NO                  |
| ```country-code```    | string | Header holding the country code.   | NO                  |
| ```postal-code```     | string | Header holding the postal code, which is read and not kept. | NO                  |
| ```region```          | string | Header holding the region name.    | NO                  |
| ```region-code```     | string | Header holding the region code.    | NO                  |
| ```time-zone```       | string | Header holding the time zone.      | NO                  |

### ```advanced.security-context.ip```

| Key            | Type   | Description                                                                    | Required<br>Default |
|----------------|--------|----------------------------------------------------------------------------------|---------------------|
| ```header```   | string | Header holding the address, read as it stands. Wins over `provider`.             | NO                  |
| ```provider``` | string | The one proxy nearest this server whose header says where a request came from.   | NO                  |

### ```advanced.validation-code```

| Key                | Type     | Description                                                                                                                                                                     | Required<br>Default |
|--------------------|----------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```expiration```   | duration | Duration, after the validation code has been generated, where the server will accept it. Applies to claim validation and password reset codes alike. Must be greater than zero. | YES<br>```10m```    |
| ```length```       | int      | Number of digit expected in validation code generate by this authorization server, for claim validation and password reset alike.                                               | YES<br>```6```      |
| ```resend-delay``` | duration | Duration the end-user has to wait before being able to request a new validation code to be sent. For a password reset, it also holds a new request for another identifier.      | NO<br>```1m```      |

### ```advanced.webhooks.authorization```

| Key           | Type     | Description                                                                                                                                                            | Required<br>Default |
|---------------|----------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```timeout``` | duration | Time a receiver has to answer the `authorization` callback before the call is abandoned and treated as failed. Applies to every call, whichever receiver and client it is for. | YES<br>```5s```     |

The webhook itself — the URL called and the secret the request is signed with — is configured on its
[receiver](/reference/configuration/receiver), a different key. This one only bounds how long the server waits for it.

## Scheduled cleanups

The sweeps run every fifteen minutes, each on a schedule of its own: the one expiring
[interactive flow](/concepts/authentication/interactive_flow) sessions and the records attached to them, the one collecting
the accounts an abandoned sign-up left half-created, the one removing a place people sign in from once
nobody has been seen there for [`known-user-retention`](#advanced-security-context), and the one deleting expired tokens
and authorization codes, the tokens of a revoked [grant](/concepts/grants/grant), and then every grant that no token
and no authorization code names any longer, with the places kept on it.

How much a run takes is fixed in the server rather than configured, and nothing is lost by it: whatever a run
leaves behind, the next one takes. The only key touching the sweeps is the retention above, which says when a
place becomes expired, not how it is removed.

In a deployment of several instances, a sweep is run by one instance rather than by every one of them: an
instance takes a lease on the sweep before running it, and the instances that do not hold it skip that round.
Each sweep has a lease of its own, so each may well be taken by a different instance.
