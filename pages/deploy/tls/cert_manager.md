# Serve a cert-manager certificate

This page gives the configuration of [Serve HTTPS from SympAuthy](/deploy/tls/) for a certificate
[cert-manager](https://cert-manager.io/) issues and renews, on Kubernetes, with the Helm chart [Deploy on
Kubernetes](/deploy/platforms/kubernetes) installs: the values that have the chart render the `Certificate`, what
cert-manager decides for it, and a check that a renewal is served. That guide says what the server reads, when, and
what it does with a renewal it cannot serve. Of its steps, cert-manager writes the files of step 1, a key and the
certificate issued for it, so step 1's check is not needed, and the chart does steps 2 and 3: it mounts the Secret as
a directory, and writes `certificate-path` and `key-path` itself.

## Before you start

You need:

- cert-manager, with an issuer of your cluster's private authority, such as a [CA
  issuer](https://cert-manager.io/docs/configuration/ca/), here the `ClusterIssuer` `private-ca`. [cert-manager's
  documentation](https://cert-manager.io/docs/configuration/) lists the other issuers;
- [Deploy on Kubernetes](/deploy/platforms/kubernetes), followed up to its values file, which gives the gateway the
  authority's certificate to check the server's against;
- [`cmctl`](https://cert-manager.io/docs/reference/cmctl/), cert-manager's command line, for the check of step 2.

## 1. Have the chart issue the certificate

In the values file of Deploy on Kubernetes:

```yaml
tls:
  certificate:
    enabled: true
    issuerRef:
      name: private-ca
      kind: ClusterIssuer
      group: cert-manager.io
```

The chart renders a `Certificate`, named after the release, `sympauthy`, for the names of the server's Service:
`sympauthy`, `sympauthy.sympauthy`, `sympauthy.sympauthy.svc` and `sympauthy.sympauthy.svc.cluster.local`. The
gateway checks the certificate against `sympauthy.sympauthy.svc`. cert-manager writes it into the Secret
`sympauthy-tls`, whose `tls.crt` holds the certificate followed by its chain, in the order the server reads, and
`tls.key` its key. A cluster whose DNS domain is not `cluster.local` writes its own in
`tls.certificate.clusterDomain`.

**The chart mounts the Secret as a directory, and names its two files in the server's configuration.** The kubelet
writes a renewed Secret into the mounted directory within a minute or two, and the server reads the files again every
[`server.ssl.refresh-interval`](/reference/configuration/server#server-ssl), so a renewal is served without a restart.
Leave `certificate-path` and `key-path` out of `config`.

What cert-manager decides, the chart passes through as it is:

- **The private key is cert-manager's default**, RSA of 2048 bits, one of the keys
  [`key-path`](/reference/configuration/server#server-ssl) accepts.
- **The lifetime and the renewal are cert-manager's.** It issues a certificate for 90 days by default, and renews it
  two thirds of the way through its life. The last third, a month, leaves the server far more than `refresh-interval`,
  one hour unless you change it, to pick the renewal up.

## 2. Check a renewal

Once the server is deployed, the certificate is issued once cert-manager reports it ready:

```sh
kubectl -n sympauthy get certificate sympauthy
```

`READY` is `True`. In a second terminal, forward the server's port, and the port it answers `/health` on, as [Deploy
on Kubernetes](/deploy/platforms/kubernetes#reading-health) says, and leave it running:

```sh
kubectl -n sympauthy port-forward deployment/sympauthy 8080:8080 8081:8081
```

Once it prints `Forwarding from 127.0.0.1:8080`, read the serial number the server answers with:

```sh
echo | openssl s_client -connect localhost:8080 2>/dev/null | openssl x509 -noout -serial
```

Then have cert-manager renew it now:

```sh
cmctl renew -n sympauthy sympauthy
```

Within `refresh-interval` and the minute or two the kubelet takes, the same `openssl` command prints another serial
number, and `curl http://localhost:8081/health` still lists `"certificate"` as `UP`. Stop the port forward with Ctrl-C.
