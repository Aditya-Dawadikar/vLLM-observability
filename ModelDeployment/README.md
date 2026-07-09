# ModelDeployment

Serves `Qwen/Qwen3-1.7B` behind vLLM's OpenAI-compatible API, running on CPU. Built on
the official prebuilt CPU image (`vllm/vllm-openai-cpu`), so there is no source build
step and image builds stay fast.

## Endpoints

- `POST /v1/chat/completions`, `POST /v1/completions` — OpenAI-compatible inference
- `GET /health` — liveness check (used as the Railway healthcheck)
- `GET /metrics` — Prometheus metrics (scraped by `ObservabilityBackend`)

## Authentication

If `VLLM_API_KEY` is set, vLLM requires `Authorization: Bearer <key>` on every `/v1/*`
route. `/health` and `/metrics` are never guarded (vLLM excludes them from the auth
middleware), so Prometheus scraping and Railway healthchecks keep working either way.

**Set `VLLM_API_KEY` before enabling Public Networking on Railway.** Without it, this
is an unauthenticated LLM inference API reachable by anyone with the URL — that's fine
for a quick loopback-only local test, but not once the service has a public domain.
`ObservabilityDashboard`'s traffic generator reads the same key from its own
`VLLM_API_KEY` env var and sends it as a bearer token (see its README).

## Configurable engine behavior

These map to the four things this PoC is meant to let you observe. Each is a
deploy-time setting (env var → `vllm serve` flag in `entrypoint.sh`) — changing one
means restarting/redeploying this service, then generating traffic from
`ObservabilityDashboard` to see the effect in Grafana:

| Concept | Env var | Flag | Notes |
|---|---|---|---|
| Context capping | `MAX_MODEL_LEN` | `--max-model-len` | Max prompt+generation tokens the engine accepts. `ObservabilityDashboard`'s "target context length" knob lets you approach/exceed this. |
| Continuous batching | `MAX_NUM_SEQS` | `--max-num-seqs` | Max sequences scheduled together per step. Pair with `ObservabilityDashboard`'s concurrency knob — throughput should keep climbing with concurrency up to roughly this value, then flatten. |
| Prefix caching | `ENABLE_PREFIX_CACHING` | `--enable-prefix-caching` / `--no-enable-prefix-caching` | Blank = vLLM auto-decides (on by default for most models). Watch `vllm:prefix_cache_hits_total` / `vllm:prefix_cache_queries_total` in Grafana while running the dashboard's "shared prefix" traffic mode. |
| PagedAttention | `BLOCK_SIZE` | `--block-size` | KV-cache block size in tokens; blank = vLLM's default. CPU docs recommend multiples of 32. Smaller blocks waste less memory per sequence but add scheduling overhead — more visible under the dashboard's high-`max_tokens` scenario. |

`ENABLE_CHUNKED_PREFILL` (`--enable-chunked-prefill`/`--no-enable-chunked-prefill`) is
also exposed — it's what keeps continuous batching responsive when a long prompt
(prefill) would otherwise block in-flight decodes for a whole step.

## Resource requirements (CPU-only PoC)

Qwen3-1.7B in bf16 is ~3.4 GB of weights, plus `VLLM_CPU_KVCACHE_SPACE` (default 4 GiB)
for the KV cache, plus request overhead. Budget **at least 8 GB RAM** on the Railway
service. Inference on CPU is materially slower than on GPU — this is expected for a PoC
and is exactly the kind of latency the Grafana dashboards are meant to visualize.

If the service gets OOM-killed, lower `VLLM_CPU_KVCACHE_SPACE` (e.g. `2`) or reduce
`MAX_NUM_SEQS`.

## Logging

Defaults to `VLLM_LOGGING_LEVEL=INFO`. Only bump this to `DEBUG` for local
troubleshooting — debug logs can include request content, and this service is meant to
end up with a public Railway domain.

## Run locally

```bash
cp .env.example .env
docker compose up --build
```

Then:

```bash
curl http://localhost:8000/health
curl http://localhost:8000/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{"model":"Qwen/Qwen3-1.7B","messages":[{"role":"user","content":"Say hi in 5 words."}]}'
```

First start will download the model from Hugging Face into the `hf-cache` volume, so
the first request can take a while.

## Deploy to Railway

1. Create a new Railway service from this folder (`ModelDeployment/`) as the root
   directory, builder = Dockerfile.
2. It will pick up `railway.toml` for build/healthcheck/restart settings automatically.
3. Set Service Variables to override the defaults baked into the `Dockerfile`
   (`MODEL_NAME`, `VLLM_DTYPE`, `MAX_MODEL_LEN`, `MAX_NUM_SEQS`, `BLOCK_SIZE`,
   `ENABLE_PREFIX_CACHING`, `ENABLE_CHUNKED_PREFILL`, `VLLM_CPU_KVCACHE_SPACE`,
   `VLLM_CPU_OMP_THREADS_BIND`, `HF_TOKEN`, `OTLP_TRACES_ENDPOINT`,
   `OTEL_SERVICE_NAME`). **Set `VLLM_API_KEY` to a strong random value** — see
   Authentication above.
4. Enable **Public Networking** on the service and note the generated
   `*.up.railway.app` domain — you'll need it for:
   - `ObservabilityBackend/prometheus/prometheus.yml` (scrape target)
   - `ObservabilityDashboard` (`VLLM_ENDPOINT` env var, the traffic-generator target)
5. Attach a Railway volume mounted at `/app/.cache/huggingface` if you want the model
   weights to persist across restarts/redeploys instead of re-downloading.

Railway sets `$PORT` automatically; `entrypoint.sh` passes it through to `vllm serve`.

## Distributed tracing to Tempo

vLLM emits one OpenTelemetry trace per request via `--otlp-traces-endpoint`; the OTel
SDK packages this needs ship bundled with vLLM, no extra install required.
`entrypoint.sh` passes the flag whenever `OTLP_TRACES_ENDPOINT` is set — blank disables
tracing entirely.

For local docker-compose runs where `ObservabilityBackend` is also up on the same host,
`.env.example` defaults this to `grpc://host.docker.internal:4317`, which reaches
Tempo's OTLP receiver (widened from loopback-only in `ObservabilityBackend`'s
`docker-compose.yml` for exactly this). Traces then show up in `ObservabilityDashboard`'s
Tempo tab. On Railway, point it at Tempo's private domain instead, e.g.
`grpc://tempo.railway.internal:4317`, and add `OTLP_TRACES_ENDPOINT`/`OTEL_SERVICE_NAME`
to the Service Variables listed in step 3 above.
