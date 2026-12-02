import Link from "next/link";
import { BrainCircuit, Gauge, GitBranch, Scale, ShieldAlert } from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { LearningContext } from "@/components/learning-context";
import { KnowledgeCheckpoints } from "@/components/knowledge-checkpoints";
import { MathBlock } from "@/components/math-block";
import { equationTraces } from "@/lib/equation-traces";
import { MpcWorkbench } from "@/components/mpc-workbench";
import { QuadrotorNMPCWorkbench } from "@/components/quadrotor-nmpc-workbench";
import { NmpcSqpDerivationLesson, QpDerivationLesson } from "@/components/derivation-lessons";
import { NmpcSqpWorkbench } from "@/components/nmpc-sqp-workbench";
import { LagrangeGeometryWorkbench } from "@/components/lagrange-geometry-workbench";

const flow = ["状态估计 xₖ", "生成局部参考", "预测 N 步状态", "求解约束优化", "只执行首个 uₖ", "下一采样点重算"];

export default function MpcPage() {
  return (
    <>
      <PageHeading
        eyebrow="CONSTRAINED OPTIMIZATION / MPC / NMPC"
        title="约束优化、MPC 与 NMPC"
        description="先从有约束的最优化问题建立数学基础，再进入有限时域预测控制，最后将四旋翼非线性动力学放入 NMPC。"
      />
      <LearningContext stageIds={["06", "07", "08"]} />

      <section className="panel" id="optimization-foundations">
        <div className="panel-heading">
          <div><div className="eyebrow">06 / CONSTRAINED OPTIMIZATION</div><h2>一、先理解约束条件下如何寻找最优解</h2></div>
          <GitBranch size={19} />
        </div>
        <p className="panel-intro">MPC 的核心不是“套一个求解器”，而是先定义决策变量、目标函数和约束集合。拉格朗日与 KKT 描述最优解必须满足的条件；QP 则是一类具有特定数学结构的优化问题。</p>
        <MathBlock label="一个最简单的有约束优化问题" formula={String.raw`\min_x\quad \frac{1}{2}(x-3)^2\qquad \text{s.t.}\quad x\leq 2`} note="目标希望 x 靠近 3，但约束规定 x 不能大于 2。因此无约束最优点 x=3 不可行，最优解只能落在允许范围内。"  trace={equationTraces.constrainedScalar} />
        <MathBlock label="把不等式约束加入拉格朗日函数" formula={String.raw`\mathcal{L}(x,\lambda)=\frac{1}{2}(x-3)^2+\lambda(x-2),\qquad \lambda\geq0`} note="将约束写成 g(x)=x−2≤0；λ 是对应的不等式乘子。乘子刻画最优点处约束对目标的边际影响。"  trace={equationTraces.lagrangeFunction} />
        <MathBlock label="KKT 四组条件" formula={String.raw`\begin{cases}x-3+\lambda=0&\text{驻点}\quad(\nabla_x\mathcal{L}=0)\\x-2\leq0&\text{原始可行}\quad(g(x)\leq0)\\\lambda\geq0&\text{对偶可行}\\\lambda(x-2)=0&\text{互补松弛}\end{cases}`} note="驻点：目标梯度与约束梯度在乘子加权后平衡；原始可行：原约束必须满足；对偶可行：不等式乘子非负；互补松弛：约束未激活时乘子为零，约束激活时乘子可以为正。"  trace={equationTraces.kktConditions} />
        <div className="numeric-example">
          <div><span className="eyebrow">CHECK THE SOLUTION</span><h3>代回 KKT 条件</h3><p>最优点落在边界 x = 2。代入驻点条件得到 λ = 1；四组 KKT 条件全部满足。</p></div>
          <MathBlock label="本例最优解" formula={String.raw`x^*=2,\qquad \lambda^*=1`} note="这个例子说明：约束会改变无约束最优解；乘子反映边界在最优点处的作用。"  trace={equationTraces.constrainedSolution} />
        </div>
        <MathBlock label="QP（二次规划）标准形式" formula={String.raw`\begin{aligned}\min_{\mathbf{z}}\quad&\frac{1}{2}\mathbf{z}^{T}H\mathbf{z}+\mathbf{q}^{T}\mathbf{z}\\\text{s.t.}\quad&G\mathbf{z}\leq\mathbf{h},\quad A\mathbf{z}=\mathbf{b}\end{aligned}`} note="z：决策变量；H：二次项矩阵；q：一次项系数；G、h：不等式约束；A、b：等式约束。H 半正定时目标函数为凸；在适当条件下，KKT 条件可用于判定全局最优。"  trace={equationTraces.qpStandard} />
        <div className="assumption-note"><strong>三个概念不能混为一谈</strong><span>KKT 是最优性条件；QP 是一种优化问题结构；OSQP 等是数值求解器。数学问题先被写成 QP，再交给求解器计算，求解器状态不能替代对约束和结果的解释。</span></div>
      </section>

      <LagrangeGeometryWorkbench />

            <section className="panel" id="linear-mpc">
        <div className="panel-heading">
          <div><div className="eyebrow">07 / LINEAR MODEL PREDICTIVE CONTROL</div><h2>二、线性 MPC：把单步模型展开成未来 N 步</h2></div>
          <BrainCircuit size={19} />
        </div>
        <p className="panel-intro">线性 MPC 使用离散状态空间模型预测未来。优化变量通常是一段未来控制序列；预测状态由当前状态和这段控制序列共同决定。</p>
        <MathBlock label="单步离散状态方程" formula={String.raw`\mathbf{x}_{k+1}=A_d\mathbf{x}_k+B_d\mathbf{u}_k`} note="Ad、Bd 来自连续模型的离散化；xk 是当前状态；uk 是当前控制输入。该方程是预测展开的起点。"  trace={equationTraces.discreteStep} />
        <MathBlock label="向前展开两步" formula={String.raw`\begin{aligned}\mathbf{x}_{k+1}&=A_d\mathbf{x}_k+B_d\mathbf{u}_k\\\mathbf{x}_{k+2}&=A_d^2\mathbf{x}_k+A_dB_d\mathbf{u}_k+B_d\mathbf{u}_{k+1}\end{aligned}`} note="第二步状态不只取决于初始状态，还取决于前两步控制输入。继续展开即可得到 N 步预测。"  trace={equationTraces.twoStepPrediction} />
        <MathBlock label="堆叠成预测矩阵" formula={String.raw`\mathbf{X}=\mathcal{A}\mathbf{x}_k+\mathcal{B}\mathbf{U}`} note="X=[xk+1,…,xk+N]ᵀ；U=[uk,…,uk+N−1]ᵀ；A、B 由 Ad、Bd 和预测步长 N 组成。把预测关系代入二次代价函数，就能得到关于 U 的 QP。"  trace={equationTraces.stackedPrediction} />
        <MathBlock label="代入预测模型后得到关于控制序列的 QP" formula={String.raw`\begin{aligned}\min_{\mathbf{U}}\quad&\frac{1}{2}\mathbf{U}^{T}H\mathbf{U}+\mathbf{q}^{T}\mathbf{U}\\\text{s.t.}\quad&G\mathbf{U}\leq\mathbf{h}\end{aligned}`} note="把 X=𝒜xk+ℬU 代入二次代价函数，并将状态/输入边界改写成关于 U 的约束，就得到 QP。H、q、G、h 由 Ad、Bd、Q/R/P、参考轨迹和约束边界共同决定；这一步把 MPC 和前面的 QP 标准形式真正连接起来。"  trace={equationTraces.condensedQp} />
        <div className="two-col-grid">
          <div><MathBlock label="有限时域目标函数" formula={String.raw`J=\sum_{i=0}^{N-1}\left(\|x_{k+i}-r_{k+i}\|_Q^2+\|u_{k+i}\|_R^2\right)+\|x_{k+N}-r_{k+N}\|_P^2`} note="Q：状态误差权重；R：控制输入权重；P：终端权重；N：预测步长；r：参考状态或轨迹。权重表达性能偏好，不是概率。"  trace={equationTraces.mpcCost} /></div>
          <div><MathBlock label="状态、输入与动力学约束" formula={String.raw`x_{k+i}\in\mathcal{X},\quad u_{k+i}\in\mathcal{U},\quad x_{k+i+1}=A_dx_{k+i}+B_du_{k+i}`} note="𝒳：允许的状态集合；𝒰：允许的输入集合；Ad、Bd：离散状态与输入矩阵。硬约束不能违反；软约束通过松弛变量允许有限违反并在代价函数中惩罚。不可行时应诊断冲突来源，而不是盲目增加求解器迭代次数。"  trace={equationTraces.mpcConstraints} /></div>
        </div>
        <div className="flow-strip">
          {flow.map((item, index) => <div className="flow-step" key={item}><span>{String(index + 1).padStart(2, "0")}</span><strong>{item}</strong>{index < flow.length - 1 && <b>→</b>}</div>)}
        </div>
        <p className="panel-intro">为什么只执行第一个控制量？因为下一个采样点会得到新的状态，再以新状态作为初值重新求解。预测 N 步是为了提前考虑未来影响和约束，并不是要求一次性执行完整序列。</p>
        <div className="assumption-note"><strong>预测时域与控制时域</strong><span>预测时域 Np 决定向前预测多远；控制时域 Nc 决定优化多少步独立控制动作。通用 MPC 可以设置 Np ≠ Nc；当前一维工作台为了突出滚动优化原理，采用相同步数。</span></div>
      </section>

      <QpDerivationLesson />
      <div id="linear-mpc-workbench"><MpcWorkbench /></div>

      <section className="panel" id="nonlinear-mpc">
        <div className="panel-heading">
          <div><div className="eyebrow">08 / NONLINEAR MODEL PREDICTIVE CONTROL</div><h2>三、NMPC：把非线性物理模型放进优化问题</h2></div>
          <span className="tiny-tag">RK4 · Multiple Shooting · SQP</span>
        </div>
        <p className="panel-intro">当工作范围较大、动力学非线性不能忽略时，预测模型不再只是线性矩阵乘法，而是一般非线性状态转移函数。</p>
        <MathBlock label="非线性连续动力学与离散预测" formula={String.raw`\dot{\mathbf{x}}=f(\mathbf{x},\mathbf{u};\boldsymbol\theta),\qquad \mathbf{x}_{k+1}=F_{\mathrm{RK4}}(\mathbf{x}_k,\mathbf{u}_k;\boldsymbol\theta,T_s)`} note="f 是连续时间物理模型；FRK4 是用 RK4 对该模型进行数值积分后得到的离散状态转移；θ 包含质量、惯量、推力系数和电机时间常数等参数。"  trace={equationTraces.nmpcContinuous} />
        <MathBlock label="多重打靶动力学等式约束" formula={String.raw`\mathbf{X}_{i+1}-F_{\mathrm{RK4}}(\mathbf{X}_i,\mathbf{U}_i;\boldsymbol\theta,T_s)=0,\qquad i=0,\ldots,N-1`} note="每个预测节点的状态 Xi 和输入 Ui 都进入优化变量；等式约束要求相邻节点满足 RK4 离散动力学。"  trace={equationTraces.multipleShooting} />
        <div id="rk4-nmpc-connection" className="assumption-note"><strong>RK4 在当前 NMPC 后端中的真实位置</strong><span>每个预测区间把电机指令保持为常值，调用四旋翼连续状态导数四次，得到从 Xᵢ 到下一节点的 RK4 状态转移。当前后端每个控制周期只做一次 RK4，即 M=1、h=Tₛ；优化器的决策变量是节点状态和电机输入，k₁～k₄ 只是每次评估动力学约束时内部重算的中间斜率。SLSQP 会反复评估这些约束和数值雅可比，因此积分步长、预测步数与求解迭代次数共同影响计算量。姿态四元数在阶段求值和更新后会归一化，以维持单位范数。</span><p className="small-hint"><Link href="/discretization#rk4-derivation">返回 RK4 完整推导与四阶段交互实验</Link> · <a href="https://github.com/hujunjie-hub/uav-control-lab/blob/main/backend/app/routers/quadrotor.py" target="_blank" rel="noreferrer">查看四旋翼 RK4 实现</a> · <a href="https://github.com/hujunjie-hub/uav-control-lab/blob/main/backend/app/routers/nmpc.py" target="_blank" rel="noreferrer">查看 NMPC 动力学约束</a></p></div>
        <MathBlock label="非线性有限时域目标" formula={String.raw`\min_{\mathbf{X},\mathbf{U}}\sum_{i=1}^{N}\ell(\mathbf{X}_i,\mathbf{U}_i)+V_f(\mathbf{X}_N)`} note="ℓ 是每一步的运行代价，Vf 是终端代价。可以分别惩罚位置误差、速度误差、姿态误差和控制变化，并施加电机、速度、倾角和角速度约束。"  trace={equationTraces.nmpcCost} />
        <div className="concept-grid">
          <div><span className="concept-number">01</span><h3>物理模型</h3><p>给出连续时间非线性状态变化率 f(x,u;θ)。</p></div>
          <div><span className="concept-number">02</span><h3>RK4 积分</h3><p>把连续微分方程数值推进一个采样区间，得到离散预测函数。</p></div>
          <div><span className="concept-number">03</span><h3>多重打靶</h3><p>把预测节点作为变量，并用动力学等式连接相邻节点。</p></div>
          <div><span className="concept-number">04</span><h3>SQP 求解</h3><p>在当前迭代点附近构造局部近似，迭代改善非线性优化解。</p></div>
        </div>
        <div className="assumption-note"><strong>不要混淆工具的职责</strong><span>RK4 是数值积分方法，不是优化器；多重打靶是优化问题的离散化/转录方式；SQP 是求解非线性规划的迭代方法。它们依次连接，不是同一层算法。</span></div>
        <p className="panel-intro">当前工作台使用 SciPy SLSQP（SQP）求解多重打靶问题，并以 RK4 推进六自由度模型。求解时间和失败诊断用于教学与算法对比，不代表硬实时能力。</p>
      </section>

      <NmpcSqpDerivationLesson />
      <NmpcSqpWorkbench />
      <QuadrotorNMPCWorkbench />

      <div className="two-col-grid">
        <section className="panel">
          <Scale size={18} /><h3>时间一致性与滚动优化</h3>
          <MathBlock label="连续两次固定 N 步优化的控制序列" formula={String.raw`\mathbf{U}_k^*=[u_k^*,\ldots,u_{k+N-1}^*],\qquad \mathbf{U}_{k+1}^*=[\tilde u_{k+1},\ldots,\tilde u_{k+N}]`} note="第一次执行 uk 后，旧序列只剩 N−1 个控制量；第二次固定长度 N 的优化窗口会在末端增加一个新的控制决策，因此两次优化问题并非简单地把旧序列向左平移。"  trace={equationTraces.timeConsistency} />
          <p>若模型完全准确、无扰动、实际状态等于第一次预测状态，并且参考/约束按绝对时间一致地平移，旧序列的重叠部分才有机会保持最优。要保证这种时间一致性，还需要合适的终端代价（理想情况下等价于剩余问题的真实 cost-to-go）、终端约束和最优解唯一性等条件。</p>
          <p>因此，“没有扰动”并不足以保证两次固定 N 步 MPC 的解完全相同：第二次优化增加了新的末端一步，有限时域终端效应可能改变整个序列。若参考窗口变化、模型有误差、约束时变或存在多个局部最优解，差异会更明显。</p>
        </section>
        <section className="panel"><ShieldAlert size={18} /><h3>约束不可行与求解失败</h3><p>先检查冲突约束和模型假设，再考虑有物理意义的松弛变量或调整局部参考。教学仿真中若求解失败，则停止当前仿真步且不应用无效控制量。</p></section>
      </div>
      <div className="info-strip"><Gauge size={16} /><span>采样周期、预测时域、模型精度与求解计算量相互制约。增大 N 会增加预测范围，也会增加优化规模；不能只通过增加 N 来追求更高精度。</span></div>
      <KnowledgeCheckpoints stageIds={["06", "07", "08"]} />
    </>
  );
}
