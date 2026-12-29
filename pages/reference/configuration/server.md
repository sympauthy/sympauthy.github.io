# Server

Where TLS ends for the deployment, and the certificate the server answers HTTPS with when it ends at the server.
[`termination`](#server-ssl) chooses the scheme the server answers on
[`micronaut.server.port`](/reference/configuration/#micronaut): HTTPS alone under `server`, plain HTTP alone under
`proxy` and `none`. It also decides whether [`urls.root`](/reference/configuration/#urls) and
[`auth.issuer`](/reference/configuration/authorization#auth) may be `http`.

[Put a reverse proxy in front](/deploy/reverse_proxy/#_2-choose-where-tls-ends) says which value a deployment writes,
and [Serve HTTPS from SympAuthy](/deploy/tls/) how a deployment ending TLS at the server sets the rest.

The server accepts TLS 1.3, with the three cipher suites [RFC 8446
§9.1](https://www.rfc-editor.org/rfc/rfc8446.html#section-9.1) names, and TLS 1.2, with the four [RFC 9325
§4.2](https://www.rfc-editor.org/rfc/rfc9325.html#section-4.2) recommends:
`TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256`, `TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256` and their AES-256 counterparts. No
key changes them.

## ```server.ssl```

| Key                      | Type     | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Required<br>Default                 |
|--------------------------|----------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|-------------------------------------|
| ```certificate-path```   | string   | The path of a PEM file holding the certificate, followed by the intermediate certificates of its chain, each followed by the one that issued it and none of them twice. The root may be left out: whoever checks the certificate already holds it. Read again every `refresh-interval`. Must not be written unless `termination` is `server`.                                                                                                                                                                                                                                         | **YES**<br>under `server`           |
| ```key-path```           | string   | The path of a PEM file holding the certificate's private key, unencrypted: RSA of 2048 bits or more, or ECDSA on P-256, P-384 or P-521, in PKCS#1, SEC 1 or PKCS#8. Any block beside the key, such as `EC PARAMETERS`, is ignored, and a file holding two keys is refused. Read again every `refresh-interval`. Must not be written unless `termination` is `server`.                                                                                                                                         | **YES**<br>under `server`           |
| ```refresh-interval```   | duration | How often both files are read again, so that a renewed certificate is served to new connections without a restart; a connection already open keeps the certificate it was opened with. Must be greater than zero. Must not be written unless `termination` is `server`.                                                                                                                                                                                                                                  | YES<br>```1h```<br>under `server`   |
| ```termination```        | string   | Where TLS ends: `server`, the server answering HTTPS itself; `proxy`, a proxy ending TLS and forwarding plain HTTP to the server; or `none`, nobody reaching the server over TLS, as on a developer's machine. Until a valid value is written, the server answers as under `server`.                                                                                                                                                                                                                        | **YES**                             |

## Example

```yaml
server:
  ssl:
    termination: server
    certificate-path: /etc/sympauthy/tls/tls.crt
    key-path: /etc/sympauthy/tls/tls.key
```
