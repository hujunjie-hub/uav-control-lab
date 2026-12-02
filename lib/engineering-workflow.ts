export const WORKFLOW_UPDATED_EVENT = "uav-control-lab:workflow-updated";

export const WORKFLOW_STORAGE_KEYS = {
  sessions: "uav-control-lab:experiment-sessions:v1",
  activeSessionId: "uav-control-lab:active-experiment-session:v1",
  activity: "uav-control-lab:workflow-activity:v1",
  propulsionModels: "uav-control-lab:propulsion-model-versions:v1",
  activePropulsionModelId: "uav-control-lab:active-propulsion-model-id:v1",
  latestPropulsionModel: "uav-control-lab:quadrotor-identified-parameters:v1",
} as const;

export type PropulsionModelVersion = {
  schemaVersion: number;
  id: string;
  createdAt: string;
  source: string;
  dataSource: "synthetic" | "csv";
  validationStatus: string;
  estimator?: "ols" | "iv";
  ivReliable?: boolean;
  ivParameters?: {
    thrust_coefficient_n_per_rad_s2: number;
    torque_coefficient_nm_per_rad_s2: number;
    motor_time_constant_s: number;
  } | null;
  ivInstrumentStrength?: {
    motor_time_constant_first_stage_f: number;
    thrust_first_stage_f: number;
    yaw_torque_first_stage_f: number;
    burn_in_samples: number;
  } | null;
  operatingConditions: {
    sampleTime: number;
    samples: number;
    maxMotorSpeed: number;
    processNoiseRatio: number | null;
    measurementNoiseRatio: number | null;
    seed: number;
  };
  parameters: {
    thrustCoefficient: number;
    torqueCoefficient: number;
    motorTimeConstant: number;
  };
  parameterStd: {
    thrust_coefficient_n_per_rad_s2: number;
    torque_coefficient_nm_per_rad_s2: number;
    motor_time_constant_s: number;
  };
  metrics: {
    motorSpeedRmse: number;
    thrustRmse: number;
    thrustR2: number;
    yawTorqueRmse: number;
    yawTorqueR2: number;
  };
};

export type WorkflowArtifactType = "identification" | "model" | "simulation" | "nmpc";

export type WorkflowArtifact = {
  id: string;
  type: WorkflowArtifactType;
  title: string;
  createdAt: string;
  status: string;
  sessionId: string | null;
  modelVersionId: string | null;
  metrics: Record<string, number | string | boolean | null>;
};

export type ExperimentSession = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  status: "active" | "paused" | "completed";
  modelVersionId: string | null;
  artifacts: WorkflowArtifact[];
};

