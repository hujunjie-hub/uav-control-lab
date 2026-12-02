"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import type { Data, Layout } from "plotly.js";
import { MathBlock } from "@/components/math-block";

const Plot = dynamic(() => import("react-plotly.js"), {
  ssr: false,
  loading: () => <div className="chart-loading">正在载入约束几何图…</div>,
});

type ObjectiveMode = "sum" | "product" | "quadratic";

const OBJECTIVES: Record<ObjectiveMode, {
  label: string;
  formula: string;
  value: (x: number, y: number) => number;
  gradient: (x: number, y: number) => [number, number];
}> = {
  sum: {
    label: "x + y",
    formula: String.raw`f(x,y)=x+y`,
    value: (x, y) => x + y,
    gradient: () => [1, 1],
  },
  product: {
    label: "xy",
    formula: String.raw`f(x,y)=xy`,
    value: (x, y) => x * y,
    gradient: (x, y) => [y, x],
  },
  quadratic: {
    label: "x² + y",
    formula: String.raw`f(x,y)=x^2+y`,
    value: (x, y) => x * x + y,
    gradient: (x) => [2 * x, 1],
  },
};

function pointAt(angleDegrees: number) {
  const angle = angleDegrees * Math.PI / 180;
  return { x: Math.cos(angle), y: Math.sin(angle) / Math.sqrt(2) };
}

function findExtrema(objective: (x: number, y: number) => number) {
  let minimum = { angle: 0, value: Number.POSITIVE_INFINITY };
  let maximum = { angle: 0, value: Number.NEGATIVE_INFINITY };
  for (let angle = 0; angle < 360; angle += 0.25) {
    const point = pointAt(angle);
    const value = objective(point.x, point.y);
    if (value < minimum.value) minimum = { angle, value };
    if (value > maximum.value) maximum = { angle, value };
  }
  return { minimum, maximum };
}

const plotLayout: Partial<Layout> = {
  autosize: true,
  height: 470,
  margin: { l: 0, r: 0, t: 8, b: 0 },
  paper_bgcolor: "rgba(0,0,0,0)",
  plot_bgcolor: "rgba(0,0,0,0)",
  font: { color: "#c3cbd3", family: "Manrope, Noto Sans SC, sans-serif", size: 11 },
  showlegend: true,
  legend: { orientation: "h", y: 1.04, x: 0.02, bgcolor: "rgba(12,16,20,.72)", font: { size: 10 } },
  scene: {
    aspectmode: "cube",
    camera: { eye: { x: 1.55, y: 1.55, z: 1.18 } },
    xaxis: { title: { text: "x" }, gridcolor: "#42484e", color: "#aeb8c2", backgroundcolor: "#202326", zerolinecolor: "#6c747d" },
    yaxis: { title: { text: "y" }, gridcolor: "#42484e", color: "#aeb8c2", backgroundcolor: "#202326", zerolinecolor: "#6c747d" },
    zaxis: { title: { text: "f(x,y)" }, gridcolor: "#42484e", color: "#aeb8c2", backgroundcolor: "#202326", zerolinecolor: "#6c747d" },
    bgcolor: "#202326",
  },
};

