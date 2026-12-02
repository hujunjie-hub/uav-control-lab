import { expect, test } from "@playwright/test";

async function incrementSlider(page, selector, steps = 1) {
  const slider = page.locator(selector).first();
  await expect(slider).toBeVisible();
  const before = await slider.inputValue();
  await slider.focus();
  for (let index = 0; index < steps; index += 1) {
    await slider.press("ArrowRight");
  }
  await expect(slider).not.toHaveValue(before);
}

async function metricValue(workbench, label) {
  const metric = workbench.locator(".derivation-metric").filter({ hasText: label }).locator("strong");
  await expect(metric).toBeVisible();
  return metric.innerText();
}

test("Newton–Euler input changes the NED force calculation", async ({ page }) => {
  await page.goto("/models#newton-euler-workbench");
  const workbench = page.locator('[aria-label="牛顿欧拉动力学交互推导"]');
  await expect(workbench).toBeVisible();
  const output = workbench.locator(".derivation-metric").filter({ hasText: "NED 合力 ΣFⁿ" }).locator("strong");
  const before = await metricValue(workbench, "NED 合力 ΣFⁿ");
  await incrementSlider(page, "#ne-mass");
  await expect(output).not.toHaveText(before);
});

test("measurement-noise changes update the OLS statistics", async ({ page }) => {
  await page.goto("/identification#statistics-derivation-workbench");
  const workbench = page.locator('[aria-label="最小二乘统计推导实验"]');
  await expect(workbench).toBeVisible();
  const output = workbench.locator(".derivation-metric").filter({ hasText: "残差 RMSE" }).locator("strong");
  const before = await metricValue(workbench, "残差 RMSE");
  await incrementSlider(page, "#stat-measurement-noise", 18);
  await expect(output).not.toHaveText(before);
});

test("sample-time changes update the ZOH matrices", async ({ page }) => {
  await page.goto("/discretization#zoh-derivation-workbench");
  const workbench = page.locator('[aria-label="ZOH矩阵指数交互推导"]');
  await expect(workbench).toBeVisible();
  const ad = workbench.locator(".matrix-display").first();
  const before = await ad.innerText();
  await incrementSlider(page, "#zoh-sample-time");
  await expect(ad).not.toHaveText(before);
});

test("reference changes update the condensed MPC QP error vector", async ({ page }) => {
  await page.goto("/mpc#qp-matrix-workbench");
  const workbench = page.locator('[aria-label="MPC QP矩阵交互推导"]');
  await expect(workbench).toBeVisible();
  const output = workbench.locator(".derivation-metric").filter({ hasText: "堆叠误差 e₀" }).locator("strong");
  const before = await metricValue(workbench, "堆叠误差 e₀");
  await incrementSlider(page, "#qp-target");
  await expect(output).not.toHaveText(before);
});

test("force changes update the RK4 state increment", async ({ page }) => {
  await page.goto("/discretization#rk4-derivation-workbench");
  const workbench = page.locator('[aria-label="RK4 中间斜率与误差收敛交互实验"]');
  await expect(workbench).toBeVisible();
  const output = workbench.locator(".derivation-metric").filter({ hasText: "速度增量 Δv" }).locator("strong");
  const before = await metricValue(workbench, "速度增量 Δv");
  await incrementSlider(page, "#rk4-force");
  await expect(output).not.toHaveText(before);
});

test("SQP advances one iteration and resets the sequence after a model change", async ({ page }) => {
  await page.goto("/mpc#nmpc-sqp-workbench");
  const workbench = page.locator("#nmpc-sqp-workbench");
  await expect(workbench).toBeVisible();
  const iterationTitle = workbench.locator(".result-panel .result-title").first();
  const objective = workbench.locator(".nmpc-sqp-metrics > div").first().locator("b");
  await expect(iterationTitle).toContainText("j = 0");

  const nextIteration = workbench.getByRole("button", { name: "下一次 SQP 迭代" });
  await expect(nextIteration).toBeEnabled();
  await nextIteration.click();
  await expect(iterationTitle).toContainText("j = 1");

  const before = await objective.innerText();
  await incrementSlider(page, "#nmpc-sqp-workbench .lab-controls input[type=range]");
  await expect(objective).not.toHaveText(before);
  await expect(iterationTitle).toContainText("j = 0");
});

