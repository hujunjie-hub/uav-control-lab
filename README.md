# UAV Control Lab

**无人机控制知识体系教学与交互实验平台。** 以数学工具 → 系统描述 → 物理建模 → 动态响应与线性化 → 系统辨识 → 离散化 → 约束优化 → MPC → NMPC → 闭环仿真为主线，打通概念、数学推导、算法、可视化实验和模型/实验记录。采用 **GitHub + VS Code + Next.js + Python/FastAPI**，以源码为中心长期迭代。

## 技术基线

以下是本仓库当前锁定的核心运行版本；升级时应同步更新配置、锁文件和验证记录。

| 组件 | 版本 | 说明 |
|---|---:|---|
| Python | `3.14.10` | `.python-version` 固定解释器补丁版本 |
| FastAPI | `0.165.0` | 当前稳定版，后端依赖精确锁定 |
| Node.js | `26.13.1` | 当前 Active LTS，见 `.nvmrc` |
| Next.js | `16.4.6` | 当前稳定版，非 RC/Canary |
| React / React DOM | `19.3.1` | 与 Next.js 16 兼容的稳定版 |
| TypeScript | `6.0.3` | 保留 JS Compiler API，兼容 Next.js/ESLint 工具链 |

> TypeScript 7 已发布，但其原生编译器包不再提供旧版 JavaScript Compiler API，部分 ESLint/TypeScript 工具链仍依赖该 API。因此当前基线采用兼容的 TypeScript 6.0.3；待工具链完整兼容后再升级。Next.js、FastAPI 的版本以本文件及对应依赖清单为准，不使用 RC/Canary。

产品定位与非目标见 [产品定位与建设范围](docs/PRODUCT_SCOPE.md)，十阶段课程依赖与完成标准见 [学习体系](docs/LEARNING_CURRICULUM.md)。本项目不建设 MCU/RTOS/固件部署、HIL 或真实飞行验证链路；教学仿真和交互质量优先。 六条核心数学推导及公式追溯规范见 [推导与公式追溯](docs/DERIVATION_TRACEABILITY.md)。

## 当前包含

