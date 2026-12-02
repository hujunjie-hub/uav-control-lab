"use client";

import dynamic from "next/dynamic";
import type { Data, Layout } from "plotly.js";

const Plot = dynamic(() => import("react-plotly.js"), {
  ssr: false,
  loading: () => <div className="chart-loading">正在载入离散化对比曲线…</div>,
});

type Props = {
  time: number[];
  zohPosition: number[];
  rk4Position: number[];
  zohVelocity: number[];
  rk4Velocity: number[];
  positionError: number[];
  velocityError: number[];
};

const base: Partial<Layout> = {
  autosize: true,
  height: 230,
  margin: { l: 48, r: 14, t: 14, b: 42 },
  paper_bgcolor: "rgba(0,0,0,0)",
  plot_bgcolor: "rgba(0,0,0,0)",
  font: { color: "#9aabc0", family: "Manrope, sans-serif", size: 10 },
  xaxis: { title: { text: "时间 (s)" }, gridcolor: "#243247" },
  yaxis: { gridcolor: "#243247" },
  legend: { orientation: "h", y: -0.28, font: { size: 9 } },
};

export function DiscretizationCharts(props: Props) {
  const position: Data[] = [
    { x: props.time, y: props.zohPosition, type: "scatter", mode: "lines+markers", name: "ZOH 精确离散", line: { color: "#6ed6c5", width: 2.2 }, marker: { size: 4 } },
    { x: props.time, y: props.rk4Position, type: "scatter", mode: "lines", name: "RK4 数值积分", line: { color: "#e9b96e", width: 1.7, dash: "dash" } },
  ];
  const velocity: Data[] = [
    { x: props.time, y: props.zohVelocity, type: "scatter", mode: "lines+markers", name: "ZOH 精确离散", line: { color: "#6ed6c5", width: 2.2 }, marker: { size: 4 } },
    { x: props.time, y: props.rk4Velocity, type: "scatter", mode: "lines", name: "RK4 数值积分", line: { color: "#e9b96e", width: 1.7, dash: "dash" } },
  ];
  const positionError: Data[] = [
    { x: props.time, y: props.positionError, type: "scatter", mode: "lines", name: "位置误差", line: { color: "#7db5ed", width: 1.8 } },
  ];
  const velocityError: Data[] = [
    { x: props.time, y: props.velocityError, type: "scatter", mode: "lines", name: "速度误差", line: { color: "#e9b96e", width: 1.8 } },
  ];

  return (
    <div className="discretization-chart-grid">
      <section className="chart-card">
        <div className="chart-card-heading"><strong>位置响应对比</strong><span>p(t)</span></div>
        <Plot data={position} layout={{ ...base, yaxis: { ...base.yaxis, title: { text: "位置 (m)" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
      </section>
      <section className="chart-card">
        <div className="chart-card-heading"><strong>速度响应对比</strong><span>v(t)</span></div>
        <Plot data={velocity} layout={{ ...base, yaxis: { ...base.yaxis, title: { text: "速度 (m/s)" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
      </section>
      <section className="chart-card">
        <div className="chart-card-heading"><strong>位置误差</strong><span>|pZOH − pRK4|</span></div>
        <Plot data={positionError} layout={{ ...base, yaxis: { ...base.yaxis, title: { text: "位置误差 (m)" }, rangemode: "tozero" } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
      </section>
      <section className="chart-card">
        <div className="chart-card-heading"><strong>速度误差</strong><span>|vZOH − vRK4|</span></div>
        <Plot data={velocityError} layout={{ ...base, yaxis: { ...base.yaxis, title: { text: "速度误差 (m/s)" }, rangemode: "tozero" } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
      </section>
    </div>
  );
}