test("a stage checkpoint gives a correct-answer explanation", async ({ page }) => {
  await page.goto("/foundations");
  const checkpoint = page.locator(".knowledge-checkpoint").first();
  await checkpoint.locator("summary").click();
  await checkpoint.getByLabel("状态向量的变化率").check();
  await checkpoint.getByRole("button", { name: "检查答案" }).click();
  await expect(checkpoint.getByRole("status")).toContainText("判断正确");
  await expect(checkpoint.getByRole("status")).toContainText("状态变化率");
});


test("Newton–Euler vector diagrams follow attitude and force changes", async ({ page }) => {
  await page.goto("/models#newton-euler-workbench");
  const workbench = page.locator('[aria-label="牛顿欧拉动力学交互推导"]');
  await expect(workbench.locator(".vector-diagram-card")).toHaveCount(2);
  const forceLegend = workbench.locator(".vector-diagram-legend").first();
  const before = await forceLegend.innerText();
  await incrementSlider(page, "#ne-roll", 4);
  await expect(forceLegend).not.toHaveText(before);
});

test("measurement-noise changes update the visible OLS residual trace", async ({ page }) => {
  await page.goto("/identification#statistics-derivation-workbench");
  const workbench = page.locator('[aria-label="最小二乘统计推导实验"]');
  const residual = workbench.locator(".derivation-residual-line");
  await expect(residual).toBeVisible();
  const before = await residual.getAttribute("d");
  await incrementSlider(page, "#stat-measurement-noise", 18);
  await expect(residual).not.toHaveAttribute("d", before);
});

test("ZOH input changes update continuous and sampled response curves", async ({ page }) => {
  await page.goto("/discretization#zoh-derivation-workbench");
  const workbench = page.locator('[aria-label="ZOH矩阵指数交互推导"]');
  const positionCurve = workbench.locator(".zoh-response-chart").first().locator(".zoh-continuous-line");
  const before = await positionCurve.getAttribute("d");
  await incrementSlider(page, "#zoh-input", 3);
  await expect(positionCurve).not.toHaveAttribute("d", before);
  await expect(workbench.locator(".zoh-sample-point")).toHaveCount(18);
});

test("QP candidate controls move on the objective contours and change cost", async ({ page }) => {
  await page.goto("/mpc#qp-matrix-workbench");
  const workbench = page.locator('[aria-label="MPC QP矩阵交互推导"]');
  const cost = workbench.locator(".derivation-metric").filter({ hasText: "当前候选代价 J(U)" }).locator("strong");
  const before = await cost.innerText();
  const candidate = workbench.locator("#qp-candidate-u0");
  await incrementSlider(page, "#qp-candidate-u0", 5);
  await expect(cost).not.toHaveText(before);
  await expect(workbench.locator(".qp-contour-card svg")).toBeVisible();
  await expect(candidate).toBeVisible();
});

test("RK4 force changes update the four-stage phase-plane diagram", async ({ page }) => {
  await page.goto("/discretization#rk4-derivation-workbench");
  const workbench = page.locator('[aria-label="RK4 中间斜率与误差收敛交互实验"]');
  const phasePath = workbench.locator(".rk4-phase-connector");
  const before = await phasePath.getAttribute("points");
  await incrementSlider(page, "#rk4-force", 3);
  await expect(phasePath).not.toHaveAttribute("points", before);
  await expect(workbench.locator(".rk4-phase-point")).toHaveCount(4);
});

test("NMPC vehicle parameters update the live capability preview", async ({ page }) => {
  await page.goto("/mpc#quadrotor-nmpc-workbench");
  const workbench = page.locator("#quadrotor-nmpc-workbench");
  await workbench.locator(".quad-nmpc-advanced").first().locator("summary").click();
  const hoverSpeed = workbench.locator(".quad-nmpc-capability-preview > div").filter({ hasText: "名义悬停电机角速度" }).locator("b");
  const before = await hoverSpeed.innerText();
  await incrementSlider(page, "#nmpc-mass", 3);
  await expect(hoverSpeed).not.toHaveText(before);
});

test("closed-loop physical sliders update the analytical plant preview before SIL runs", async ({ page }) => {
  await page.goto("/workspace");
  const workbench = page.locator(".closed-loop-workbench");
  await expect(workbench).toBeVisible();
  const hoverSpeed = workbench.locator(".closed-loop-live-metrics > div").filter({ hasText: "名义悬停电机角速度" }).locator("b");
  const before = await hoverSpeed.innerText();
  await incrementSlider(page, "#cl-mass", 3);
  await expect(hoverSpeed).not.toHaveText(before);
  await expect(workbench.locator(".closed-loop-live-target")).toBeVisible();
});
