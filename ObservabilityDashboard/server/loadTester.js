import { randomPrompt, randomSharedPrefixPrompt, padToApproxTokens } from "./prompts.js";

const VLLM_ENDPOINT = process.env.VLLM_ENDPOINT || "http://localhost:8000";
const VLLM_MODEL_NAME = process.env.VLLM_MODEL_NAME || "Qwen/Qwen3-1.7B";
const VLLM_API_KEY = process.env.VLLM_API_KEY || "";
const MAX_RECENT_ERRORS = 5;

function buildPrompt(trafficMode, fixedPrompt, targetContextTokens) {
  let base;
  switch (trafficMode) {
    case "random":
      base = randomPrompt();
      break;
    case "shared-prefix":
      base = randomSharedPrefixPrompt();
      break;
    default:
      base = fixedPrompt;
  }
  return padToApproxTokens(base, targetContextTokens);
}

const state = {
  running: false,
  stopRequested: false,
  sent: 0,
  completed: 0,
  failed: 0,
  latencies: [],
  recentErrors: [],
  startedAt: null,
  targetUrl: VLLM_ENDPOINT
};

function reset() {
  state.running = true;
  state.stopRequested = false;
  state.sent = 0;
  state.completed = 0;
  state.failed = 0;
  state.latencies = [];
  state.recentErrors = [];
  state.startedAt = Date.now();
}

async function sendOneRequest(prompt, maxTokens) {
  const startedAt = Date.now();
  const headers = { "Content-Type": "application/json" };
  if (VLLM_API_KEY) {
    headers.Authorization = `Bearer ${VLLM_API_KEY}`;
  }
  const res = await fetch(`${VLLM_ENDPOINT}/v1/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: VLLM_MODEL_NAME,
      messages: [{ role: "user", content: prompt }],
      max_tokens: maxTokens
    })
  });
  const latencyMs = Date.now() - startedAt;
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
  }
  await res.json();
  return latencyMs;
}

async function worker(totalRequests, trafficMode, fixedPrompt, targetContextTokens, maxTokens) {
  while (!state.stopRequested && state.sent < totalRequests) {
    state.sent += 1;
    try {
      const prompt = buildPrompt(trafficMode, fixedPrompt, targetContextTokens);
      const latencyMs = await sendOneRequest(prompt, maxTokens);
      state.completed += 1;
      state.latencies.push(latencyMs);
    } catch (err) {
      state.failed += 1;
      state.recentErrors.push(err.message || String(err));
      if (state.recentErrors.length > MAX_RECENT_ERRORS) {
        state.recentErrors.shift();
      }
    }
  }
}

export function startLoadTest({
  concurrency,
  totalRequests,
  prompt,
  maxTokens,
  trafficMode,
  targetContextTokens
}) {
  if (state.running) {
    throw new Error("A load test is already running");
  }
  reset();
  state.trafficMode = trafficMode;

  const workers = Array.from({ length: Math.min(concurrency, totalRequests) }, () =>
    worker(totalRequests, trafficMode, prompt, targetContextTokens, maxTokens)
  );

  Promise.all(workers).finally(() => {
    state.running = false;
  });
}

export function stopLoadTest() {
  state.stopRequested = true;
}

export function getStatus() {
  const avgLatencyMs = state.latencies.length
    ? Math.round(state.latencies.reduce((a, b) => a + b, 0) / state.latencies.length)
    : null;

  return {
    running: state.running,
    sent: state.sent,
    completed: state.completed,
    failed: state.failed,
    avgLatencyMs,
    recentErrors: state.recentErrors,
    targetUrl: state.targetUrl,
    trafficMode: state.trafficMode || "fixed",
    elapsedMs: state.startedAt ? Date.now() - state.startedAt : 0
  };
}
