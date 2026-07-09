const GRAFANA_URL = import.meta.env.VITE_GRAFANA_URL || "http://localhost:3000";
const DASHBOARD_UID =
  import.meta.env.VITE_GRAFANA_DASHBOARD_UID || "b281712d-8bff-41ef-9f3f-71ad43c05e9b";
const DASHBOARD_SLUG = import.meta.env.VITE_GRAFANA_DASHBOARD_SLUG || "vllm";

export default function GrafanaEmbed() {
  const src =
    `${GRAFANA_URL}/d/${DASHBOARD_UID}/${DASHBOARD_SLUG}` +
    `?orgId=1&theme=dark&kiosk&refresh=5s`;

  return (
    <div className="grafana-frame-wrap">
      <iframe title="vLLM Grafana Dashboard" src={src} allowFullScreen />
    </div>
  );
}
