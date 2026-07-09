import { useEffect, useRef, useState } from "react";

const DEFAULT_PROMPT = "Explain what an observability stack is in two sentences.";
const DASHBOARD_KEY_STORAGE = "vllm-observability-dashboard-key";

// Presets map the four vLLM engine concepts this PoC is meant to demonstrate to
// concrete traffic shapes. They only shape the traffic — actually enabling/tuning
// the underlying engine feature is a ModelDeployment env var (see its README).
const SCENARIOS = {
  custom: null,
  "continuous-batching": {
    concurrency: 16,
    totalRequests: 120,
    maxTokens: 128,
    trafficMode: "random",
    targetContextTokens: 0,
    hint:
      "High concurrency vs. MAX_NUM_SEQS on ModelDeployment: throughput should keep " +
      "climbing with concurrency up to roughly that value, then flatten."
  },
  "prefix-caching": {
    concurrency: 6,
    totalRequests: 60,
    maxTokens: 64,
    trafficMode: "shared-prefix",
    targetContextTokens: 0,
    hint:
      "Every request shares one long prefix with a short random suffix. Watch " +
      "the 'Prefix Cache Hit Rate' panel in Grafana climb after the first request."
  },
  "context-capping": {
    concurrency: 2,
    totalRequests: 20,
    maxTokens: 64,
    trafficMode: "random",
    targetContextTokens: 3800,
    hint:
      "Pads prompts to ~3800 tokens — just under the default MAX_MODEL_LEN (4096) " +
      "on ModelDeployment. Raise this past MAX_MODEL_LEN to see requests get rejected."
  },
  "paged-attention": {
    concurrency: 8,
    totalRequests: 40,
    maxTokens: 1024,
    trafficMode: "random",
    targetContextTokens: 0,
    hint:
      "Long generations grow each sequence's KV cache across many decode steps — " +
      "watch 'Cache Utilization' in Grafana rise, tunable via BLOCK_SIZE on ModelDeployment."
  }
};

const TRAFFIC_MODE_LABELS = {
  fixed: "Fixed prompt (same prompt every request)",
  random: "Random (a different dataset prompt every request)",
  "shared-prefix": "Shared prefix (common context + random short question)"
};

