"use client";

import { useEffect, useState } from "react";
import { Download, History, Play, RotateCcw, Save, SlidersHorizontal, Trash2 } from "lucide-react";
import { MathBlock } from "@/components/math-block";
import { QuadrotorCharts, type QuadrotorSample } from "@/components/quadrotor-charts";
import { recordWorkflowArtifact } from "@/lib/engineering-workflow";

type Config = {
  mass: number;
  armLength: number;
  inertiaX: number;
  inertiaY: number;
  inertiaZ: number;
  thrustCoefficient: number;
  torqueCoefficient: number;
  maxMotorSpeed: number;
  motorTimeConstant: number;
  linearDrag: number;
  angularDamping: number;
  sampleTime: number;
  duration: number;
  commandChangeTime: number;
  forceNorth: number;
  forceEast: number;
  forceDown: number;
  initialRoll: number;
  initialPitch: number;
  initialYaw: number;
  motorCommands: number[];
};

type SimulationResponse = {
  status: string;
  integration_method: string;
  coordinate_convention: string;
  integration_steps: number;
  duration_s: number;
  sample_time_s: number;
  motor_command_change_time_s: number;
  external_force_ned_n: number[];
  hover_motor_command: number;
  hover_feasible: boolean;
  thrust_to_weight_ratio: number;
  peak_speed_m_s: number;
  peak_tilt_deg: number;
  final_position_ned_m: number[];
  final_velocity_ned_m_s: number[];
  final_attitude_euler_deg: number[];
  final_body_rates_rad_s: number[];
  trace: QuadrotorSample[];
  assumptions: string[];
  message: string;
};

function RangeControl({
  id, label, value, min, max, step, format, onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="lab-field">
      <div className="control-row"><label htmlFor={id}>{label}</label><strong>{format(value)}</strong></div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} />
    </div>
  );
}

const DEFAULT_CONFIG: Config = {
  mass: 1.5,
  armLength: 0.23,
  inertiaX: 0.029,
  inertiaY: 0.029,
  inertiaZ: 0.055,
  thrustCoefficient: 8.5e-6,
  torqueCoefficient: 1.6e-7,
  maxMotorSpeed: 900,
  motorTimeConstant: 0.04,
  linearDrag: 0.12,
  angularDamping: 0.002,
  sampleTime: 0.01,
  duration: 4,
  commandChangeTime: 0,
  forceNorth: 0,
  forceEast: 0,
  forceDown: 0,
  initialRoll: 0,
  initialPitch: 0,
  initialYaw: 0,
  motorCommands: [0.731, 0.731, 0.731, 0.731],
};

const MOTOR_LABELS = ["M1 前右", "M2 后右", "M3 后左", "M4 前左"];
const HISTORY_STORAGE_KEY = "uav-control-lab:quadrotor-simulations:v1";
const IDENTIFIED_PARAMETERS_STORAGE_KEY = "uav-control-lab:quadrotor-identified-parameters:v1";
const MAX_SAVED_RUNS = 5;

type SavedRun = {
  id: string;
  createdAt: string;
  config: Config;
  result: SimulationResponse;
  modelVersionId?: string | null;
};

