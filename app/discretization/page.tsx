import { Atom, Clock3, GitCompareArrows, Sigma } from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { LearningContext } from "@/components/learning-context";
import { MathBlock } from "@/components/math-block";
import { DiscretizationLab } from "@/components/discretization-lab";
import { ZohDerivationLesson } from "@/components/derivation-lessons";

export default function DiscretizationPage() {
  return <><PageHeading eyebrow="CONTINUOUS TO DISCRETE / NUMERICAL METHODS" title="连续系统离散化" description="把连续时间动力学转换为按采样周期更新的离散模型。重点区分 ZOH 的输入保持假设与 RK4 的数值积分任务，并检查离散化误差。" />
    <LearningContext
      position="阶段 05 · 数字模型"
      prerequisite="连续时间模型、采样数据与输入保持假设"
      outcome="具有明确采样假设、离散状态方程和误差评估的预测模型"
      nextLabel="约束优化与数值求解"
      nextHref="/mpc#optimization-foundations"
    />
    <ZohDerivationLesson />
    <div className="two-col-grid"><section className="panel"><div className="panel-heading"><div><div className="eyebrow">ZERO-ORDER HOLD</div><h2>ZOH：零阶保持</h2></div><Clock3 size={19} /></div><p className="panel-intro">假设一个采样周期内控制输入保持不变，连续线性系统可以得到精确的采样点状态转移。</p><MathBlock label="连续时间模型" formula={String.raw`\dot{x}(t)=Ax(t)+Bu(t)`} note="x：连续状态向量；u：输入向量；A：状态矩阵；B：输入矩阵。这里假设 A、B 在该模型区间内不随时间变化。" /><MathBlock label="离散状态转移" formula={String.raw`A_d=e^{AT_s},\qquad B_d=\int_0^{T_s}e^{A\tau}B\,d\tau`} note="Ts：采样周期；Ad：一个采样周期内的状态转移矩阵；Bd：输入到下一采样状态的映射。输入在每个采样周期内保持常值时，该式给出线性连续模型的精确采样点转移。" /><MathBlock label="增广矩阵指数" formula={String.raw`\exp\!\left(\begin{bmatrix}A&B\\0&0\end{bmatrix}T_s\right)=\begin{bmatrix}A_d&B_d\\0&I\end{bmatrix}`} /><div className="assumption-note"><strong>关键假设</strong><span>采样周期 Tₛ 内输入 u(t) 不变；若执行器输入在周期内快速变化，需评估 ZOH 假设带来的建模偏差。</span></div></section>
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">RUNGE-KUTTA 4</div><h2>RK4：四阶 Runge–Kutta</h2></div><Atom size={19} /></div><p className="panel-intro">适用于一般非线性微分方程。每个积分步通过四次斜率评估构造加权平均，获得高阶数值近似。</p><MathBlock label="非线性连续系统" formula={String.raw`\dot{x}=f(x,u,t)`} /><MathBlock label="四个斜率" formula={String.raw`\begin{aligned}k_1&=f(x_k,u_k,t_k)\\k_2&=f(x_k+\frac{h}{2}k_1,u_k,t_k+\frac{h}{2})\\k_3&=f(x_k+\frac{h}{2}k_2,u_k,t_k+\frac{h}{2})\\k_4&=f(x_k+h k_3,u_k,t_k+h)\end{aligned}`} note="xk：当前状态；uk：当前采样区间内保持的输入；tk：当前时刻；h：本次积分步长；ki：在对应预测状态和时刻重新计算得到的斜率。k2、k3、k4 都是在中间预测点上重新评估原微分方程。" /><MathBlock label="状态更新" formula={String.raw`x_{k+1}=x_k+\frac{h}{6}(k_1+2k_2+2k_3+k_4)`} note="四个斜率按 1:2:2:1 加权后乘以 h/6，得到一个积分步的状态增量。h 越小通常数值误差越低，但计算量越大。" /><div className="assumption-note"><strong>工程提醒</strong><span>RK4 是数值积分方法，不意味着模型本身变成线性；NMPC 中仍需处理非线性状态转移和优化问题。</span></div></section></div>
    <div className="callout"><strong>先分清两个问题</strong><span>系统辨识回答“模型参数是多少”；离散化回答“已知连续模型如何按采样周期更新”。ZOH 与 RK4 也不是简单比较谁更精确：ZOH 在线性模型和零阶保持假设下求采样点精确转移；RK4 是对一般微分方程进行数值积分。</span></div>
    <div id="discretization-lab"><DiscretizationLab /></div>
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">METHOD COMPARISON</div><h2>ZOH 与 RK4 的工程分工</h2></div><GitCompareArrows size={19} /></div><div className="table-wrap"><table><thead><tr><th>比较项</th><th>ZOH</th><th>RK4</th></tr></thead><tbody><tr><td>主要对象</td><td>线性连续状态空间模型</td><td>一般非线性微分方程</td></tr><tr><td>输入假设</td><td>采样周期内零阶保持</td><td>通常在积分子步内固定输入，需明确实现假设</td></tr><tr><td>结果性质</td><td>在模型与保持假设下采样点精确</td><td>有限步长下的数值近似</td></tr><tr><td>常见用途</td><td>线性 MPC、离散状态空间设计</td><td>非线性仿真、NMPC 预测模型</td></tr></tbody></table></div><div className="footnote"><Sigma size={14} /> 后续实验将加入可调采样周期、不同输入波形与数值误差曲线，并对比连续参考解。</div></section>
  </>;
}