- Next.js 16 App Router + TypeScript 教学与交互实验界面
- 统一课程数据源：数学工具 → 系统描述 → 物理建模 → 动态响应 → 系统辨识 → 离散化 → 约束优化 → MPC → NMPC → 闭环仿真
- 十阶段递进式知识体系、基础理论、四旋翼物理建模、系统响应与线性化、系统辨识、离散化、约束优化、MPC/NMPC、闭环仿真、公式索引与学习记录
- 可交互的系统辨识、ZOH/RK4 对比与 OSQP 线性 MPC 实验室
- RK4 Butcher 四阶条件推导、k₁～k₄ 中间状态/斜率展示、Euler/RK2/RK4 收敛阶比较及 NMPC 多重打靶连接
- NMPC 多重打靶决策向量、动力学缺陷块雅可比、SQP 局部 QP/KKT 活动集、线搜索与 Warm Start 平移的交互推导工作台
- 牛顿—欧拉、含噪最小二乘统计、ZOH 矩阵指数、经典 RK4、MPC QP、NMPC 多重打靶与 SQP 的完整推导和中间计算工作台
- 核心公式追溯：前置概念、变量索引、后端模型实现与关联实验的直接链接
- 本地实验历史、模型版本登记、参数比较与数据导出
- 可编辑知识卡片、掌握状态和个人推导笔记
- 学习路线逐项勾选、阶段进度和本地保存
- 可搜索变量索引、单位/时间域定义与符号复制
- KaTeX 数学公式渲染
- FastAPI 数值计算后端
- ARX(1,1) 最小二乘参数估计 API（含残差、参数不确定度与条件数诊断）
- 四旋翼推进系统辨识 API：OLS / 工具变量 2SLS 对照估计 kf、km、τm，包含弱工具变量 F 统计量、残差与不确定度诊断
- 独立台架批次验证：冻结参考模型预测评分，并按电池电压、温度、载荷和桨叶工况单独重估参数、量化 kf/km/τm 漂移；最近 40 条验证摘要保存在浏览器本地
- 同步台架 CSV 导入/导出；辨识参数可显式载入六自由度模型（本地保存，合成数据与 CSV 数据分别标记；格式见 [台架 CSV 规范](docs/QUADROTOR_BENCH_CSV.md)）
- ZOH 增广矩阵指数离散化 API
- OSQP 约束双积分器 MPC API
- 四旋翼六自由度 NMPC：RK4 多重打靶、SQP 求解、四电机输入约束、Warm Start、软截止回调和超时/不可行时停止当前仿真步、不应用无效控制量
- 闭环 SIL 滚动验证：每个采样点重新求解，注入可调传感器噪声、质量/惯量/推进参数偏差和 NED 外部扰动；记录模型一步预测与被控对象实际状态的误差
- Cold Start / Warm Start 配对闭环实验：相同初始状态、随机种子、模型失配和扰动下比较迭代次数、求解耗时、预测误差与最终跟踪结果
- 飞行动力学 RLS 辨识实验：有界多正弦 SIL 激励，逐样本估计质量、三轴惯量、线性/角阻尼和电机时间常数，显示参数收敛与置信度诊断
- 安全模型更新：显式保留 kf/km 标定假设，通过可辨识性与物理范围门槛后才允许应用参数；更新控制模型时锁定绝对被控对象参数，支持同一对象更新前后对比，并比较一步预测 RMSE、最终跟踪误差、求解时间和 SQP 迭代次数
- 统一闭环实验工作台：载入推进辨识参数，运行可复现的 NMPC + 六自由度 SIL 实验，保存模型来源、参数快照、实际/测量轨迹和逐周期求解诊断，支持本地回放与 JSON/CSV 导出
- 四旋翼六自由度非线性刚体模型、X 型电机分配、电机一阶动态与 RK4 仿真
- 电机指令阶跃时刻、NED 外力扰动、仿真历史保存与 CSV/JSON 导出
- NMPC SLSQP 求解器基线脚本：静态问题与闭环 SIL 分别比较不同预测时域、Cold Start/Warm Start、可行率、超时率、P95/P99 求解时间和一步预测误差
- 后端基础测试

> 当前是持续完善中的知识与交互实验平台。知识内容的系统性、公式推导质量、交互联动、实验回放和模型复用仍按路线推进；页面中的合成/演示数据不会伪装成真实测量结果。

## 环境要求

