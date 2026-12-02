"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { Data, Layout } from "plotly.js";
import { Download, History, Play, RotateCcw, Save, UploadCloud } from "lucide-react";
import {
  readClosedLoopSessions,
  saveClosedLoopSession,
  type ClosedLoopConfiguration,
  type ClosedLoopPhysicsModel,
  type ClosedLoopSample,
  type ClosedLoopSession,
} from "@/lib/experiment-session";

const Plot = dynamic(() => import("react-plotly.js"), {
  ssr: false,
  loading: () => <div className="chart-loading">正在载入闭环 SIL 曲线…</div>,
});

type FlightState = {
  position: number[];
  velocity: number[];
  attitude: number[];
  bodyRates: number[];
  motorSpeeds: number[];
};

type IdentifiedSnapshot = {
  id?: string;
  source?: string;
  dataSource?: string;
  validationStatus?: string;
  parameters?: {
    thrustCoefficient?: number;
    torqueCoefficient?: number;
    motorTimeConstant?: number;
  };
};

type ActiveModel = {
  id: string;
  source: string;
  validationStatus: string;
};

type SILRolloutSample = {
  step: number;
  time_s: number;
  actual_position_ned_m: number[];
  measured_position_ned_m: number[];
  actual_velocity_ned_m_s: number[];
  actual_attitude_euler_deg: number[];
  actual_body_rates_rad_s: number[];
  actual_motor_speeds_rad_s: number[];
  first_motor_commands: number[] | null;
  solver_status: string;
  solver_time_ms: number;
  objective: number | null;
  dynamics_max_residual: number;
  decision_bound_max_violation: number;
  active_constraints: string[];
  control_authorized: boolean;
};

type SILRolloutResponse = {
  status: string;
  steps_requested: number;
  steps_completed: number;
  solver_failures: number;
  total_solver_time_ms: number;
  final_position_ned_m: number[];
  final_velocity_ned_m_s: number[];
  final_position_error_ned_m: number[];
  trace: SILRolloutSample[];
  message: string;
};

const IDENTIFIED_PARAMETERS_STORAGE_KEY = "uav-control-lab:quadrotor-identified-parameters:v1";

const DEFAULT_PHYSICS: ClosedLoopPhysicsModel = {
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
};

const DEFAULT_CONFIGURATION: ClosedLoopConfiguration = {
  sampleTime: 0.02,
  horizon: 6,
  maxSteps: 8,
  targetNorth: 0.2,
  targetEast: 0,
  targetDown: 0,
  forceNorth: 0,
  forceEast: 0,
  forceDown: 0,
  massMismatchPercent: 0,
  inertiaMismatchPercent: 0,
  thrustMismatchPercent: 0,
  motorLagMismatchPercent: 0,
  sensorNoiseScale: 1,
  randomSeed: 42,
  qPosition: 100,
  qVelocity: 1,
  qAttitude: 4,
  qBodyRates: 0.5,
  rMotor: 0.05,
  rMotorDelta: 0.2,
  maxVelocity: 5,
  maxTilt: 25,
  maxBodyRate: 4,
  timeLimit: 0.5,
  maxIterations: 20,
};

const EMPTY_MODEL: ActiveModel = {
  id: "quadrotor-default-v1",
  source: "内置教学参数",
  validationStatus: "默认参数 / 未经实机验证",
};

const BASE_LAYOUT: Partial<Layout> = {
  autosize: true,
  height: 270,
  margin: { l: 42, r: 12, t: 12, b: 42 },
  paper_bgcolor: "rgba(0,0,0,0)",
  plot_bgcolor: "rgba(0,0,0,0)",
  font: { color: "#9aabc0", family: "Manrope, sans-serif", size: 10 },
  xaxis: { title: { text: "时间 (s)" }, gridcolor: "#243247" },
  yaxis: { gridcolor: "#243247" },
  legend: { orientation: "h", y: -0.28, font: { size: 9 } },
};

function createInitialState(model: ClosedLoopPhysicsModel): FlightState {
  const hoverSpeed = Math.sqrt(model.mass * 9.80665 / (4 * model.thrustCoefficient));
  return {
    position: [0, 0, 0],
    velocity: [0, 0, 0],
    attitude: [0, 0, 0],
    bodyRates: [0, 0, 0],
    motorSpeeds: [hoverSpeed, hoverSpeed, hoverSpeed, hoverSpeed],
  };
}

function downloadFile(filename: string, content: string, mimeType: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function exportSessionJson(session: ClosedLoopSession) {
  downloadFile(session.id + ".json", JSON.stringify(session, null, 2), "application/json;charset=utf-8");
}

function exportSessionCsv(session: ClosedLoopSession) {
  const header = [
    "step", "time_s",
    "north_m", "east_m", "down_m",
    "velocity_north_m_s", "velocity_east_m_s", "velocity_down_m_s",
    "roll_deg", "pitch_deg", "yaw_deg",
    "body_p_rad_s", "body_q_rad_s", "body_r_rad_s",
    "motor_1_rad_s", "motor_2_rad_s", "motor_3_rad_s", "motor_4_rad_s",
    "measured_north_m", "measured_east_m", "measured_down_m",
    "command_m1", "command_m2", "command_m3", "command_m4",
    "solver_status", "solver_time_ms", "objective", "dynamics_max_residual",
    "decision_bound_max_violation", "control_authorized", "active_constraints",
  ];
  const rows = session.samples.map((sample) => [
    sample.step,
    sample.time_s,
    ...sample.position_ned_m,
    ...sample.velocity_ned_m_s,
    ...sample.attitude_euler_deg,
    ...sample.body_rates_rad_s,
    ...sample.motor_speed_rad_s,
    ...sample.measured_position_ned_m,
    ...(sample.motor_commands ?? [NaN, NaN, NaN, NaN]),
    sample.solver_status,
    sample.solver_time_ms,
    sample.objective ?? "",
    sample.dynamics_max_residual,
    sample.decision_bound_max_violation,
    sample.control_authorized,
    '"' + JSON.stringify(sample.active_constraints).replace(/"/g, '""') + '"',
  ].join(","));
  downloadFile(session.id + ".csv", [header.join(","), ...rows].join("\n"), "text/csv;charset=utf-8");
}

function NumberControl({
  id, label, value, min, max, step, unit, onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="lab-field">
      <div className="control-row"><label htmlFor={id}>{label}</label><strong>{Math.abs(value) > 0 && Math.abs(value) < 0.001 ? value.toExponential(2) : value.toFixed(step < 0.01 ? 4 : step < 1 ? 2 : 1)}{unit ? " " + unit : ""}</strong></div>
      <input id={id} className="field-number" type="number" min={min} max={max} step={step} value={value}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (Number.isFinite(next)) onChange(Math.min(max, Math.max(min, next)));
        }} />
    </div>
  );
}

