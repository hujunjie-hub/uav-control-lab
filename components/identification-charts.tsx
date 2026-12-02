"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import type { Data, Layout } from "plotly.js";
import { SimulationTimeline } from "@/components/simulation-timeline";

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
  font: { color: "#aab3bb", family: "Manrope, sans-serif", size: 10 },
  xaxis: { title: { text: "时间 (s)" }, gridcolor: "#3b4147", zerolinecolor: "#5b6269" },
  yaxis: { gridcolor: "#3b4147", zerolinecolor: "#5b6269" },
  legend: { orientation: "h", y: -0.28, font: { size: 9 } },
};

function cursorAt(time: number) {
  return [{
    type: "line" as const,
    xref: "x" as const,
    yref: "paper" as const,
    x0: time,
    x1: time,
    y0: 0,
    y1: 1,
    line: { color: "#f0c36d", width: 1.5, dash: "dot" as const },
  }];
}

export function IdentificationCharts({ input, measured, predicted, residual, sampleTime }: Props) {
  const maxIndex = Math.max(0, Math.min(input.length, measured.length, predicted.length, residual.length) - 1);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const activeIndex = Math.min(maxIndex, selectedIndex);
  const inputTime = input.map((_, index) => index * sampleTime);
  const outputTime = measured.map((_, index) => (index + 1) * sampleTime);
  const residualTime = residual.map((_, index) => (index + 1) * sampleTime);
  const selectedInputTime = activeIndex * sampleTime;
  const selectedOutputTime = (activeIndex + 1) * sampleTime;
  const selectedInput = input[activeIndex];
  const selectedMeasured = measured[activeIndex];
  const selectedPredicted = predicted[activeIndex];
  const selectedResidual = residual[activeIndex];

  const inputData: Data[] = [
    { x: inputTime, y: input, type: "scatter", mode: "lines", name: "激励 u[k]", line: { color: "#7db5ed", width: 1.7 } },
    ...(selectedInput !== undefined ? [{ x: [selectedInputTime], y: [selectedInput], type: "scatter" as const, mode: "markers" as const, name: "当前激励", marker: { color: "#f0c36d", size: 9 } }] : []),
  ];
  const outputData: Data[] = [
    { x: outputTime, y: measured, type: "scatter", mode: "lines", name: "测量输出", line: { color: "#7db5ed", width: 1.5 } },
    { x: outputTime, y: predicted, type: "scatter", mode: "lines", name: "模型预测", line: { color: "#6ed6c5", width: 2, dash: "dash" } },
    ...(selectedMeasured !== undefined ? [{ x: [selectedOutputTime], y: [selectedMeasured], type: "scatter" as const, mode: "markers" as const, name: "当前测量", marker: { color: "#f0c36d", size: 9 } }] : []),
    ...(selectedPredicted !== undefined ? [{ x: [selectedOutputTime], y: [selectedPredicted], type: "scatter" as const, mode: "markers" as const, name: "当前预测", marker: { color: "#6ed6c5", size: 9, symbol: "diamond" } }] : []),
  ];
  const residualData: Data[] = [
    { x: residualTime, y: residual, type: "scatter", mode: "lines", name: "残差", line: { color: "#e9b96e", width: 1.4 } },
    ...(selectedResidual !== undefined ? [{ x: [selectedOutputTime], y: [selectedResidual], type: "scatter" as const, mode: "markers" as const, name: "当前残差", marker: { color: "#f0c36d", size: 9 } }] : []),
  ];

  return (
    <>
      <SimulationTimeline
        title="拖动采样时间，联动检查输入、测量、预测与残差"
        index={activeIndex}
        maxIndex={maxIndex}
        currentTime={selectedOutputTime}
        endTime={measured.length * sampleTime}
        startLabel="样本 k = 0"
        endLabel={`样本 k = ${maxIndex}`}
        detail="输入 u[k] 在 kTs 施加；对应输出 y[k+1] 在 (k+1)Ts 观测"
        onChange={setSelectedIndex}
      />
      {selectedInput !== undefined && selectedMeasured !== undefined && selectedPredicted !== undefined && selectedResidual !== undefined && (
        <div className="simulation-scrub-readouts">
          <div><span>采样对</span><b>u[{activeIndex}] → y[{activeIndex + 1}]</b></div>
          <div><span>输入激励</span><b>{selectedInput.toFixed(4)}</b></div>
          <div><span>测量输出</span><b>{selectedMeasured.toFixed(4)}</b></div>
          <div><span>模型预测</span><b>{selectedPredicted.toFixed(4)}</b></div>
          <div><span>一步预测残差</span><b>{selectedResidual.toFixed(4)}</b></div>
        </div>
      )}
      <div className="identification-chart-grid">
        <section className="chart-card">
          <div className="chart-card-heading"><strong>输入激励</strong><span>u[k]</span></div>
          <Plot data={inputData} layout={{ ...layoutBase, shapes: cursorAt(selectedInputTime), xaxis: { ...layoutBase.xaxis, title: { text: "输入时刻 (s)" } }, yaxis: { ...layoutBase.yaxis, title: { text: "输入幅值" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
        </section>
        <section className="chart-card">
          <div className="chart-card-heading"><strong>测量输出与模型预测</strong><span>y[k] / ŷ[k]</span></div>
          <Plot data={outputData} layout={{ ...layoutBase, shapes: cursorAt(selectedOutputTime), yaxis: { ...layoutBase.yaxis, title: { text: "输出状态" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
        </section>
        <section className="chart-card">
          <div className="chart-card-heading"><strong>一步预测残差</strong><span>e[k] = y[k] − ŷ[k]</span></div>
          <Plot data={residualData} layout={{ ...layoutBase, shapes: cursorAt(selectedOutputTime), yaxis: { ...layoutBase.yaxis, title: { text: "残差" }, zeroline: true } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
        </section>
      </div>
    </>
  );
}
