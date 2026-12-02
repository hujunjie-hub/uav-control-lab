"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import type { Data, Layout } from "plotly.js";
import { SimulationTimeline } from "@/components/simulation-timeline";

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
  font: { color: "#aab3bb", family: "Manrope, sans-serif", size: 10 },
  xaxis: { title: { text: "时间 (s)" }, gridcolor: "#3b4147" },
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

export function DiscretizationCharts(props: Props) {
  const maxIndex = Math.max(0, props.time.length - 1);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const activeIndex = Math.min(maxIndex, selectedIndex);
  const selectedTime = props.time[activeIndex] ?? 0;
  const position: Data[] = [
    { x: props.time, y: props.zohPosition, type: "scatter", mode: "lines+markers", name: "ZOH 精确离散", line: { color: "#6ed6c5", width: 2.2 }, marker: { size: 4 } },
    { x: props.time, y: props.rk4Position, type: "scatter", mode: "lines", name: "RK4 数值积分", line: { color: "#e9b96e", width: 1.7, dash: "dash" } },
    { x: [selectedTime], y: [props.zohPosition[activeIndex]], type: "scatter", mode: "markers", name: "当前采样点", marker: { color: "#f0c36d", size: 9 } },
  ];
  const velocity: Data[] = [
    { x: props.time, y: props.zohVelocity, type: "scatter", mode: "lines+markers", name: "ZOH 精确离散", line: { color: "#6ed6c5", width: 2.2 }, marker: { size: 4 } },
    { x: props.time, y: props.rk4Velocity, type: "scatter", mode: "lines", name: "RK4 数值积分", line: { color: "#e9b96e", width: 1.7, dash: "dash" } },
    { x: [selectedTime], y: [props.zohVelocity[activeIndex]], type: "scatter", mode: "markers", name: "当前采样点", marker: { color: "#f0c36d", size: 9 } },
  ];
  const positionError: Data[] = [
    { x: props.time, y: props.positionError, type: "scatter", mode: "lines", name: "位置误差", line: { color: "#7db5ed", width: 1.8 } },
    { x: [selectedTime], y: [props.positionError[activeIndex]], type: "scatter", mode: "markers", name: "当前误差", marker: { color: "#f0c36d", size: 9 } },
  ];
  const velocityError: Data[] = [
    { x: props.time, y: props.velocityError, type: "scatter", mode: "lines", name: "速度误差", line: { color: "#e9b96e", width: 1.8 } },
    { x: [selectedTime], y: [props.velocityError[activeIndex]], type: "scatter", mode: "markers", name: "当前误差", marker: { color: "#f0c36d", size: 9 } },
  ];

  return (
    <>
      <SimulationTimeline
        title="拖动采样时刻，联动检查 ZOH 与 RK4 的状态差异"
        index={activeIndex}
        maxIndex={maxIndex}
        currentTime={selectedTime}
        endTime={props.time[props.time.length - 1] ?? 0}
        startLabel="初始状态 · t = 0"
        endLabel={`末端采样 · t = ${(props.time[props.time.length - 1] ?? 0).toFixed(3)} s`}
        detail="同一采样时刻同步定位位置、速度以及两者各自的数值误差"
        onChange={setSelectedIndex}
      />
      <div className="simulation-scrub-readouts">
        <div><span>当前采样时刻</span><b>{selectedTime.toFixed(4)} s</b></div>
        <div><span>ZOH 位置 / RK4 位置</span><b>{(props.zohPosition[activeIndex] ?? 0).toFixed(6)} / {(props.rk4Position[activeIndex] ?? 0).toFixed(6)} m</b></div>
        <div><span>ZOH 速度 / RK4 速度</span><b>{(props.zohVelocity[activeIndex] ?? 0).toFixed(6)} / {(props.rk4Velocity[activeIndex] ?? 0).toFixed(6)} m/s</b></div>
        <div><span>位置 / 速度误差</span><b>{(props.positionError[activeIndex] ?? 0).toExponential(3)} m / {(props.velocityError[activeIndex] ?? 0).toExponential(3)} m/s</b></div>
      </div>
      <div className="discretization-chart-grid">
        <section className="chart-card">
          <div className="chart-card-heading"><strong>位置响应对比</strong><span>p(t)</span></div>
          <Plot data={position} layout={{ ...base, shapes: cursorAt(selectedTime), yaxis: { ...base.yaxis, title: { text: "位置 (m)" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
        </section>
        <section className="chart-card">
          <div className="chart-card-heading"><strong>速度响应对比</strong><span>v(t)</span></div>
          <Plot data={velocity} layout={{ ...base, shapes: cursorAt(selectedTime), yaxis: { ...base.yaxis, title: { text: "速度 (m/s)" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
        </section>
        <section className="chart-card">
          <div className="chart-card-heading"><strong>位置误差</strong><span>|pZOH − pRK4|</span></div>
          <Plot data={positionError} layout={{ ...base, shapes: cursorAt(selectedTime), yaxis: { ...base.yaxis, title: { text: "位置误差 (m)" }, rangemode: "tozero" } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
        </section>
        <section className="chart-card">
          <div className="chart-card-heading"><strong>速度误差</strong><span>|vZOH − vRK4|</span></div>
          <Plot data={velocityError} layout={{ ...base, shapes: cursorAt(selectedTime), yaxis: { ...base.yaxis, title: { text: "速度误差 (m/s)" }, rangemode: "tozero" } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
        </section>
      </div>
    </>
  );
}
