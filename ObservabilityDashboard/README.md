# ObservabilityDashboard

React (Vite) UI with:

- **Traffic generator** — a form (concurrency, request count, traffic mode, max tokens) that
  drives synthetic load against the `ModelDeployment` vLLM server. The actual requests
  are fired from the Express server (`server/loadTester.js`), not the browser, so there
  are no CORS issues hitting the vLLM endpoint and the load survives the page reloading.
- **Embedded Grafana dashboard** — an iframe pointed at the vLLM dashboard served by
  `ObservabilityBackend`.

## Authentication

This server holds `VLLM_API_KEY` and will fire real, authenticated requests at the
model on demand — so it needs its own gate, or anyone who can reach its public URL
gets a free proxy to burn model compute. Set `DASHBOARD_API_KEY` (server env var) and
enter the same value into the **Dashboard key** field in the UI; it's sent as an
`x-dashboard-key` header on every `/api/loadtest/*` call and stored in the browser's
`localStorage` so you don't have to retype it. Leave both unset only for loopback-only
local testing — **required before enabling Public Networking on this service.**

## Local development

Two dev servers (Vite on :5173 proxies `/api` to Express on :8080):

```bash
npm run install:all

cp server/.env.example server/.env      # point VLLM_ENDPOINT at your local ModelDeployment
cp client/.env.example client/.env      # point VITE_GRAFANA_URL at your local Grafana

npm run dev:server   # terminal 1
npm run dev:client   # terminal 2
```

Open http://localhost:5173, set concurrency/requests/traffic mode, and hit **Start traffic**.
Watch the numbers move in Grafana (`http://localhost:3000`) after a few seconds.

## Production build (what the Dockerfile does)

```bash
npm run build          # builds client/dist
npm start               # Express serves client/dist + the API on one port
```

## Deploy to Railway

This is a single Railway service (one Dockerfile, client build baked in).

1. Deploy `ModelDeployment` and `ObservabilityBackend` first; copy their public domains.
2. Create the Railway service from this folder, builder = Dockerfile.
3. Set **Build Args** (Vite inlines these at build time, so they must be build args,
   not just runtime variables):
   - `VITE_GRAFANA_URL` = the Grafana public domain from `ObservabilityBackend`
   - `VITE_GRAFANA_DASHBOARD_UID` (default `b281712d-8bff-41ef-9f3f-71ad43c05e9b`,
     the vLLM overview dashboard's uid — only change if you swap dashboards)
   - `VITE_GRAFANA_DASHBOARD_SLUG` (default `vllm`)
4. Set **Service Variables** (read at runtime by the Express server):
   - `VLLM_ENDPOINT` = the ModelDeployment public domain, e.g. `https://model-xxx.up.railway.app`
   - `VLLM_MODEL_NAME` = `Qwen/Qwen3-1.7B`
   - `VLLM_API_KEY` = the same value set as `VLLM_API_KEY` on `ModelDeployment` — required
     once that service is public, since it's an unauthenticated LLM API otherwise. The
     server sends this as `Authorization: Bearer <key>`.
   - `DASHBOARD_API_KEY` = a strong random value — required once this service is
     public. See Authentication above; enter the same value in the UI's Dashboard
     key field to use the traffic generator.
5. Enable Public Networking so you can open the UI in a browser, and set this service's
   public origin (e.g. `https://dashboard-xxx.up.railway.app`) as `DASHBOARD_ORIGIN` on
   the `ObservabilityBackend` Grafana service — that's what its CSP uses to allow this
   specific origin to embed the dashboard.

If the embedded Grafana panel refuses to load in an iframe, double check
`ObservabilityBackend`'s `DASHBOARD_ORIGIN` matches this service's exact origin, and that
`GF_SECURITY_COOKIE_SAMESITE=none` / `GF_SECURITY_COOKIE_SECURE=true` are set there —
browsers block cross-origin iframes without these.
