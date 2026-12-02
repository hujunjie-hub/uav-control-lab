import { BrainCircuit, Gauge, GitBranch, Scale, ShieldAlert } from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { MathBlock } from "@/components/math-block";
import { MpcWorkbench } from "@/components/mpc-workbench";

const flow = ["状态估计 xₖ", "生成局部参考", "预测 N 步状态", "求解约束优化", "只执行首个 uₖ", "下一采样点重算"];
export default function MpcPage() {
  return <><PageHeading eyebrow="MODEL PREDICTIVE CONTROL / OPTIMIZATION" title="MPC 与非线性优化中心" description="从有限时域最优控制问题出发，理解代价函数、约束、KKT、QP 与滚动优化之间的数学关系。" />
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">RECEDING HORIZON</div><h2>滚动优化执行链路</h2></div><BrainCircuit size={19} /></div><div className="flow-strip">{flow.map((s, i) => <div className="flow-step" key={s}><span>{String(i + 1).padStart(2, "0")}</span><strong>{s}</strong>{i < flow.length - 1 && <b>→</b>}</div>)}</div><p className="panel-intro">预测窗口用于提前考虑未来状态和约束；每个控制周期通常只执行当前最优序列的第一个控制量，再用新状态重新优化。</p></section>
    <div className="two-col-grid"><section className="panel"><div className="eyebrow">FINITE-HORIZON OBJECTIVE</div><h2>代价函数</h2><MathBlock label="线性 MPC 常见形式" formula={String.raw`J=\sum_{i=0}^{N-1}\left(\|x_{k+i}-r_{k+i}\|_Q^2+\|u_{k+i}\|_R^2\right)+\|x_{k+N}-r_{k+N}\|_P^2`} note="Q：状态误差权重；R：控制输入权重；P：终端权重；N：预测步长；r：参考状态或轨迹。" /><p className="panel-intro">权重表达性能偏好，不是概率。权重需要结合量纲归一化、闭环响应、控制能量和约束激活情况调试。</p></section><section className="panel"><div className="eyebrow">CONSTRAINTS</div><h2>状态与输入约束</h2><MathBlock label="线性约束示例" formula={String.raw`x_{k+i}\in\mathcal{X},\qquad u_{k+i}\in\mathcal{U}`} /><MathBlock label="线性动力学约束" formula={String.raw`x_{k+i+1}=A_dx_{k+i}+B_du_{k+i}`} /><p className="panel-intro">硬约束不可违反；软约束通过松弛变量和惩罚项允许有限违反。不可行时需要诊断冲突来源，而不是盲目增大求解器迭代次数。</p></section></div>
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">OPTIMIZATION BRIDGE</div><h2>拉格朗日 → KKT → QP → MPC</h2></div><GitBranch size={19} /></div><div className="concept-grid"><div><span className="concept-number">01</span><h3>拉格朗日函数</h3><p>把目标函数与等式、不等式约束组合到同一个表达式中。</p></div><div><span className="concept-number">02</span><h3>KKT 条件</h3><p>列出驻点、原始可行、对偶可行与互补松弛条件。</p></div><div><span className="concept-number">03</span><h3>QP 标准问题</h3><p>在二次目标与线性约束下形成可交给数值求解器的问题。</p></div><div><span className="concept-number">04</span><h3>在线滚动求解</h3><p>在控制周期内完成求解、检查状态并执行首个控制量。</p></div></div></section>
    <MpcWorkbench />
    <div className="two-col-grid"><section className="panel"><Scale size={18} /><h3>时间一致性分析</h3><p>在参考轨迹不变、模型完全准确、无扰动且实际状态等于预测状态的理想条件下，比较首次求解的剩余控制序列与下一时刻重新求解的最优序列。只有满足相应优化结构与终端条件时，才能断言两者相同。</p></section><section className="panel"><ShieldAlert size={18} /><h3>约束不可行处理</h3><p>识别冲突约束、加入有物理意义的松弛变量、调整局部目标、触发上层重规划，并设置有界计算时间和安全回退控制。</p></section></div>
    <div className="info-strip"><Gauge size={16} /><span>控制频率、传感器更新频率、预测步长与求解耗时必须联合设计。不能只通过增加 N 来追求预测精度。</span></div>
  </>;
}
