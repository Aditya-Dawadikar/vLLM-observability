import TrafficGenerator from "./components/TrafficGenerator.jsx";
import GrafanaEmbed from "./components/GrafanaEmbed.jsx";

export default function App() {
  return (
    <div className="app">
      <aside className="sidebar">
        <div>
          <h1>vLLM Observability</h1>
          <div className="subtitle">Trigger synthetic traffic, watch it land in Grafana.</div>
        </div>

        <TrafficGenerator />

        <div className="config-hint">
          Traffic is sent by the server against <code>VLLM_ENDPOINT</code> (see
          server <code>.env</code>). Point the Grafana panel at your
          ObservabilityBackend deployment via <code>VITE_GRAFANA_URL</code>.
        </div>
      </aside>

      <main className="main">
        <div className="main-header">
          <h2>vLLM Dashboard</h2>
        </div>
        <GrafanaEmbed />
      </main>
    </div>
  );
}
