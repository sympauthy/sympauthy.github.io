# Serve HTTPS from SympAuthy

When TLS ends at the server, SympAuthy answers HTTPS itself, from a certificate and its key that it reads from two
files, and reads them again on a period, so that a renewed certificate is served without a restart. This guide writes
those files, gives them to the server, configures it, and checks that it serves them and picks up a renewal. [Put a
reverse proxy in front](/deploy/reverse_proxy/#_2-choose-where-tls-ends) says when a deployment ends TLS at the server,
and how the proxy then reaches it.

The setup of one tool that issues and renews the certificate is on a page of its own:

- [Serve a cert-manager certificate](/deploy/tls/cert_manager), on Kubernetes.

## Before you start

You need:

- the name the proxy reaches the server at, which the certificate is issued for: a name of your private network when
  the proxy re-encrypts, such as `sympauthy.internal`, or your public host, such as `auth.example.com`, when it passes
  TLS through;
- a certificate for that name, and its private key, from an authority whoever checks the certificate trusts: the
  proxy when it re-encrypts, so an authority of your own will do; your users' browsers and applications when it passes
  TLS through, so a public authority they already trust;
- a way to replace both files when the certificate is renewed, such as a tool that renews it.

## 1. Write the certificate and its key as PEM files

One file holds the certificate, followed by the intermediate certificates of its chain, and the other its private key,
unencrypted. [`certificate-path`](/reference/configuration/server#server-ssl) says the order the chain is written in,
and [`key-path`](/reference/configuration/server#server-ssl) the keys the server serves.

Check that the key is the certificate's: both commands print the same line.

```sh
openssl x509 -in tls.crt -noout -pubkey | openssl sha256
openssl pkey -in tls.key -pubout | openssl sha256
```

## 2. Give the server the directory holding them

Put both files in one directory, readable by user `65532`, which the server runs as, and mount the **directory** into
the container, read-only, such as at `/etc/sympauthy/tls`. A tool renewing a certificate writes new files in place of
the old ones, and a mount of a single file keeps showing the file it was mounted with: the server would read the same
certificate until it expires.

On Kubernetes, the Helm chart mounts the certificate's Secret as a directory itself, as [Deploy on
Kubernetes](/deploy/platforms/kubernetes#_4-write-the-values-file) sets it up: mount nothing.

## 3. Configure the server

```yaml
server:
  ssl:
    termination: server
    certificate-path: /etc/sympauthy/tls/tls.crt
    key-path: /etc/sympauthy/tls/tls.key
```

- [`server.ssl.termination`](/reference/configuration/server#server-ssl) set to `server` has the server answer HTTPS,
  and only HTTPS, on its port, `8080` unless [`micronaut.server.port`](/reference/configuration/#micronaut) changes it.
  A request in plain HTTP gets no HTTP answer.
- `certificate-path` and `key-path` name the two files inside the mounted directory. On Kubernetes, the Helm chart
  writes both, naming the files it mounts: write only `termination`, as [Deploy on
  Kubernetes](/deploy/platforms/kubernetes#_4-write-the-values-file) does.
- `refresh-interval`, one hour unless you write it, is how often both files are read again. Keep it well inside the
  time your certificate is renewed before it expires, which only a certificate living a few hours comes near.

The server accepts TLS 1.3 and TLS 1.2, with the cipher suites the [Server](/reference/configuration/server) reference
lists, which no key changes.

## 4. Reach the server over HTTPS

Everything that reaches the server's port now speaks HTTPS: the proxy, which re-encrypts to it or passes TLS through
as [Put a reverse proxy in front](/deploy/reverse_proxy/#_2-choose-where-tls-ends) says, and a health check or a probe
asking [`/health`](/deploy/run/monitoring/conditions#on-health). [Put nginx in
front](/deploy/reverse_proxy/nginx#_2-re-encrypt-to-sympauthy-if-tls-ends-at-it) gives nginx's configuration to
re-encrypt, and [Deploy on Kubernetes](/deploy/platforms/kubernetes#_4-write-the-values-file) a Gateway's.

On Kubernetes, the Helm chart moves `/health` to a port of its own, in plain HTTP, where its probes ask: read it as
[Deploy on Kubernetes](/deploy/platforms/kubernetes#reading-health) says.

## 5. Check that it serves the certificate

Once the server runs with this configuration, its log's banner says the
server is ready and names where TLS ends:

```
INFO  c.s.ApplicationReadinessStatusPrinter - - TLS ends at the server.
```

From where the proxy runs, ask for the certificate the server answers with, at the name the proxy reaches it at:

```sh
echo | openssl s_client -connect sympauthy.internal:8080 2>/dev/null | openssl x509 -noout -subject -serial -enddate
```

It prints the subject, serial number and expiry of your certificate. Then ask for `/health` through your public URL:
`"certificate"` is among its entries, `UP`. On Kubernetes, read `/health` as [Deploy on
Kubernetes](/deploy/platforms/kubernetes#reading-health) says. Once the certificate is renewed, the same `openssl`
command prints the new serial number within `refresh-interval`.

## When a renewal cannot be served

**A renewal the server cannot serve keeps the certificate it serves.** The files are read again with the checks the
startup runs; a pair that fails them is not served, and the certificate read before it stays in service. The
`certificate` [condition](/deploy/run/monitoring/conditions) degrades, with impact `none`, and writes one ERROR line;
the server stays ready. It recovers once a later read passes, such as when the tool renewing the certificate writes the
files again.

**At startup, a certificate the server cannot serve leaves it unready.** A file missing or unreadable, a key that is not
the certificate's, a chain out of order, or a path not written is listed in the banner with the server's other
configuration errors, and `/health` answers `DOWN`. The server still answers HTTPS meanwhile, with a certificate it
signed itself, `CN=SympAuthy self-signed`, so a probe that does not check the certificate reads it unready rather than
failing to connect, and a proxy that checks it sends it no traffic. `certificate` is not among the entries of `/health`
while it does. **The files are not read again while the server is unready**: correct them, and restart it.

| The banner says, for                                    | What to fix                                                                  |
|---------------------------------------------------------|------------------------------------------------------------------------------|
| `termination`: must be present                          | the key is not written: write `server`, `proxy` or `none`                    |
| `termination`: is not supported                         | the value is misspelt: write `server`, `proxy` or `none`                     |
| `certificate-path`, `key-path` or `refresh-interval`: cannot apply unless `server.ssl.termination` is `server` | the key is written under `proxy` or `none`: remove it, or write `server` |
| `certificate-path` or `key-path`: must be present       | the path is not written                                                      |
| `certificate-path` or `key-path`: no file exists        | the path, or the directory mounted, is not the one the files are at          |
| `certificate-path` or `key-path`: is not a file that can be read | the file is not readable by user `65532`                                     |
| `key-path`: is not the key of the certificate           | the two files are of different pairs, as step 1's check shows                |
| `certificate-path`: must hold the certificate in PEM    | the chain is out of order, repeats a certificate, or is not PEM              |
| `key-path`: must hold one unencrypted private key       | the key is encrypted, of another algorithm, or smaller than 2048 bits        |
