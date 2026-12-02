"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import type { Data, Layout } from "plotly.js";
import { MathBlock } from "@/components/math-block";

const Plot = dynamic(() => import("react-plotly.js"), {
  ssr: false,
  loading: () => <div className="chart-loading">正在载入动态响应曲线…</div>,
});

type ResponseMode = "first" | "second";

function RangeControl({
  id, label, value, min, max, step, format, onChange,
}: {
  id: string; label: string; value: number; min: number; max: number; step: number;
  format: (value: number) => string; onChange: (value: number) => void;
}) {
  return (
    <div className="lab-field">
      <div className="control-row"><label htmlFor={id}>{label}</label><strong>{format(value)}</strong></div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} />
    </div>
  );
}

const responseLayout: Partial<Layout> = {
  autosize: true,
  height: 330,
  margin: { l: 48, r: 16, t: 12, b: 42 },
  paper_bgcolor: "rgba(0,0,0,0)",
  plot_bgcolor: "rgba(0,0,0,0)",
  font: { color: "#c0cad4", family: "Manrope, Noto Sans SC, sans-serif", size: 11 },
  xaxis: { title: { text: "时间 t (s)" }, gridcolor: "#3b4147", zerolinecolor: "#5b6269" },
  yaxis: { title: { text: "输出 x(t)" }, gridcolor: "#3b4147", zerolinecolor: "#5b6269" },
  legend: { orientation: "h", y: -0.25, font: { size: 10 } },
};