export function LagrangeGeometryWorkbench() {
  const [mode, setMode] = useState<ObjectiveMode>("quadratic");
  const [angle, setAngle] = useState(30);
  const objective = OBJECTIVES[mode];

  const result = useMemo(() => {
    const candidate = pointAt(angle);
    const value = objective.value(candidate.x, candidate.y);
    const objectiveGradient = objective.gradient(candidate.x, candidate.y);
    const constraintGradient: [number, number] = [2 * candidate.x, 4 * candidate.y];
    const denominator = constraintGradient[0] ** 2 + constraintGradient[1] ** 2;
    const lambda = denominator > 1e-12
      ? (objectiveGradient[0] * constraintGradient[0] + objectiveGradient[1] * constraintGradient[1]) / denominator
      : 0;
    const residual = Math.hypot(
      objectiveGradient[0] - lambda * constraintGradient[0],
      objectiveGradient[1] - lambda * constraintGradient[1],
    );
    const gradientProduct = objectiveGradient[0] * constraintGradient[0] + objectiveGradient[1] * constraintGradient[1];
    const gradientNorm = Math.hypot(...objectiveGradient) * Math.hypot(...constraintGradient);
    const gradientAngle = gradientNorm > 1e-12
      ? Math.acos(Math.max(-1, Math.min(1, gradientProduct / gradientNorm))) * 180 / Math.PI
      : 0;
    const extrema = findExtrema(objective.value);
    const xValues = Array.from({ length: 35 }, (_, index) => -1.12 + index * (2.24 / 34));
    const yValues = Array.from({ length: 35 }, (_, index) => -0.82 + index * (1.64 / 34));
    const surface = yValues.map((y) => xValues.map((x) => objective.value(x, y)));
    const boundaryAngles = Array.from({ length: 241 }, (_, index) => index * 1.5 * Math.PI / 180);
    const boundary = boundaryAngles.map((theta) => {
      const x = Math.cos(theta);
      const y = Math.sin(theta) / Math.sqrt(2);
      return { x, y, z: objective.value(x, y) };
    });
    const vectorTrace = (label: string, gradient: [number, number], color: string): Data => {
      const norm = Math.max(1e-9, Math.hypot(gradient[0], gradient[1]));
      const scale = 0.34 / norm;
      return {
        type: "scatter3d",
        mode: "lines+markers+text",
        name: label,
        x: [candidate.x, candidate.x + gradient[0] * scale],
        y: [candidate.y, candidate.y + gradient[1] * scale],
        z: [value, value],
        text: ["", label],
        textposition: "top center",
        line: { color, width: 7 },
        marker: { color, size: [2, 4], symbol: "diamond" },
        hovertemplate: label + "<extra></extra>",
      } as Data;
    };
    const minPoint = pointAt(extrema.minimum.angle);
    const maxPoint = pointAt(extrema.maximum.angle);
    const traces: Data[] = [
      {
        type: "surface",
        x: xValues,
        y: yValues,
        z: surface,
        opacity: 0.58,
        colorscale: "Blues",
        showscale: false,
        name: "目标函数曲面",
        contours: { z: { show: true, usecolormap: true, project: { z: true } } },
        hovertemplate: "x=%{x:.3f}<br>y=%{y:.3f}<br>f=%{z:.3f}<extra></extra>",
      } as Data,
      {
        type: "scatter3d",
        mode: "lines",
        name: "约束边界 g=0",
        x: boundary.map((point) => point.x),
        y: boundary.map((point) => point.y),
        z: boundary.map((point) => point.z),
        line: { color: "#25c878", width: 6 },
        hovertemplate: "x=%{x:.3f}<br>y=%{y:.3f}<br>g=0<extra></extra>",
      },
      {
        type: "scatter3d",
        mode: "markers+text",
        name: "当前候选点",
        x: [candidate.x],
        y: [candidate.y],
        z: [value],
        text: ["当前 θ = " + angle + "°"],
        textposition: "top center",
        marker: { color: "#ffffff", size: 6, line: { color: "#111111", width: 1 } },
      },
      vectorTrace("目标梯度 ∇f", objectiveGradient, "#168bff"),
      vectorTrace("约束梯度 ∇g", constraintGradient, "#25c878"),
      {
        type: "scatter3d",
        mode: "markers",
        name: "约束上的最小值",
        x: [minPoint.x],
        y: [minPoint.y],
        z: [extrema.minimum.value],
        marker: { color: "#f0c36a", size: 5, symbol: "circle" },
        hovertemplate: "边界最小值<br>f=%{z:.4f}<extra></extra>",
      },
      {
        type: "scatter3d",
        mode: "markers",
        name: "约束上的最大值",
        x: [maxPoint.x],
        y: [maxPoint.y],
        z: [extrema.maximum.value],
        marker: { color: "#e58bca", size: 5, symbol: "circle" },
        hovertemplate: "边界最大值<br>f=%{z:.4f}<extra></extra>",
      },
    ];
    return { candidate, value, objectiveGradient, constraintGradient, lambda, residual, gradientAngle, extrema, traces };
  }, [angle, objective]);

  function reset() {
    setMode("quadratic");
    setAngle(30);
  }

  return (
    <section className="panel simulation-workbench lagrange-workbench" aria-label="拉格朗日乘子几何交互实验">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">LIVE GEOMETRY / LAGRANGE MULTIPLIERS</div>
          <h2>拉格朗日乘子：目标曲面与约束边界如何相切</h2>
        </div>
        <span className="tiny-tag">拖动 θ · 曲面与梯度实时联动</span>
      </div>
      <p className="panel-intro">保持约束曲线不变，切换目标函数并拖动角度 θ。候选点沿可行边界移动，目标值、两组梯度、乘子 λ 和三维几何图同步更新。</p>

      <div className="lab-panel simulation-split lagrange-split">
        <div className="lab-controls">
          <div className="lab-section-label">OBJECTIVE FUNCTION</div>
          <div className="lagrange-objective-options" role="group" aria-label="选择目标函数">
            <button type="button" className={mode === "sum" ? "selected" : ""} onClick={() => setMode("sum")}>x + y</button>
            <button type="button" className={mode === "product" ? "selected" : ""} onClick={() => setMode("product")}>xy</button>
            <button type="button" className={mode === "quadratic" ? "selected" : ""} onClick={() => setMode("quadratic")}>x² + y</button>
          </div>
          <MathBlock label="当前目标函数" formula={objective.formula} />
          <MathBlock label="等式约束" formula={String.raw`g(x,y)=x^2+2y^2-1=0`} note="x、y 为无量纲决策变量；可行边界是一条椭圆，参数化为 x=cos θ、y=sin θ/√2，θ 为角度参数。" />
          <MathBlock label="最优性条件" formula={String.raw`\nabla f(x,y)=\lambda\nabla g(x,y)`} note="在光滑等式约束的局部极值点，目标梯度与约束梯度平行。这里用梯度投影计算当前点最接近的 λ，并显示剩余误差。" />
          <div className="lab-section-label derivation-control-divider">MOVE ALONG FEASIBLE BOUNDARY</div>
          <div className="control-row"><label htmlFor="lagrange-angle">边界位置 θ</label><strong>{angle.toFixed(2)}°</strong></div>
          <input id="lagrange-angle" type="range" min="0" max="360" step="0.25" value={angle} onChange={(event) => setAngle(Number(event.target.value))} />
          <div className="lagrange-extrema-actions">
            <button type="button" className="ghost-button" onClick={() => setAngle(result.extrema.minimum.angle)}>定位最小值</button>
            <button type="button" className="ghost-button" onClick={() => setAngle(result.extrema.maximum.angle)}>定位最大值</button>
            <button type="button" className="ghost-button" onClick={reset}>重置</button>
          </div>
          <div className="small-hint">当前点坐标由 θ 直接决定，因此始终满足 x² + 2y² = 1。拖动时无需点击运行。</div>
        </div>

        <div className="result-panel lagrange-visual-panel">
          <div className="result-title">三维目标曲面、可行边界与梯度方向</div>
          <Plot
            data={result.traces}
            layout={plotLayout}
            config={{ displayModeBar: true, displaylogo: false, responsive: true }}
            useResizeHandler
            style={{ width: "100%" }}
          />
          <div className="lagrange-live-metrics">
            <div><span>候选点坐标 (x, y)</span><b>{result.candidate.x.toFixed(4)} / {result.candidate.y.toFixed(4)}</b></div>
            <div><span>当前目标值 f(x,y)</span><b>{result.value.toFixed(5)}</b></div>
            <div><span>约束残差 g(x,y)</span><b>{(result.candidate.x ** 2 + 2 * result.candidate.y ** 2 - 1).toExponential(3)}</b></div>
            <div><span>拉格朗日乘子 λ（投影估计）</span><b>{result.lambda.toFixed(5)}</b></div>
            <div><span>目标梯度 ∇f</span><b>{result.objectiveGradient.map((value) => value.toFixed(3)).join(" / ")}</b></div>
            <div><span>约束梯度 ∇g</span><b>{result.constraintGradient.map((value) => value.toFixed(3)).join(" / ")}</b></div>
            <div><span>梯度夹角</span><b>{result.gradientAngle.toFixed(2)}°</b></div>
            <div><span>平行条件残差</span><b>{result.residual.toExponential(3)}</b></div>
          </div>
          <div className="lagrange-extrema-summary">
            <span>约束边界全局最小值 <strong>{result.extrema.minimum.value.toFixed(4)}</strong></span>
            <span>约束边界全局最大值 <strong>{result.extrema.maximum.value.toFixed(4)}</strong></span>
          </div>
          <p className="small-hint">蓝色箭头表示 ∇f，绿色箭头表示 ∇g。只有当两者平行（夹角接近 0° 或 180°、残差接近 0）时，当前可行点才满足一阶驻点条件。极值标记通过约束曲线采样搜索得到，用于教学可视化。</p>
        </div>
      </div>
    </section>
  );
}
