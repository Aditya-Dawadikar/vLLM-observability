# ObservabilityBackend

Prometheus + Grafana + Tempo stack, wired together with `docker-compose.yml`.
Dashboards are the **official vLLM Grafana dashboards** pulled from the
[vllm-project/vllm](https://github.com/vllm-project/vllm/tree/main/examples/observability)
repo and auto-provisioned (no manual import needed):

- `grafana/dashboards/vllm-overview.json` — the main `prometheus_grafana/grafana.json` dashboard (latency, throughput, scheduler state)
- `grafana/dashboards/vllm-performance-statistics.json`
- `grafana/dashboards/vllm-query-statistics.json`

## Run locally

```bash
cp .env.example .env   # set a real GF_ADMIN_PASSWORD — compose refuses to start without it
docker compose up
```

- Grafana: http://localhost:3000 (anonymous viewer access is on by default; the
  dashboards live under the **vLLM** folder)
- Prometheus: http://localhost:9090 (loopback-only; see Security notes)
- Tempo: query API on :3200, OTLP receivers on :4317 (gRPC) / :4318 (HTTP) — all
  loopback-only

Before starting, point `prometheus/prometheus.yml` at your running `ModelDeployment`
instance:

- Local `ModelDeployment` via `docker compose up` on the host: uncomment the
  `host.docker.internal:8000` target and comment out the Railway one.
- Railway-deployed `ModelDeployment`: set the target to its public domain (see below).

## Deploy to Railway

Railway can import a `docker-compose.yml` directly and turn each service
(`prometheus`, `tempo`, `grafana`) into its own Railway service in the same project,
connected over Railway's private network. If your Railway account/plan doesn't offer
compose import, create three services manually from this folder, each pointed at a
different `image:`/command from `docker-compose.yml`, and use Railway private
networking hostnames (`prometheus.railway.internal`, `tempo.railway.internal`) in
place of the compose service names in `grafana/provisioning/datasources/datasources.yml`
and `tempo.yaml`'s `remote_write` URL.

Steps either way:

1. Deploy `ModelDeployment` first and copy its public Railway domain.
2. Edit `prometheus/prometheus.yml`, replacing `<MODEL_DEPLOYMENT_PUBLIC_DOMAIN>` with
   that domain (scheme is already set to `https`).
3. Deploy this stack. Enable **Public Networking** on the `grafana` service only —
   Prometheus and Tempo only need to be reachable from Grafana/each other internally.
   Never enable Public Networking on `prometheus` (its remote-write receiver is
   unauthenticated) or `tempo` (its OTLP receivers are unauthenticated).
4. On the Grafana service, set:
   - `GF_ADMIN_PASSWORD` — a real password (no default is baked in).
   - `DASHBOARD_ORIGIN` — the exact origin (scheme + host, no path) of the deployed
     `ObservabilityDashboard`, e.g. `https://dashboard-xxx.up.railway.app`. This is
     the only origin Grafana's CSP will allow to iframe it.
   - `GF_COOKIE_SAMESITE=none` and `GF_COOKIE_SECURE=true` (Railway serves Grafana
     over HTTPS, and cross-origin iframe embedding needs `SameSite=None`, not the
     local-dev `strict` fallback baked into `docker-compose.yml`).
5. Copy Grafana's public domain — `ObservabilityDashboard` needs it (`VITE_GRAFANA_URL`)
   to embed the dashboard.

## Security notes

- **Embedding is scoped, not wide open.** `GF_SECURITY_ALLOW_EMBEDDING=true` alone
  would let *any* site iframe this Grafana instance (it just drops
  `X-Frame-Options: deny`, which has no per-origin allow-list). We additionally set a
  CSP with `frame-ancestors 'self' ${DASHBOARD_ORIGIN}`, which is what actually
  restricts framing to just your `ObservabilityDashboard` origin. Set `DASHBOARD_ORIGIN`
  before deploying — it defaults to `http://localhost:5173` (the Vite dev server) for
  local testing.
- **No default admin password.** `docker-compose.yml` uses `${GF_ADMIN_PASSWORD:?...}`,
  which fails startup instead of silently falling back to `admin`. Set it in `.env`
  locally, or as a Service Variable on Railway.
- **Prometheus and Tempo are loopback-only** (`127.0.0.1:<port>:<port>`) in
  `docker-compose.yml`. `--web.enable-remote-write-receiver` (needed for Tempo's
  metrics-generator) and Tempo's OTLP receivers are both unauthenticated by design in
  these images, so they should never get a public Railway domain — container-to-
  container traffic between the three services works over the compose/Railway private
  network regardless of host port bindings.
- **Residual risk (accepted for this PoC):** Tempo's `metrics_generator` will turn
  spans from *any* OTLP producer that reaches it into Prometheus series, with no
  service-name allow-list. Since the OTLP ports aren't published beyond loopback and
  tracing from `ModelDeployment` is opt-in (see its README), the practical exposure is
  low, but this isn't a hardened multi-tenant setup.

## Notes

- The vLLM dashboards use datasource UID `${DS_PROMETHEUS}` as a template variable;
  the copies here have that pre-substituted to `prometheus`, matching the `uid:
  prometheus` set in `datasources.yml`, so they render immediately with no manual
  datasource picker step.
- Tempo's `metrics_generator` is enabled (service-graph + span-metrics) and
  remote-writes into Prometheus, which is why Prometheus is started with
  `--web.enable-remote-write-receiver`. This only produces data if vLLM traces are
  actually being sent (see `ModelDeployment/README.md`'s optional tracing section) —
  without that, Tempo just sits idle, which is fine for the PoC's primary
  metrics-only path.
