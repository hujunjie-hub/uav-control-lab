import Link from "next/link";
import { ArrowRight, Compass, Sigma } from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { MathBlock } from "@/components/math-block";
import { equationTraces } from "@/lib/equation-traces";
import { LearningContext } from "@/components/learning-context";
import { KnowledgeCheckpoints } from "@/components/knowledge-checkpoints";

export default function FoundationsPage() {
  return (
    <>
      <PageHeading
        eyebrow="FOUNDATIONS / MATHEMATICS & SYSTEMS"
        title="基础理论：数学工具与系统描述"
        description="先建立统一的数学语言和系统抽象方法，再进入四旋翼动力学、系统辨识、离散化与预测控制。这里讲清后续所有章节反复使用的基础概念。"
      />
      <LearningContext stageIds={["00", "01"]} />
      <section className="panel" id="mathematical-tools">
        <div className="panel-heading"><div><div className="eyebrow">00 / MATHEMATICAL LANGUAGE</div><h2>一、后续课程需要哪些数学工具</h2></div><Sigma size={19} /></div>
        <p className="panel-intro">不要求先学完所有高等数学。只需要在遇到对应模型时，知道数学工具表达什么、为什么需要它，以及它在算法中承担什么作用。</p>
        <div className="two-col-grid">
          <div>
            <MathBlock label="向量：把同一时刻的多个状态放在一起" formula={String.raw`\mathbf{x}=\begin{bmatrix}p_N& p_E& p_D& v_N& v_E& v_D\end{bmatrix}^{T}`} note="向量把多个有明确单位和坐标含义的分量按固定顺序组织起来。改变排列顺序，就必须同步改变模型矩阵和变量定义。"  trace={equationTraces.stateVector} />
            <MathBlock label="矩阵：描述状态之间如何耦合" formula={String.raw`\dot{\mathbf{x}}=A\mathbf{x}+B\mathbf{u}`} note="A 描述状态对状态变化率的影响，B 描述输入对状态变化率的影响。矩阵元素的单位由对应行、列变量的单位决定。"  trace={equationTraces.linearStateEquation} />
          </div>
          <div>
            <MathBlock label="导数：某个量此刻变化得有多快" formula={String.raw`\dot{x}(t)=\frac{dx(t)}{dt}`} note="位置对时间求导得到速度，速度对时间求导得到加速度。动力学方程通常描述状态的变化率，而不是直接描述最终位置。"  trace={equationTraces.derivative} />
            <MathBlock label="微分方程：用变化率定义系统如何演化" formula={String.raw`\dot{\mathbf{x}}(t)=f(\mathbf{x}(t),\mathbf{u}(t),t)`} note="给定初始状态和输入后，求解微分方程就能得到状态随时间变化的轨迹。这是连续时间物理模型的基本形式。"  trace={equationTraces.nonlinearOde} />
          </div>
        </div>
        <div className="concept-grid">
          <div><span className="concept-number">A</span><h3>线性代数</h3><p>用于组织状态、输入、坐标变换、线性化模型和 QP 矩阵。</p></div>
          <div><span className="concept-number">B</span><h3>微积分与微分方程</h3><p>用于描述位置、速度、姿态和电机状态如何随时间变化。</p></div>
          <div><span className="concept-number">C</span><h3>概率与统计</h3><p>用于理解噪声、参数估计、不确定度、残差和独立验证。</p></div>
          <div><span className="concept-number">D</span><h3>最优化</h3><p>用于在目标与约束之间寻找最合适的控制序列。</p></div>
        </div>
        <div className="two-col-grid">
          <MathBlock label="随机模型中的两类噪声" formula={String.raw`\mathbf{x}_{k+1}=f(\mathbf{x}_k,\mathbf{u}_k)+\mathbf{w}_k,\qquad \mathbf{y}_k=h(\mathbf{x}_k)+\mathbf{v}_k`} note="w：过程噪声，影响系统状态如何演化；v：测量噪声，影响我们观察到什么。二者进入模型的位置不同，统计特性也应分别估计。"  trace={equationTraces.stochasticModel} />
          <MathBlock label="优化问题的基本语言" formula={String.raw`\min_{\mathbf{z}}\ J(\mathbf{z})\qquad\text{s.t.}\quad g(\mathbf{z})\leq0,\quad h(\mathbf{z})=0`} note="z：待选择的决策变量；J：希望最小化的目标；g、h：不等式和等式约束。后续 KKT、QP 和 MPC 都围绕这三个对象展开。"  trace={equationTraces.optimizationProblem} />
        </div>
      </section>
      <section className="panel" id="system-description">
        <div className="panel-heading"><div><div className="eyebrow">01 / SYSTEM ABSTRACTION</div><h2>二、先把一个物理对象描述清楚</h2></div><Compass size={19} /></div>
        <p className="panel-intro">无论研究的是电机、四旋翼还是一维小车，都先回答六个问题：研究对象是什么、内部状态是什么、外部输入是什么、能测量什么、有哪些扰动、哪些参数未知。</p>
        <div className="flow-strip">
          {["控制输入 u", "物理系统", "内部状态 x", "可测输出 y"].map((item, index) => (
            <div className="flow-step" key={item}><span>0{index + 1}</span><strong>{item}</strong>{index < 3 && <b>→</b>}</div>
          ))}
        </div>
        <MathBlock label="连续时间状态方程" formula={String.raw`\dot{\mathbf{x}}(t)=f(\mathbf{x}(t),\mathbf{u}(t),\mathbf{d}(t);\boldsymbol\theta)`} note="x：状态；u：控制输入；d：外部扰动；θ：质量、惯量、阻尼等模型参数；f：描述状态变化率的动力学关系。每个向量分量都必须注明单位、坐标系和排列顺序。"  trace={equationTraces.continuousSystem} />
        <MathBlock label="离散测量方程" formula={String.raw`\mathbf{y}_k=h(\mathbf{x}_k)+\mathbf{v}_k`} note="y：传感器或实验数据给出的测量；h：状态到测量的映射；v：测量噪声。测量值不一定等于真实状态。"  trace={equationTraces.measurementEquation} />
        <div className="table-wrap">
          <table>
            <thead><tr><th>概念</th><th>回答的问题</th><th>四旋翼示例</th></tr></thead>
            <tbody>
              <tr><td>状态 x</td><td>系统内部此刻处于什么状态？</td><td>位置、速度、姿态、角速度、电机转速</td></tr>
              <tr><td>输入 u</td><td>我们可以主动改变什么？</td><td>四个电机的归一化目标转速</td></tr>
              <tr><td>输出 y</td><td>实验或传感器能观察到什么？</td><td>位置、角速度、加速度或电机转速测量</td></tr>
              <tr><td>扰动 d</td><td>外界会施加什么影响？</td><td>风力、外力或未建模效应</td></tr>
              <tr><td>参数 θ</td><td>哪些特性决定系统响应？</td><td>质量、转动惯量、推力系数、电机时间常数</td></tr>
            </tbody>
          </table>
        </div>
        <div className="assumption-note"><strong>必须区分</strong><span>状态是模型内部描述；输出是可观测量；输入是主动施加的量；扰动来自外界；参数决定模型特性。它们可能数值相同，但概念不能混用。</span></div>
        <h3 className="subsection-title">坐标系为什么必须先统一</h3>
        <div className="two-col-grid" id="coordinate-frames">
          <div className="coordinate-card"><strong>NED 世界坐标系</strong><p>N：北向为正；E：东向为正；D：向下为正。位置、速度和外力可在世界系中表达。</p></div>
          <div className="coordinate-card"><strong>FRD 机体坐标系</strong><p>F：机头前方为正；R：机体右侧为正；D：机体下方为正。角速度、机体推力和机体系力矩在机体系中表达。</p></div>
        </div>
        <p className="panel-intro">坐标系定义决定旋转方向、重力符号、推力方向和力矩符号。公式正确但坐标约定不一致，仍然会得到错误模型。</p>
        <div className="assumption-note"><strong>本阶段的边界</strong><span>这里先定义系统语言和坐标约定，不急着推导完整动力学。下一阶段再从牛顿—欧拉方程建立四旋翼的具体物理模型。</span></div>
      </section>
      <section className="panel">
        <div className="panel-heading"><div><div className="eyebrow">NEXT STEP</div><h2>下一步：把抽象系统变成物理模型</h2></div><ArrowRight size={18} /></div>
        <p className="panel-intro">现在已经知道状态、输入、输出、扰动、参数和坐标系分别是什么。接下来从力、力矩和运动学关系出发，推导四旋翼的平动、转动与电机动态。</p>
        <Link href="/models" className="primary-link">进入阶段 02：四旋翼物理建模 <ArrowRight size={15} /></Link>
      </section>
      <KnowledgeCheckpoints stageIds={["00", "01"]} />
    </>
  );
}
