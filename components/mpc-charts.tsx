"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import type { Data, Layout } from "plotly.js";
import { SimulationTimeline } from "@/components/simulation-timeline";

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
  font: { color: "#aab3bb", family: "Manrope, sans-serif", size: 10 },
  xaxis: { title: { text: "预测时间 (s)" }, gridcolor: "#3b4147" },
  yaxis: { gridcolor: "#3b4147" },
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

export function MpcCharts({ predictedStates, controlSequence, sampleTime, targetPosition }: Props) {
  const maxIndex = Math.max(0, Math.min(predictedStates.length, controlSequence.length) - 1);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const activeIndex = Math.min(maxIndex, selectedIndex);
  const stateTime = predictedStates.map((_, index) => (index + 1) * sampleTime);
  const controlTime = controlSequence.map((_, index) => index * sampleTime);
  const selectedState = predictedStates[activeIndex];
  const selectedControl = controlSequence[activeIndex];
  const selectedStateTime = (activeIndex + 1) * sampleTime;
  const selectedControlTime = activeIndex * sampleTime;

  const position: Data[] = [
    { x: stateTime, y: predictedStates.map((state) => state[0]), type: "scatter", mode: "lines+markers", name: "预测位置", line: { color: "#6ed6c5", width: 2 }, marker: { size: 4 } },
    { x: stateTime, y: stateTime.map(() => targetPosition), type: "scatter", mode: "lines", name: "目标位置", line: { color: "#e9b96e", width: 1.5, dash: "dash" } },
    ...(selectedState ? [{ x: [selectedStateTime], y: [selectedState[0]], type: "scatter" as const, mode: "markers" as const, name: "当前预测节点", marker: { color: "#f0c36d", size: 10, line: { color: "#fff0c7", width: 1 } } }] : []),
  ];
  const velocity: Data[] = [
    { x: stateTime, y: predictedStates.map((state) => state[1]), type: "scatter", mode: "lines+markers", name: "预测速度", line: { color: "#7db5ed", width: 2 }, marker: { size: 4 } },
    ...(selectedState ? [{ x: [selectedStateTime], y: [selectedState[1]], type: "scatter" as const, mode: "markers" as const, name: "当前预测节点", marker: { color: "#f0c36d", size: 10, line: { color: "#fff0c7", width: 1 } } }] : []),
  ];
  const control: Data[] = [
    { x: controlTime, y: controlSequence, type: "scatter", mode: "lines+markers", name: "最优加速度", line: { color: "#e9b96e", width: 1.8 }, marker: { size: 4 } },
    ...(selectedControl !== undefined ? [{ x: [selectedControlTime], y: [selectedControl], type: "scatter" as const, mode: "markers" as const, name: "当前执行候选", marker: { color: "#f0c36d", size: 10, line: { color: "#fff0c7", width: 1 } } }] : []),
  ];

  return (
    <>
      <SimulationTimeline
        title="拖动预测时域，联动查看状态节点与对应控制量"
        index={activeIndex}
        maxIndex={maxIndex}
        currentTime={selectedStateTime}
        endTime={predictedStates.length * sampleTime}
        startLabel="预测节点 1"
        endLabel={`预测节点 ${predictedStates.length}`}
        detail="黄色游标同时定位 x[k+1] 与产生它的 u[k]；只是在查看预测，不会执行控制量"
        onChange={setSelectedIndex}
      />
      {selectedState && selectedControl !== undefined && (
        <div className="simulation-scrub-readouts">
          <div><span>当前预测节点</span><b>x[{activeIndex + 1}] · t={(selectedStateTime).toFixed(3)} s</b></div>
          <div><span>预测位置</span><b>{selectedState[0].toFixed(4)} m</b></div>
          <div><span>预测速度</span><b>{selectedState[1].toFixed(4)} m/s</b></div>
          <div><span>对应控制量</span><b>u[{activeIndex}] = {selectedControl.toFixed(5)} m/s²</b></div>
        </div>
      )}
      <div className="mpc-chart-grid">
        <section className="chart-card">
          <div className="chart-card-heading"><strong>预测位置与参考目标</strong><span>p[k]</span></div>
          <Plot data={position} layout={{ ...base, shapes: cursorAt(selectedStateTime), yaxis: { ...base.yaxis, title: { text: "位置 (m)" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
        </section>
        <section className="chart-card">
          <div className="chart-card-heading"><strong>预测速度</strong><span>v[k]</span></div>
          <Plot data={velocity} layout={{ ...base, shapes: cursorAt(selectedStateTime), yaxis: { ...base.yaxis, title: { text: "速度 (m/s)" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
        </section>
        <section className="chart-card">
          <div className="chart-card-heading"><strong>最优控制序列</strong><span>a[k]</span></div>
          <Plot data={control} layout={{ ...base, shapes: cursorAt(selectedControlTime), xaxis: { ...base.xaxis, title: { text: "控制时刻 (s)" } }, yaxis: { ...base.yaxis, title: { text: "加速度 (m/s²)" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
        </section>
      </div>
    </>
  );
}
