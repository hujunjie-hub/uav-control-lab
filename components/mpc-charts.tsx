"use client";

import dynamic from "next/dynamic";
import type { Data, Layout } from "plotly.js";

const Plot = dynamic(() => import("react-plotly.js"), {
  ssr: false,
  loading: () => <div className="chart-loading">正在载入 MPC 预测曲线…</div>,
});

type Props = {
  predictedStates: number[][];
  controlSequence: number[];
  sampleTime: number;
  targetPosition: number;
};

const base: Partial<Layout> = {
  autosize: true,
  height: 230,
  margin: { l: 48, r: 14, t: 14, b: 42 },
  paper_bgcolor: "rgba(0,0,0,0)",
  plot_bgcolor: "rgba(0,0,0,0)",
  font: { color: "#9aabc0", family: "Manrope, sans-serif", size: 10 },
  xaxis: { title: { text: "预测时间 (s)" }, gridcolor: "#243247" },
  yaxis: { gridcolor: "#243247" },
  legend: { orientation: "h", y: -0.28, font: { size: 9 } },
};

export function MpcCharts({ predictedStates, controlSequence, sampleTime, targetPosition }: Props) {
  const stateTime = predictedStates.map((_, index) => (index + 1) * sampleTime);
  const controlTime = controlSequence.map((_, index) => index * sampleTime);
  const position: Data[] = [
    { x: stateTime, y: predictedStates.map((state) => state[0]), type: "scatter", mode: "lines+markers", name: "预测位置", line: { color: "#6ed6c5", width: 2 }, marker: { size: 4 } },
    { x: stateTime, y: stateTime.map(() => targetPosition), type: "scatter", mode: "lines", name: "目标位置", line: { color: "#e9b96e", width: 1.5, dash: "dash" } },
  ];
  const velocity: Data[] = [
    { x: stateTime, y: predictedStates.map((state) => state[1]), type: "scatter", mode: "lines+markers", name: "预测速度", line: { color: "#7db5ed", width: 2 }, marker: { size: 4 } },
  ];
  const control: Data[] = [
    { x: controlTime, y: controlSequence, type: "scatter", mode: "lines+markers", name: "最优加速度", line: { color: "#e9b96e", width: 1.8 }, marker: { size: 4 } },
  ];

  return (
    <div className="mpc-chart-grid">
      <section className="chart-card">
        <div className="chart-card-heading"><strong>预测位置与参考目标</strong><span>p[k]</span></div>
        <Plot data={position} layout={{ ...base, yaxis: { ...base.yaxis, title: { text: "位置 (m)" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
      </section>
      <section className="chart-card">
        <div className="chart-card-heading"><strong>预测速度</strong><span>v[k]</span></div>
        <Plot data={velocity} layout={{ ...base, yaxis: { ...base.yaxis, title: { text: "速度 (m/s)" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
      </section>
      <section className="chart-card">
        <div className="chart-card-heading"><strong>最优控制序列</strong><span>a[k]</span></div>
        <Plot data={control} layout={{ ...base, xaxis: { ...base.xaxis, title: { text: "控制时刻 (s)" } }, yaxis: { ...base.yaxis, title: { text: "加速度 (m/s²)" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
      </section>
    </div>
  );
}
