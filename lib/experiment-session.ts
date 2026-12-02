export const CLOSED_LOOP_SESSION_STORAGE_KEY = "uav-control-lab:closed-loop-sessions:v1";
export const EXPERIMENT_REGISTRY_CHANGED_EVENT = "uav-control-lab:experiment-registry-changed";

export type ClosedLoopSample = {
  step: number;
  time_s: number;
  position_ned_m: number[];
  velocity_ned_m_s: number[];
  attitude_euler_deg: number[];
  body_rates_rad_s: number[];
  motor_speed_rad_s: number[];
  measured_position_ned_m: number[];
  motor_commands: number[] | null;
  solver_status: string;
  solver_time_ms: number;
  objective: number | null;
  dynamics_max_residual: number;
  decision_bound_max_violation: number;
  control_authorized: boolean;
  active_constraints: string[];
};

export type ClosedLoopPhysicsModel = {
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
};

export type ClosedLoopConfiguration = {
  sampleTime: number;
  horizon: number;
  maxSteps: number;
  targetNorth: number;
  targetEast: number;
  targetDown: number;
  forceNorth: number;
  forceEast: number;
  forceDown: number;
  massMismatchPercent: number;
  inertiaMismatchPercent: number;
  thrustMismatchPercent: number;
  motorLagMismatchPercent: number;
  sensorNoiseScale: number;
  randomSeed: number;
  qPosition: number;
  qVelocity: number;
  qAttitude: number;
  qBodyRates: number;
  rMotor: number;
  rMotorDelta: number;
  maxVelocity: number;
  maxTilt: number;
  maxBodyRate: number;
  timeLimit: number;
  maxIterations: number;
};

export type ClosedLoopSession = {
  id: string;
  createdAt: string;
  mode: "SIL";
  status: "completed" | "stopped" | "infeasible" | "error";
  failureMessage?: string;
  modelVersion: {
    id: string;
    source: string;
    validationStatus: string;
    kind?: "arx-identification" | "quadrotor-propulsion" | "quadrotor-physics";
    title?: string;
    sourceRunId?: string;
    createdAt?: string;
    estimator?: string;
    dataSource?: string;
    operatingConditions?: Record<string, string | number | null>;
    parameterStd?: Record<string, number>;
    metrics?: Record<string, number>;
    parentModelIds?: string[];
  };
  controllerModel: ClosedLoopPhysicsModel;
  plantModel: {
    mass: number;
    inertia: number[];
    thrustCoefficient: number;
    torqueCoefficient: number;
    motorTimeConstant: number;
    linearDrag: number;
    angularDamping: number;
  };
  configuration: ClosedLoopConfiguration;
  samples: ClosedLoopSample[];
  summary: {
    steps: number;
    reachedTarget: boolean;
    finalPosition: number[];
    finalDistance: number;
    totalSolverTimeMs: number;
    maxDynamicsResidual: number;
    solverFailures: number;
  };
};

export function readClosedLoopSessions(): ClosedLoopSession[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CLOSED_LOOP_SESSION_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed as ClosedLoopSession[] : [];
  } catch {
    return [];
  }
}

export function saveClosedLoopSession(session: ClosedLoopSession): ClosedLoopSession[] {
  if (typeof window === "undefined") {
    throw new Error("当前环境不支持浏览器本地存储。");
  }
  const sessions = readClosedLoopSessions();
  const next = [session, ...sessions.filter((item) => item.id !== session.id)].slice(0, 20);
  window.localStorage.setItem(CLOSED_LOOP_SESSION_STORAGE_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(EXPERIMENT_REGISTRY_CHANGED_EVENT));
  return next;
}
