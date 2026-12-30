# Deploy & Operate

This section is for the operator: the person who runs SympAuthy in their own infrastructure, sets its configuration
and keeps it healthy for the applications that sign their users in through it. Its guides go in the order a deployment
does: what it is made of, what production asks of it, deploying it on a platform, then running it. To try SympAuthy on
your own machine first, [Run SympAuthy locally](/getting-started/run_locally) is in Get started.

## What is here today

- [What a deployment is made of](/deploy/components): the server, its database, its public URL and the rest, and the
  values to gather before going to production.
- [Production checklist](/deploy/checklist): what a production deployment sets before it serves its first user.
- [Keep secrets out of the configuration](/deploy/secrets): which values are secrets, and how to pass them.

**Database**

- [Prepare the database](/deploy/database/): the database, its role, TLS, its connections and its backups, with any
  database SympAuthy runs on. [Prepare PostgreSQL](/deploy/database/postgresql) gives its commands for PostgreSQL.

**Reverse proxy**

- [Put a reverse proxy in front](/deploy/reverse_proxy/): where TLS ends, the paths to forward, and the proxy SympAuthy
  reads each user's address from, with any proxy. [Put nginx in front](/deploy/reverse_proxy/nginx) gives its
  configuration for nginx.

**TLS at the server**

- [Serve HTTPS from SympAuthy](/deploy/tls/): the certificate the server answers HTTPS with when TLS ends at it, and
  how a renewal reaches it without a restart. [Serve a cert-manager certificate](/deploy/tls/cert_manager) gives its
  configuration on Kubernetes, for the certificate the Helm chart has cert-manager issue.

**Deploy**

- [Deploy with Docker Compose](/deploy/platforms/docker_compose): SympAuthy and PostgreSQL on one machine, behind your
  reverse proxy.
- [Deploy on Kubernetes](/deploy/platforms/kubernetes): SympAuthy installed with its Helm chart, behind a Gateway API
  implementation re-encrypting to it.

**Run**

- [Sign in as the first administrator](/deploy/run/first_administrator): the admin console, and the invitation that
  opens it.
- [Monitoring](/deploy/run/monitoring/): how SympAuthy reports whether it is healthy, how to turn its telemetry on, and
  which readings show an instance struggling. [Logs](/deploy/run/monitoring/logs),
  [Conditions](/deploy/run/monitoring/conditions), [Metrics](/deploy/run/monitoring/metrics) and
  [Traces](/deploy/run/monitoring/traces) detail each kind of report.

## What is still to be written

- What SympAuthy keeps about a person, and for how long.
- Upgrading to a newer version.
- Troubleshooting a deployment.

The [configuration reference](/reference/configuration/) lists every key a deployment can set.
