"use client";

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
  const time = trace.map((sample) => sample.time_s);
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
        <Plot data={attitude} layout={{ ...base, yaxis: { ...base.yaxis, title: { text: "角度 (°)" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
      </section>
      <section className="chart-card">
        <div className="chart-card-heading"><strong>四电机转速响应</strong><span>Ωᵢ · rad/s</span></div>
        <Plot data={motors} layout={{ ...base, yaxis: { ...base.yaxis, title: { text: "转速 (rad/s)" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
      </section>
      <section className="chart-card">
        <div className="chart-card-heading"><strong>总推力响应</strong><span>T · N</span></div>
        <Plot data={thrust} layout={{ ...base, yaxis: { ...base.yaxis, title: { text: "推力 (N)" }, rangemode: "tozero" } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
      </section>
    </div>
  );
}
