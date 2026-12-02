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
- `POST /api/v1/identification/least-squares`
- `POST /api/v1/discretization/zoh`

ARX 端点使用 `numpy.linalg.lstsq` 估计 `y[k+1] = a*y[k] + b*u[k] + c`，并拒绝秩亏回归矩阵。ZOH 端点使用增广矩阵指数计算 `Ad` 和 `Bd`。

运行测试：

```bash
pytest
```
