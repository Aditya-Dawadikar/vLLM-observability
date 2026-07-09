# vLLM CPU inference server for the observability PoC.
# Base image is the official prebuilt CPU build of vLLM (no source compile needed):
# https://hub.docker.com/r/vllm/vllm-openai-cpu
FROM vllm/vllm-openai-cpu:latest-x86_64

WORKDIR /app

# Model to serve. Qwen3-1.7B is small enough to run (slowly) on a Railway CPU plan.
ENV MODEL_NAME=Qwen/Qwen3-1.7B \
    VLLM_DTYPE=bfloat16 \
    MAX_MODEL_LEN=4096 \
    MAX_NUM_SEQS=16 \
    VLLM_CPU_KVCACHE_SPACE=4 \
    VLLM_CPU_OMP_THREADS_BIND=auto \
    HF_HOME=/app/.cache/huggingface \
    VLLM_LOGGING_LEVEL=DEBUG

COPY entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh

EXPOSE 8000

ENTRYPOINT ["/app/entrypoint.sh"]