function downloadBlob(filename: string, content: string, mimeType: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function exportSimulationCsv(run: SavedRun) {
  const header = [
    "time_s", "north_m", "east_m", "down_m",
    "velocity_north_m_s", "velocity_east_m_s", "velocity_down_m_s",
    "roll_deg", "pitch_deg", "yaw_deg",
    "body_p_rad_s", "body_q_rad_s", "body_r_rad_s",
    "motor_1_rad_s", "motor_2_rad_s", "motor_3_rad_s", "motor_4_rad_s",
    "motor_1_thrust_n", "motor_2_thrust_n", "motor_3_thrust_n", "motor_4_thrust_n",
    "total_thrust_n", "torque_x_nm", "torque_y_nm", "torque_z_nm",
  ];
  const rows = run.result.trace.map((sample) => [
    sample.time_s,
    ...sample.position_ned_m,
    ...sample.velocity_ned_m_s,
    ...sample.attitude_euler_deg,
    ...sample.body_rates_rad_s,
    ...sample.motor_speed_rad_s,
    ...sample.motor_thrust_n,
    sample.total_thrust_n,
    ...sample.body_torque_nm,
  ].map((value) => Number(value).toFixed(9)));
  const csv = "\uFEFF" + [header.join(","), ...rows.map((row) => row.join(","))].join("\n");
  downloadBlob(`${run.id}.csv`, csv, "text/csv;charset=utf-8");
}

function exportSimulationJson(run: SavedRun) {
  downloadBlob(`${run.id}.json`, JSON.stringify(run, null, 2), "application/json;charset=utf-8");
}

export function QuadrotorWorkbench() {
  const [config, setConfig] = useState<Config>(DEFAULT_CONFIG);
  const [result, setResult] = useState<SimulationResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<SavedRun[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [saveNotice, setSaveNotice] = useState("");
  const [identifiedModelNotice, setIdentifiedModelNotice] = useState("");
  const [loadedModelVersionId, setLoadedModelVersionId] = useState<string | null>(null);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
      const saved = raw ? JSON.parse(raw) as SavedRun[] : [];
      setHistory(Array.isArray(saved) ? saved.slice(0, MAX_SAVED_RUNS) : []);
    } catch {
      window.localStorage.removeItem(HISTORY_STORAGE_KEY);
      setHistory([]);
    } finally {
      setHistoryLoaded(true);
    }
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const requiredHoverCommand = Math.sqrt(
    config.mass * 9.80665 / (4 * config.thrustCoefficient),
  ) / config.maxMotorSpeed;
  const hoverCommand = Math.min(1, Math.max(0, requiredHoverCommand));

  function loadIdentifiedParameters() {
    try {
      const raw = window.localStorage.getItem(IDENTIFIED_PARAMETERS_STORAGE_KEY);
      if (!raw) {
        setIdentifiedModelNotice("当前浏览器没有已保存的四旋翼推进系统辨识参数。");
        return;
      }
      const draft = JSON.parse(raw) as {
        id?: string;
        validationStatus?: string;
        parameters?: {
          thrustCoefficient?: number;
          torqueCoefficient?: number;
          motorTimeConstant?: number;
        };
      };
      const parameters = draft.parameters;
      if (
        !parameters
        || !Number.isFinite(parameters.thrustCoefficient)
        || !Number.isFinite(parameters.torqueCoefficient)
        || !Number.isFinite(parameters.motorTimeConstant)
        || (parameters.thrustCoefficient ?? 0) <= 0
        || (parameters.torqueCoefficient ?? 0) <= 0
        || (parameters.motorTimeConstant ?? 0) <= 0
      ) {
        throw new Error("辨识参数文件格式无效或参数不在物理范围内。");
      }
      setConfig((previous) => ({
        ...previous,
        thrustCoefficient: parameters.thrustCoefficient as number,
        torqueCoefficient: parameters.torqueCoefficient as number,
        motorTimeConstant: parameters.motorTimeConstant as number,
      }));
      setLoadedModelVersionId(draft.id ?? null);
      if (draft.id) {
        try {
          recordWorkflowArtifact("model", `LOAD-${draft.id}-${Date.now()}`, "推进模型载入六自由度仿真", draft.validationStatus ?? "unknown", {}, draft.id);
        } catch {
          // Model loading must remain available even if local activity logging fails.
        }
      }
      setResult(null);
      setError("");
      setSaveNotice("");
      setIdentifiedModelNotice(
        "已载入 " + (draft.id ?? "最新辨识记录")
        + (draft.validationStatus === "synthetic-only"
          ? "。来源为合成数据，仅用于算法演示；实机参数必须由标定台架数据重新辨识。"
          : "。请先核对数据来源、单位和独立验证结果。"),
      );
    } catch (cause) {
      setIdentifiedModelNotice(cause instanceof Error ? cause.message : "读取辨识参数失败。");
    }
  }

  function updateConfig<K extends keyof Config>(key: K, value: Config[K]) {
    setConfig((previous) => {
      const next = { ...previous, [key]: value };
      if (key === "duration" && next.commandChangeTime > Number(value)) {
        next.commandChangeTime = Number(value);
      }
      return next;
    });
    setResult(null);
    setError("");
    setSaveNotice("");
  }

  function updateMotor(index: number, value: number) {
    setConfig((previous) => ({
      ...previous,
      motorCommands: previous.motorCommands.map((command, motorIndex) => motorIndex === index ? value : command),
    }));
    setResult(null);
    setError("");
    setSaveNotice("");
  }

  function setHover() {
    setConfig((previous) => ({
      ...previous,
      motorCommands: [hoverCommand, hoverCommand, hoverCommand, hoverCommand],
      commandChangeTime: 0,
    }));
    setResult(null);
    setError("");
    setSaveNotice("");
  }

  function applyRollDifferential() {
    const delta = 0.05;
    setConfig((previous) => ({
      ...previous,
      commandChangeTime: Math.min(0.5, previous.duration),
      motorCommands: [
        Math.min(1, hoverCommand + delta),
        Math.min(1, hoverCommand + delta),
        Math.max(0, hoverCommand - delta),
        Math.max(0, hoverCommand - delta),
      ],
    }));
    setResult(null);
    setError("");
    setSaveNotice("");
  }

  async function runSimulation() {
    setBusy(true);
    setError("");
    setResult(null);
    setSaveNotice("");
    try {
      const base = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1";
      const response = await fetch(`${base}/quadrotor/simulate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mass_kg: config.mass,
          arm_length_m: config.armLength,
          inertia_kg_m2: [config.inertiaX, config.inertiaY, config.inertiaZ],
          thrust_coefficient_n_per_rad_s2: config.thrustCoefficient,
          torque_coefficient_nm_per_rad_s2: config.torqueCoefficient,
          max_motor_speed_rad_s: config.maxMotorSpeed,
          motor_time_constant_s: config.motorTimeConstant,
          linear_drag_n_s_per_m: config.linearDrag,
          angular_damping_nm_s_per_rad: config.angularDamping,
          sample_time_s: config.sampleTime,
          duration_s: config.duration,
          motor_command_change_time_s: config.commandChangeTime,
          external_force_ned_n: [config.forceNorth, config.forceEast, config.forceDown],
          motor_commands: config.motorCommands,
          initial_euler_deg: [config.initialRoll, config.initialPitch, config.initialYaw],
        }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(typeof body?.detail === "string" ? body.detail : `仿真 API 返回 ${response.status}`);
      }
      const simulation = body as SimulationResponse;
      setResult(simulation);
      if (simulation.status !== "completed") setError(simulation.message);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "四旋翼仿真失败");
    } finally {
      setBusy(false);
    }
  }

  function saveCurrentRun() {
    if (!result || !historyLoaded) return;
    const run: SavedRun = {
      id: `QSIM-${Date.now()}`,
      createdAt: new Date().toISOString(),
      config: { ...config, motorCommands: [...config.motorCommands] },
      result,
      modelVersionId: loadedModelVersionId,
    };
    const next = [run, ...history].slice(0, MAX_SAVED_RUNS);
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
      setHistory(next);
      try {
        recordWorkflowArtifact("simulation", run.id, "四旋翼六自由度物理仿真", result.status, {
          integrationMethod: result.integration_method,
          durationSeconds: result.duration_s,
          sampleTimeSeconds: result.sample_time_s,
          peakSpeedMps: result.peak_speed_m_s,
          peakTiltDeg: result.peak_tilt_deg,
          hoverFeasible: result.hover_feasible,
        }, loadedModelVersionId);
      } catch {
        // The simulation snapshot is saved even if workflow activity logging is unavailable.
      }
      setSaveNotice("本次仿真已保存到当前浏览器，并关联到闭环实验工作台。");
    } catch {
      setSaveNotice("保存失败：浏览器本地存储空间不足。请先导出旧记录或删除历史记录。");
    }
  }

  function loadSavedRun(run: SavedRun) {
    setConfig({ ...run.config, motorCommands: [...run.config.motorCommands] });
    setResult(run.result);
    setLoadedModelVersionId(run.modelVersionId ?? null);
    setError("");
    setSaveNotice(`已载入 ${run.id}，参数与仿真曲线均来自保存时的快照。`);
  }

  function deleteSavedRun(id: string) {
    if (!window.confirm("确定删除这条本地仿真记录吗？")) return;
    const next = history.filter((run) => run.id !== id);
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
      setHistory(next);
      setSaveNotice("仿真记录已从当前浏览器删除。");
    } catch {
      setSaveNotice("删除记录失败，请检查浏览器本地存储。");
    }
  }

  function reset() {
    setConfig(DEFAULT_CONFIG);
    setLoadedModelVersionId(null);
    setResult(null);
    setError("");
    setSaveNotice("");
  }

  return (
    <section className="panel quadrotor-workbench">
      <div className="panel-heading">
        <div><div className="eyebrow">NONLINEAR FLIGHT DYNAMICS / RK4</div><h2>四旋翼六自由度物理模型</h2></div>
        <span className="tiny-tag">Rigid body · 4 motors · 17 states</span>
      </div>
      <p className="panel-intro">改变机体质量、惯量、初始姿态或四个电机指令，观察推力差如何产生机体力矩，并通过刚体动力学影响位置、速度和姿态。仿真由后端 RK4 积分，不是前端动画。</p>
      <div className="quad-identified-model-import"><button className="ghost-button" onClick={loadIdentifiedParameters}><Download size={13} />载入最新推进系统辨识参数</button>{identifiedModelNotice && <span>{identifiedModelNotice}</span>}</div>

      <div className="quadrotor-frame-note">
        <div><strong>NED 世界系</strong><span>X 北 / Y 东 / Z 地</span></div>
        <div><strong>FRD 机体系</strong><span>X 前 / Y 右 / Z 下</span></div>
        <div><strong>姿态参数化</strong><span>内部四元数积分，输出 ZYX 欧拉角</span></div>
        <div><strong>电机布局</strong><span>X 型：前右 → 后右 → 后左 → 前左</span></div>
      </div>

      <div className="lab-panel quadrotor-controls">
        <div className="lab-controls">
          <div className="lab-section-label">AIRFRAME & INERTIA</div>
          <RangeControl id="quad-mass" label="整机质量 m" value={config.mass} min={0.8} max={3.5} step={0.05} format={(value) => `${value.toFixed(2)} kg`} onChange={(value) => updateConfig("mass", value)} />
          <RangeControl id="quad-arm" label="电机中心到质心距离 l" value={config.armLength} min={0.12} max={0.35} step={0.01} format={(value) => `${value.toFixed(2)} m`} onChange={(value) => updateConfig("armLength", value)} />
          <RangeControl id="quad-ix" label="滚转轴惯量 Jx" value={config.inertiaX} min={0.01} max={0.08} step={0.001} format={(value) => `${value.toFixed(3)} kg·m²`} onChange={(value) => updateConfig("inertiaX", value)} />
          <RangeControl id="quad-iy" label="俯仰轴惯量 Jy" value={config.inertiaY} min={0.01} max={0.08} step={0.001} format={(value) => `${value.toFixed(3)} kg·m²`} onChange={(value) => updateConfig("inertiaY", value)} />
          <RangeControl id="quad-iz" label="偏航轴惯量 Jz" value={config.inertiaZ} min={0.02} max={0.12} step={0.001} format={(value) => `${value.toFixed(3)} kg·m²`} onChange={(value) => updateConfig("inertiaZ", value)} />

          <div className="lab-section-label quad-divider">INITIAL ATTITUDE</div>
          <RangeControl id="quad-roll" label="初始滚转 φ₀" value={config.initialRoll} min={-20} max={20} step={1} format={(value) => `${value.toFixed(0)}°`} onChange={(value) => updateConfig("initialRoll", value)} />
          <RangeControl id="quad-pitch" label="初始俯仰 θ₀" value={config.initialPitch} min={-20} max={20} step={1} format={(value) => `${value.toFixed(0)}°`} onChange={(value) => updateConfig("initialPitch", value)} />
          <RangeControl id="quad-yaw" label="初始偏航 ψ₀" value={config.initialYaw} min={-180} max={180} step={5} format={(value) => `${value.toFixed(0)}°`} onChange={(value) => updateConfig("initialYaw", value)} />

          <div className="lab-section-label quad-divider">MOTOR COMMANDS</div>
          <div className="quad-motor-actions">
            <button className="ghost-button" onClick={setHover}>设置悬停指令</button>
            <button className="ghost-button" onClick={applyRollDifferential}>施加滚转差动</button>
          </div>
          {config.motorCommands.map((command, index) => (
            <RangeControl
              key={index}
              id={`quad-motor-${index + 1}`}
              label={MOTOR_LABELS[index]}
              value={command}
              min={0}
              max={1}
              step={0.01}
              format={(value) => `${(value * 100).toFixed(0)}% 转速指令`}
              onChange={(value) => updateMotor(index, value)}
            />
          ))}
          <RangeControl id="quad-command-change-time" label="目标电机指令切换时刻" value={config.commandChangeTime} min={0} max={config.duration} step={0.1} format={(value) => value === 0 ? "0 s · 立即切换" : `${value.toFixed(1)} s`} onChange={(value) => updateConfig("commandChangeTime", value)} />

          <div className="lab-section-label quad-divider">EXTERNAL FORCE DISTURBANCE</div>
          <RangeControl id="quad-force-north" label="北向外力 FN" value={config.forceNorth} min={-5} max={5} step={0.1} format={(value) => `${value.toFixed(1)} N`} onChange={(value) => updateConfig("forceNorth", value)} />
          <RangeControl id="quad-force-east" label="东向外力 FE" value={config.forceEast} min={-5} max={5} step={0.1} format={(value) => `${value.toFixed(1)} N`} onChange={(value) => updateConfig("forceEast", value)} />
          <RangeControl id="quad-force-down" label="地向外力 FD" value={config.forceDown} min={-5} max={5} step={0.1} format={(value) => `${value.toFixed(1)} N`} onChange={(value) => updateConfig("forceDown", value)} />

          <div className="button-row">
            <button className="primary-button" onClick={runSimulation} disabled={busy}><Play size={15} />{busy ? "积分计算中…" : "运行六自由度仿真"}</button>
            <button className="ghost-button" onClick={reset} disabled={busy}><RotateCcw size={14} />重置</button>
          </div>
          <p className="small-hint">电机指令表示目标转速与最大转速的比值，不等于 PWM。模型从悬停转速初始化，可在指定时刻切换指令；外力以 NED 坐标系恒定力输入。</p>

          <details className="quad-advanced">
            <summary><SlidersHorizontal size={13} /> 电机与气动参数</summary>
            <RangeControl id="quad-kf" label="推力系数 kf" value={config.thrustCoefficient} min={4e-6} max={14e-6} step={0.5e-6} format={(value) => `${value.toExponential(2)} N/(rad/s)²`} onChange={(value) => updateConfig("thrustCoefficient", value)} />
            <RangeControl id="quad-km" label="反扭矩系数 km" value={config.torqueCoefficient} min={0.8e-7} max={3e-7} step={0.1e-7} format={(value) => `${value.toExponential(2)} N·m/(rad/s)²`} onChange={(value) => updateConfig("torqueCoefficient", value)} />
            <RangeControl id="quad-max-rpm" label="最大电机角速度" value={config.maxMotorSpeed} min={700} max={1100} step={25} format={(value) => `${value.toFixed(0)} rad/s`} onChange={(value) => updateConfig("maxMotorSpeed", value)} />
            <RangeControl id="quad-motor-tau" label="电机时间常数 τm" value={config.motorTimeConstant} min={0.02} max={0.12} step={0.005} format={(value) => `${value.toFixed(3)} s`} onChange={(value) => updateConfig("motorTimeConstant", value)} />
            <RangeControl id="quad-drag" label="平动线性阻尼" value={config.linearDrag} min={0} max={0.5} step={0.01} format={(value) => `${value.toFixed(2)} N·s/m`} onChange={(value) => updateConfig("linearDrag", value)} />
            <RangeControl id="quad-angular-damping" label="角速度阻尼" value={config.angularDamping} min={0} max={0.01} step={0.0005} format={(value) => `${value.toFixed(4)} N·m·s/rad`} onChange={(value) => updateConfig("angularDamping", value)} />
          </details>

          <div className="quad-solver-settings">
            <div className="lab-section-label">NUMERICAL INTEGRATION</div>
            <RangeControl id="quad-dt" label="RK4 积分步长 Δt" value={config.sampleTime} min={0.005} max={0.02} step={0.005} format={(value) => `${value.toFixed(3)} s`} onChange={(value) => updateConfig("sampleTime", value)} />
            <RangeControl id="quad-duration" label="仿真时长" value={config.duration} min={1} max={8} step={0.5} format={(value) => `${value.toFixed(1)} s`} onChange={(value) => updateConfig("duration", value)} />
          </div>
        </div>

        <div className="result-panel quad-result-panel">
          <div className="result-title">悬停能力与仿真结果</div>
          <div className="quad-hover-indicator">
            <span>理论悬停单电机转速指令</span>
            <strong>{(requiredHoverCommand * 100).toFixed(1)}%</strong>
            <small>{requiredHoverCommand <= 1 ? "当前最大推力具备悬停能力" : "当前最大推力不足以悬停"}</small>
          </div>
          {error && <div className="error-message">{error}</div>}
          {result ? (
            <>
              <div className="quad-status-row"><span className={result.status === "completed" ? "state-current" : "state-muted"}>{result.status}</span><span>{result.integration_steps} 步 RK4</span><span>{result.duration_s.toFixed(2)} s</span><span>指令切换 {result.motor_command_change_time_s.toFixed(2)} s</span></div>
              <div className="parameter-grid quad-result-grid">
                <div><span>最大推重比</span><b>{result.thrust_to_weight_ratio.toFixed(2)} : 1</b></div>
                <div><span>峰值速度</span><b>{result.peak_speed_m_s.toFixed(2)} m/s</b></div>
                <div><span>最大倾角</span><b>{result.peak_tilt_deg.toFixed(2)}°</b></div>
              </div>
              <div className="quad-final-state">
                <div><span>末端位置 N / E / D</span><strong>{result.final_position_ned_m.map((value) => value.toFixed(3)).join(" / ")} m</strong></div>
                <div><span>末端姿态 Roll / Pitch / Yaw</span><strong>{result.final_attitude_euler_deg.map((value) => value.toFixed(2)).join(" / ")}°</strong></div>
                <div><span>末端速度 N / E / D</span><strong>{result.final_velocity_ned_m_s.map((value) => value.toFixed(3)).join(" / ")} m/s</strong></div>
                <div><span>末端机体系角速度 p / q / r</span><strong>{result.final_body_rates_rad_s.map((value) => value.toFixed(3)).join(" / ")} rad/s</strong></div>
                <div><span>恒定外力 FN / FE / FD</span><strong>{result.external_force_ned_n.map((value) => value.toFixed(2)).join(" / ")} N</strong></div>
              </div>
              <p className="small-hint">{result.message}</p>
              <div className="result-actions quad-run-actions">
                <button className="primary-button" onClick={saveCurrentRun} disabled={!historyLoaded}><Save size={14} />保存实验记录</button>
                <button className="ghost-button" onClick={() => exportSimulationCsv({
                  id: `QSIM-EXPORT-${Date.now()}`,
                  createdAt: new Date().toISOString(),
                  config,
                  result,
                })}><Download size={13} />导出 CSV</button>
                <button className="ghost-button" onClick={() => exportSimulationJson({
                  id: `QSIM-EXPORT-${Date.now()}`,
                  createdAt: new Date().toISOString(),
                  config,
                  result,
                })}><Download size={13} />导出完整 JSON</button>
              </div>
              {saveNotice && <p className="small-hint quad-save-notice">{saveNotice}</p>}
            </>
          ) : (
            <div className="empty-result"><div className="empty-glyph">6-DOF</div><p>调整机体参数和四电机指令</p><span>运行仿真后查看轨迹、姿态、转速和推力响应</span></div>
          )}
        </div>
      </div>

      {result && result.trace.length > 1 && (
        <>
          <div className="workbench-section-heading quad-chart-heading">
            <div><div className="eyebrow">TIME-DOMAIN RESPONSE</div><h3>六自由度状态响应与空间轨迹</h3></div>
            <span className="tiny-tag">{result.integration_method} · {result.coordinate_convention}</span>
          </div>
          <QuadrotorCharts trace={result.trace} />
        </>
      )}

      <section className="panel quad-history-panel">
        <div className="panel-heading">
          <div><div className="eyebrow">LOCAL SIMULATION HISTORY</div><h2>六自由度仿真记录</h2></div>
          <span className="tiny-tag">{historyLoaded ? `${history.length} / ${MAX_SAVED_RUNS} 条` : "读取中…"}</span>
        </div>
        {!historyLoaded ? (
          <div className="history-empty">正在读取本地仿真记录…</div>
        ) : history.length === 0 ? (
          <div className="history-empty"><History size={18} /><p>还没有保存的仿真记录。运行仿真后，可以保存参数、完整状态曲线和模型假设。</p></div>
        ) : (
          <div className="quad-history-list">
            {history.map((run) => (
              <div className="quad-history-item" key={run.id}>
                <div className="quad-history-meta">
                  <strong>{run.id}</strong>
                  <span>{new Date(run.createdAt).toLocaleString()}</span>
                  <small>m={run.config.mass.toFixed(2)} kg · Δt={run.config.sampleTime.toFixed(3)} s · {run.result.integration_steps} 步 · Roll/Pitch/Yaw {run.result.final_attitude_euler_deg.map((value) => value.toFixed(1)).join(" / ")}°</small>
                </div>
                <div className="quad-history-actions">
                  <button className="ghost-button" onClick={() => loadSavedRun(run)}>载入</button>
                  <button className="icon-button" title="导出 CSV" aria-label={`导出 ${run.id} CSV`} onClick={() => exportSimulationCsv(run)}><Download size={13} /></button>
                  <button className="icon-button" title="删除记录" aria-label={`删除 ${run.id}`} onClick={() => deleteSavedRun(run.id)}><Trash2 size={13} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="registry-footnote">最多保留最近 {MAX_SAVED_RUNS} 条仿真记录，保存在当前浏览器本地。完整 JSON 可用于迁移和复现实验；本地记录不是云端备份。</div>
      </section>

      <div className="quad-equation-section">
        <div className="workbench-section-heading"><div><div className="eyebrow">NONLINEAR EQUATIONS OF MOTION</div><h3>模型方程与物理意义</h3></div></div>
        <div className="formula-grid">
          <MathBlock label="平动动力学（NED）" formula={String.raw`\dot{\boldsymbol p}_n=\boldsymbol v_n,\quad \dot{\boldsymbol v}_n=g\boldsymbol e_3-\frac{T}{m}R_{nb}\boldsymbol e_3-\frac{c_v}{m}\boldsymbol v_n+\frac{\boldsymbol F_{ext,n}}{m}`} note="T 是四电机总推力；Rnb 将机体系向量旋转到 NED 世界系；Fext,n 是 NED 恒定外力；机体推力沿 −Zb，因此重力项为 +g e3。" />
          <MathBlock label="转动动力学（刚体欧拉方程）" formula={String.raw`J\dot{\boldsymbol\omega}=\boldsymbol\tau-\boldsymbol\omega\times(J\boldsymbol\omega)-c_\omega\boldsymbol\omega`} note="J=diag(Jx,Jy,Jz) 为主惯量矩阵；ω=[p,q,r]ᵀ 为机体系角速度；τ 为四电机合成力矩。" />
          <MathBlock label="电机一阶动态与推力模型" formula={String.raw`\dot\Omega_i=\frac{u_i(t)\Omega_{\max}-\Omega_i}{\tau_m},\qquad T_i=k_f\Omega_i^2`} note="uᵢ 是归一化目标转速；Ωᵢ 是实际电机角速度；τm 描述电机转速响应滞后。" />
          <MathBlock label="X 型四电机分配矩阵" formula={String.raw`\begin{bmatrix}T\\\tau_x\\\tau_y\\\tau_z\end{bmatrix}=\begin{bmatrix}k_f&k_f&k_f&k_f\\-\frac{lk_f}{\sqrt2}&-\frac{lk_f}{\sqrt2}&\frac{lk_f}{\sqrt2}&\frac{lk_f}{\sqrt2}\\\frac{lk_f}{\sqrt2}&-\frac{lk_f}{\sqrt2}&-\frac{lk_f}{\sqrt2}&\frac{lk_f}{\sqrt2}\\-k_m&k_m&-k_m&k_m\end{bmatrix}\begin{bmatrix}\Omega_1^2\\\Omega_2^2\\\Omega_3^2\\\Omega_4^2\end{bmatrix}`} note="电机顺序为前右、后右、后左、前左；该矩阵采用本项目定义的旋翼自转符号 [+,-,+,-]，反扭矩符号 [-,+,-,+]。" />
          <MathBlock label="四元数姿态运动学" formula={String.raw`\dot q=\frac{1}{2}q\otimes\begin{bmatrix}0\\\boldsymbol\omega\end{bmatrix},\qquad \|q\|=1`} note="q 为标量在前、表示机体系到 NED 的单位四元数；内部积分避免欧拉角俯仰 ±90° 附近的运动学奇异；欧拉角只用于显示。" />
        </div>
      </div>

      {result && (
        <div className="callout quad-assumptions">
          <strong>模型假设与适用边界</strong>
          {result.assumptions.map((assumption, index) => <span key={index}>• {assumption}</span>)}
        </div>
      )}
    </section>
  );
}
