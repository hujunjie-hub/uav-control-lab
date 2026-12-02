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

test("SQP model changes recompute the local objective and reset iteration state", async ({ page }) => {
  await page.goto("/mpc#nmpc-sqp-workbench");
  const workbench = page.locator("#nmpc-sqp-workbench");
  await expect(workbench).toBeVisible();
  const objective = workbench.locator(".nmpc-sqp-metrics > div").first().locator("b");
  const before = await objective.innerText();
  await incrementSlider(page, "#nmpc-sqp-workbench .lab-controls input[type=range]");
  await expect(objective).not.toHaveText(before);
  await expect(workbench.locator(".result-title").first()).toContainText("j = 0");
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