function RangeControl({
  id, label, value, min, max, step, unit, format, onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  format?: (value: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="lab-field">
      <div className="control-row"><label htmlFor={id}>{label}</label><strong>{format ? format(value) : value.toFixed(1) + (unit ? " " + unit : "")}</strong></div>
      <input id={id} type="range" min={min} max={max} step={step} value={value}
        onChange={(event) => onChange(Number(event.target.value))} />
    </div>
  );
}

function LogRangeControl({
  id, label, value, min, max, step, offset = 0, format, onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  offset?: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}) {
  const safeValue = Math.min(max, Math.max(min, value));
  const sliderMin = Math.log10(min + offset);
  const sliderMax = Math.log10(max + offset);
  const sliderValue = Math.log10(safeValue + offset);
  return (
    <div className="lab-field">
      <div className="control-row"><label htmlFor={id}>{label}</label><strong>{format(safeValue)}</strong></div>
      <input id={id} type="range" min={sliderMin} max={sliderMax} step="0.01" value={sliderValue}
        onChange={(event) => {
          const raw = Math.pow(10, Number(event.target.value)) - offset;
          const quantized = min + Math.round((raw - min) / step) * step;
          onChange(Math.min(max, Math.max(min, Number(quantized.toPrecision(12)))));
        }} />
    </div>
  );
}

export function ClosedLoopWorkbench() {
  const [physics, setPhysics] = useState<ClosedLoopPhysicsModel>(DEFAULT_PHYSICS);
  const [configuration, setConfiguration] = useState<ClosedLoopConfiguration>(DEFAULT_CONFIGURATION);
  const [activeModel, setActiveModel] = useState<ActiveModel>(EMPTY_MODEL);
  const [identifiedSnapshot, setIdentifiedSnapshot] = useState<IdentifiedSnapshot | null>(null);
  const [samples, setSamples] = useState<ClosedLoopSample[]>([]);
  const [sessions, setSessions] = useState<ClosedLoopSession[]>([]);
  const [lastSession, setLastSession] = useState<ClosedLoopSession | null>(null);
  const [currentState, setCurrentState] = useState<FlightState>(() => createInitialState(DEFAULT_PHYSICS));
  const [latestSolver, setLatestSolver] = useState<ClosedLoopSample | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(IDENTIFIED_PARAMETERS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as IdentifiedSnapshot;
        if (parsed.parameters) setIdentifiedSnapshot(parsed);
      }
      setSessions(readClosedLoopSessions());
    } catch {
      setNotice("读取浏览器本地实验数据失败；可以继续运行新实验。");
    }
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  function updatePhysics<K extends keyof ClosedLoopPhysicsModel>(key: K, value: ClosedLoopPhysicsModel[K]) {
    setPhysics((previous) => ({ ...previous, [key]: value }));
    setSamples([]);
    setLastSession(null);
  }

  function updateConfiguration<K extends keyof ClosedLoopConfiguration>(key: K, value: ClosedLoopConfiguration[K]) {
    setConfiguration((previous) => ({ ...previous, [key]: value }));
    setSamples([]);
    setLastSession(null);
  }

  function loadIdentifiedParameters() {
    if (!identifiedSnapshot?.parameters) {
      setNotice("当前浏览器没有可用的推进系统辨识参数。请先运行推进系统辨识并保存参数。");
      return;
    }
    const parameters = identifiedSnapshot.parameters;
    if (
      !Number.isFinite(parameters.thrustCoefficient)
      || !Number.isFinite(parameters.torqueCoefficient)
      || !Number.isFinite(parameters.motorTimeConstant)
      || (parameters.thrustCoefficient ?? 0) <= 0
      || (parameters.torqueCoefficient ?? 0) <= 0
      || (parameters.motorTimeConstant ?? 0) <= 0
    ) {
      setError("推进系统辨识参数格式无效，未载入模型。");
      return;
    }
    setPhysics((previous) => ({
      ...previous,
      thrustCoefficient: parameters.thrustCoefficient as number,
      torqueCoefficient: parameters.torqueCoefficient as number,
      motorTimeConstant: parameters.motorTimeConstant as number,
    }));
    setActiveModel({
      id: identifiedSnapshot.id || "identified-propulsion-model",
      source: identifiedSnapshot.dataSource === "csv" ? "同步台架 CSV 辨识" : "合成数据辨识",
      validationStatus: identifiedSnapshot.validationStatus || "待独立验证",
    });
    setCurrentState(createInitialState({
      ...physics,
      thrustCoefficient: parameters.thrustCoefficient as number,
    }));
    setSamples([]);
    setLastSession(null);
    setError("");
    setNotice("已将 kf、km、τm 载入控制器模型。模型来源和验证状态会随本次实验一并保存。");
  }

  async function runClosedLoop() {
    setBusy(true);
    setProgress(0);
    setSamples([]);
    setLastSession(null);
    setLatestSolver(null);
    setError("");
    setNotice("");

    const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1";
    const target = [configuration.targetNorth, configuration.targetEast, configuration.targetDown];
    const disturbance = [configuration.forceNorth, configuration.forceEast, configuration.forceDown];
    const initialState = createInitialState(physics);
    const massScale = 1 + configuration.massMismatchPercent / 100;
    const inertiaScale = 1 + configuration.inertiaMismatchPercent / 100;
    const thrustScale = 1 + configuration.thrustMismatchPercent / 100;
    const motorLagScale = 1 + configuration.motorLagMismatchPercent / 100;
    const noiseScale = configuration.sensorNoiseScale;
    const plantModel = {
      mass: physics.mass * massScale,
      inertia: [physics.inertiaX, physics.inertiaY, physics.inertiaZ].map((value) => value * inertiaScale),
      thrustCoefficient: physics.thrustCoefficient * thrustScale,
      torqueCoefficient: physics.torqueCoefficient,
      motorTimeConstant: physics.motorTimeConstant * motorLagScale,
      linearDrag: physics.linearDrag,
      angularDamping: physics.angularDamping,
    };

    const controller = {
      mass_kg: physics.mass,
      arm_length_m: physics.armLength,
      inertia_kg_m2: [physics.inertiaX, physics.inertiaY, physics.inertiaZ],
      thrust_coefficient_n_per_rad_s2: physics.thrustCoefficient,
      torque_coefficient_nm_per_rad_s2: physics.torqueCoefficient,
      max_motor_speed_rad_s: physics.maxMotorSpeed,
      motor_time_constant_s: physics.motorTimeConstant,
      linear_drag_n_s_per_m: physics.linearDrag,
      angular_damping_nm_s_per_rad: physics.angularDamping,
      sample_time_s: configuration.sampleTime,
      horizon: configuration.horizon,
      initial_position_ned_m: initialState.position,
      initial_velocity_ned_m_s: initialState.velocity,
      initial_euler_deg: initialState.attitude,
      initial_body_rates_rad_s: initialState.bodyRates,
      initial_motor_speed_rad_s: initialState.motorSpeeds,
      target_position_ned_m: target,
      target_euler_deg: [0, 0, 0],
      external_force_ned_n: [0, 0, 0],
      q_position: configuration.qPosition,
      q_velocity: configuration.qVelocity,
      q_attitude: configuration.qAttitude,
      q_body_rates: configuration.qBodyRates,
      r_motor: configuration.rMotor,
      r_motor_delta: configuration.rMotorDelta,
      max_velocity_m_s: configuration.maxVelocity,
      max_tilt_deg: configuration.maxTilt,
      max_body_rate_rad_s: configuration.maxBodyRate,
      time_limit_s: configuration.timeLimit,
      max_iterations: configuration.maxIterations,
      warm_start_motor_commands: null,
    };

    try {
      const health = await fetch(apiBase + "/health");
      if (!health.ok) throw new Error("FastAPI 健康检查失败，请确认后端运行在端口 8000。");

      const response = await fetch(apiBase + "/nmpc/quadrotor-sil-rollout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          controller,
          steps: configuration.maxSteps,
          disturbance_force_ned_n: disturbance,
          plant_mass_scale: massScale,
          plant_inertia_scale: inertiaScale,
          plant_thrust_coefficient_scale: thrustScale,
          plant_torque_coefficient_scale: 1,
          plant_motor_time_constant_scale: motorLagScale,
          plant_linear_drag_scale: 1,
          plant_angular_damping_scale: 1,
          sensor_noise_position_std_m: 0.001 * noiseScale,
          sensor_noise_velocity_std_m_s: 0.005 * noiseScale,
          sensor_noise_attitude_std_deg: 0.05 * noiseScale,
          sensor_noise_body_rate_std_rad_s: 0.002 * noiseScale,
          sensor_noise_motor_speed_std_rad_s: 0.5 * noiseScale,
          random_seed: configuration.randomSeed,
        }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        const detail = typeof body?.detail === "string" ? body.detail : "SIL rollout API 返回 " + response.status;
        throw new Error(detail);
      }

      const result = body as SILRolloutResponse;
      const runSamples: ClosedLoopSample[] = result.trace.map((sample) => ({
        step: sample.step,
        time_s: sample.time_s,
        position_ned_m: [...sample.actual_position_ned_m],
        measured_position_ned_m: [...sample.measured_position_ned_m],
        velocity_ned_m_s: [...sample.actual_velocity_ned_m_s],
        attitude_euler_deg: [...sample.actual_attitude_euler_deg],
        body_rates_rad_s: [...sample.actual_body_rates_rad_s],
        motor_speed_rad_s: [...sample.actual_motor_speeds_rad_s],
        motor_commands: sample.first_motor_commands ? [...sample.first_motor_commands] : null,
        solver_status: sample.solver_status,
        solver_time_ms: sample.solver_time_ms,
        objective: sample.objective,
        dynamics_max_residual: sample.dynamics_max_residual,
        decision_bound_max_violation: sample.decision_bound_max_violation,
        control_authorized: sample.control_authorized,
        active_constraints: [...sample.active_constraints],
      }));
      const lastSample = runSamples[runSamples.length - 1] ?? null;
      const finalPosition = [...result.final_position_ned_m];
      const finalDistance = Math.hypot(...result.final_position_error_ned_m);
      const finalSpeed = Math.hypot(...result.final_velocity_ned_m_s);
      const reachedTarget = result.status === "completed" && finalDistance <= 0.05 && finalSpeed <= 0.15;
      const session: ClosedLoopSession = {
        id: "SIL-" + Date.now(),
        createdAt: new Date().toISOString(),
        mode: "SIL",
        status: result.status === "completed" ? "completed" : "infeasible",
        failureMessage: result.status === "completed" ? undefined : result.message,
        modelVersion: { ...activeModel },
        controllerModel: { ...physics },
        plantModel,
        configuration: { ...configuration },
        samples: runSamples,
        summary: {
          steps: result.steps_completed,
          reachedTarget,
          finalPosition,
          finalDistance,
          totalSolverTimeMs: result.total_solver_time_ms,
          maxDynamicsResidual: runSamples.reduce((maximum, sample) => Math.max(maximum, sample.dynamics_max_residual), 0),
          solverFailures: result.solver_failures,
        },
      };

      setSamples(runSamples);
      setProgress(result.steps_completed);
      setLatestSolver(lastSample);
      setCurrentState(lastSample ? {
        position: [...result.final_position_ned_m],
        velocity: [...result.final_velocity_ned_m_s],
        attitude: [...lastSample.attitude_euler_deg],
        bodyRates: [...lastSample.body_rates_rad_s],
        motorSpeeds: [...lastSample.motor_speed_rad_s],
      } : initialState);
      setLastSession(session);
      if (result.status !== "completed") {
        setError(result.message + " 未授权的控制量没有施加到被控模型。");
      }
      try {
        setSessions(saveClosedLoopSession(session));
        setNotice(
          "实验 " + session.id + " 已保存到当前浏览器。完成 " + result.steps_completed
          + " / " + result.steps_requested + " 个控制周期，最终距离目标 "
          + finalDistance.toFixed(3) + " m。",
        );
      } catch {
        setNotice("实验已运行，但本地存储失败。请立即导出 JSON，避免关闭页面后丢失记录。");
      }
    } catch (cause) {
      const failureMessage = cause instanceof Error ? cause.message : "闭环 SIL 实验失败。";
      setError(failureMessage);
      const failedSession: ClosedLoopSession = {
        id: "SIL-" + Date.now(),
        createdAt: new Date().toISOString(),
        mode: "SIL",
        status: "error",
        failureMessage,
        modelVersion: { ...activeModel },
        controllerModel: { ...physics },
        plantModel,
        configuration: { ...configuration },
        samples: [],
        summary: {
          steps: 0,
          reachedTarget: false,
          finalPosition: [...initialState.position],
          finalDistance: Math.hypot(...target),
          totalSolverTimeMs: 0,
          maxDynamicsResidual: 0,
          solverFailures: 0,
        },
      };
      setLastSession(failedSession);
      try {
        setSessions(saveClosedLoopSession(failedSession));
        setNotice("异常终止的实验 " + failedSession.id + " 已保存。");
      } catch {
        setNotice("实验异常终止，且本地存储不可用；请检查浏览器存储空间。");
      }
    } finally {
      setBusy(false);
    }
  }

  function resetExperiment() {
    setPhysics(DEFAULT_PHYSICS);
    setConfiguration(DEFAULT_CONFIGURATION);
    setActiveModel(EMPTY_MODEL);
    setCurrentState(createInitialState(DEFAULT_PHYSICS));
    setSamples([]);
    setLastSession(null);
    setLatestSolver(null);
    setProgress(0);
    setError("");
    setNotice("");
  }

  function loadSession(session: ClosedLoopSession) {
    setLastSession(session);
    setLatestSolver(session.samples[session.samples.length - 1] ?? null);
    setPhysics({ ...session.controllerModel });
    setConfiguration({ ...session.configuration });
    setActiveModel({ ...session.modelVersion });
    setSamples([...session.samples]);
    const last = session.samples[session.samples.length - 1];
    if (last) {
      setCurrentState({
        position: [...last.position_ned_m],
        velocity: [...last.velocity_ned_m_s],
        attitude: [...last.attitude_euler_deg],
        bodyRates: [...last.body_rates_rad_s],
        motorSpeeds: [...last.motor_speed_rad_s],
      });
    } else {
      setCurrentState(createInitialState(session.controllerModel));
    }
    setNotice("已载入 " + session.id + " 的本地回放。回放数据不会重新运行求解器。");
    setError("");
  }

  const trajectoryData: Data[] = samples.length > 0 ? [
    {
      type: "scatter3d",
      mode: "lines+markers",
      name: "SIL 被控模型轨迹",
      x: [0, ...samples.map((sample) => sample.position_ned_m[0])],
      y: [0, ...samples.map((sample) => sample.position_ned_m[1])],
      z: [0, ...samples.map((sample) => sample.position_ned_m[2])],
      line: { width: 5 },
      marker: { size: 3 },
    },
    {
      type: "scatter3d",
      mode: "markers",
      name: "目标位置",
      x: [configuration.targetNorth],
      y: [configuration.targetEast],
      z: [configuration.targetDown],
      marker: { size: 6, symbol: "diamond" },
    },
  ] : [];
  const positionData: Data[] = [
    { type: "scatter", mode: "lines", name: "北向 N", x: [0, ...samples.map((sample) => sample.time_s)], y: [0, ...samples.map((sample) => sample.position_ned_m[0])] },
    { type: "scatter", mode: "lines", name: "东向 E", x: [0, ...samples.map((sample) => sample.time_s)], y: [0, ...samples.map((sample) => sample.position_ned_m[1])] },
    { type: "scatter", mode: "lines", name: "地向 D", x: [0, ...samples.map((sample) => sample.time_s)], y: [0, ...samples.map((sample) => sample.position_ned_m[2])] },
    { type: "scatter", mode: "lines", name: "测量北向 N（含噪声）", x: [0, ...samples.map((sample) => sample.time_s)], y: [0, ...samples.map((sample) => sample.measured_position_ned_m[0])], line: { dash: "dot" } },
  ];
  const motorData: Data[] = [0, 1, 2, 3].map((motor) => ({
    type: "scatter",
    mode: "lines",
    name: "M" + (motor + 1),
    x: [0, ...samples.map((sample) => sample.time_s)],
    y: [samples[0]?.motor_commands?.[motor] ?? NaN, ...samples.map((sample) => sample.motor_commands?.[motor] ?? NaN)],
  }));
  const finalDistance = Math.hypot(
    configuration.targetNorth - currentState.position[0],
    configuration.targetEast - currentState.position[1],
    configuration.targetDown - currentState.position[2],
  );
  const plantMass = physics.mass * (1 + configuration.massMismatchPercent / 100);
  const plantThrustCoefficient = physics.thrustCoefficient * (1 + configuration.thrustMismatchPercent / 100);
  const nominalHoverSpeed = Math.sqrt(physics.mass * 9.80665 / (4 * physics.thrustCoefficient));
  const thrustUnderNominalHoverCommand = 4 * plantThrustCoefficient * nominalHoverSpeed ** 2;
  const initialDownAcceleration = 9.80665 + configuration.forceDown / plantMass - thrustUnderNominalHoverCommand / plantMass;
  const maximumPlantThrust = 4 * plantThrustCoefficient * physics.maxMotorSpeed ** 2;
  const availableThrustToWeight = maximumPlantThrust / (plantMass * 9.80665);
  const effectivePlantMotorTau = physics.motorTimeConstant * (1 + configuration.motorLagMismatchPercent / 100);
  const latestTime = samples[samples.length - 1]?.time_s ?? 0;
  const liveTargetData: Data[] = [
    {
      type: "scatter3d",
      mode: "lines",
      name: "目标误差向量",
      x: [currentState.position[0], configuration.targetNorth],
      y: [currentState.position[1], configuration.targetEast],
      z: [currentState.position[2], configuration.targetDown],
      line: { color: "#e9b96e", width: 5, dash: "dash" },
    },
    {
      type: "scatter3d",
      mode: "text+markers",
      name: "当前被控对象",
      x: [currentState.position[0]],
      y: [currentState.position[1]],
      z: [currentState.position[2]],
      text: ["当前状态"],
      textposition: "top center",
      marker: { color: "#7db5ed", size: 6 },
    },
    {
      type: "scatter3d",
      mode: "text+markers",
      name: "参考目标",
      x: [configuration.targetNorth],
      y: [configuration.targetEast],
      z: [configuration.targetDown],
      text: ["目标点"],
      textposition: "top center",
      marker: { color: "#6ed6c5", size: 7, symbol: "diamond" },
    },
  ];

  return (
    <section className="panel closed-loop-workbench">
      <div className="panel-heading">
        <div><div className="eyebrow">UNIFIED EXPERIMENT / NMPC + SIX-DOF SIL</div><h2>闭环实验控制台</h2></div>
        <span className="tiny-tag">{busy ? "SIL RUNNING" : lastSession ? "最近 " + lastSession.id : "LOCAL SESSION"}</span>
      </div>
      <div className="closed-loop-model-bar">
        <div><span>控制器模型版本</span><strong>{activeModel.id}</strong><small>{activeModel.source} · {activeModel.validationStatus}</small></div>
        <button className="ghost-button" onClick={loadIdentifiedParameters} disabled={busy || !identifiedSnapshot?.parameters}>
          <UploadCloud size={14} />载入推进辨识参数
        </button>
      </div>

      <div className="closed-loop-controls">
        <div className="lab-controls">
          <div className="lab-section-label">01 / NOMINAL CONTROLLER MODEL</div>
          <div className="closed-loop-control-grid">
            <RangeControl id="cl-mass" label="整机质量" value={physics.mass} min={0.3} max={20} step={0.05} format={(value) => value.toFixed(2) + " kg"} onChange={(value) => updatePhysics("mass", value)} />
            <RangeControl id="cl-arm" label="电机臂长" value={physics.armLength} min={0.05} max={0.8} step={0.01} format={(value) => value.toFixed(2) + " m"} onChange={(value) => updatePhysics("armLength", value)} />
            <RangeControl id="cl-kf" label="推力系数 kf" value={physics.thrustCoefficient} min={1e-7} max={1e-4} step={1e-7} format={(value) => value.toExponential(2)} onChange={(value) => updatePhysics("thrustCoefficient", value)} />
            <RangeControl id="cl-km" label="反扭矩系数 km" value={physics.torqueCoefficient} min={1e-9} max={1e-5} step={1e-9} format={(value) => value.toExponential(2)} onChange={(value) => updatePhysics("torqueCoefficient", value)} />
            <RangeControl id="cl-tau" label="电机时间常数 τm" value={physics.motorTimeConstant} min={0.002} max={1} step={0.001} format={(value) => value.toFixed(3) + " s"} onChange={(value) => updatePhysics("motorTimeConstant", value)} />
            <RangeControl id="cl-max-rpm" label="最大电机角速度" value={physics.maxMotorSpeed} min={100} max={3000} step={10} format={(value) => value.toFixed(0) + " rad/s"} onChange={(value) => updatePhysics("maxMotorSpeed", value)} />
          </div>

          <div className="lab-section-label closed-loop-section-divider">02 / REFERENCE & EXECUTION</div>
          <div className="closed-loop-control-grid">
            <RangeControl id="cl-target-n" label="目标北向 N" value={configuration.targetNorth} min={-20} max={20} step={0.1} unit="m" onChange={(value) => updateConfiguration("targetNorth", value)} />
            <RangeControl id="cl-target-e" label="目标东向 E" value={configuration.targetEast} min={-20} max={20} step={0.1} unit="m" onChange={(value) => updateConfiguration("targetEast", value)} />
            <RangeControl id="cl-target-d" label="目标地向 D" value={configuration.targetDown} min={-20} max={20} step={0.1} unit="m" onChange={(value) => updateConfiguration("targetDown", value)} />
            <RangeControl id="cl-ts" label="控制采样周期 Ts" value={configuration.sampleTime} min={0.005} max={0.02} step={0.001} format={(value) => value.toFixed(3) + " s"} onChange={(value) => updateConfiguration("sampleTime", value)} />
            <RangeControl id="cl-horizon" label="预测步长 N" value={configuration.horizon} min={4} max={15} step={1} format={(value) => value.toFixed(0) + " 步"} onChange={(value) => updateConfiguration("horizon", Math.round(value))} />
            <RangeControl id="cl-steps" label="SIL 控制周期数" value={configuration.maxSteps} min={1} max={10} step={1} format={(value) => value.toFixed(0) + " 周期"} onChange={(value) => updateConfiguration("maxSteps", Math.round(value))} />
          </div>

          <div className="lab-section-label closed-loop-section-divider">03 / PLANT MISMATCH & DISTURBANCE</div>
          <div className="closed-loop-control-grid">
            <RangeControl id="cl-mass-mismatch" label="被控模型质量偏差" value={configuration.massMismatchPercent} min={-20} max={20} step={1} unit="%" onChange={(value) => updateConfiguration("massMismatchPercent", value)} />
            <RangeControl id="cl-inertia-mismatch" label="被控模型惯量偏差" value={configuration.inertiaMismatchPercent} min={-20} max={20} step={1} unit="%" onChange={(value) => updateConfiguration("inertiaMismatchPercent", value)} />
            <RangeControl id="cl-kf-mismatch" label="被控模型推力系数偏差" value={configuration.thrustMismatchPercent} min={-20} max={20} step={1} unit="%" onChange={(value) => updateConfiguration("thrustMismatchPercent", value)} />
            <RangeControl id="cl-tau-mismatch" label="被控模型电机滞后偏差" value={configuration.motorLagMismatchPercent} min={-20} max={20} step={1} unit="%" onChange={(value) => updateConfiguration("motorLagMismatchPercent", value)} />
            <RangeControl id="cl-sensor-noise" label="传感器噪声强度" value={configuration.sensorNoiseScale} min={0} max={3} step={0.1} unit="×" onChange={(value) => updateConfiguration("sensorNoiseScale", value)} />
            <NumberControl id="cl-random-seed" label="可复现实验随机种子" value={configuration.randomSeed} min={1} max={999999} step={1} onChange={(value) => updateConfiguration("randomSeed", Math.round(value))} />
            <RangeControl id="cl-force-n" label="外力 N" value={configuration.forceNorth} min={-20} max={20} step={0.1} format={(value) => value.toFixed(1) + " N"} onChange={(value) => updateConfiguration("forceNorth", value)} />
            <RangeControl id="cl-force-e" label="外力 E" value={configuration.forceEast} min={-20} max={20} step={0.1} format={(value) => value.toFixed(1) + " N"} onChange={(value) => updateConfiguration("forceEast", value)} />
            <RangeControl id="cl-force-d" label="外力 D" value={configuration.forceDown} min={-20} max={20} step={0.1} format={(value) => value.toFixed(1) + " N"} onChange={(value) => updateConfiguration("forceDown", value)} />
          </div>

          <details className="quad-nmpc-advanced closed-loop-advanced">
            <summary>高级优化参数与动力学参数</summary>
            <div className="closed-loop-control-grid">
              <RangeControl id="cl-ix" label="惯量 Ix" value={physics.inertiaX} min={0.001} max={2} step={0.001} format={(value) => value.toFixed(3) + " kg·m²"} onChange={(value) => updatePhysics("inertiaX", value)} />
              <RangeControl id="cl-iy" label="惯量 Iy" value={physics.inertiaY} min={0.001} max={2} step={0.001} format={(value) => value.toFixed(3) + " kg·m²"} onChange={(value) => updatePhysics("inertiaY", value)} />
              <RangeControl id="cl-iz" label="惯量 Iz" value={physics.inertiaZ} min={0.001} max={2} step={0.001} format={(value) => value.toFixed(3) + " kg·m²"} onChange={(value) => updatePhysics("inertiaZ", value)} />
              <RangeControl id="cl-drag" label="平动阻尼" value={physics.linearDrag} min={0} max={10} step={0.01} format={(value) => value.toFixed(2)} onChange={(value) => updatePhysics("linearDrag", value)} />
              <RangeControl id="cl-damping" label="角速度阻尼" value={physics.angularDamping} min={0} max={1} step={0.001} format={(value) => value.toFixed(3)} onChange={(value) => updatePhysics("angularDamping", value)} />
              <LogRangeControl id="cl-q-position" label="位置权重 Qp" value={configuration.qPosition} min={1} max={10000} step={1} format={(value) => value.toFixed(1)} onChange={(value) => updateConfiguration("qPosition", value)} />
              <LogRangeControl id="cl-q-velocity" label="速度权重 Qv" value={configuration.qVelocity} min={0} max={10000} step={0.1} offset={1} format={(value) => value.toFixed(1)} onChange={(value) => updateConfiguration("qVelocity", value)} />
              <LogRangeControl id="cl-r-motor" label="电机输入权重 R" value={configuration.rMotor} min={0.001} max={10000} step={0.001} format={(value) => value.toFixed(3)} onChange={(value) => updateConfiguration("rMotor", value)} />
              <LogRangeControl id="cl-r-delta" label="电机变化率权重 RΔ" value={configuration.rMotorDelta} min={0} max={10000} step={0.01} offset={1} format={(value) => value.toFixed(3)} onChange={(value) => updateConfiguration("rMotorDelta", value)} />
              <p className="small-hint">Qp、Qv、R、RΔ 使用对数滑块，便于跨数量级观察权重变化；随机种子保留精确数值输入，不作为连续物理参数处理。</p>
              <RangeControl id="cl-max-velocity" label="最大速度" value={configuration.maxVelocity} min={0.2} max={50} step={0.1} format={(value) => value.toFixed(1) + " m/s"} onChange={(value) => updateConfiguration("maxVelocity", value)} />
              <RangeControl id="cl-max-tilt" label="最大倾角" value={configuration.maxTilt} min={5} max={60} step={1} format={(value) => value.toFixed(0) + "°"} onChange={(value) => updateConfiguration("maxTilt", value)} />
              <RangeControl id="cl-max-rate" label="最大角速度" value={configuration.maxBodyRate} min={0.1} max={20} step={0.1} format={(value) => value.toFixed(1) + " rad/s"} onChange={(value) => updateConfiguration("maxBodyRate", value)} />
              <RangeControl id="cl-time-limit" label="单次求解预算" value={configuration.timeLimit} min={0.06} max={5} step={0.01} format={(value) => value.toFixed(2) + " s"} onChange={(value) => updateConfiguration("timeLimit", value)} />
              <RangeControl id="cl-iterations" label="最大迭代次数" value={configuration.maxIterations} min={5} max={150} step={1} format={(value) => value.toFixed(0)} onChange={(value) => updateConfiguration("maxIterations", Math.round(value))} />
            </div>
          </details>

          <div className="button-row closed-loop-actions">
            <button className="primary-button" onClick={runClosedLoop} disabled={busy}><Play size={15} />{busy ? "闭环运行中…" : "运行闭环 SIL 实验"}</button>
            <button className="ghost-button" onClick={resetExperiment} disabled={busy}><RotateCcw size={14} />重置参数</button>
          </div>
          {lastSession && <div className="button-row closed-loop-actions">
            <button className="ghost-button" onClick={() => exportSessionJson(lastSession)}><Download size={13} />导出最近实验 JSON</button>
            <button className="ghost-button" onClick={() => exportSessionCsv(lastSession)}><Save size={13} />导出最近实验 CSV</button>
          </div>}
          {(busy || samples.length > 0) && <div className="closed-loop-progress"><div><span>{busy ? "后端正在执行闭环 SIL 批量仿真" : "已完成控制周期"}</span><strong>{busy ? configuration.maxSteps + " 个周期" : progress + " / " + configuration.maxSteps}</strong></div><div className={busy ? "progress-track closed-loop-indeterminate" : "progress-track"}><span style={busy ? undefined : { width: (progress / configuration.maxSteps * 100) + "%" }} /></div></div>}
          {error && <div className="error-message">{error}</div>}
          {notice && <p className="small-hint closed-loop-notice">{notice}</p>}
        </div>

        <div className="result-panel closed-loop-state-panel">
          <div className="result-title">被控模型当前状态 / SIL</div>
          <div className="quad-nmpc-current-state">
            <div><span>北向位置 N</span><b>{currentState.position[0].toFixed(3)} m</b></div>
            <div><span>东向位置 E</span><b>{currentState.position[1].toFixed(3)} m</b></div>
            <div><span>地向位置 D</span><b>{currentState.position[2].toFixed(3)} m</b></div>
            <div><span>距离目标</span><b>{finalDistance.toFixed(3)} m</b></div>
            <div><span>速度模长</span><b>{Math.hypot(...currentState.velocity).toFixed(3)} m/s</b></div>
            <div><span>仿真时间</span><b>{latestTime.toFixed(3)} s</b></div>
            <div><span>当前 Roll / Pitch</span><b>{currentState.attitude[0].toFixed(2)}° / {currentState.attitude[1].toFixed(2)}°</b></div>
            <div><span>控制周期</span><b>{samples.length}</b></div>
          </div>
          <section className="closed-loop-live-target">
            <div className="chart-card-heading"><strong>当前状态与参考目标 · 实时几何预览</strong><span>拖动目标坐标即时更新</span></div>
            <Plot
              data={liveTargetData}
              layout={{
                ...BASE_LAYOUT,
                height: 235,
                margin: { l: 0, r: 0, t: 4, b: 0 },
                showlegend: true,
                scene: {
                  aspectmode: "data",
                  xaxis: { title: { text: "北 N (m)" }, gridcolor: "#34404a", color: "#9aabc0" },
                  yaxis: { title: { text: "东 E (m)" }, gridcolor: "#34404a", color: "#9aabc0" },
                  zaxis: { title: { text: "地 D (m)" }, gridcolor: "#34404a", color: "#9aabc0", autorange: "reversed" },
                  bgcolor: "#111c2a",
                },
              }}
              config={{ displayModeBar: false, responsive: true }}
              useResizeHandler
              style={{ width: "100%" }}
            />
            <div className="quad-nmpc-live-summary">
              <span>目标距离 <strong>{finalDistance.toFixed(3)} m</strong></span>
              <span>预测时域 <strong>{configuration.horizon} × {configuration.sampleTime.toFixed(3)} = {(configuration.horizon * configuration.sampleTime).toFixed(3)} s</strong></span>
            </div>
            <div className="closed-loop-live-metrics">
              <div><span>名义悬停电机角速度</span><b>{nominalHoverSpeed.toFixed(1)} rad/s</b></div>
              <div><span>最大推力 / 实际重量</span><b>{availableThrustToWeight.toFixed(2)} ×</b></div>
              <div><span>名义悬停指令下 D 轴初始加速度</span><b>{initialDownAcceleration.toFixed(3)} m/s²</b></div>
              <div><span>失配后的电机时间常数</span><b>{effectivePlantMotorTau.toFixed(3)} s</b></div>
            </div>
            <p className="small-hint">上方几何图与下方能力指标均为当前参数的即时解析预览。初始 D 轴加速度按名义悬停转速施加到含质量 / 推力失配的被控模型计算；它不是闭环 SIL 轨迹，也不包含电机动态过程。真实轨迹、扰动响应和求解器诊断只在运行 SIL 后产生。</p>
          </section>
          {latestSolver && (
            <>
              <div className="closed-loop-solver-grid">
                <div><span>求解器</span><b>预定义 SLSQP / SQP</b></div>
                <div><span>最近一次状态</span><b>{latestSolver.solver_status}</b></div>
                <div><span>最近一次耗时</span><b>{latestSolver.solver_time_ms.toFixed(2)} ms</b></div>
                <div><span>控制授权</span><b>{latestSolver.control_authorized ? "已授权" : "未授权"}</b></div>
                <div><span>动力学约束残差</span><b>{latestSolver.dynamics_max_residual.toExponential(2)}</b></div>
                <div><span>决策边界最大违规</span><b>{latestSolver.decision_bound_max_violation.toExponential(2)}</b></div>
              </div>
              <div className="quad-nmpc-motors">
                {latestSolver.motor_commands ? latestSolver.motor_commands.map((command, index) => (
                  <div key={index}><span>M{index + 1} 电机指令</span><b>{command.toFixed(4)}</b></div>
                )) : <p className="small-hint">求解器未授权控制量，本周期没有向被控模型施加电机指令。</p>}
              </div>
              <p className="small-hint">活跃约束：{latestSolver.active_constraints.length ? latestSolver.active_constraints.join("、") : "当前无活跃约束"}</p>
            </>
          )}
        </div>
      </div>

      <div className="closed-loop-evidence-note">
        <strong>验证边界</strong>
        <span>后端在每个采样点加入可复现的传感器噪声，再运行 NMPC；只有获得控制授权的首个电机指令才会施加到独立参数配置的六自由度 SIL 被控模型。外力只施加到被控模型，控制器不知道该扰动。两侧共用当前 RK4 物理方程实现，但可设置质量、惯量、推力系数和电机滞后失配。该工作台只运行软件仿真，不连接真实飞控硬件；结果用于理解闭环控制、模型失配、噪声与扰动的影响。</span>
      </div>

      <div className="closed-loop-chart-grid">
        <section className="chart-card closed-loop-trajectory-card">
          <div className="chart-card-heading"><strong>三维闭环轨迹</strong><span>NED · m</span></div>
          <Plot data={trajectoryData} layout={{
            ...BASE_LAYOUT,
            height: 330,
            margin: { l: 0, r: 0, t: 4, b: 4 },
            showlegend: true,
            scene: {
              aspectmode: "data",
              xaxis: { title: { text: "北 N (m)" }, gridcolor: "#243247", backgroundcolor: "#111c2a", color: "#9aabc0" },
              yaxis: { title: { text: "东 E (m)" }, gridcolor: "#243247", backgroundcolor: "#111c2a", color: "#9aabc0" },
              zaxis: { title: { text: "地 D (m)" }, gridcolor: "#243247", backgroundcolor: "#111c2a", color: "#9aabc0", autorange: "reversed" },
              bgcolor: "#111c2a",
            },
          }} config={{ displayModeBar: true, displaylogo: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
        </section>
        <section className="chart-card">
          <div className="chart-card-heading"><strong>位置闭环响应</strong><span>N / E / D · m</span></div>
          <Plot data={positionData} layout={{ ...BASE_LAYOUT, yaxis: { ...BASE_LAYOUT.yaxis, title: { text: "位置 (m)" } } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
        </section>
        <section className="chart-card">
          <div className="chart-card-heading"><strong>四电机控制指令</strong><span>归一化 · 0–1</span></div>
          <Plot data={motorData} layout={{ ...BASE_LAYOUT, yaxis: { ...BASE_LAYOUT.yaxis, title: { text: "电机指令" }, range: [0, 1] } }} config={{ displayModeBar: false, responsive: true }} useResizeHandler style={{ width: "100%" }} />
        </section>
      </div>

      <section className="closed-loop-history">
        <div className="panel-heading"><div><div className="eyebrow">LOCAL SESSION REGISTRY</div><h3>闭环实验记录</h3></div><span className="tiny-tag">{sessions.length} 条本地记录</span></div>
        {sessions.length === 0 ? (
          <div className="registry-empty"><History size={20} /><strong>暂无闭环实验记录</strong><p>运行一次闭环 SIL 实验后，系统会自动保存模型版本、参数、状态轨迹和求解器诊断。</p></div>
        ) : (
          <div className="closed-loop-session-list">
            {sessions.map((session) => (
              <div className="closed-loop-session-row" key={session.id}>
                <div><strong>{session.id}</strong><small>{new Date(session.createdAt).toLocaleString()} · {session.modelVersion.id}</small><span className="tiny-tag">{session.status === "completed" ? "完成" : session.status === "stopped" ? "手动停止" : session.status === "infeasible" ? "不可行" : "异常终止"}</span>{session.failureMessage && <small>{session.failureMessage}</small>}</div>
                <div className="closed-loop-session-metrics"><span>{session.summary.steps} 周期</span><span>终点误差 {session.summary.finalDistance.toFixed(3)} m</span><span>{session.summary.totalSolverTimeMs.toFixed(1)} ms 求解累计</span><span>{session.summary.solverFailures} 次求解失败</span></div>
                <div className="closed-loop-session-actions">
                  <button className="ghost-button" onClick={() => loadSession(session)}><History size={12} />回放</button>
                  <button className="icon-button" title="导出 JSON" aria-label={"导出 " + session.id} onClick={() => exportSessionJson(session)}><Download size={13} /></button>
                  <button className="icon-button" title="导出 CSV" aria-label={"导出 " + session.id + " CSV"} onClick={() => exportSessionCsv(session)}><Save size={13} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