export default function TrafficGenerator() {
  const [form, setForm] = useState({
    concurrency: 4,
    totalRequests: 50,
    maxTokens: 128,
    prompt: DEFAULT_PROMPT,
    trafficMode: "fixed",
    targetContextTokens: 0
  });
  const [scenario, setScenario] = useState("custom");
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(null);
  const [dashboardKey, setDashboardKey] = useState(
    () => localStorage.getItem(DASHBOARD_KEY_STORAGE) || ""
  );
  const pollRef = useRef(null);

  const authHeaders = () => (dashboardKey ? { "x-dashboard-key": dashboardKey } : {});

  const handleKeyChange = (e) => {
    const value = e.target.value;
    setDashboardKey(value);
    localStorage.setItem(DASHBOARD_KEY_STORAGE, value);
  };

  const fetchStatus = async () => {
    try {
      const res = await fetch("/api/loadtest/status", { headers: authHeaders() });
      if (res.status === 401) {
        setError("Dashboard key rejected — check the key below.");
        return;
      }
      const data = await res.json();
      setStatus(data);
      if (!data.running && pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    } catch (err) {
      setError(String(err));
    }
  };

  useEffect(() => {
    fetchStatus();
    return () => pollRef.current && clearInterval(pollRef.current);
  }, []);

  const startPolling = () => {
    if (pollRef.current) return;
    pollRef.current = setInterval(fetchStatus, 1000);
  };

  const handleChange = (key) => (e) => {
    const value = e.target.type === "number" ? Number(e.target.value) : e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
  };

  const handleScenarioChange = (e) => {
    const key = e.target.value;
    setScenario(key);
    const preset = SCENARIOS[key];
    if (preset) {
      setForm((f) => ({
        ...f,
        concurrency: preset.concurrency,
        totalRequests: preset.totalRequests,
        maxTokens: preset.maxTokens,
        trafficMode: preset.trafficMode,
        targetContextTokens: preset.targetContextTokens
      }));
    }
  };

  const handleStart = async () => {
    setError(null);
    try {
      const res = await fetch("/api/loadtest/start", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify(form)
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Request failed (${res.status})`);
      }
      await fetchStatus();
      startPolling();
    } catch (err) {
      setError(String(err.message || err));
    }
  };

  const handleStop = async () => {
    await fetch("/api/loadtest/stop", { method: "POST", headers: authHeaders() });
    await fetchStatus();
  };

  const running = status?.running;
  const activePreset = SCENARIOS[scenario];

  return (
    <div className="card">
      <div className="field">
        <label>Dashboard key</label>
        <input
          type="password"
          placeholder="Only needed if DASHBOARD_API_KEY is set on the server"
          value={dashboardKey}
          onChange={handleKeyChange}
        />
      </div>

      <div className="field">
        <label>Scenario</label>
        <select value={scenario} onChange={handleScenarioChange} disabled={running}>
          <option value="custom">Custom</option>
          <option value="continuous-batching">Continuous batching</option>
          <option value="prefix-caching">Prefix caching</option>
          <option value="context-capping">Context capping</option>
          <option value="paged-attention">PagedAttention (long generations)</option>
        </select>
      </div>

      {activePreset && (
        <p className="config-hint" style={{ marginBottom: 12 }}>
          {activePreset.hint}
        </p>
      )}

      <div className="field">
        <label>Traffic mode</label>
        <select
          value={form.trafficMode}
          onChange={(e) => {
            setScenario("custom");
            handleChange("trafficMode")(e);
          }}
          disabled={running}
        >
          {Object.entries(TRAFFIC_MODE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label>Prompt {form.trafficMode !== "fixed" && "(ignored in this traffic mode)"}</label>
        <textarea
          value={form.prompt}
          onChange={handleChange("prompt")}
          disabled={running || form.trafficMode !== "fixed"}
        />
      </div>

      <div className="row">
        <div className="field">
          <label>Concurrency</label>
          <input
            type="number"
            min="1"
            max="64"
            value={form.concurrency}
            onChange={handleChange("concurrency")}
            disabled={running}
          />
        </div>
        <div className="field">
          <label>Total requests</label>
          <input
            type="number"
            min="1"
            max="5000"
            value={form.totalRequests}
            onChange={handleChange("totalRequests")}
            disabled={running}
          />
        </div>
      </div>

      <div className="row">
        <div className="field">
          <label>Max tokens per response</label>
          <input
            type="number"
            min="1"
            max="2048"
            value={form.maxTokens}
            onChange={handleChange("maxTokens")}
            disabled={running}
          />
        </div>
        <div className="field">
          <label>Target context length (tokens, 0 = off)</label>
          <input
            type="number"
            min="0"
            max="32000"
            step="100"
            value={form.targetContextTokens}
            onChange={handleChange("targetContextTokens")}
            disabled={running}
          />
        </div>
      </div>

      {running ? (
        <button className="btn-stop" onClick={handleStop}>
          Stop traffic
        </button>
      ) : (
        <button className="btn-start" onClick={handleStart}>
          Start traffic
        </button>
      )}

      {error && <p style={{ color: "#f28b82", fontSize: 12, marginTop: 10 }}>{error}</p>}

      <div style={{ marginTop: 14 }}>
        <span className={`status-pill ${running ? "running" : ""}`}>
          <span className="dot" />
          {running ? "Running" : "Idle"}
        </span>
      </div>

      {status && (
        <div className="stats-grid">
          <div className="stat">
            <div className="value">{status.sent}</div>
            <div className="label">Requests sent</div>
          </div>
          <div className="stat">
            <div className="value">{status.completed}</div>
            <div className="label">Completed</div>
          </div>
          <div className="stat">
            <div className="value">{status.failed}</div>
            <div className="label">Failed</div>
          </div>
          <div className="stat">
            <div className="value">{status.avgLatencyMs ?? "—"}</div>
            <div className="label">Avg latency (ms)</div>
          </div>
        </div>
      )}

      {status?.recentErrors?.length > 0 && (
        <div className="error-log" style={{ marginTop: 10 }}>
          {status.recentErrors.map((e, i) => (
            <div key={i}>{e}</div>
          ))}
        </div>
      )}
    </div>
  );
}
