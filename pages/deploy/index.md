# Deploy & Operate

This section is for the operator: the person who runs SympAuthy in their own infrastructure, sets its configuration
and keeps it healthy for the applications that sign their users in through it. Its guides go in the order a deployment
does, from what it is made of to running it in production.

## What is here today

- [What a deployment is made of](/deploy/components): the server, its database, its public URL and the rest, and the
  values to gather before installing.

**Install**

- [Install with Docker Compose](/deploy/install/docker_compose): SympAuthy and PostgreSQL on one machine, from files
  you copy.
- [Run the container image](/deploy/install/container_image): what any container platform needs to run SympAuthy.

**Go to production**

- [Production checklist](/deploy/production/checklist): what a production deployment sets before it serves its first
  user.
- [Prepare the database](/deploy/production/database): the database, its role, TLS, its connections and its backups.
- [Put a reverse proxy in front](/deploy/production/reverse_proxy): TLS, the paths to forward, and the proxy SympAuthy
  reads each user's address from.
- [Keep secrets out of the configuration](/deploy/production/secrets): which values are secrets, and how to pass them.
- [Sign in as the first administrator](/deploy/production/first_administrator): the admin console, and the invitation
  that opens it.

**Run**

- [Monitoring](/deploy/run/monitoring/): how SympAuthy reports whether it is healthy, how to turn its telemetry on, and
  which readings show an instance struggling. [Logs](/deploy/run/monitoring/logs),
  [Conditions](/deploy/run/monitoring/conditions), [Metrics](/deploy/run/monitoring/metrics) and
  [Traces](/deploy/run/monitoring/traces) detail each kind of report.

## What is still to be written

- Installing on Kubernetes.
- What SympAuthy keeps about a person, and for how long.
- Upgrading to a newer version.
- Troubleshooting a deployment.

The [configuration reference](/reference/configuration/) lists every key a deployment can set.
