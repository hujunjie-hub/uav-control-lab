import type { LucideIcon } from "lucide-react";

export function MetricCard({ label, value, detail, icon: Icon, accent = "teal" }: { label: string; value: string; detail: string; icon: LucideIcon; accent?: "teal" | "blue" | "amber" }) {
  return <div className="metric-card"><div className={`metric-icon ${accent}`}><Icon size={18} /></div><div className="metric-label">{label}</div><div className="metric-value">{value}</div><div className="metric-detail">{detail}</div></div>;
}
