import Link from "next/link";
import { ArrowRight, Activity, Sigma } from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { LearningContext } from "@/components/learning-context";
import { KnowledgeCheckpoints } from "@/components/knowledge-checkpoints";
import { MathBlock } from "@/components/math-block";
import { DynamicResponseWorkbench } from "@/components/dynamic-response-workbench";
import { equationTraces } from "@/lib/equation-traces";

export default function DynamicsPage() {
  return (
    <>
      <PageHeading
        eyebrow="SYSTEM DYNAMICS / RESPONSE & LINEARIZATION"
        title="系统响应与局部线性化"
        description="在建立四旋翼物理模型之后，先研究系统如何随时间响应，再理解如何在指定工作点附近得到线性状态空间模型。这是系统辨识和线性 MPC 之间的重要桥梁。"
      />
      <LearningContext stageIds={["03"]} />

      <DynamicResponseWorkbench />

      <section className="panel">
        <div className="panel-heading"><div><div className="eyebrow">01 / FIRST-ORDER RESPONSE</div><h2>一、一阶系统与时间常数</h2></div><Activity size={19} /></div>
        <p className="panel-intro">先用一阶系统理解“输入变化后，状态不会瞬间到达新值，而是按一定速度逐渐变化”。电机转速响应常用一阶模型近似。</p>
        <MathBlock label="一阶系统连续模型" formula={String.raw`\dot{x}(t)=-\frac{1}{\tau}x(t)+\frac{K}{\tau}u(t)`} note="x：系统状态；u：输入；K：静态增益；τ：时间常数（s）。假设 K、τ 为正，输入在观察区间内保持常值。"  trace={equationTraces.firstOrder} />
        <MathBlock label="输入从 0 跳变为常值 u₀，且初始状态为 0" formula={String.raw`x(t)=Ku_0\left(1-e^{-t/\tau}\right)`} note="稳态值为 Ku₀；指数项描述系统逐渐接近稳态的速度。时间常数越大，响应越慢。"  trace={equationTraces.firstOrderStep} />
        <div className="numeric-example">
          <div><span className="eyebrow">NUMERICAL EXAMPLE</span><h3>时间常数为什么对应 63.2%</h3><p>取 K = 2、u₀ = 1、τ = 0.5 s。稳态值为 2；在 t = τ = 0.5 s 时，状态达到约 1.264。</p></div>
          <MathBlock label="代入 t = τ" formula={String.raw`\frac{x(\tau)}{Ku_0}=1-e^{-1}\approx0.6321`} note="经过一个时间常数，系统完成约 63.2% 的总变化量。这是指数响应公式直接代入 t = τ 的结果，不是经验猜测。"  trace={equationTraces.timeConstantFraction} />
        </div>
        <div className="assumption-note"><strong>工程意义</strong><span>时间常数可以描述电机、速度环近似对象或其他一阶环节的快慢。它不是系统达到稳态的总时间；通常经过约 4–5 个时间常数后，响应才非常接近稳态。</span></div>
      </section>

      <section className="panel">
        <div className="panel-heading"><div><div className="eyebrow">02 / SECOND-ORDER RESPONSE</div><h2>二、二阶系统：自然频率与阻尼</h2></div><Activity size={19} /></div>
        <p className="panel-intro">一阶模型只有一个主要动态时间尺度；姿态、位置等闭环响应常需要用二阶模型理解振荡、超调和收敛速度。</p>
        <MathBlock label="标准二阶系统" formula={String.raw`\ddot{x}+2\zeta\omega_n\dot{x}+\omega_n^2x=\omega_n^2K u`} note="ωₙ：无阻尼自然角频率（rad/s）；ζ：阻尼比（无量纲）；K：静态增益；x：系统输出状态；u：输入。该形式用于理解标准二阶动态特性。"  trace={equationTraces.secondOrder} />
        <div className="concept-grid">
          <div><span className="concept-number">ζ &lt; 1</span><h3>欠阻尼</h3><p>响应可能出现振荡和超调，阻尼越小，振荡通常越明显。</p></div>
          <div><span className="concept-number">ζ = 1</span><h3>临界阻尼</h3><p>在标准二阶模型中，不发生振荡并处于快速收敛边界。</p></div>
          <div><span className="concept-number">ζ &gt; 1</span><h3>过阻尼</h3><p>响应不振荡，但通常比临界阻尼更缓慢。</p></div>
          <div><span className="concept-number">ωₙ</span><h3>自然频率</h3><p>决定系统固有动态快慢；频率越高，响应通常越快。</p></div>
        </div>
      </section>

      <section className="panel" id="state-space-model">
        <div className="panel-heading"><div><div className="eyebrow">03 / STATE SPACE</div><h2>三、从输入输出关系转到状态空间</h2></div><Sigma size={19} /></div>
        <p className="panel-intro">状态空间把系统内部状态的演化和可测输出分开表达。A、B 描述状态如何变化；C、D 描述我们如何从状态和输入得到输出。</p>
        <MathBlock label="连续时间线性状态空间" formula={String.raw`\dot{\mathbf{x}}=A\mathbf{x}+B\mathbf{u},\qquad \mathbf{y}=C\mathbf{x}+D\mathbf{u}`} note="x：状态向量；u：输入向量；y：输出向量。A 为系统矩阵，B 为输入矩阵，C 为输出矩阵，D 为直接传递矩阵。每个矩阵元素的单位由对应状态、输入和输出的单位决定。"  trace={equationTraces.stateSpace} />
        <div className="table-wrap">
          <table>
            <thead><tr><th>矩阵</th><th>数学作用</th><th>直观问题</th></tr></thead>
            <tbody>
              <tr><td>A</td><td>状态到状态变化率的映射</td><td>系统自身如何演化？</td></tr>
              <tr><td>B</td><td>输入到状态变化率的映射</td><td>控制输入如何改变系统？</td></tr>
              <tr><td>C</td><td>状态到测量输出的映射</td><td>哪些内部状态能体现在输出上？</td></tr>
              <tr><td>D</td><td>输入到输出的直接映射</td><td>输入是否直接影响当前输出？</td></tr>
            </tbody>
          </table>
        </div>
        <div className="assumption-note"><strong>注意</strong><span>A、B、C、D 依赖所选状态、输入、输出、坐标系、单位和工作点；非线性系统通常需要在工作点附近线性化后才得到局部 A、B、C、D。</span></div>
      </section>

      <section className="panel">
        <div className="panel-heading"><div><div className="eyebrow">04 / LOCAL LINEARIZATION</div><h2>四、非线性模型如何变成局部线性模型</h2></div></div>
        <p className="panel-intro">物理建模通常得到非线性方程。若只研究某个平衡点或工作点附近的小范围变化，可以对动力学函数做一阶泰勒展开，保留一阶项。</p>
        <MathBlock label="非线性状态方程" formula={String.raw`\dot{\mathbf{x}}=f(\mathbf{x},\mathbf{u})`}  trace={equationTraces.nonlinearState} />
        <MathBlock label="工作点附近的小扰动变量" formula={String.raw`\delta\mathbf{x}=\mathbf{x}-\bar{\mathbf{x}},\qquad \delta\mathbf{u}=\mathbf{u}-\bar{\mathbf{u}}`} note="带横线的量表示线性化工作点；δ 表示相对于工作点的偏差。若工作点是平衡点，需要满足 f(x̄,ū)=0。"  trace={equationTraces.perturbation} />
        <MathBlock label="一阶泰勒近似得到线性模型" formula={String.raw`\delta\dot{\mathbf{x}}\approx A\,\delta\mathbf{x}+B\,\delta\mathbf{u},\quad A=\left.\frac{\partial f}{\partial\mathbf{x}}\right|_{\bar{x},\bar{u}},\quad B=\left.\frac{\partial f}{\partial\mathbf{u}}\right|_{\bar{x},\bar{u}}`} note="A、B 分别是动力学函数 f 对状态和输入的雅可比矩阵，在工作点处计算。线性化只在该工作点附近近似有效；偏离越大，近似误差通常越明显。"  trace={equationTraces.localLinearization} />
        <MathBlock label="连续时间线性模型的局部稳定性" formula={String.raw`\operatorname{Re}(\lambda_i(A))<0\quad\text{for all }i`} note="对于连续时间线性系统，所有 A 的特征值实部均小于 0 时，平衡点局部渐近稳定。离散系统的对应条件是离散状态矩阵特征值都位于单位圆内。"  trace={equationTraces.stability} />
        <div className="assumption-note"><strong>这一步为什么重要</strong><span>物理建模给出一般非线性关系；局部线性化把它转成线性状态空间模型，便于分析稳定性、系统辨识和构造线性 MPC。若工作范围很大或非线性显著，则应考虑 NMPC，而不是无限扩大线性模型的适用范围。</span></div>
      </section>

      <section className="panel">
        <div className="panel-heading"><div><div className="eyebrow">NEXT STEP</div><h2>下一步：从数据中估计未知参数</h2></div><ArrowRight size={18} /></div>
        <p className="panel-intro">现在已经知道系统模型如何描述动态响应，也理解了局部线性模型从哪里来。下一阶段研究：当模型结构已知、参数未知时，如何设计激励并用含噪测量数据估计参数。</p>
        <Link href="/identification" className="primary-link">进入阶段 04：系统辨识与统计验证 <ArrowRight size={15} /></Link>
      </section>
      <KnowledgeCheckpoints stageIds={["03"]} />
    </>
  );
}
