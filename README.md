# vLLM Observability Stack (PoC)

A small proof-of-concept: serve a real LLM with vLLM on CPU, watch it in Grafana, and
generate traffic against it from a browser UI — three independently deployable
Railway services.

```
                     ┌───────────────────────────┐
                     │   ObservabilityDashboard   │
  browser ─────────► │  React UI + Express server │
                     │  (traffic generator)       │
                     └──────────┬────────┬────────┘
                                │        │
                    embeds      │        │ POST /v1/chat/completions
                 Grafana iframe │        ▼
                     ┌──────────▼──────┐ ┌──────────────────┐
                     │ ObservabilityBackend │ scrapes /metrics │  ModelDeployment  │
                     │ Prometheus+Grafana+  │◄─────────────────┤  vLLM (Qwen3-1.7B)│
                     │ Tempo (docker-compose)│                  │  on Railway CPU   │
                     └──────────────────┘                      └──────────────────┘
```

## Folders

- **`ModelDeployment/`** — Dockerfile + entrypoint that serves `Qwen/Qwen3-1.7B` via
  vLLM's OpenAI-compatible API on CPU, built on the official `vllm/vllm-openai-cpu`
  image. Exposes `/v1/chat/completions`, `/metrics`, `/health`.
- **`ObservabilityBackend/`** — `docker-compose.yml` for Prometheus + Grafana + Tempo,
  provisioned with the official vLLM Grafana dashboards
  ([vllm-project/vllm/examples/observability](https://github.com/vllm-project/vllm/tree/main/examples/observability))
  so they're live on first boot, no manual import.
- **`ObservabilityDashboard/`** — React (Vite) UI to configure and fire synthetic
  traffic at `ModelDeployment`, with the vLLM Grafana dashboard embedded in an iframe.

Each folder has its own README with local-dev and Railway deployment steps.

## Deployment order

The services have a dependency chain, so deploy in this order. **Set `VLLM_API_KEY`
on `ModelDeployment` before enabling its Public Networking** — see that folder's
README; it's an unauthenticated LLM API otherwise.

1. **`ModelDeployment`** → note its public Railway domain.
2. **`ObservabilityBackend`** → edit `prometheus/prometheus.yml` to scrape that domain
   (comment out the `host.docker.internal` block, uncomment the Railway/`https` one),
   set a real `GF_ADMIN_PASSWORD`, then deploy → note Grafana's public Railway domain.
3. **`ObservabilityDashboard`** → set `VLLM_ENDPOINT`/`VLLM_API_KEY` (from step 1) and
   `VITE_GRAFANA_URL` (from step 2) as build args/service variables, then deploy →
   note its public domain.
4. Go back to `ObservabilityBackend` and set `DASHBOARD_ORIGIN` (step 3's domain) plus
   `GF_COOKIE_SAMESITE=none`/`GF_COOKIE_SECURE=true` on Grafana, so the CSP allows the
   dashboard to iframe it.

## Local dev (no Railway)

```bash
# terminal 1
cd ModelDeployment && cp .env.example .env && docker compose up --build

# terminal 2
cd ObservabilityBackend && cp .env.example .env && docker compose up

# terminal 3 & 4
cd ObservabilityDashboard
npm run install:all
cp server/.env.example server/.env   # VLLM_ENDPOINT=http://localhost:8000 (default)
cp client/.env.example client/.env   # VITE_GRAFANA_URL=http://localhost:3000 (default)
npm run dev:server   # terminal 3
npm run dev:client   # terminal 4
```

Open http://localhost:5173, start traffic, and watch the vLLM dashboard update in the
embedded panel (and directly at http://localhost:3000).

## Testing specific vLLM behaviors

`ObservabilityDashboard` has a **Scenario** dropdown (Continuous batching / Prefix
caching / Context capping / PagedAttention) that sets concurrency, max tokens, traffic
mode, and target context length to shape traffic around each concept — e.g. "Prefix
caching" sends requests sharing one long prompt prefix so Grafana's new "Prefix Cache
Hit Rate" panel actually moves. The underlying engine settings themselves
(`ENABLE_PREFIX_CACHING`, `BLOCK_SIZE`, `MAX_MODEL_LEN`, `MAX_NUM_SEQS`,
`ENABLE_CHUNKED_PREFILL`) are deploy-time env vars on `ModelDeployment` — see its
README's "Configurable engine behavior" table. Prompts are drawn server-side from a
bundled dataset (see `server/prompts.js`) — either fully random per request, or a
shared prefix with a short random suffix — so no prompt text is entered in the UI.

## What's real vs. stretch goal here

- Prometheus + Grafana metrics is the core, verified path — vLLM exposes `/metrics`
  natively, no extra instrumentation needed.
- Tempo tracing is wired end to end: `ModelDeployment` passes `--otlp-traces-endpoint`
  (env var `OTLP_TRACES_ENDPOINT`, on by default for local docker-compose runs) so one
  span per request lands in Tempo, and `ObservabilityDashboard`'s "Tempo Traces &
  Timeline" tab lets you search recent traces and inspect a trace's span waterfall. See
  `ModelDeployment/README.md`'s "Distributed tracing to Tempo" section for the Railway
  wiring. Set `OTLP_TRACES_ENDPOINT` blank to disable.
