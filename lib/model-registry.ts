export const MODEL_LIBRARY_STORAGE_KEY = "uav-control-lab:unified-model-library:v1";
export const LEGACY_MODEL_STORAGE_KEY = "uav-control-lab:model-versions:v1";
export const PROPULSION_SNAPSHOT_STORAGE_KEY = "uav-control-lab:quadrotor-identified-parameters:v1";

export type ModelKind = "arx-identification" | "quadrotor-propulsion" | "quadrotor-physics";

export type ModelVersion = {
  schemaVersion: 1;
  id: string;
  kind: ModelKind;
  title: string;
  sourceRunId: string;
  parentModelIds?: string[];
  datasetVersionIds?: string[];
  createdAt: string;
  source: string;
  dataSource: string;
  estimator: string;
  validationStatus: string;
  operatingConditions: Record<string, string | number | null>;
  parameters: Record<string, number>;
  parameterStd?: Record<string, number>;
  metrics: Record<string, number>;
};

type ModelLibraryDocument = {
  schemaVersion: 1;
  models: ModelVersion[];
  deletedIds: string[];
};

type LegacyArxModel = {
  id?: string;
  sourceRunId?: string;
  createdAt?: string;
  modelType?: string;
  dataKind?: string;
  validationStatus?: string;
  config?: {
    excitation?: string;
    samples?: number;
    sampleTime?: number;
    amplitude?: number;
    processNoise?: number;
    measurementNoise?: number;
    seed?: number;
  };
  coefficients?: Record<string, number>;
  parameterStd?: Record<string, number>;
  metrics?: Record<string, number>;
};

type LegacyPropulsionSnapshot = {
  id?: string;
  createdAt?: string;
  source?: string;
  dataSource?: string;
  validationStatus?: string;
  estimator?: string;
  operatingConditions?: Record<string, string | number | null>;
  parameters?: Record<string, number>;
  parameterStd?: Record<string, number>;
  metrics?: Record<string, number>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finiteNumberRecord(value: unknown): Record<string, number> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, number] =>
      typeof entry[1] === "number" && Number.isFinite(entry[1]),
    ),
  );
}

function readDocument(): ModelLibraryDocument {
  if (typeof window === "undefined") return { schemaVersion: 1, models: [], deletedIds: [] };
  try {
    const raw = window.localStorage.getItem(MODEL_LIBRARY_STORAGE_KEY);
    if (!raw) return { schemaVersion: 1, models: [], deletedIds: [] };
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return { schemaVersion: 1, models: parsed as ModelVersion[], deletedIds: [] };
    }
    if (!isRecord(parsed)) return { schemaVersion: 1, models: [], deletedIds: [] };
    return {
      schemaVersion: 1,
      models: Array.isArray(parsed.models) ? parsed.models as ModelVersion[] : [],
      deletedIds: Array.isArray(parsed.deletedIds)
        ? parsed.deletedIds.filter((id): id is string => typeof id === "string")
        : [],
    };
  } catch {
    return { schemaVersion: 1, models: [], deletedIds: [] };
  }
}

function readLegacyArxModels(): ModelVersion[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LEGACY_MODEL_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isRecord).flatMap((model) => {
      const legacy = model as LegacyArxModel;
      if (!legacy.id || !legacy.coefficients) return [];
      const config = legacy.config ?? {};
      return [{
        schemaVersion: 1 as const,
        id: legacy.id,
        kind: "arx-identification" as const,
        title: legacy.modelType || "ARX(1,1)",
        sourceRunId: legacy.sourceRunId || legacy.id,
        createdAt: legacy.createdAt || new Date(0).toISOString(),
        source: "系统辨识实验",
        dataSource: legacy.dataKind || "unknown",
        estimator: "least-squares",
        validationStatus: legacy.validationStatus || "待独立验证",
        operatingConditions: {
          excitation: config.excitation || "unknown",
          samples: config.samples ?? null,
          sampleTime: config.sampleTime ?? null,
          amplitude: config.amplitude ?? null,
          processNoise: config.processNoise ?? null,
          measurementNoise: config.measurementNoise ?? null,
          seed: config.seed ?? null,
        },
        parameters: finiteNumberRecord(legacy.coefficients),
        parameterStd: finiteNumberRecord(legacy.parameterStd),
        metrics: finiteNumberRecord(legacy.metrics),
      }];
    });
  } catch {
    return [];
  }
}

