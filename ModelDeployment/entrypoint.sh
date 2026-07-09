#!/bin/sh
# Railway injects the public port via $PORT; default to 8000 for local/docker-compose runs.
set -e

exec vllm serve "${MODEL_NAME:-Qwen/Qwen3-1.7B}" \
  --host 0.0.0.0 \
  --port "${PORT:-8000}" \
  --dtype "${VLLM_DTYPE:-bfloat16}" \
  --max-model-len "${MAX_MODEL_LEN:-4096}" \
  --max-num-seqs "${MAX_NUM_SEQS:-16}" \
  ${EXTRA_VLLM_ARGS}
