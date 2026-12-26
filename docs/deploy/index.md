# Deploy & Operate

This section is for the operator: the person who runs SympAuthy in their own infrastructure, sets its configuration
and keeps it healthy for the applications that sign their users in through it.

## What is here today

- [Monitoring](/deploy/monitoring/): how SympAuthy reports whether it is healthy, how to turn its telemetry on, and
  which readings show an instance struggling. [Logs](/deploy/monitoring/logs),
  [Conditions](/deploy/monitoring/conditions), [Metrics](/deploy/monitoring/metrics) and
  [Traces](/deploy/monitoring/traces) detail each kind of report.

## What is still to be written

The pages that take you from installing SympAuthy to running it in production are still being written: what a
deployment is made of, the container image, a Docker Compose setup, the database, a reverse proxy in front of the
server, its secrets, a checklist of what a production deployment must set, and signing in as the first
administrator.

Until they are, [Run SympAuthy locally](/getting-started/run_locally) shows a server running with Docker and
PostgreSQL, and the [configuration reference](/reference/configuration/) lists every key a deployment can set.
