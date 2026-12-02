# NMPC 求解器基线测试

## 目的

在引入 CasADi/IPOPT 或 acados 之前，先建立当前 SciPy SLSQP + RK4 多重打靶求解器的可复现性能基线。没有同一模型、同一约束、同一硬件上的基线，求解器升级的速度比较没有意义。

## 执行

在仓库的 `backend` 目录：

```bash
python scripts/benchmark_nmpc_slsqp.py
```

可调整参数：

```bash
python scripts/benchmark_nmpc_slsqp.py \
  --repeats 5 \
  --horizons 4,8,12,15 \
  --targets 0.5,1.0,2.0 \
  --sample-time 0.01 \
  --time-limit 1.0 \
  --max-iterations 20
```

默认输出到 `artifacts/nmpc-benchmarks/`，生成 JSON 原始记录和 CSV 明细。

## 测试维度

- 预测时域 N：4、8、12、15。
- 目标距离：默认 0.5 m、1.0 m。
- 冷启动：每次不提供 Warm Start。
- Warm Start：重复求解同一个初始状态/目标问题，使用上一轮可行控制序列作为初值。
- 每种组合重复多次，统计可行率、超时率、求解时间中位数/P95、迭代次数和动力学残差。

注意：这里的 Warm Start 是同一问题的初值复用，不是闭环滚动时移位控制序列的性能测试。闭环滚动性能仍应使用 SIL 工作台单独测量。

## 结果解释

- `solver_time_ms` 是求解器 API 返回的计时；`wall_time_ms` 是脚本测得的端到端调用时间。
- `control_authorized` 只表示本次 SIL 数值约束检查通过，不构成真实飞控授权。
- 任何超时、不可行或异常都保留为失败样本，不从统计中静默删除。
- P95 与可行率比单次最快时间更重要。必须在目标机、目标 Python/NumPy/SciPy 版本上重复测试。
- 该脚本只建立 SLSQP 基线，不会声称它已优于 CasADi/IPOPT 或 acados。

## 下一步比较规则

后续 CasADi/IPOPT 与 acados 适配必须保持同一 17 状态模型、NED/FRD 坐标约定、RK4 离散化、目标函数、状态/输入约束、采样周期和预测时域。比较求解时间分布、可行率、动力学残差、控制序列差异和最差情况耗时；若模型/约束不一致，不得直接比较速度。
