import { useEffect, useRef, useState } from "react";

const DEFAULT_PROMPT = "Explain what an observability stack is in two sentences.";
const DASHBOARD_KEY_STORAGE = "vllm-observability-dashboard-key";

export default function TrafficGenerator() {
  const [form, setForm] = useState({
    concurrency: 4,
    totalRequests: 50,
    maxTokens: 128,
    prompt: DEFAULT_PROMPT
  });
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
        <label>Prompt</label>
        <textarea value={form.prompt} onChange={handleChange("prompt")} disabled={running} />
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
