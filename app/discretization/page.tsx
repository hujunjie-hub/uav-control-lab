import Link from "next/link";
import { Atom, Clock3, GitCompareArrows, Sigma } from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { LearningContext } from "@/components/learning-context";
import { KnowledgeCheckpoints } from "@/components/knowledge-checkpoints";
import { MathBlock } from "@/components/math-block";
import { equationTraces } from "@/lib/equation-traces";
import { DiscretizationLab } from "@/components/discretization-lab";
import { Rk4DerivationLesson, ZohDerivationLesson } from "@/components/derivation-lessons";

export default function DiscretizationPage() {
  return <><PageHeading eyebrow="CONTINUOUS TO DISCRETE / NUMERICAL METHODS" title="连续系统离散化" description="把连续时间动力学转换为按采样周期更新的离散模型。重点区分 ZOH 的输入保持假设与 RK4 的数值积分任务，并检查离散化误差。" />
    <LearningContext stageIds={["05"]} />
    <ZohDerivationLesson />
    <div className="two-col-grid"><section className="panel"><div className="panel-heading"><div><div className="eyebrow">ZERO-ORDER HOLD</div><h2>ZOH：零阶保持</h2></div><Clock3 size={19} /></div><p className="panel-intro">假设一个采样周期内控制输入保持不变，连续线性系统可以得到精确的采样点状态转移。</p><MathBlock label="连续时间模型" formula={String.raw`\dot{x}(t)=Ax(t)+Bu(t)`} note="x：连续状态向量；u：输入向量；A：状态矩阵；B：输入矩阵。这里假设 A、B 在该模型区间内不随时间变化。"  trace={equationTraces.zohContinuous} /><MathBlock label="离散状态转移" formula={String.raw`A_d=e^{AT_s},\qquad B_d=\int_0^{T_s}e^{A\tau}B\,d\tau`} note="Ts：采样周期；Ad：一个采样周期内的状态转移矩阵；Bd：输入到下一采样状态的映射。输入在每个采样周期内保持常值时，该式给出线性连续模型的精确采样点转移。"  trace={equationTraces.zohDiscrete} /><MathBlock label="增广矩阵指数" formula={String.raw`\exp\!\left(\begin{bmatrix}A&B\\0&0\end{bmatrix}T_s\right)=\begin{bmatrix}A_d&B_d\\0&I\end{bmatrix}`}  trace={equationTraces.zohAugmented} /><div className="assumption-note"><strong>关键假设</strong><span>采样周期 Tₛ 内输入 u(t) 不变；若执行器输入在周期内快速变化，需评估 ZOH 假设带来的建模偏差。</span></div></section>
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">RUNGE-KUTTA 4</div><h2>RK4：四阶 Runge–Kutta</h2></div><Atom size={19} /></div><p className="panel-intro">RK4 用多个中间预测点重新计算原微分方程的斜率，再按满足四阶精度条件的权重组合。它适用于一般非线性状态方程，不会把非线性模型变成线性模型。</p><MathBlock label="显式 Runge–Kutta 的通用更新" formula={"\\mathbf{x}_{k+1}=\\mathbf{x}_k+h\\sum_{i=1}^{s}b_i k_i"} note="s 是阶段数；kᵢ 是阶段斜率；bᵢ 是 Butcher 加权系数。经典 RK4 取 s=4，完整的阶段位置、权重推导和误差分析见下方专题。"  trace={equationTraces.rk4General} /><div className="assumption-note"><strong>继续深入</strong><span>查看 <Link href="#rk4-derivation">RK4 从泰勒展开、Butcher 四阶条件到四阶段交互实验的完整推导</Link>。</span></div></section></div>
    <Rk4DerivationLesson />
    <div className="callout"><strong>先分清两个问题</strong><span>系统辨识回答“模型参数是多少”；离散化回答“已知连续模型如何按采样周期更新”。ZOH 与 RK4 也不是简单比较谁更精确：ZOH 在线性模型和零阶保持假设下求采样点精确转移；RK4 是对一般微分方程进行数值积分。</span></div>
    <div id="discretization-lab"><DiscretizationLab /></div>
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">METHOD COMPARISON</div><h2>ZOH 与 RK4 的工程分工</h2></div><GitCompareArrows size={19} /></div><div className="table-wrap"><table><thead><tr><th>比较项</th><th>ZOH</th><th>RK4</th></tr></thead><tbody><tr><td>主要对象</td><td>线性连续状态空间模型</td><td>一般非线性微分方程</td></tr><tr><td>输入假设</td><td>采样周期内零阶保持</td><td>通常在积分子步内固定输入，需明确实现假设</td></tr><tr><td>结果性质</td><td>在模型与保持假设下采样点精确</td><td>有限步长下的数值近似</td></tr><tr><td>常见用途</td><td>线性 MPC、离散状态空间设计</td><td>非线性仿真、NMPC 预测模型</td></tr></tbody></table></div><div className="footnote"><Sigma size={14} /> RK4 专项工作台已提供四阶段中间值、步长细分、Euler/RK2/RK4 误差对比和观测收敛阶；高精度参考曲线使用细步长 RK4 数值积分。</div></section>
    <KnowledgeCheckpoints stageIds={["05"]} />
  </>;
}
