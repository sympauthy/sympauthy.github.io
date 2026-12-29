# Serve a cert-manager certificate

This page gives the Kubernetes configuration of [Serve HTTPS from SympAuthy](/deploy/tls/) for a certificate
[cert-manager](https://cert-manager.io/) issues and renews: the `Certificate` it issues it from, the Secret mounted into
the SympAuthy pod, and the probes over HTTPS. That guide says what the server reads, when, and what it does with a
renewal it cannot serve; follow it, and take the configuration of its steps 1 to 4 from here.

## Before you start

You need:

- a Kubernetes cluster with cert-manager installed, and an
  [`Issuer`](https://cert-manager.io/docs/configuration/) whose certificates your proxy trusts, such as a [CA
  issuer](https://cert-manager.io/docs/configuration/ca/) whose root certificate you give the proxy;
- the namespace SympAuthy runs in, here `auth`, and the Service the proxy reaches it through, here `sympauthy`;
- a proxy that re-encrypts to the server and checks its certificate, as [Put a reverse proxy in
  front](/deploy/reverse_proxy/#_2-choose-where-tls-ends) describes, such as a Gateway with a
  [`BackendTLSPolicy`](https://gateway-api.sigs.k8s.io/api-types/backendtlspolicy/).

## 1. Issue the certificate

```yaml
apiVersion: cert-manager.io/v1
kind: Certificate
metadata:
  name: sympauthy-tls
  namespace: auth
spec:
  secretName: sympauthy-tls
  dnsNames:
    - sympauthy.auth.svc
    - sympauthy.auth.svc.cluster.local
  issuerRef:
    name: <your issuer>
    kind: Issuer
  privateKey:
    algorithm: ECDSA
    size: 256
```

- **`dnsNames`** are the names of the Service the proxy reaches the server through, which the proxy checks the
  certificate against.
- **`privateKey`** asks for an ECDSA key on P-256, one of the keys
  [`key-path`](/reference/configuration/server#server-ssl) accepts; cert-manager's `Ed25519` is not among them. Its
  `encoding` and `rotationPolicy`, left as cert-manager sets them, both suit the server.
- **The lifetime and the renewal are left to cert-manager**, which renews a certificate two thirds of the way through
  its life, leaving the last third for the server to pick the renewal up. A `renewBefore` you write sets that margin
  instead: keep it well above [`server.ssl.refresh-interval`](/reference/configuration/server#server-ssl), one hour
  unless you change it, which only a certificate living a few hours comes near.

cert-manager writes the Secret `sympauthy-tls`, whose `tls.crt` holds the certificate followed by its chain, in the
order the server reads, and `tls.key` its key.

## 2. Mount the Secret as a directory

In the pod spec of SympAuthy's Deployment:

```yaml
volumes:
  - name: tls
    secret:
      secretName: sympauthy-tls
containers:
  - name: sympauthy
    volumeMounts:
      - name: tls
        mountPath: /etc/sympauthy/tls
        readOnly: true
```

**Mount the whole Secret, never one key of it through `subPath`.** The kubelet writes a renewed Secret into the
mounted directory within a minute or two, and never updates a file mounted through `subPath`: the server would serve
the first certificate until it expires.

## 3. Configure the server

```yaml
server:
  ssl:
    termination: server
    certificate-path: /etc/sympauthy/tls/tls.crt
    key-path: /etc/sympauthy/tls/tls.key
```

These are the keys of [step 3](/deploy/tls/#_3-configure-the-server) of the guide, naming the two files of the Secret.

## 4. Probe over HTTPS

```yaml
readinessProbe:
  httpGet:
    path: /health/readiness
    port: 8080
    scheme: HTTPS
livenessProbe:
  httpGet:
    path: /health/liveness
    port: 8080
    scheme: HTTPS
```

The kubelet does not check the certificate of a probe, so it reads the server's readiness even while the server
answers with the certificate it signed itself. [Conditions](/deploy/run/monitoring/conditions#on-health) says what
each probe reports.

## 5. Check a renewal

The certificate is issued once cert-manager reports it ready:

```sh
kubectl -n auth get certificate sympauthy-tls
```

`READY` is `True`. In a second terminal, forward a port to the server, and leave it running:

```sh
kubectl -n auth port-forward deploy/sympauthy 8080:8080
```

Once it prints `Forwarding from 127.0.0.1:8080`, read the serial number the server answers with:

```sh
echo | openssl s_client -connect localhost:8080 2>/dev/null | openssl x509 -noout -serial
```

Then have cert-manager renew it now, with [`cmctl`](https://cert-manager.io/docs/reference/cmctl/):

```sh
cmctl renew -n auth sympauthy-tls
```

Within `refresh-interval` and the minute or two the kubelet takes, the same `openssl` command prints another serial
number, and `/health` still lists `"certificate"` as `UP`. Stop the port forward with Ctrl-C.
