const GRAFANA_URL = import.meta.env.VITE_GRAFANA_URL || "http://localhost:3000";
const TEMPO_DASHBOARD_UID =
  import.meta.env.VITE_GRAFANA_TEMPO_DASHBOARD_UID || "vllm-tempo-traces";
const TEMPO_DASHBOARD_SLUG =
  import.meta.env.VITE_GRAFANA_TEMPO_DASHBOARD_SLUG || "vllm-tempo-traces";

export default function TempoEmbed() {
  const src =
    `${GRAFANA_URL}/d/${TEMPO_DASHBOARD_UID}/${TEMPO_DASHBOARD_SLUG}` +
    `?orgId=1&theme=dark&kiosk&refresh=30s`;

  return (
    <div className="grafana-frame-wrap">
      <iframe title="Tempo Traces & Timeline" src={src} allowFullScreen />
    </div>
  );
}
