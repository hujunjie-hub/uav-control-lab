"use client";

import dynamic from "next/dynamic";
import type { Layout, Data } from "plotly.js";

const Plot = dynamic(() => import("react-plotly.js"), { ssr: false, loading: () => <div className="chart-loading">正在载入曲线绘图模块…</div> });

const time = Array.from({ length: 41 }, (_, i) => i * 0.05);
const response = time.map((t) => 1 - Math.exp(-t * 2.1) * Math.cos(t * 2.8));
const reference = time.map(() => 1);
const data: Data[] = [
  { x: time, y: response, type: "scatter", mode: "lines", name: "模型响应", line: { color: "#6ed6c5", width: 3 } },
  { x: time, y: reference, type: "scatter", mode: "lines", name: "参考值", line: { color: "#e9b96e", width: 1.5, dash: "dash" } },
];
const layout: Partial<Layout> = {
  autosize: true, height: 260, margin: { l: 42, r: 18, t: 16, b: 42 },
  paper_bgcolor: "rgba(0,0,0,0)", plot_bgcolor: "rgba(0,0,0,0)",
  font: { color: "#9aabc0", family: "Inter, sans-serif", size: 11 },
  xaxis: { title: { text: "时间 t (s)" }, gridcolor: "#243247", zerolinecolor: "#34465d" },
  yaxis: { title: { text: "归一化状态" }, gridcolor: "#243247", zerolinecolor: "#34465d" },
  legend: { orientation: "h", y: -0.25 },
};

export function ResponseChart() {
  return <div className="chart-wrap"><Plot data={data} layout={layout} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} /></div>;
}