function normalizePropulsionStd(value: unknown): Record<string, number> {
  const raw = finiteNumberRecord(value);
  return {
    ...raw,
    ...(raw.thrustCoefficient === undefined && raw.thrust_coefficient_n_per_rad_s2 !== undefined
      ? { thrustCoefficient: raw.thrust_coefficient_n_per_rad_s2 } : {}),
    ...(raw.torqueCoefficient === undefined && raw.torque_coefficient_nm_per_rad_s2 !== undefined
      ? { torqueCoefficient: raw.torque_coefficient_nm_per_rad_s2 } : {}),
    ...(raw.motorTimeConstant === undefined && raw.motor_time_constant_s !== undefined
      ? { motorTimeConstant: raw.motor_time_constant_s } : {}),
  };
}

function readLegacyPropulsionModel(): ModelVersion[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(PROPULSION_SNAPSHOT_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!isRecord(parsed) || !isRecord(parsed.parameters)) return [];
    const legacy = parsed as LegacyPropulsionSnapshot;
    const parameters = finiteNumberRecord(legacy.parameters);
    if (
      !Number.isFinite(parameters.thrustCoefficient)
      || !Number.isFinite(parameters.torqueCoefficient)
      || !Number.isFinite(parameters.motorTimeConstant)
    ) return [];
    return [{
      schemaVersion: 1,
      id: legacy.id || "QID-legacy",
      kind: "quadrotor-propulsion",
      title: "四旋翼推进模型",
      sourceRunId: legacy.id || "legacy-propulsion-snapshot",
      createdAt: legacy.createdAt || new Date(0).toISOString(),
      source: legacy.source || "推进系统辨识",
      dataSource: legacy.dataSource || "unknown",
      estimator: legacy.estimator || "unknown",
      validationStatus: legacy.validationStatus || "待独立验证",
      operatingConditions: legacy.operatingConditions || {},
      parameters,
      parameterStd: normalizePropulsionStd(legacy.parameterStd),
      metrics: finiteNumberRecord(legacy.metrics),
    }];
  } catch {
    return [];
  }
}

function normalizeConditions(value: unknown): Record<string, string | number | null> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, string | number | null] =>
      entry[1] === null
      || typeof entry[1] === "string"
      || (typeof entry[1] === "number" && Number.isFinite(entry[1])),
    ),
  );
}

function normalizeStoredModel(value: unknown): ModelVersion | null {
  if (!isRecord(value) || typeof value.id !== "string" || !value.id.trim()) return null;
  if (
    value.kind !== "arx-identification"
    && value.kind !== "quadrotor-propulsion"
    && value.kind !== "quadrotor-physics"
  ) return null;

  const id = value.id;
  const createdAt = typeof value.createdAt === "string" && Number.isFinite(Date.parse(value.createdAt))
    ? value.createdAt
    : new Date(0).toISOString();
  const parameters = finiteNumberRecord(value.parameters);
  const parameterStd = finiteNumberRecord(value.parameterStd);
  const metrics = finiteNumberRecord(value.metrics);
  const parentModelIds = Array.isArray(value.parentModelIds)
    ? value.parentModelIds.filter((item): item is string => typeof item === "string" && item.length > 0)
    : undefined;
  const datasetVersionIds = Array.isArray(value.datasetVersionIds)
    ? [...new Set(value.datasetVersionIds.filter((item): item is string => typeof item === "string" && item.length > 0))]
    : undefined;

  return {
    schemaVersion: 1,
    id,
    kind: value.kind,
    title: typeof value.title === "string" && value.title.trim() ? value.title : value.kind,
    sourceRunId: typeof value.sourceRunId === "string" && value.sourceRunId.trim() ? value.sourceRunId : id,
    ...(parentModelIds ? { parentModelIds } : {}),
    ...(datasetVersionIds ? { datasetVersionIds } : {}),
    createdAt,
    source: typeof value.source === "string" && value.source.trim() ? value.source : "未知来源",
    dataSource: typeof value.dataSource === "string" && value.dataSource.trim() ? value.dataSource : "unknown",
    estimator: typeof value.estimator === "string" && value.estimator.trim() ? value.estimator : "unknown",
    validationStatus: typeof value.validationStatus === "string" && value.validationStatus.trim()
      ? value.validationStatus
      : "待独立验证",
    operatingConditions: normalizeConditions(value.operatingConditions),
    parameters,
    ...(Object.keys(parameterStd).length > 0 ? { parameterStd } : {}),
    metrics,
  };
}