- Node.js `26.13.1`（项目由 `.nvmrc` 固定；Next.js 16 本身要求 Node.js 20.9 或更高）
- npm 10+
- Python `3.14.10`（由 `.python-version` 固定）
- [uv](https://docs.astral.sh/uv/)（推荐，用于安装和管理指定 Python 版本）
- VS Code

## 获取项目

```bash
git clone https://github.com/hujunjie-hub/uav-control-lab.git
cd uav-control-lab
```

## 启动前端

```bash
# 使用 nvm 时按项目版本切换
nvm install
nvm use

npm ci
npm run dev
```

打开 `http://localhost:3000`。

常用检查：

```bash
npm run typecheck
npm run lint
npm run build
```

## 启动 Python API

在仓库根目录执行，uv 会按 `.python-version` 安装/选择 Python 3.14.10：

```bash
uv self update
uv python install 3.14.10
uv venv --python 3.14.10 backend/.venv
```

Windows PowerShell：

```powershell
.ackend\.venv\Scripts\Activate.ps1
cd backend
uv pip install -e ".[dev,mpc]"
uvicorn app.main:app --reload --port 8000
```

macOS / Linux：

```bash
source backend/.venv/bin/activate
cd backend
uv pip install -e ".[dev,optimization]"
uvicorn app.main:app --reload --port 8000
```

API 文档：`http://localhost:8000/docs`。

复制 `.env.example` 为 `.env.local`，默认 API 地址已经指向本地 FastAPI。

## 运行后端测试

在 `backend` 目录并激活虚拟环境后执行：

```bash
pytest
```

## 数据库说明

Supabase 项目尚未创建。数据库 schema、认证策略和 RLS 将在确认目标项目后单独实施；不要把 service role key 放入前端或提交到 Git。

## 前端交互测试

在已执行 `npm ci` 且完成生产构建后，可运行六个核心推导工作台的真实浏览器交互测试：

```bash
npm install --no-save --package-lock=false @playwright/test
npx playwright install chromium
npm run test:e2e
```

测试会启动生产版 Next.js 服务，并检查输入滑块是否驱动数值结果更新，以及阶段知识检查的作答反馈。CI 自动安装 Playwright 与 Chromium；该测试工具不加入运行时依赖，也不改变锁文件。

## 工程约束

- 原始辨识数据不可覆盖。
- 每次辨识生成新的模型版本。
- 每次 MPC 调参记录关联模型版本、约束、权重、预测步长和求解器状态。
- 合成数据、导入测量数据、数值求解结果和软件仿真结果分开标记；本项目不实现 HIL 或真实飞行部署。
- Python 精确版本写入 `.python-version`；前端运行时写入 `.nvmrc`。
- 关键直接依赖采用精确版本，升级后必须生成并提交锁文件，执行前端构建与后端测试。

- NMPC 算法教学基准：静态冷/热启动与逐采样周期闭环 SIL 对比，观察 P95/P99 求解时间、模拟采样截止错过率和动力学残差；不作为目标硬件实时性验收


## Live-linked visual experiments

- **Constrained optimization:** 3D objective surface, feasible ellipse, candidate point, objective/constraint gradients, projected Lagrange multiplier, gradient-alignment residual, and live minimum/maximum navigation.
- **System response:** first- and second-order step responses; gain, input, time constant, damping ratio, and natural frequency update the curve and response metrics immediately.
- **Discretization:** the linear second-order ZOH matrices are computed from the exact closed-form matrix exponential; RK4 and ZOH trajectories/error update on every slider change.
- **System identification:** excitation/noise controls drive a deterministic browser-side least-squares preview and live signal/residual plots; the propulsion-identification bench also previews motor RPM, thrust, and yaw-torque signals as its noise/plant sliders move. Formal OLS/IV estimation and independent validation remain explicit FastAPI actions.
- **MPC / NMPC / SIL:** linear MPC debounces a fresh QP solve after parameter changes. Quadrotor dynamics, NMPC, and closed-loop SIL expose live force/torque or target-geometry previews; expensive RK4/SQP/SIL runs remain explicit and clearly distinguished from previews.
- All major workbenches share the same split-panel and range-slider visual language. See [INTERACTIVE_SIMULATION_DESIGN.md](docs/INTERACTIVE_SIMULATION_DESIGN.md).


### Further visual interaction coverage

- **Rigid-body dynamics:** NED force and FRD torque vector diagrams update with mass, attitude, angular velocity, inertia and applied moments; each vector is labelled with its frame and components.
- **Noisy system identification:** the OLS workbench shows the measured/true signal and a separate prediction-residual trace with a clearly labelled ±2σ estimate band.
- **ZOH:** sample time, initial position/velocity and held acceleration update A_d, B_d, one-step state prediction, continuous analytic curves and discrete sample markers together.
- **QP geometry:** candidate control sliders move on the two-dimensional quadratic objective contours; the gradient direction, unconstrained minimizer and candidate cost update together. The view explicitly does not claim constrained feasibility.
- **RK4:** the k₁–k₄ intermediate states and local slope directions are shown in the position–velocity phase plane alongside the integrated response and error-order comparison.
- **SQP:** each explicit teaching iteration appends its actual merit and dynamics-defect values to a convergence trace; changing a model parameter resets the trace.
- **Closed-loop and NMPC:** the closed-loop model, mismatch, disturbance, sensor-noise, timing and constraint controls use range sliders; Q/R weights use logarithmic sliders across decades. Live hover-speed, thrust-to-weight, initial mismatch acceleration, motor lag and target geometry previews update before an explicit SIL run.
- **Propulsion validation:** voltage, temperature, payload, maximum RPM and drift threshold are adjustable sliders; run identifiers and random seeds remain direct inputs because they are identifiers, not continuous physical parameters.
