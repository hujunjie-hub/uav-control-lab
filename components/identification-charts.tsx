"use client";

import dynamic from "next/dynamic";
import type { Data, Layout } from "plotly.js";

const Plot = dynamic(() => import("react-plotly.js"), {
  ssr: false,
  loading: () => <div className="chart-loading">正在载入实验曲线…</div>,
});

type Props = {
  input: number[];
  measured: number[];
  predicted: number[];
  residual: number[];
  sampleTime: number;
};

const layoutBase: Partial<Layout> = {
  autosize: true,
  height: 225,
  margin: { l: 48, r: 14, t: 18, b: 42 },
  paper_bgcolor: "rgba(0,0,0,0)",
  plot_bgcolor: "rgba(0,0,0,0)",
  font: { color: "#9aabc0", family: "Manrope, sans-serif", size: 10 },
  xaxis: { title: { text: "时间 (s)" }, gridcolor: "#243247", zerolinecolor: "#34465d" },
  yaxis: { gridcolor: "#243247", zerolinecolor: "#34465d" },
  legend: { orientation: "h", y: -0.28, font: { size: 9 } },
};

export function IdentificationCharts({ input, measured, predicted, residual, sampleTime }: Props) {
  const inputTime = input.map((_, index) => index * sampleTime);
  const outputTime = measured.map((_, index) => (index + 1) * sampleTime);
  const residualTime = residual.map((_, index) => (index + 1) * sampleTime);

  const inputData: Data[] = [
    { x: inputTime, y: input, type: "scatter", mode: "lines", name: "激励 u[k]", line: { color: "#7db5ed", width: 1.7 } },
  ];
  const outputData: Data[] = [
    { x: outputTime, y: measured, type: "scatter", mode: "lines", name: "测量输出", line: { color: "#7db5ed", width: 1.5 } },
    { x: outputTime, y: predicted, type: "scatter", mode: "lines", name: "模型预测", line: { color: "#6ed6c5", width: 2, dash: "dash" } },
  ];
  const residualData: Data[] = [
    { x: residualTime, y: residual, type: "scatter", mode: "lines", name: "残差", line: { color: "#e9b96e", width: 1.4 } },
  ];

  return (
    <div className="identification-chart-grid">
      <section className="chart-card">
        <div className="chart-card-heading"><strong>输入激励</strong><span>u[k]</span></div>
        <Plot data={inputData} layout={{ ...layoutBase, yaxis: { ...layoutBase.yaxis, title: { text: "输入幅值" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
      </section>
      <section className="chart-card">
        <div className="chart-card-heading"><strong>测量输出与模型预测</strong><span>y[k] / ŷ[k]</span></div>
        <Plot data={outputData} layout={{ ...layoutBase, yaxis: { ...layoutBase.yaxis, title: { text: "输出状态" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
      </section>
      <section className="chart-card">
        <div className="chart-card-heading"><strong>一步预测残差</strong><span>e[k] = y[k] − ŷ[k]</span></div>
        <Plot data={residualData} layout={{ ...layoutBase, yaxis: { ...layoutBase.yaxis, title: { text: "残差" }, zeroline: true } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
      </section>
    </div>
  );
}
