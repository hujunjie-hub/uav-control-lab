# UAV Control Lab

无人机系统辨识与 MPC 工程实验室。采用 **GitHub + VS Code + Next.js + Python/FastAPI**，以源码为中心长期迭代。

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

## 当前包含

- Next.js 16 App Router + TypeScript 工作台界面
- 分阶段学习路线、系统辨识、离散化、MPC、公式索引、模型库、实验与复习记录页面
- 可交互的系统辨识、ZOH/RK4 对比与 OSQP 线性 MPC 实验室
- 本地实验历史、模型版本登记、参数比较与数据导出
- 可编辑知识卡片、掌握状态和个人推导笔记
- 学习路线逐项勾选、阶段进度和本地保存
- 可搜索变量索引、单位/时间域定义与符号复制
- KaTeX 数学公式渲染
- Plotly 响应曲线演示
- FastAPI 数值计算后端
- ARX(1,1) 最小二乘参数估计 API（含残差、参数不确定度与条件数诊断）
- 四旋翼推进系统辨识 API：OLS / 工具变量 2SLS 对照估计 kf、km、τm，包含弱工具变量 F 统计量、残差与不确定度诊断
- 独立台架批次验证：冻结参考模型预测评分，并按电池电压、温度、载荷和桨叶工况单独重估参数、量化 kf/km/τm 漂移；最近 40 条验证摘要保存在浏览器本地
- 同步台架 CSV 导入/导出；辨识参数可显式载入六自由度模型（本地保存，合成数据与 CSV 数据分别标记；格式见 [台架 CSV 规范](docs/QUADROTOR_BENCH_CSV.md)）
- ZOH 增广矩阵指数离散化 API
- OSQP 约束双积分器 MPC API
- 四旋翼六自由度 NMPC：RK4 多重打靶、SQP 求解、四电机输入约束、Warm Start、软截止回调和超时/不可行时的无指令安全交接
- 闭环 SIL 滚动验证：每个采样点重新求解，注入传感器噪声、质量/惯量/推进参数偏差和 NED 外部扰动
- 统一闭环实验工作台：载入推进辨识参数，运行可复现的 NMPC + 六自由度 SIL 实验，保存模型来源、参数快照、实际/测量轨迹和逐周期求解诊断，支持本地回放与 JSON/CSV 导出
- 统一模型版本库：汇集 ARX、四旋翼推进辨识和六自由度物理模型，记录来源、工况、估计器、不确定度、验证指标与父版本关系；闭环实验支持逐采样周期时间轴回放
- 跨实验对比：将两次 SIL 会话按实际 elapsed time 叠加位置、传感器测量误差、电机指令、求解耗时和逐周期约束/动力学残差，并比较终点误差、P95 求解耗时与求解失败；不同采样频率保留原始采样时刻
- 统一实验记录：在同一页面检索 ARX 系统辨识与 NMPC 闭环 SIL 会话，导出辨识 CSV / SIL JSON，并从记录直接跳转到指定会话回放
- 四旋翼六自由度非线性刚体模型、X 型电机分配、电机一阶动态与 RK4 仿真
- 电机指令阶跃时刻、NED 外力扰动、仿真历史保存与 CSV/JSON 导出
- NMPC SLSQP 求解器基线脚本：对比不同预测时域、冷启动/Warm Start、可行率、超时率与 P95 求解时间
- 后端基础测试

> 当前是可扩展的第一阶段工程骨架。知识内容、云端持久化、完整仿真和真实飞控联调仍需按路线逐步实现；页面中的演示数据不会伪装成真实实验结果。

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

## 工程约束

- 原始辨识数据不可覆盖。
- 每次辨识生成新的模型版本。
- 每次 MPC 调参记录关联模型版本、约束、权重、预测步长和求解器状态。
- Host/SIL/HIL/真实飞行结果分开标记。
- Python 精确版本写入 `.python-version`；前端运行时写入 `.nvmrc`。
- 关键直接依赖采用精确版本，升级后必须生成并提交锁文件，执行前端构建与后端测试。

- NMPC 求解性能基准：静态冷/热启动与逐采样周期闭环 SIL 基准，统计 P95/P99 延迟、控制周期超时率及目标硬件环境