export function DynamicResponseWorkbench() {
  const [mode, setMode] = useState<ResponseMode>("first");
  const [gain, setGain] = useState(2);
  const [input, setInput] = useState(1);
  const [timeConstant, setTimeConstant] = useState(0.5);
  const [dampingRatio, setDampingRatio] = useState(0.35);
  const [naturalFrequency, setNaturalFrequency] = useState(3);

  const result = useMemo(() => {
    const steadyState = gain * input;
    const duration = mode === "first"
      ? Math.max(1, 5 * timeConstant)
      : Math.max(2, Math.min(120, 8 / Math.max(0.05, dampingRatio * naturalFrequency)));
    const sampleCount = mode === "first"
      ? 181
      : Math.max(181, Math.min(1201, Math.ceil(duration * naturalFrequency * 10 / Math.PI)));
    const time = Array.from({ length: sampleCount }, (_, index) => duration * index / (sampleCount - 1));
    const response = time.map((t) => {
      if (mode === "first") return steadyState * (1 - Math.exp(-t / timeConstant));
      if (Math.abs(dampingRatio - 1) < 1e-4) {
        return steadyState * (1 - Math.exp(-naturalFrequency * t) * (1 + naturalFrequency * t));
      }
      if (dampingRatio < 1) {
        const dampedFrequency = naturalFrequency * Math.sqrt(1 - dampingRatio * dampingRatio);
        const envelope = Math.exp(-dampingRatio * naturalFrequency * t);
        return steadyState * (1 - envelope * (
          Math.cos(dampedFrequency * t)
          + dampingRatio / Math.sqrt(1 - dampingRatio * dampingRatio) * Math.sin(dampedFrequency * t)
        ));
      }
      const root = Math.sqrt(dampingRatio * dampingRatio - 1);
      const slowRoot = -naturalFrequency * (dampingRatio - root);
      const fastRoot = -naturalFrequency * (dampingRatio + root);
      return steadyState * (1 + (
        fastRoot * Math.exp(slowRoot * t) - slowRoot * Math.exp(fastRoot * t)
      ) / (slowRoot - fastRoot));
    });
    const peak = Math.max(...response);
    const peakIndex = response.indexOf(peak);
    const overshoot = mode === "second" && steadyState !== 0
      ? Math.max(0, (peak - steadyState) / Math.abs(steadyState) * 100)
      : 0;
    const peakTime = time[peakIndex] ?? 0;
    const traces: Data[] = [
      { x: time, y: response, type: "scatter", mode: "lines", name: "系统响应", line: { color: "#6ed6c5", width: 3 } },
      { x: time, y: time.map(() => steadyState), type: "scatter", mode: "lines", name: "稳态目标", line: { color: "#e9b96e", width: 1.5, dash: "dash" } },
    ];
    if (mode === "first") {
      traces.push({
        x: time,
        y: time.map(() => steadyState * (1 - Math.exp(-1))),
        type: "scatter",
        mode: "lines",
        name: "63.2%（t = τ）",
        line: { color: "#7db5ed", width: 1.2, dash: "dot" },
      });
    } else if (overshoot > 0.1) {
      traces.push({
        x: [peakTime],
        y: [peak],
        type: "scatter",
        mode: "text+markers",
        name: "峰值",
        text: ["峰值"],
        textposition: "top center",
        marker: { color: "#e9b96e", size: 8 },
      });
    }
    return {
      time, response, steadyState, peak, peakTime, overshoot, traces,
      settlingEstimate: mode === "first" ? 4 * timeConstant : 4 / Math.max(0.15, dampingRatio * naturalFrequency),
    };
  }, [mode, gain, input, timeConstant, dampingRatio, naturalFrequency]);

  return (
    <section className="panel simulation-workbench dynamic-response-workbench" aria-label="一阶与二阶系统动态响应交互实验">
      <div className="panel-heading">
        <div><div className="eyebrow">LIVE TIME-DOMAIN SIMULATION</div><h2>动态响应：参数如何改变系统曲线？</h2></div>
        <span className="tiny-tag">滑块变化 · 曲线实时重算</span>
      </div>
      <p className="panel-intro">切换一阶与二阶模型，拖动增益、输入、时间常数、阻尼比和自然频率。响应曲线、稳态值、超调量与时间尺度同步变化。</p>

      <div className="lab-panel simulation-split">
        <div className="lab-controls">
          <div className="lab-section-label">DYNAMIC MODEL</div>
          <div className="lagrange-objective-options" role="group" aria-label="选择动态模型">
            <button type="button" className={mode === "first" ? "selected" : ""} onClick={() => setMode("first")}>一阶系统</button>
            <button type="button" className={mode === "second" ? "selected" : ""} onClick={() => setMode("second")}>二阶系统</button>
          </div>
          <RangeControl id="response-gain" label="静态增益 K" value={gain} min={0.2} max={3} step={0.1} format={(value) => value.toFixed(1)} onChange={setGain} />
          <RangeControl id="response-input" label="阶跃输入幅值 u₀" value={input} min={0.2} max={2.5} step={0.1} format={(value) => value.toFixed(1)} onChange={setInput} />
          {mode === "first" ? (
            <RangeControl id="response-tau" label="时间常数 τ" value={timeConstant} min={0.1} max={2} step={0.05} format={(value) => value.toFixed(2) + " s"} onChange={setTimeConstant} />
          ) : (
            <>
              <RangeControl id="response-zeta" label="阻尼比 ζ" value={dampingRatio} min={0.1} max={2} step={0.05} format={(value) => value.toFixed(2)} onChange={setDampingRatio} />
              <RangeControl id="response-wn" label="自然频率 ωₙ" value={naturalFrequency} min={0.5} max={8} step={0.1} format={(value) => value.toFixed(1) + " rad/s"} onChange={setNaturalFrequency} />
            </>
          )}
          <MathBlock
            label={mode === "first" ? "当前一阶模型" : "当前二阶模型"}
            formula={mode === "first"
              ? String.raw`\dot{x}=-\frac{1}{\tau}x+\frac{K}{\tau}u`
              : String.raw`\ddot{x}+2\zeta\omega_n\dot{x}+\omega_n^2x=\omega_n^2Ku`}
            note={mode === "first"
              ? "x 为输出状态，u 为阶跃输入；K 为静态增益，τ 为时间常数（s）。τ 决定接近稳态的快慢；t=τ 时完成总变化量的 63.2%。"
              : "x 为输出状态，u 为阶跃输入；ζ 为阻尼比（无量纲），ωₙ 为自然角频率（rad/s），K 为静态增益。当前展示标准零初始状态阶跃响应。"}
          />
          <div className="small-hint">这是确定性数学模型响应，不包含传感器噪声、执行器饱和或模型失配。</div>
        </div>

        <div className="result-panel dynamic-response-result">
          <div className="result-title">实时响应曲线</div>
          <Plot data={result.traces} layout={responseLayout} config={{ displayModeBar: true, displaylogo: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
          <div className="lagrange-live-metrics">
            <div><span>稳态值</span><b>{result.steadyState.toFixed(4)}</b></div>
            <div><span>峰值</span><b>{result.peak.toFixed(4)}</b></div>
            <div><span>超调量</span><b>{result.overshoot.toFixed(2)}%</b></div>
            <div><span>估计调节时间（2%）</span><b>{result.settlingEstimate.toFixed(3)} s</b></div>
          </div>
          {mode === "first" && <p className="small-hint">在 t = τ = {timeConstant.toFixed(2)} s 时，x(t) = {result.steadyState.toFixed(3)} × 0.6321 = {(result.steadyState * (1 - Math.exp(-1))).toFixed(4)}。</p>}
          {mode === "second" && <p className="small-hint">当前阻尼状态：{dampingRatio < 1 ? "欠阻尼，存在振荡可能" : dampingRatio === 1 ? "临界阻尼" : "过阻尼，非振荡响应"}。调节时间为常用近似，不是严格的有限时间收敛。</p>}
        </div>
      </div>
    </section>
  );
}
