#!/bin/sh
# Railway injects the public port via $PORT; default to 8000 for local/docker-compose runs.
set -e

API_KEY_ARGS=""
if [ -n "$VLLM_API_KEY" ]; then
  API_KEY_ARGS="--api-key $VLLM_API_KEY"
fi

# PagedAttention KV-cache block size (tokens per block). Unset = vLLM's own
# default. CPU docs recommend multiples of 32.
BLOCK_SIZE_ARGS=""
if [ -n "$BLOCK_SIZE" ]; then
  BLOCK_SIZE_ARGS="--block-size $BLOCK_SIZE"
fi

# Prefix caching: reuses KV-cache blocks across requests that share a prompt
# prefix. Unset = vLLM auto-decides (on by default for supported models).
PREFIX_CACHING_ARGS=""
case "$ENABLE_PREFIX_CACHING" in
  true|1) PREFIX_CACHING_ARGS="--enable-prefix-caching" ;;
  false|0) PREFIX_CACHING_ARGS="--no-enable-prefix-caching" ;;
esac

# Chunked prefill: splits long prompts across scheduler steps so they share
# batch slots with in-flight decodes — part of how continuous batching stays
# responsive under mixed prefill/decode load. Unset = vLLM auto-decides.
CHUNKED_PREFILL_ARGS=""
case "$ENABLE_CHUNKED_PREFILL" in
  true|1) CHUNKED_PREFILL_ARGS="--enable-chunked-prefill" ;;
  false|0) CHUNKED_PREFILL_ARGS="--no-enable-chunked-prefill" ;;
esac

# OTLP trace export (one span per request) to Tempo. Unset = tracing off. The
# OTel SDK packages this needs ship bundled with vLLM, no extra install required.
OTLP_TRACES_ARGS=""
if [ -n "$OTLP_TRACES_ENDPOINT" ]; then
  export OTEL_EXPORTER_OTLP_TRACES_INSECURE=true
  export OTEL_SERVICE_NAME="${OTEL_SERVICE_NAME:-vllm}"
  OTLP_TRACES_ARGS="--otlp-traces-endpoint $OTLP_TRACES_ENDPOINT"
fi

exec vllm serve "${MODEL_NAME:-Qwen/Qwen3-1.7B}" \
  --host 0.0.0.0 \
  --port "${PORT:-8000}" \
  --dtype "${VLLM_DTYPE:-bfloat16}" \
  --max-model-len "${MAX_MODEL_LEN:-4096}" \
  --max-num-seqs "${MAX_NUM_SEQS:-16}" \
  ${API_KEY_ARGS} \
  ${BLOCK_SIZE_ARGS} \
  ${PREFIX_CACHING_ARGS} \
  ${CHUNKED_PREFILL_ARGS} \
  ${OTLP_TRACES_ARGS} \
  ${EXTRA_VLLM_ARGS}
