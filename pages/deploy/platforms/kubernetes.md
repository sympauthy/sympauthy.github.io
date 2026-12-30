# Deploy on Kubernetes

This guide installs SympAuthy on a Kubernetes cluster with its Helm chart, from the configuration the [production
checklist](/deploy/checklist) and the guides it sends you to had you write. The server answers HTTPS with a certificate
cert-manager issues, a Gateway API implementation re-encrypts to it, and only the gateway's pods reach it. At the end,
the server serves your users at its public URL, through your Gateway.

The guide sets the values a production deployment needs. The chart's
[`values.yaml`](https://github.com/sympauthy/sympauthy-helm/blob/sympauthy-0.3.0/charts/sympauthy/values.yaml) is the
reference for each of them and for every other value the chart takes, and its
[`examples/`](https://github.com/sympauthy/sympauthy-helm/tree/sympauthy-0.3.0/examples) hold a values file for each
topology this page names.

## Before you start

You need:

- a cluster at Kubernetes 1.25 or later, its nodes reaching `ghcr.io`, where the server's image is public and needs no
  login, and Helm;
- a network plugin that enforces NetworkPolicy: a cluster that accepts a policy without applying it leaves the server
  open to every pod;
- the Gateway API at v1.4 or later, where `BackendTLSPolicy` is in the standard channel, and an implementation of it
  that supports `BackendTLSPolicy`;
- a Gateway serving your public URL's host, here `public` in the namespace `gateway-system`:
  - its HTTPS listener, here `https`, holds the certificate of your public URL and admits routes from SympAuthy's
    namespace, here `sympauthy`;
  - its HTTP listener redirects every request to HTTPS, as [Put a reverse proxy in
    front](/deploy/reverse_proxy/#_2-choose-where-tls-ends) asks of the proxy;
- cert-manager, with a `ClusterIssuer` of your cluster's private authority, here `private-ca`, and trust-manager. The
  authority's certificate is in a Secret, here `private-ca`, under `ca.crt`, in the namespace trust-manager reads,
  `cert-manager` unless you changed it;
- the database [Prepare the database](/deploy/database/) prepared, reachable from the cluster;
- the configuration file the [production checklist](/deploy/checklist) had you write, `application.yml`, and the value
  of each secret it holds. It writes [`server.ssl.termination: server`](/deploy/checklist#_3-say-where-tls-ends): in a
  cluster, every pod reaches every other by default, so TLS ends at the server, as [Put a reverse proxy in
  front](/deploy/reverse_proxy/#_2-choose-where-tls-ends) says.

## 1. Add the chart's repository

```sh
helm repo add sympauthy https://sympauthy.github.io/sympauthy-helm
helm repo update
```

This guide installs version `0.3.0` of the chart, which runs the server release its `appVersion` names, from
`ghcr.io/sympauthy/sympauthy`. A release's tag stays where it was published, so the cluster pulls the image from there.

## 2. Give the namespace the private authority

Create the namespace SympAuthy runs in:

```sh
kubectl create namespace sympauthy
```

The gateway checks the server's certificate against your private authority, which it reads from a ConfigMap in that
namespace. Have trust-manager write the authority's certificate there, with a `Bundle`, in `bundle.yaml`:

```yaml
apiVersion: trust.cert-manager.io/v1alpha1
kind: Bundle
metadata:
  name: private-ca
spec:
  sources:
    - secret:
        name: private-ca
        key: ca.crt
  target:
    configMap:
      key: ca.crt
    namespaceSelector:
      matchLabels:
        kubernetes.io/metadata.name: sympauthy
```

```sh
kubectl apply -f bundle.yaml
kubectl -n sympauthy get configmap private-ca
```

The ConfigMap `private-ca` is listed. The `Bundle` is your cluster's: it writes the same ConfigMap into every namespace
its selector matches.

## 3. Put the secrets in a Secret

The chart lets you set no environment variable of your own on the server, so the secrets reach it as a second
configuration file, as
[step 3](/deploy/secrets#_3-pass-the-values-to-the-container) of Keep secrets out of the configuration describes. Move
each secret key out of `application.yml`, rather than leaving a `${…}` placeholder behind, into `secrets.yml`:

```yaml
r2dbc:
  datasources:
    default:
      password: <the database password>
```

Then store it as the `application.yml` key of a Secret, and delete the file:

```sh
kubectl -n sympauthy create secret generic sympauthy-secret-config --from-file=application.yml=secrets.yml
rm secrets.yml
```

A deployment managing its secrets with a tool of its own has that tool write the same Secret. The chart mounts it after
the configuration, and the server merges both. A change to the Secret does not restart the server, which reads it once,
as it starts: restart it with `kubectl -n sympauthy rollout restart deployment/sympauthy`.

## 4. Write the values file

Create `values.yaml`:

```yaml
environments:
  - default
  - admin

config:
  server:
    ssl:
      termination: server
  urls:
    root: https://auth.example.com
  auth:
    issuer: https://auth.example.com
  # … every other key of your application.yml

existingSecret: sympauthy-secret-config

httpRoute:
  enabled: true
  parentRefs:
    - name: public
      namespace: gateway-system
      sectionName: https
  hostnames:
    - auth.example.com

tls:
  certificate:
    enabled: true
    issuerRef:
      name: private-ca
      kind: ClusterIssuer
      group: cert-manager.io
  backendTLSPolicy:
    caCertificateRefs:
      - group: ""
        kind: ConfigMap
        name: private-ca

networkPolicy:
  enabled: true
  from:
    - namespaceSelector:
        matchLabels:
          kubernetes.io/metadata.name: <the namespace of your gateway's pods>
      podSelector:
        matchLabels:
          <a label of your gateway's pods>: <its value>
```

- **`environments`** lists the [environments](/reference/configuration/environments) of [step
  1](/deploy/checklist#_1-turn-on-the-environments) of the checklist. Add every other one the checklist had you turn
  on, such as `mail`. The chart's default is `default` alone, which leaves the server unready until you write the
  admin console's keys yourself.
- **`config`** is your `application.yml`, all of it, as the server reads it, indented under `config`. Leave out
  `server.ssl.certificate-path` and `server.ssl.key-path`: the chart writes both, naming the certificate it mounts.
- **`existingSecret`** is the Secret of step 3.
- **`httpRoute`** attaches the server to your Gateway, under your public URL's host. `sectionName` names the HTTPS
  listener alone, so the route is never served over plain HTTP.
- **`tls.certificate`** has cert-manager issue the certificate the server answers HTTPS with, from your private
  authority. [Serve a cert-manager certificate](/deploy/tls/cert_manager) says what it issues and how a renewal reaches
  the server.
- **`tls.backendTLSPolicy.caCertificateRefs`** names the ConfigMap of step 2. The chart renders a `BackendTLSPolicy`,
  which has the gateway re-encrypt to the server and check its certificate against that authority and the name of its
  Service, `sympauthy.sympauthy.svc`. This is the proxy's half of re-encryption that [Serve HTTPS from
  SympAuthy](/deploy/tls/#_4-reach-the-server-over-https) asks for.
- **`networkPolicy`** admits to the server only the pods of your gateway, as [step
  5](/deploy/reverse_proxy/#_5-close-the-server-to-everything-but-the-proxy) of Put a reverse proxy in front asks.
  Those pods are your Gateway API implementation's own, and its documentation gives the namespace they run in and their
  labels. A gateway that runs outside the cluster, such as a cloud's managed load balancer, has no pods to select: it
  reaches the server from addresses, which you admit with an `ipBlock` in `from`, from the ranges its documentation
  gives.

### Name the gateway, if it sets a header SympAuthy reads

[Step 4](/deploy/reverse_proxy/#_4-tell-sympauthy-which-proxy-it-is-behind) of Put a reverse proxy in front names the
proxy the server reads each user's address from, in
[`advanced.security-context.ip`](/reference/configuration/advanced#advanced-security-context-ip), under `config`. A
gateway the [Security Context](/reference/configuration/security-context#the-edges) page lists no name for cannot be
named, unless it writes the caller's address alone in a header of its own, which `ip.header` then reads. Otherwise
leave the key out, and the server records the gateway's address for every user. A gateway built on Envoy is one of
them, since it only appends the address to `X-Forwarded-For`, until
[sympauthy/sympauthy#946](https://github.com/sympauthy/sympauthy/issues/946) lets it be named.

The gateway sees the caller's address only if the load balancer in front of it passes it on. That depends on the
gateway's own Service, which these values do not set: it needs `externalTrafficPolicy: Local`, or a load balancer
speaking the PROXY protocol to the gateway.

## 5. Install the chart

```sh
helm install sympauthy sympauthy/sympauthy --version 0.3.0 --namespace sympauthy --values values.yaml
```

The release is named `sympauthy`, and so are the Deployment, the Service and the `Certificate` the chart renders. To
change the configuration later, edit `values.yaml` and run the same command with `helm upgrade` in place of
`helm install`: the chart restarts the server when its values change.

## 6. Check the deployment

cert-manager has issued the certificate once it reports it ready:

```sh
kubectl -n sympauthy get certificate sympauthy
```

`READY` is `True`. Then wait for the server:

```sh
kubectl -n sympauthy rollout status deployment/sympauthy
```

It prints `deployment "sympauthy" successfully rolled out` once the server reports itself ready. Read its log:

```sh
kubectl -n sympauthy logs deployment/sympauthy
```

It holds the banner of a ready server, followed by the issuer, the line `- TLS ends at the server.`, the address of the
admin console, and the line of the invitation that creates its first administrator, which [Sign in as the first
administrator](/deploy/run/first_administrator) uses. A configuration error is listed in the banner instead, with the
key it concerns, and the server stays unready: `rollout status` keeps waiting, and fails once the deployment exceeds
its progress deadline, ten minutes.

Read `/health` as [the next section](#reading-health) says: it answers `"status":"UP"`, with `"config"`,
`"database"` and `"certificate"` among its entries.

Then go through the [checks of the production checklist](/deploy/checklist#_10-check-the-deployment), reading `/health`
that way. Through your public URL, the discovery document names it as its `issuer`, and a request over plain HTTP is
redirected:

```sh
curl -I http://auth.example.com/
```

It answers a redirect, a `301` or a `302`, to the same URL over `https`.

Finish with the last step of each other guide you followed, which checks its part on the deployed server: [the
database's](/deploy/database/#_6-check-the-connection), [the reverse
proxy's](/deploy/reverse_proxy/#_6-check-it-through-your-public-url), [the
secrets'](/deploy/secrets#_4-check-that-the-file-holds-no-secret), and, for the certificate, [the renewal
check](/deploy/tls/cert_manager#_2-check-a-renewal) of Serve a cert-manager certificate.

## Reading `/health`

**The chart moves `/health` to a port of its own, `8081`, in plain HTTP.** The Service does not publish that port, and
the server stops answering `/health` on its main port, so through your public URL `/health` answers a `401`. The
kubelet's probes ask on `8081`. To read it yourself, forward a port to the server, and leave it running:

```sh
kubectl -n sympauthy port-forward deployment/sympauthy 8081:8081
```

Once it prints `Forwarding from 127.0.0.1:8081`, ask from a second terminal:

```sh
curl http://localhost:8081/health
```

The forward reaches one pod of the deployment: with several, name each one, as `pod/<its name>`, to read its
`/health`. Stop the forward with Ctrl-C.

**No monitor in the cluster reads `/health`.** The NetworkPolicy admits the gateway's pods to the server's main port
alone, so until the chart admits a monitor to `8081`, in
[sympauthy/sympauthy-helm#7](https://github.com/sympauthy/sympauthy-helm/issues/7), alerting on it is left to the
probes. [Conditions](/deploy/run/monitoring/conditions#on-health) says what each probe reports.

## Other topologies

- **An Ingress controller** in place of a Gateway API implementation re-encrypts to the server with annotations of its
  own. The chart's
  [`examples/traefik-ingress.yaml`](https://github.com/sympauthy/sympauthy-helm/blob/sympauthy-0.3.0/examples/traefik-ingress.yaml)
  shows them for Traefik.
- **A service mesh that refuses plain HTTP to the server** encrypts the hop itself: write `server.ssl.termination:
  proxy` under `config`, as [Put a reverse proxy in front](/deploy/reverse_proxy/#_2-choose-where-tls-ends) allows,
  and leave `tls` out. The chart then mounts no certificate.

## Next steps

The server serves your users. [Sign in as the first administrator](/deploy/run/first_administrator) to open its admin
console, then turn on [monitoring](/deploy/run/monitoring/) to watch it.
