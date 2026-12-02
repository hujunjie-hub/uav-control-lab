# Numerical API

运行环境：Python `3.14.10`，FastAPI `0.165.0`（版本分别由仓库根目录 `.python-version` 和本目录 `pyproject.toml` 管理）。

从仓库根目录创建虚拟环境：

```bash
uv python install 3.14.10
uv venv --python 3.14.10 backend/.venv
```

激活虚拟环境后，在 `backend` 目录安装：

```bash
uv pip install -e ".[dev,optimization]"
uvicorn app.main:app --reload --port 8000
```

当前端点：

- `GET /api/v1/health`
- `POST /api/v1/identification/quadrotor-motors` — OLS / 2SLS 推进参数辨识
- `POST /api/v1/identification/quadrotor-motors/validate` — 独立批次冻结模型预测验证与工况参数漂移分析
- `POST /api/v1/identification/least-squares`
- `POST /api/v1/discretization/zoh`
- `POST /api/v1/quadrotor/simulate` — 六自由度 RK4 仿真；支持显式初始电机转速以连续推进单个采样周期
- `POST /api/v1/nmpc/quadrotor-position` — 17 状态四旋翼 NMPC；返回仿真步执行许可、约束残差、求解耗时和停止原因
- `POST /api/v1/nmpc/quadrotor-sil-rollout` — 带传感器噪声、参数失配和外力扰动的滚动闭环 SIL；每周期只在仿真中应用获许可的首个控制量

ARX 端点使用 `numpy.linalg.lstsq` 估计 `y[k+1] = a*y[k] + b*u[k] + c`，并拒绝秩亏回归矩阵。ZOH 端点使用增广矩阵指数计算 `Ad` 和 `Bd`。

SLSQP 算法教学基准（记录冷启动/Warm Start、预测时域、可行率、超时率、P50/P95 和动力学残差；用于观察求解器计算量与约束可行性的权衡，不作为硬件实时性验收）：

```bash
python scripts/benchmark_nmpc_slsqp.py --repeats 5 --horizons 4,8,12,15 --targets 0.5,1.0,2.0
```

结果写入仓库根目录 `artifacts/nmpc-benchmarks/`，同时输出 JSON 与 CSV。测试方法和公平比较要求见 [NMPC 求解器基线规范](../docs/NMPC_SOLVER_BENCHMARK.md)。

运行测试：

```bash
pytest
```
