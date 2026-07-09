# ModelDeployment

Serves `Qwen/Qwen3-1.7B` behind vLLM's OpenAI-compatible API, running on CPU. Built on
the official prebuilt CPU image (`vllm/vllm-openai-cpu`), so there is no source build
step and image builds stay fast.

## Endpoints

- `POST /v1/chat/completions`, `POST /v1/completions` — OpenAI-compatible inference
- `GET /health` — liveness check (used as the Railway healthcheck)
- `GET /metrics` — Prometheus metrics (scraped by `ObservabilityBackend`)

## Resource requirements (CPU-only PoC)

Qwen3-1.7B in bf16 is ~3.4 GB of weights, plus `VLLM_CPU_KVCACHE_SPACE` (default 4 GiB)
for the KV cache, plus request overhead. Budget **at least 8 GB RAM** on the Railway
service. Inference on CPU is materially slower than on GPU — this is expected for a PoC
and is exactly the kind of latency the Grafana dashboards are meant to visualize.

If the service gets OOM-killed, lower `VLLM_CPU_KVCACHE_SPACE` (e.g. `2`) or reduce
`MAX_NUM_SEQS`.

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
3. Optionally set Service Variables to override the defaults baked into the
   `Dockerfile` (`MODEL_NAME`, `VLLM_DTYPE`, `MAX_MODEL_LEN`, `MAX_NUM_SEQS`,
   `VLLM_CPU_KVCACHE_SPACE`, `VLLM_CPU_OMP_THREADS_BIND`, `HF_TOKEN`).
4. Enable **Public Networking** on the service and note the generated
   `*.up.railway.app` domain — you'll need it for:
   - `ObservabilityBackend/prometheus/prometheus.yml` (scrape target)
   - `ObservabilityDashboard` (`VLLM_ENDPOINT` env var, the traffic-generator target)
5. Attach a Railway volume mounted at `/app/.cache/huggingface` if you want the model
   weights to persist across restarts/redeploys instead of re-downloading.

Railway sets `$PORT` automatically; `entrypoint.sh` passes it through to `vllm serve`.

## Optional: distributed tracing to Tempo

vLLM has experimental OpenTelemetry trace export via `--otlp-traces-endpoint`. To try
it, add `opentelemetry-sdk`, `opentelemetry-exporter-otlp` to a custom layer in the
`Dockerfile` and set:

```
EXTRA_VLLM_ARGS=--otlp-traces-endpoint=grpc://<observability-backend-host>:4317
```

This is a stretch goal for the PoC — the core observability story here is the
Prometheus metrics + Grafana dashboards, which need no extra setup.
