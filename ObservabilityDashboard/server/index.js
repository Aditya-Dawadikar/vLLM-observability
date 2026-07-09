import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startLoadTest, stopLoadTest, getStatus } from "./loadTester.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 8080;

const app = express();
app.use(express.json());

function clamp(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

app.post("/api/loadtest/start", (req, res) => {
  const body = req.body || {};
  const concurrency = clamp(body.concurrency, 1, 64, 4);
  const totalRequests = clamp(body.totalRequests, 1, 5000, 50);
  const maxTokens = clamp(body.maxTokens, 1, 2048, 128);
  const prompt =
    typeof body.prompt === "string" && body.prompt.trim()
      ? body.prompt.trim()
      : "Explain what an observability stack is in two sentences.";

  try {
    startLoadTest({ concurrency, totalRequests, prompt, maxTokens });
    res.json(getStatus());
  } catch (err) {
    res.status(409).json({ error: err.message });
  }
});

app.post("/api/loadtest/stop", (_req, res) => {
  stopLoadTest();
  res.json(getStatus());
});

app.get("/api/loadtest/status", (_req, res) => {
  res.json(getStatus());
});

app.get("/api/health", (_req, res) => res.json({ ok: true }));

const clientDist = path.join(__dirname, "..", "client", "dist");
app.use(express.static(clientDist));
app.get("*", (_req, res) => {
  res.sendFile(path.join(clientDist, "index.html"));
});

app.listen(PORT, () => {
  console.log(`ObservabilityDashboard server listening on :${PORT}`);
});
