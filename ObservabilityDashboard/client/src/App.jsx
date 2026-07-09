import { useState } from "react";
import TrafficGenerator from "./components/TrafficGenerator.jsx";
import GrafanaEmbed from "./components/GrafanaEmbed.jsx";
import TempoEmbed from "./components/TempoEmbed.jsx";

const TABS = [
  { id: "dashboard", label: "Grafana Dashboard" },
  { id: "tempo", label: "Tempo Traces & Timeline" },
];

export default function App() {
  const [activeTab, setActiveTab] = useState(TABS[0].id);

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
          <div className="tabs">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`tab-button${activeTab === tab.id ? " active" : ""}`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
        {activeTab === "dashboard" ? <GrafanaEmbed /> : <TempoEmbed />}
      </main>
    </div>
  );
}
