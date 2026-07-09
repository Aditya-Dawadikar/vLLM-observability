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
cp .env.example .env
docker compose up
```

- Grafana: http://localhost:3000 (anonymous viewer access is on by default; the
  dashboards live under the **vLLM** folder)
- Prometheus: http://localhost:9090
- Tempo: query API on :3200, OTLP receivers on :4317 (gRPC) / :4318 (HTTP)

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
4. Set `GF_COOKIE_SAMESITE=none` and `GF_COOKIE_SECURE=true` on the Grafana service
   (Railway serves it over HTTPS, so third-party iframe embedding needs this) and set
   a real `GF_ADMIN_PASSWORD`.
5. Copy Grafana's public domain — `ObservabilityDashboard` needs it (`VITE_GRAFANA_URL`)
   to embed the dashboard.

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
