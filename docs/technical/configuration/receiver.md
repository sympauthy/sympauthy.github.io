# Receiver

This section declares the [receivers](/functional/client#receivers): the servers of the deployment SympAuthy calls
about a client. A receiver is declared once and referenced by id from the
[`receivers`](/technical/configuration/client#clients-id) of every client whose callbacks it receives, directly or
through the client's template. A receiver that no client references is refused at startup.

## ```receivers.<id>```

| Key             | Type            | Description                                                                                                                                                                                                                                                                                                              | Required<br>Default |
|-----------------|-----------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------|
| ```<id>```      | string          | Unique identifier of the receiver, referenced from a client's `receivers`. `/health` lists a degraded receiver under it, and anybody may read `/health`, so choose a name you would publish.                                                                                                                            | **YES**             |
| ```callbacks``` | array of string | The callbacks this receiver receives, for every client referencing it. Supported value: `authorization`, the [authorization webhook](/technical/authorization_webhook). At least one, each listed once.                                                                                                                 | **YES**             |
| ```secret```    | string          | Key the body of each `authorization` callback is signed with, using HMAC-SHA256; the signature is sent in the `X-SympAuthy-Signature` header. Every client referencing the receiver shares it. Use a random string of at least 32 characters. Required while `callbacks` lists `authorization`.                         | Conditional         |
| ```url```       | string          | The URL the `authorization` callback is POSTed to. Must be absolute. Accepts `${urls.root}`, the root URL of the authorization server, but no `${client.uris.<key>}`: a receiver belongs to no single client. Required while `callbacks` lists `authorization`.                                                          | Conditional         |

## Example

```yaml
receivers:
  orders-backend:
    url: https://orders.example.com/sympauthy/authorize
    secret: "a3f1b9c7e2d84f6a9b0c1d2e3f4a5b6c"
    callbacks:
      - authorization

clients:
  orders-web:
    receivers:
      - orders-backend
  orders-mobile:
    receivers:
      - orders-backend
```
