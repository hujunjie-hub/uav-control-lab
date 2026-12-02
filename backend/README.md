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
- `POST /api/v1/nmpc/quadrotor-position` — 17 状态四旋翼 NMPC；返回控制授权、约束残差、求解耗时和失败回退信息
- `POST /api/v1/nmpc/quadrotor-sil-rollout` — 带传感器噪声、参数失配和外力扰动的滚动闭环 SIL；每周期只执行获授权的首个控制量

ARX 端点使用 `numpy.linalg.lstsq` 估计 `y[k+1] = a*y[k] + b*u[k] + c`，并拒绝秩亏回归矩阵。ZOH 端点使用增广矩阵指数计算 `Ad` 和 `Bd`。

运行测试：

```bash
pytest
```
