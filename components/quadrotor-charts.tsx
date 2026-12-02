"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import type { Data, Layout } from "plotly.js";

const Plot = dynamic(() => import("react-plotly.js"), {
  ssr: false,
  loading: () => <div className="chart-loading">正在载入六自由度仿真曲线…</div>,
});

export type QuadrotorSample = {
  time_s: number;
  position_ned_m: number[];
  velocity_ned_m_s: number[];
  attitude_euler_deg: number[];
  body_rates_rad_s: number[];
  motor_speed_rad_s: number[];
  motor_thrust_n: number[];
  total_thrust_n: number;
  body_torque_nm: number[];
};

const base: Partial<Layout> = {
  autosize: true,
  height: 250,
  margin: { l: 50, r: 14, t: 14, b: 42 },
  paper_bgcolor: "rgba(0,0,0,0)",
  plot_bgcolor: "rgba(0,0,0,0)",
  font: { color: "#9aabc0", family: "Manrope, sans-serif", size: 10 },
  xaxis: { title: { text: "时间 (s)" }, gridcolor: "#243247" },
  yaxis: { gridcolor: "#243247" },
  legend: { orientation: "h", y: -0.28, font: { size: 9 } },
};

export function QuadrotorCharts({ trace }: { trace: QuadrotorSample[] }) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const activeIndex = Math.min(selectedIndex, Math.max(0, trace.length - 1));
  const selected = trace[activeIndex];
  const selectedTime = selected?.time_s ?? 0;
  const time = trace.map((sample) => sample.time_s);
  const cursor = [{
    type: "line" as const,
    xref: "x" as const,
    yref: "paper" as const,
    x0: selectedTime,
    x1: selectedTime,
    y0: 0,
    y1: 1,
    line: { color: "#f0c36d", width: 1.5, dash: "dot" as const },
  }];
  const north = trace.map((sample) => sample.position_ned_m[0]);
  const east = trace.map((sample) => sample.position_ned_m[1]);
  const down = trace.map((sample) => sample.position_ned_m[2]);

  const trajectory: Data[] = [{
    type: "scatter3d",
    mode: "lines",
    name: "机体质心轨迹",
    x: north,
    y: east,
    z: down,
    line: { color: "#6ed6c5", width: 5 },
    hovertemplate: "N: %{x:.3f} m<br>E: %{y:.3f} m<br>D: %{z:.3f} m<extra></extra>",
  }];

  if (selected) {
    trajectory.push({
      type: "scatter3d",
      mode: "markers",
      name: "当前时刻",
      x: [selected.position_ned_m[0]],
      y: [selected.position_ned_m[1]],
      z: [selected.position_ned_m[2]],
      marker: { color: "#f0c36d", size: 5, line: { color: "#fff0c7", width: 1 } },
      hovertemplate: "当前时刻 · t=%{text}<extra></extra>",
      text: [`${selectedTime.toFixed(3)} s`],
    });
  }

  const attitude: Data[] = [
    { x: time, y: trace.map((sample) => sample.attitude_euler_deg[0]), type: "scatter", mode: "lines", name: "Roll φ", line: { color: "#6ed6c5", width: 2 } },
    { x: time, y: trace.map((sample) => sample.attitude_euler_deg[1]), type: "scatter", mode: "lines", name: "Pitch θ", line: { color: "#7db5ed", width: 2 } },
    { x: time, y: trace.map((sample) => sample.attitude_euler_deg[2]), type: "scatter", mode: "lines", name: "Yaw ψ", line: { color: "#e9b96e", width: 2 } },
  ];

  const motors: Data[] = [0, 1, 2, 3].map((index) => ({
    x: time,
    y: trace.map((sample) => sample.motor_speed_rad_s[index]),
    type: "scatter",
    mode: "lines",
    name: ["M1 前右", "M2 后右", "M3 后左", "M4 前左"][index],
    line: { width: 1.8 },
  }));

  const thrust: Data[] = [
    { x: time, y: trace.map((sample) => sample.total_thrust_n), type: "scatter", mode: "lines", name: "总推力", line: { color: "#e9b96e", width: 2 } },
  ];

  return (
    <>
    <div className="quadrotor-playback panel">
      <div className="quadrotor-playback-heading">
        <div><span className="eyebrow">SYNCHRONIZED PLAYBACK</span><strong>拖动时间轴，联动查看同一时刻的状态</strong></div>
        <output>{selectedTime.toFixed(3)} s</output>
      </div>
      <input
        aria-label="仿真时间进度"
        type="range"
        min={0}
        max={Math.max(0, trace.length - 1)}
        step={1}
        value={activeIndex}
        onChange={(event) => setSelectedIndex(Number(event.target.value))}
        disabled={trace.length < 2}
      />
      <div className="quadrotor-playback-range"><span>0.000 s</span><span>{trace[trace.length - 1]?.time_s.toFixed(3) ?? "0.000"} s</span></div>
      {selected && (
        <div className="quadrotor-playback-readouts">
          <div><span>位置 N / E / D</span><strong>{selected.position_ned_m.map((v) => v.toFixed(2)).join(" / ")} m</strong></div>
          <div><span>速度 N / E / D</span><strong>{selected.velocity_ned_m_s.map((v) => v.toFixed(2)).join(" / ")} m/s</strong></div>
          <div><span>姿态 Roll / Pitch / Yaw</span><strong>{selected.attitude_euler_deg.map((v) => v.toFixed(1)).join(" / ")}°</strong></div>
          <div><span>机体角速度 p / q / r</span><strong>{selected.body_rates_rad_s.map((v) => v.toFixed(2)).join(" / ")} rad/s</strong></div>
          <div><span>电机转速 M1–M4</span><strong>{selected.motor_speed_rad_s.map((v) => v.toFixed(0)).join(" / ")} rad/s</strong></div>
          <div><span>当前总推力</span><strong>{selected.total_thrust_n.toFixed(2)} N</strong></div>
        </div>
      )}
      <p className="quadrotor-playback-note">黄色标记表示当前采样时刻；三维轨迹、姿态角、电机转速和总推力曲线共享同一时间游标。</p>
    </div>
    <div className="quadrotor-chart-grid">
      <section className="chart-card quadrotor-trajectory-card">
        <div className="chart-card-heading"><strong>机体质心三维轨迹</strong><span>NED · m</span></div>
        <Plot
          data={trajectory}
          layout={{
            ...base,
            height: 330,
            margin: { l: 0, r: 0, t: 4, b: 4 },
            showlegend: false,
            scene: {
              aspectmode: "data",
              xaxis: { title: { text: "北 N (m)" }, gridcolor: "#243247", backgroundcolor: "#111c2a", color: "#9aabc0" },
              yaxis: { title: { text: "东 E (m)" }, gridcolor: "#243247", backgroundcolor: "#111c2a", color: "#9aabc0" },
              zaxis: { title: { text: "地 D (m)" }, gridcolor: "#243247", backgroundcolor: "#111c2a", color: "#9aabc0", autorange: "reversed" },
              bgcolor: "#111c2a",
            },
          }}
          config={{ displayModeBar: true, displaylogo: false, responsive: true, modeBarButtonsToRemove: ["toImage"] }}
          useResizeHandler
          style={{ width: "100%" }}
        />
      </section>
      <section className="chart-card">
        <div className="chart-card-heading"><strong>姿态角响应</strong><span>ZYX 欧拉角 · deg</span></div>
        <Plot data={attitude} layout={{ ...base, shapes: cursor, yaxis: { ...base.yaxis, title: { text: "角度 (°)" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
      </section>
      <section className="chart-card">
        <div className="chart-card-heading"><strong>四电机转速响应</strong><span>Ωᵢ · rad/s</span></div>
        <Plot data={motors} layout={{ ...base, shapes: cursor, yaxis: { ...base.yaxis, title: { text: "转速 (rad/s)" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
      </section>
      <section className="chart-card">
        <div className="chart-card-heading"><strong>总推力响应</strong><span>T · N</span></div>
        <Plot data={thrust} layout={{ ...base, shapes: cursor, yaxis: { ...base.yaxis, title: { text: "推力 (N)" }, rangemode: "tozero" } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
      </section>
    </div>
    </>
  );
}
