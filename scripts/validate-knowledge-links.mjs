import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const errors = [];
const registry = read("lib/equation-traces.ts");
const dictionary = read("components/reference-dictionary.tsx");
const curriculum = read("lib/learning-curriculum.ts");

const traceKeys = new Set(
  [...registry.matchAll(/^\s{2}([A-Za-z]\w*): \{/gm)].map((match) => match[1]),
);
const dictionaryIds = [...dictionary.matchAll(/\{ id: "([^"]+)"/g)].map((match) => match[1]);
const dictionaryIdSet = new Set(dictionaryIds);
const duplicateDictionaryIds = dictionaryIds.filter((id, index) => dictionaryIds.indexOf(id) !== index);
if (duplicateDictionaryIds.length) {
  errors.push(`Duplicate variable dictionary IDs: ${[...new Set(duplicateDictionaryIds)].join(", ")}`);
}

const traceVariableIds = [...registry.matchAll(/variable\("([^"]+)"/g)].map((match) => match[1]);
const missingVariableIds = [...new Set(traceVariableIds.filter((id) => !dictionaryIdSet.has(id)))];
if (missingVariableIds.length) {
  errors.push(`Equation traces reference missing dictionary IDs: ${missingVariableIds.join(", ")}`);
}

const derivationLessons = read("components/derivation-lessons.tsx");
const inlineVariableIds = [...derivationLessons.matchAll(/\/reference#variable-([A-Za-z0-9_-]+)/g)].map((match) => match[1]);
const missingInlineVariableIds = [...new Set(inlineVariableIds.filter((id) => !dictionaryIdSet.has(id)))];
if (missingInlineVariableIds.length) {
  errors.push(`Inline derivation traces reference missing dictionary IDs: ${missingInlineVariableIds.join(", ")}`);
}

const workbenchFiles = [
  ["components/derivation-workbenches.tsx", 5],
  ["components/nmpc-sqp-workbench.tsx", 1],
];
for (const [path, expectedLinks] of workbenchFiles) {
  const source = read(path);
  const linkLines = source.split("\n").filter((line) => line.includes("<VariableLinks items="));
  if (linkLines.length !== expectedLinks) {
    errors.push(`${path}: expected ${expectedLinks} workbench variable-link groups, found ${linkLines.length}.`);
  }
  const variableIds = linkLines.flatMap((line) =>
    [...line.matchAll(/id: "([^"]+)", label:/g)].map((match) => match[1]),
  );
  const missing = [...new Set(variableIds.filter((id) => !dictionaryIdSet.has(id)))];
  if (missing.length) errors.push(`${path}: workbench links reference missing dictionary IDs: ${missing.join(", ")}`);
}
const variableLinksComponent = read("components/variable-links.tsx");
if (!variableLinksComponent.includes("/reference#variable-")) {
  errors.push("VariableLinks must navigate to the variable dictionary.");
}
const sqpWorkbench = read("components/nmpc-sqp-workbench.tsx");
if (!dictionary.includes('symbol: "α_m"') || !dictionary.includes('symbol: "α_j"')) {
  errors.push("Motor decay α_m and SQP line-search α_j must have distinct dictionary entries.");
}
if (!sqpWorkbench.includes("非线性阻力系数 c_nl") || !sqpWorkbench.includes("线搜索步长 α_j")) {
  errors.push("The scalar NMPC workbench must display its disambiguated c_nl and α_j notation.");
}
if (sqpWorkbench.includes("config.drag") || sqpWorkbench.includes("analysis.alpha")) {
  errors.push("The SQP workbench still contains ambiguous legacy drag/alpha identifiers.");
}

const equationFiles = [
  "app/foundations/page.tsx",
  "app/models/page.tsx",
  "app/dynamics/page.tsx",
  "app/identification/page.tsx",
  "app/discretization/page.tsx",
  "app/mpc/page.tsx",
  "app/reference/page.tsx",
  "components/derivation-lessons.tsx",
];
const usedTraceKeys = new Set();
let formulaCount = 0;
for (const path of equationFiles) {
  const source = read(path);
  const blocks = [...source.matchAll(/<MathBlock\b[\s\S]*?\/>/g)].map((match) => match[0]);
  formulaCount += blocks.length;
  for (const block of blocks) {
    if (!/\btrace=\{/.test(block)) {
      const label = block.match(/\blabel="([^"]+)"/)?.[1] ?? "unnamed formula";
      errors.push(`${path}: "${label}" has no equation trace.`);
    }
    for (const match of block.matchAll(/equationTraces\.([A-Za-z]\w*)/g)) {
      const key = match[1];
      usedTraceKeys.add(key);
      if (!traceKeys.has(key)) errors.push(`${path}: unknown equation trace key "${key}".`);
    }
  }
}
for (const key of traceKeys) {
  if (!usedTraceKeys.has(key)) errors.push(`Unused equation trace definition: "${key}".`);
}

const stageRecords = [...curriculum.matchAll(/"id": "(\d+)",[\s\S]*?"prerequisiteStageIds": \[([^\]]*)\]/g)].map((match) => ({
  id: match[1],
  prerequisites: [...match[2].matchAll(/"([^"]+)"/g)].map((item) => item[1]),
}));
const stageIds = [...curriculum.matchAll(/"id": "(\d+)"/g)].map((match) => match[1]);
const stageIdSet = new Set(stageIds);
if (stageIds.length !== stageIdSet.size) errors.push("Curriculum stage IDs are not unique.");
if (stageRecords.length !== stageIds.length) errors.push("Every curriculum stage must define prerequisiteStageIds.");
const checkpointRecords = [...curriculum.matchAll(/"checkpoint": \{\s*"question": "([^"]+)",\s*"options": \[([^\]]+)\],\s*"correctIndex": (\d+),\s*"hint": "([^"]+)",\s*"explanation": "([^"]+)"\s*\}/g)];
if (checkpointRecords.length !== stageIds.length) errors.push("Every curriculum stage must define one complete knowledge checkpoint.");
for (const checkpoint of checkpointRecords) {
  const options = [...checkpoint[2].matchAll(/"([^"]+)"/g)].map((item) => item[1]);
  const correctIndex = Number(checkpoint[3]);
  if (options.length < 2 || correctIndex < 0 || correctIndex >= options.length) {
    errors.push("A knowledge checkpoint has an invalid option list or correctIndex.");
  }
}
const stageOrder = new Map(stageIds.map((id, index) => [id, index]));
for (const stage of stageRecords) {
  if (new Set(stage.prerequisites).size !== stage.prerequisites.length) {
    errors.push(`Stage "${stage.id}" contains duplicate prerequisite stage IDs.`);
  }
  for (const prerequisiteId of stage.prerequisites) {
    if (!stageIdSet.has(prerequisiteId)) {
      errors.push(`Stage "${stage.id}" references unknown prerequisite "${prerequisiteId}".`);
    } else if (prerequisiteId === stage.id || stageOrder.get(prerequisiteId) >= stageOrder.get(stage.id)) {
      errors.push(`Stage "${stage.id}" has a self, forward, or cyclic prerequisite "${prerequisiteId}".`);
    }
  }
}
const checkpointComponent = read("components/knowledge-checkpoints.tsx");
if (!checkpointComponent.includes("stage.checkpoint") || !checkpointComponent.includes("correctIndex")) {
  errors.push("KnowledgeCheckpoints must render question data from the curriculum source.");
}
const learningPages = [
  "app/foundations/page.tsx",
  "app/models/page.tsx",
  "app/dynamics/page.tsx",
  "app/identification/page.tsx",
  "app/discretization/page.tsx",
  "app/mpc/page.tsx",
  "app/workspace/page.tsx",
];
const boundStageIds = [];
for (const path of learningPages) {
  const source = read(path);
  const contexts = [...source.matchAll(/<LearningContext\s+stageIds=\{\[([^\]]+)\]\}\s*\/>/g)];
  const checkpoints = [...source.matchAll(/<KnowledgeCheckpoints\s+stageIds=\{\[([^\]]+)\]\}\s*\/>/g)];
  if (contexts.length !== 1) errors.push(`${path}: expected exactly one curriculum-bound LearningContext.`);
  if (checkpoints.length !== 1) errors.push(`${path}: expected exactly one stage-bound KnowledgeCheckpoints component.`);
  for (const context of contexts) {
    for (const match of context[1].matchAll(/"([^"]+)"/g)) {
      const id = match[1];
      boundStageIds.push(id);
      if (!stageIdSet.has(id)) errors.push(`${path}: unknown curriculum stage ID "${id}".`);
    }
  }
  if (contexts.length === 1 && checkpoints.length === 1 && contexts[0][1] !== checkpoints[0][1]) {
    errors.push(`${path}: LearningContext and KnowledgeCheckpoints stage IDs do not match.`);
  }
  if (/<LearningContext\b(?!\s+stageIds=)/.test(source)) {
    errors.push(`${path}: legacy manually-authored LearningContext metadata remains.`);
  }
}
for (const id of stageIdSet) {
  if (!boundStageIds.includes(id)) errors.push(`Curriculum stage "${id}" is not bound to a learning page.`);
}
for (const id of boundStageIds) {
  if (boundStageIds.filter((value) => value === id).length !== 1) {
    errors.push(`Curriculum stage "${id}" is bound more than once.`);
  }
}

if (formulaCount === 0) errors.push("No traceable MathBlock formulas were found.");
if (errors.length) {
  throw new Error(`Knowledge-link validation failed:\\n- ${errors.join("\\n- ")}`);
}
