# ObservabilityDashboard

React (Vite) UI with:

- **Traffic generator** — a form (concurrency, request count, prompt, max tokens) that
  drives synthetic load against the `ModelDeployment` vLLM server. The actual requests
  are fired from the Express server (`server/loadTester.js`), not the browser, so there
  are no CORS issues hitting the vLLM endpoint and the load survives the page reloading.
- **Embedded Grafana dashboard** — an iframe pointed at the vLLM dashboard served by
  `ObservabilityBackend`.

## Local development

Two dev servers (Vite on :5173 proxies `/api` to Express on :8080):

```bash
npm run install:all

cp server/.env.example server/.env      # point VLLM_ENDPOINT at your local ModelDeployment
cp client/.env.example client/.env      # point VITE_GRAFANA_URL at your local Grafana

npm run dev:server   # terminal 1
npm run dev:client   # terminal 2
```

Open http://localhost:5173, set concurrency/requests/prompt, and hit **Start traffic**.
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
5. Enable Public Networking so you can open the UI in a browser, and set this service's
   public origin (e.g. `https://dashboard-xxx.up.railway.app`) as `DASHBOARD_ORIGIN` on
   the `ObservabilityBackend` Grafana service — that's what its CSP uses to allow this
   specific origin to embed the dashboard.

If the embedded Grafana panel refuses to load in an iframe, double check
`ObservabilityBackend`'s `DASHBOARD_ORIGIN` matches this service's exact origin, and that
`GF_SECURITY_COOKIE_SAMESITE=none` / `GF_SECURITY_COOKIE_SECURE=true` are set there —
browsers block cross-origin iframes without these.
