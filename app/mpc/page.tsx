import { BrainCircuit, Gauge, GitBranch, Scale, ShieldAlert } from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { LearningContext } from "@/components/learning-context";
import { MathBlock } from "@/components/math-block";
import { MpcWorkbench } from "@/components/mpc-workbench";
import { QuadrotorNMPCWorkbench } from "@/components/quadrotor-nmpc-workbench";

const flow = ["状态估计 xₖ", "生成局部参考", "预测 N 步状态", "求解约束优化", "只执行首个 uₖ", "下一采样点重算"];
export default function MpcPage() {
  return <><PageHeading eyebrow="MODEL PREDICTIVE CONTROL / OPTIMIZATION" title="约束优化、MPC 与 NMPC" description="先从有约束的最优化问题建立数学基础，再进入有限时域预测控制，最后将非线性四旋翼模型放入 NMPC 求解。" />
    <LearningContext
      position="阶段 06–08 · 优化与预测控制"
      prerequisite="离散状态空间模型、微积分、线性代数与优化基本语言"
      outcome="理解 KKT/QP、线性 MPC、NMPC 的预测结构和求解诊断"
      nextLabel="综合闭环仿真实验"
      nextHref="/workspace"
    />
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">RECEDING HORIZON</div><h2>滚动优化执行链路</h2></div><BrainCircuit size={19} /></div><div className="flow-strip">{flow.map((s, i) => <div className="flow-step" key={s}><span>{String(i + 1).padStart(2, "0")}</span><strong>{s}</strong>{i < flow.length - 1 && <b>→</b>}</div>)}</div><p className="panel-intro">预测窗口用于提前考虑未来状态和约束；每个控制周期通常只执行当前最优序列的第一个控制量，再用新状态重新优化。</p></section>
    <div className="two-col-grid"><section className="panel"><div className="eyebrow">FINITE-HORIZON OBJECTIVE</div><h2>代价函数</h2><MathBlock label="线性 MPC 常见形式" formula={String.raw`J=\sum_{i=0}^{N-1}\left(\|x_{k+i}-r_{k+i}\|_Q^2+\|u_{k+i}\|_R^2\right)+\|x_{k+N}-r_{k+N}\|_P^2`} note="Q：状态误差权重；R：控制输入权重；P：终端权重；N：预测步长；r：参考状态或轨迹。" /><p className="panel-intro">权重表达性能偏好，不是概率。权重需要结合量纲归一化、闭环响应、控制能量和约束激活情况调试。</p></section><section className="panel"><div className="eyebrow">CONSTRAINTS</div><h2>状态与输入约束</h2><MathBlock label="线性约束示例" formula={String.raw`x_{k+i}\in\mathcal{X},\qquad u_{k+i}\in\mathcal{U}`} /><MathBlock label="线性动力学约束" formula={String.raw`x_{k+i+1}=A_dx_{k+i}+B_du_{k+i}`} /><p className="panel-intro">硬约束不可违反；软约束通过松弛变量和惩罚项允许有限违反。不可行时需要诊断冲突来源，而不是盲目增大求解器迭代次数。</p></section></div>
    <section className="panel" id="optimization-foundations"><div className="panel-heading"><div><div className="eyebrow">OPTIMIZATION BRIDGE</div><h2>拉格朗日 → KKT → QP → MPC</h2></div><GitBranch size={19} /></div><div className="concept-grid"><div><span className="concept-number">01</span><h3>拉格朗日函数</h3><p>把目标函数与等式、不等式约束组合到同一个表达式中。</p></div><div><span className="concept-number">02</span><h3>KKT 条件</h3><p>列出驻点、原始可行、对偶可行与互补松弛条件。</p></div><div><span className="concept-number">03</span><h3>QP 标准问题</h3><p>在二次目标与线性约束下形成可交给数值求解器的问题。</p></div><div><span className="concept-number">04</span><h3>在线滚动求解</h3><p>在控制周期内完成求解、检查状态并执行首个控制量。</p></div></div></section>
    <div id="linear-mpc"><MpcWorkbench /></div>
    <section className="panel" id="nonlinear-mpc">
      <div className="panel-heading"><div><div className="eyebrow">NONLINEAR MODEL PREDICTIVE CONTROL</div><h2>从线性 QP 进入四旋翼 NMPC</h2></div><span className="tiny-tag">RK4 · Multiple Shooting · SQP</span></div>
      <MathBlock label="非线性离散预测模型" formula={String.raw`x_{k+1}=F_{\mathrm{RK4}}(x_k,u_k;\theta,T_s)`} note="x 包含 NED 位置/速度、机体到 NED 四元数、机体系角速度和四个电机转速；u 为四路归一化目标转速；θ 为质量、惯量、推力系数、电机时间常数等物理参数。" />
      <MathBlock label="多重打靶动力学约束" formula={String.raw`X_{i+1}-F_{\mathrm{RK4}}(X_i,U_i;\theta,T_s)=0,\qquad i=0,\ldots,N-1`} note="每个预测节点的状态 Xi 都是优化变量；等式约束要求相邻节点严格满足 RK4 离散动力学。" />
      <MathBlock label="滚动优化目标" formula={String.raw`\min_{X,U}\sum_{i=1}^{N}\left(\|p_i-p_i^{ref}\|_{Q_p}^2+\|v_i-v_i^{ref}\|_{Q_v}^2+\|\eta_i-\eta^{ref}\|_{Q_\eta}^2+\|U_i-U_{i-1}\|_{R_\Delta}^2\right)+J_N`} note="位置、速度、姿态和输入变化率共同决定性能；电机指令、速度、倾角和机体角速度受到硬约束。每次只执行首个电机指令，再根据新状态重新求解。" />
      <p className="panel-intro">当前实现使用 SciPy SLSQP（SQP）求解多重打靶 NLP，并以 RK4 推进相同的六自由度物理模型。它是可运行的 SIL 学习基线，不是硬实时求解器，也未经过真实飞行验证。</p>
    </section>
    <QuadrotorNMPCWorkbench />
    <div className="two-col-grid"><section className="panel"><Scale size={18} /><h3>时间一致性分析</h3><p>在参考轨迹不变、模型完全准确、无扰动且实际状态等于预测状态的理想条件下，比较首次求解的剩余控制序列与下一时刻重新求解的最优序列。只有满足相应优化结构与终端条件时，才能断言两者相同。</p></section><section className="panel"><ShieldAlert size={18} /><h3>约束不可行处理</h3><p>识别冲突约束、检查冲突约束、加入有物理意义的松弛变量、调整局部参考或触发上层重规划；教学仿真中若求解失败，则停止当前仿真步且不应用无效控制量。</p></section></div>
    <div className="info-strip"><Gauge size={16} /><span>控制频率、传感器更新频率、预测步长与求解耗时必须联合设计。不能只通过增加 N 来追求预测精度。</span></div>
  </>;
}