export type WorkflowSnapshot = {
  sessions: ExperimentSession[];
  activeSession: ExperimentSession | null;
  activeSessionId: string | null;
  activity: WorkflowArtifact[];
  propulsionModels: PropulsionModelVersion[];
  activeModelVersionId: string | null;
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function readString(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeString(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function notifyWorkflowUpdated() {
  window.dispatchEvent(new Event(WORKFLOW_UPDATED_EVENT));
}

function createId(prefix: string) {
  const token = typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID().slice(0, 8)
    : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${token}`;
}

function readSessions() {
  const value = readJson<ExperimentSession[]>(WORKFLOW_STORAGE_KEYS.sessions, []);
  return Array.isArray(value) ? value : [];
}

function readPropulsionModels() {
  const value = readJson<PropulsionModelVersion[]>(WORKFLOW_STORAGE_KEYS.propulsionModels, []);
  if (Array.isArray(value) && value.length > 0) return value;

  // Migrate the single "latest identified parameters" record created by earlier versions.
  const legacy = readJson<PropulsionModelVersion | null>(
    WORKFLOW_STORAGE_KEYS.latestPropulsionModel,
    null,
  );
  return legacy?.id ? [legacy] : [];
}

export function readWorkflowSnapshot(): WorkflowSnapshot {
  const sessions = readSessions();
  const activeSessionId = readString(WORKFLOW_STORAGE_KEYS.activeSessionId);
  const activity = readJson<WorkflowArtifact[]>(WORKFLOW_STORAGE_KEYS.activity, []);
  const propulsionModels = readPropulsionModels();
  const legacyLatest = readJson<PropulsionModelVersion | null>(
    WORKFLOW_STORAGE_KEYS.latestPropulsionModel,
    null,
  );
  const activeModelVersionId = readString(WORKFLOW_STORAGE_KEYS.activePropulsionModelId) ?? legacyLatest?.id ?? propulsionModels[0]?.id ?? null;

  return {
    sessions,
    activeSession: sessions.find((session) => session.id === activeSessionId && session.status === "active") ?? null,
    activeSessionId,
    activity: Array.isArray(activity) ? activity : [],
    propulsionModels,
    activeModelVersionId,
  };
}

export function createExperimentSession(name: string): ExperimentSession | null {
  const sessions = readSessions();
  const activeId = readString(WORKFLOW_STORAGE_KEYS.activeSessionId);
  const now = new Date().toISOString();
  const paused = sessions.map((session) => (
    session.id === activeId && session.status === "active"
      ? { ...session, status: "paused" as const, updatedAt: now }
      : session
  ));
  const activeModelVersionId = readString(WORKFLOW_STORAGE_KEYS.activePropulsionModelId) ?? readJson<PropulsionModelVersion | null>(
    WORKFLOW_STORAGE_KEYS.latestPropulsionModel,
    null,
  )?.id ?? null;

  const session: ExperimentSession = {
    id: createId("EXP"),
    name: name.trim() || "四旋翼闭环实验",
    createdAt: now,
    updatedAt: now,
    status: "active",
    modelVersionId: activeModelVersionId,
    artifacts: [],
  };

  if (!writeJson(WORKFLOW_STORAGE_KEYS.sessions, [session, ...paused])) return null;
  writeString(WORKFLOW_STORAGE_KEYS.activeSessionId, session.id);
  notifyWorkflowUpdated();
  return session;
}

export function activateExperimentSession(sessionId: string): boolean {
  const sessions = readSessions();
  const target = sessions.find((session) => session.id === sessionId);
  if (!target || target.status === "completed") return false;

  const activeId = readString(WORKFLOW_STORAGE_KEYS.activeSessionId);
  const now = new Date().toISOString();
  const next = sessions.map((session) => {
    if (session.id === sessionId) return { ...session, status: "active" as const, updatedAt: now };
    if (session.id === activeId && session.status === "active") {
      return { ...session, status: "paused" as const, updatedAt: now };
    }
    return session;
  });

  if (!writeJson(WORKFLOW_STORAGE_KEYS.sessions, next)) return false;
  writeString(WORKFLOW_STORAGE_KEYS.activeSessionId, sessionId);
  notifyWorkflowUpdated();
  return true;
}

export function completeActiveExperimentSession(): boolean {
  const activeId = readString(WORKFLOW_STORAGE_KEYS.activeSessionId);
  if (!activeId) return false;
  const now = new Date().toISOString();
  const next = readSessions().map((session) => (
    session.id === activeId
      ? { ...session, status: "completed" as const, updatedAt: now }
      : session
  ));
  if (!writeJson(WORKFLOW_STORAGE_KEYS.sessions, next)) return false;
  try { window.localStorage.removeItem(WORKFLOW_STORAGE_KEYS.activeSessionId); } catch { return false; }
  notifyWorkflowUpdated();
  return true;
}

export function recordWorkflowArtifact(
  type: WorkflowArtifactType,
  id: string,
  title: string,
  status: string,
  metrics: Record<string, number | string | boolean | null> = {},
  modelVersionId: string | null = null,
): boolean {
  const activeSessionId = readString(WORKFLOW_STORAGE_KEYS.activeSessionId);
  const artifact: WorkflowArtifact = {
    id,
    type,
    title,
    createdAt: new Date().toISOString(),
    status,
    sessionId: activeSessionId,
    modelVersionId,
    metrics,
  };

  const activity = readJson<WorkflowArtifact[]>(WORKFLOW_STORAGE_KEYS.activity, []);
  const nextActivity = [artifact, ...(Array.isArray(activity) ? activity : []).filter(
    (item) => !(item.id === id && item.type === type),
  )].slice(0, 100);
  const activitySaved = writeJson(WORKFLOW_STORAGE_KEYS.activity, nextActivity);

  if (activeSessionId) {
    const sessions = readSessions();
    const nextSessions = sessions.map((session) => {
      if (session.id !== activeSessionId || session.status !== "active") return session;
      const artifacts = [artifact, ...session.artifacts.filter(
        (item) => !(item.id === id && item.type === type),
      )].slice(0, 100);
      return {
        ...session,
        updatedAt: artifact.createdAt,
        modelVersionId: modelVersionId ?? session.modelVersionId,
        artifacts,
      };
    });
    writeJson(WORKFLOW_STORAGE_KEYS.sessions, nextSessions);
  }

  notifyWorkflowUpdated();
  return activitySaved;
}

export function registerPropulsionModelVersion(model: PropulsionModelVersion): boolean {
  const models = readPropulsionModels();
  const next = [model, ...models.filter((item) => item.id !== model.id)];
  const saved = writeJson(WORKFLOW_STORAGE_KEYS.propulsionModels, next);
  if (!saved) return false;

  writeString(WORKFLOW_STORAGE_KEYS.activePropulsionModelId, model.id);
  recordWorkflowArtifact(
    "identification",
    model.id,
    "四旋翼推进系统参数辨识",
    model.validationStatus,
    {
      thrustCoefficient: model.parameters.thrustCoefficient,
      torqueCoefficient: model.parameters.torqueCoefficient,
      motorTimeConstant: model.parameters.motorTimeConstant,
      estimator: model.estimator ?? "unknown",
      ivReliable: model.ivReliable ?? null,
      thrustFirstStageF: model.ivInstrumentStrength?.thrust_first_stage_f ?? null,
      yawTorqueFirstStageF: model.ivInstrumentStrength?.yaw_torque_first_stage_f ?? null,
      thrustR2: model.metrics.thrustR2 ?? null,
      yawTorqueR2: model.metrics.yawTorqueR2 ?? null,
    },
    model.id,
  );
  notifyWorkflowUpdated();
  return true;
}

export function activatePropulsionModelVersion(modelId: string): boolean {
  const model = readPropulsionModels().find((item) => item.id === modelId);
  if (!model) return false;

  const legacySaved = writeJson(WORKFLOW_STORAGE_KEYS.latestPropulsionModel, model);
  if (!legacySaved) return false;
  writeString(WORKFLOW_STORAGE_KEYS.activePropulsionModelId, model.id);
  recordWorkflowArtifact(
    "model",
    createId("MODEL-ACTIVE"),
    "切换当前推进系统模型",
    model.validationStatus,
    {},
    model.id,
  );
  return true;
}
