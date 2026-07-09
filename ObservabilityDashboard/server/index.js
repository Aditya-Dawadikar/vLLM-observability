import express from "express";
import path from "node:path";
import { timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";
import { startLoadTest, stopLoadTest, getStatus } from "./loadTester.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 8080;
const DASHBOARD_API_KEY = process.env.DASHBOARD_API_KEY || "";

const app = express();
app.use(express.json());

const TRAFFIC_MODES = new Set(["fixed", "random", "shared-prefix"]);

function clamp(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

// This server holds VLLM_API_KEY and can fire authenticated requests at the
// model. Without its own auth, anyone who can reach this service's public URL
// gets a free proxy to burn model compute regardless of the upstream key.
function requireDashboardKey(req, res, next) {
  if (!DASHBOARD_API_KEY) {
    // No key configured: only acceptable when this service isn't publicly
    // reachable (local dev). See README before enabling Public Networking.
    return next();
  }
  const provided = (req.get("x-dashboard-key") || "").trim();
  const expected = DASHBOARD_API_KEY;
  const match =
    provided.length === expected.length &&
    timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
  if (!match) {
    return res.status(401).json({ error: "Missing or invalid x-dashboard-key" });
  }
  next();
}

app.use("/api/loadtest", requireDashboardKey);

app.post("/api/loadtest/start", (req, res) => {
  const body = req.body || {};
  const concurrency = clamp(body.concurrency, 1, 64, 4);
  const totalRequests = clamp(body.totalRequests, 1, 5000, 50);
  const maxTokens = clamp(body.maxTokens, 1, 2048, 128);
  const prompt =
    typeof body.prompt === "string" && body.prompt.trim()
      ? body.prompt.trim()
      : "Explain what an observability stack is in two sentences.";
  const trafficMode = TRAFFIC_MODES.has(body.trafficMode) ? body.trafficMode : "fixed";
  const targetContextTokens = clamp(body.targetContextTokens, 0, 32000, 0);

  try {
    startLoadTest({
      concurrency,
      totalRequests,
      prompt,
      maxTokens,
      trafficMode,
      targetContextTokens
    });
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