export const MODEL_LIBRARY_CHANGED_EVENT = "uav-control-lab:model-library-changed";

function notifyModelLibraryChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(MODEL_LIBRARY_CHANGED_EVENT));
  }
}

function writeDocument(document: ModelLibraryDocument) {
  if (typeof window === "undefined") throw new Error("当前环境不支持浏览器本地存储。");
  window.localStorage.setItem(MODEL_LIBRARY_STORAGE_KEY, JSON.stringify(document));
}

export function readModelVersions(): ModelVersion[] {
  if (typeof window === "undefined") return [];
  const document = readDocument();
  const deleted = new Set(document.deletedIds);
  const byId = new Map<string, ModelVersion>();
  for (const candidate of [...readLegacyArxModels(), ...readLegacyPropulsionModel(), ...document.models]) {
    const model = normalizeStoredModel(candidate);
    if (model && !deleted.has(model.id)) byId.set(model.id, model);
  }
  const models = [...byId.values()].sort((first, second) =>
    Date.parse(second.createdAt) - Date.parse(first.createdAt),
  ).slice(0, 100);
  if (models.length !== document.models.length) {
    try {
      writeDocument({ ...document, models });
    } catch {
      // Reading and displaying existing records must still work when storage is full.
    }
  }
  return models;
}

export function saveModelVersion(model: ModelVersion): ModelVersion[] {
  if (!model.id.trim()) throw new Error("模型版本必须具有唯一编号。");
  if (!model.title.trim() || !model.sourceRunId.trim() || !model.source.trim() || !model.dataSource.trim() || !model.estimator.trim()) {
    throw new Error("模型版本必须记录名称、来源实验、数据来源和估计器。");
  }
  if (!Number.isFinite(Date.parse(model.createdAt))) throw new Error("模型版本创建时间无效。");
  if (model.parentModelIds?.includes(model.id)) throw new Error("模型版本不能将自身设为父版本。");
  const sampleTime = model.operatingConditions.sampleTime;
  if (typeof sampleTime !== "number" || !Number.isFinite(sampleTime) || sampleTime <= 0) {
    throw new Error("模型版本必须记录有效采样周期。");
  }
  if (Object.keys(model.parameters).length === 0 || Object.values(model.parameters).some((value) => !Number.isFinite(value))) {
    throw new Error("模型参数必须全部为有限数值。");
  }
  if (
    Object.values(model.parameterStd ?? {}).some((value) => !Number.isFinite(value) || value < 0)
    || Object.values(model.metrics).some((value) => !Number.isFinite(value))
  ) throw new Error("参数不确定度和验证指标必须是有限数值，且标准差不能为负。");

  const currentModels = readModelVersions();
  if (currentModels.some((item) => item.id === model.id)) {
    throw new Error("模型版本编号已存在；模型版本不可覆盖，请创建新的版本编号。");
  }
  const document = readDocument();
  const deletedIds = document.deletedIds.filter((id) => id !== model.id);
  const models = [
    model,
    ...currentModels,
  ].sort((first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt)).slice(0, 100);
  writeDocument({ schemaVersion: 1, models, deletedIds });
  notifyModelLibraryChanged();
  return models;
}

export function deleteModelVersion(id: string): ModelVersion[] {
  const document = readDocument();
  const models = readModelVersions().filter((model) => model.id !== id);
  const deletedIds = [...new Set([...document.deletedIds, id])];
  writeDocument({ schemaVersion: 1, models, deletedIds });
  notifyModelLibraryChanged();
  return models;
}

export function findModelVersion(id: string): ModelVersion | undefined {
  return readModelVersions().find((model) => model.id === id);
}
