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
5. Enable Public Networking so you can open the UI in a browser.

If the embedded Grafana panel refuses to load in an iframe, double check
`ObservabilityBackend`'s `GF_SECURITY_ALLOW_EMBEDDING=true` /
`GF_SECURITY_COOKIE_SAMESITE=none` / `GF_SECURITY_COOKIE_SECURE=true` settings — browsers
block cross-origin iframes without these.
