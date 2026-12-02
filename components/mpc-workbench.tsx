"use client";

import { useEffect, useRef, useState } from "react";
import { Play, RotateCcw, StepForward } from "lucide-react";
import { MpcCharts } from "@/components/mpc-charts";

type Config = {
  initialPosition: number;
  initialVelocity: number;
  targetPosition: number;
  sampleTime: number;
  horizon: number;
  qPosition: number;
  qVelocity: number;
  rAcceleration: number;
  maxAcceleration: number;
  maxVelocity: number;
};
type MpcResponse = {
  status: string;
  feasible: boolean;
  solver_time_ms: number;
  iterations: number;
  objective: number | null;
  first_control: number | null;
  control_sequence: number[];
  predicted_states: number[][];
  max_predicted_velocity: number;
  active_constraints: string[];
  message: string;
};
type SimulationState = { position: number; velocity: number; step: number };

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

export function MpcWorkbench() {
  const [config, setConfig] = useState<Config>({
    initialPosition: 0,
    initialVelocity: 0,
    targetPosition: 5,
    sampleTime: 0.1,
    horizon: 25,
    qPosition: 20,
    qVelocity: 2,
    rAcceleration: 0.2,
    maxAcceleration: 2,
    maxVelocity: 3,
  });
  const [simulation, setSimulation] = useState<SimulationState | null>(null);
  const [result, setResult] = useState<MpcResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const requestVersion = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const request = ++requestVersion.current;
      setBusy(true);
      setError("");
      setSimulation({
        position: config.initialPosition,
        velocity: config.initialVelocity,
        step: 0,
      });
      try {
        const base = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1";
        const response = await fetch(`${base}/mpc/linear-double-integrator`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            initial_position: config.initialPosition,
            initial_velocity: config.initialVelocity,
            target_position: config.targetPosition,
            sample_time: config.sampleTime,
            horizon: config.horizon,
            q_position: config.qPosition,
            q_velocity: config.qVelocity,
            r_acceleration: config.rAcceleration,
            max_acceleration: config.maxAcceleration,
            max_velocity: config.maxVelocity,
            time_limit: 0.05,
            max_iterations: 4000,
          }),
        });
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          throw new Error(typeof body?.detail === "string" ? body.detail : `MPC API 返回 ${response.status}`);
        }
        const body = await response.json() as MpcResponse;
        if (controller.signal.aborted || request !== requestVersion.current) return;
        setResult(body);
        if (!body.feasible) setError(body.message);
      } catch (cause) {
        if (!controller.signal.aborted && request === requestVersion.current) {
          setResult(null);
          setError(cause instanceof Error ? cause.message : "MPC 实时预览求解失败");
        }
      } finally {
        if (!controller.signal.aborted && request === requestVersion.current) setBusy(false);
      }
    }, 420);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [config]);

  function updateConfig<K extends keyof Config>(key: K, value: Config[K]) {
    requestVersion.current += 1;
    setConfig((previous) => ({ ...previous, [key]: value }));
    setSimulation(null);
    setResult(null);
    setError("");
  }

  async function solveAt(position: number, velocity: number) {
    const request = ++requestVersion.current;
    const base = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1";
    const response = await fetch(`${base}/mpc/linear-double-integrator`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        initial_position: position,
        initial_velocity: velocity,
        target_position: config.targetPosition,
        sample_time: config.sampleTime,
        horizon: config.horizon,
        q_position: config.qPosition,
        q_velocity: config.qVelocity,
        r_acceleration: config.rAcceleration,
        max_acceleration: config.maxAcceleration,
        max_velocity: config.maxVelocity,
        time_limit: 0.05,
        max_iterations: 4000,
      }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new Error(typeof body?.detail === "string" ? body.detail : `MPC API 返回 ${response.status}`);
    }
    const body = await response.json() as MpcResponse;
    if (request === requestVersion.current) {
      setResult(body);
      if (!body.feasible) setError(body.message);
    }
    return body;
  }

  async function startSimulation() {
    setBusy(true);
    setError("");
    setResult(null);
    const initial = {
      position: config.initialPosition,
      velocity: config.initialVelocity,
      step: 0,
    };
    setSimulation(initial);
    try {
      await solveAt(initial.position, initial.velocity);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "MPC 求解失败");
    } finally {
      setBusy(false);
    }
  }

  async function executeFirstControl() {
    if (!simulation || !result?.feasible || result.first_control === null) return;
    const control = result.first_control;
    const dt = config.sampleTime;
    const next = {
      position: simulation.position + dt * simulation.velocity + 0.5 * dt * dt * control,
      velocity: simulation.velocity + dt * control,
      step: simulation.step + 1,
    };
    setSimulation(next);
    setBusy(true);
    setError("");
    try {
      await solveAt(next.position, next.velocity);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "滚动求解失败");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    requestVersion.current += 1;
    setConfig({
      initialPosition: 0, initialVelocity: 0, targetPosition: 5, sampleTime: 0.1,
      horizon: 25, qPosition: 20, qVelocity: 2, rAcceleration: 0.2,
      maxAcceleration: 2, maxVelocity: 3,
    });
    setSimulation(null);
    setResult(null);
    setError("");
  }

  return (
    <section className="panel mpc-workbench">
      <div className="panel-heading">
        <div><div className="eyebrow">INTERACTIVE EXPERIMENT 03</div><h2>一维双积分器线性 MPC</h2></div>
        <span className="tiny-tag">QP · OSQP · 滑块联动重算</span>
      </div>
      <p className="panel-intro">控制输入为加速度，状态为位置和速度。调整初始状态、目标、预测步长、Q/R 权重和约束；先求解完整控制序列，再逐次执行首个控制量并重新求解，直接观察滚动优化。</p>

      <div className="lab-panel mpc-controls">
        <div className="lab-controls">
          <div className="lab-section-label">INITIAL STATE & REFERENCE · 自动重算</div>
          <RangeControl id="mpc-initial-position" label="初始位置 p₀" value={config.initialPosition} min={-5} max={5} step={0.1} format={(value) => `${value.toFixed(1)} m`} onChange={(value) => updateConfig("initialPosition", value)} />
          <RangeControl id="mpc-initial-velocity" label="初始速度 v₀" value={config.initialVelocity} min={-3} max={3} step={0.1} format={(value) => `${value.toFixed(1)} m/s`} onChange={(value) => updateConfig("initialVelocity", value)} />
          <RangeControl id="mpc-target" label="目标位置 r" value={config.targetPosition} min={-5} max={10} step={0.1} format={(value) => `${value.toFixed(1)} m`} onChange={(value) => updateConfig("targetPosition", value)} />

          <div className="lab-section-label mpc-control-divider">HORIZON & SAMPLING</div>
          <RangeControl id="mpc-sample-time" label="采样周期 Ts" value={config.sampleTime} min={0.02} max={0.2} step={0.01} format={(value) => `${value.toFixed(2)} s`} onChange={(value) => updateConfig("sampleTime", value)} />
          <RangeControl id="mpc-horizon" label="预测步长 N" value={config.horizon} min={5} max={60} step={1} format={(value) => `${value} 步 / ${(value * config.sampleTime).toFixed(2)} s`} onChange={(value) => updateConfig("horizon", value)} />

          <div className="lab-section-label mpc-control-divider">COST WEIGHTS</div>
          <RangeControl id="mpc-q-position" label="位置误差权重 Qp" value={config.qPosition} min={1} max={100} step={1} format={(value) => value.toFixed(0)} onChange={(value) => updateConfig("qPosition", value)} />
          <RangeControl id="mpc-q-velocity" label="速度误差权重 Qv" value={config.qVelocity} min={0} max={20} step={0.5} format={(value) => value.toFixed(1)} onChange={(value) => updateConfig("qVelocity", value)} />
          <RangeControl id="mpc-r-acceleration" label="控制代价 R" value={config.rAcceleration} min={0.05} max={5} step={0.05} format={(value) => value.toFixed(2)} onChange={(value) => updateConfig("rAcceleration", value)} />

          <div className="lab-section-label mpc-control-divider">HARD CONSTRAINTS</div>
          <RangeControl id="mpc-max-acceleration" label="最大加速度" value={config.maxAcceleration} min={0.5} max={5} step={0.1} format={(value) => `±${value.toFixed(1)} m/s²`} onChange={(value) => updateConfig("maxAcceleration", value)} />
          <RangeControl id="mpc-max-velocity" label="最大速度" value={config.maxVelocity} min={1} max={8} step={0.1} format={(value) => `±${value.toFixed(1)} m/s`} onChange={(value) => updateConfig("maxVelocity", value)} />

          <div className="button-row">
            <button className="primary-button" onClick={startSimulation} disabled={busy}><Play size={15} />{busy ? "求解中…" : "开始 / 重新求解"}</button>
            <button className="ghost-button" onClick={reset} disabled={busy}><RotateCcw size={14} />重置</button>
          </div>
          <p className="small-hint">拖动参数后约 0.42 s 自动重新求解，预测状态、控制序列和约束诊断同步刷新。执行首个控制量仍需显式点击；参数变化会从新的初始状态重新开始。理想一维软件仿真不包含传感器延迟、执行器动态或模型失配。</p>
        </div>

        <div className="result-panel">
          <div className="result-title">当前状态与求解器诊断</div>
          {error && <div className="error-message">{error}</div>}
          {simulation && (
            <>
              <div className="parameter-grid mpc-state-grid">
                <div><span>当前位置</span><b>{simulation.position.toFixed(4)} m</b></div>
                <div><span>当前速度</span><b>{simulation.velocity.toFixed(4)} m/s</b></div>
                <div><span>已执行控制周期</span><b>{simulation.step}</b></div>
              </div>
              {result && (
                <>
                  <div className="mpc-solver-status">
                    <span className={result.feasible ? "state-current" : "state-muted"}>{result.status}</span>
                    <span>求解 {result.solver_time_ms.toFixed(3)} ms</span>
                    <span>{result.iterations} 次迭代</span>
                  </div>
                  {result.feasible ? (
                    <>
                      <div className="parameter-grid">
                        <div><span>首个控制量 u₀</span><b>{result.first_control?.toFixed(5)} m/s²</b></div>
                        <div><span>目标位置</span><b>{config.targetPosition.toFixed(2)} m</b></div>
                        <div><span>预测最大速度</span><b>{result.max_predicted_velocity.toFixed(4)} m/s</b></div>
                      </div>
                      <div className="result-foot"><span>QP 目标值 <b>{result.objective?.toFixed(5)}</b></span><span>约束激活 <b>{result.active_constraints.length ? result.active_constraints.join("、") : "无"}</b></span></div>
                      <button className="primary-button execute-control" onClick={executeFirstControl} disabled={busy}><StepForward size={15} />执行首个控制量并重新求解</button>
                    </>
                  ) : <p className="small-hint">{result.message}</p>}
                </>
              )}
            </>
          )}
          {!simulation && !error && <div className="empty-result"><div className="empty-glyph">J*</div><p>调整参数后启动 MPC。</p><span>求解状态、首个控制量和滚动过程将在这里显示</span></div>}
        </div>
      </div>

      {result?.feasible && (
        <>
          <div className="workbench-section-heading"><div><div className="eyebrow">PREDICTION HORIZON</div><h3>当前时刻的最优预测序列</h3></div><span className="tiny-tag">只执行首个控制量</span></div>
          <MpcCharts
            predictedStates={result.predicted_states}
            controlSequence={result.control_sequence}
            sampleTime={config.sampleTime}
            targetPosition={config.targetPosition}
          />
        </>
      )}
    </section>
  );
}
