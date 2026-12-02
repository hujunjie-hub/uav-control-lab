import Link from "next/link";
import { ArrowRight, BookOpen, Compass, Sigma } from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { MathBlock } from "@/components/math-block";
import { LearningContext } from "@/components/learning-context";

export default function FoundationsPage() {
  return (
    <>
      <PageHeading
        eyebrow="FOUNDATIONS / MATHEMATICS & SYSTEMS"
        title="基础理论：数学工具与系统描述"
        description="先建立统一的数学语言和系统抽象方法，再进入四旋翼动力学、系统辨识、离散化与预测控制。这里讲清后续所有章节反复使用的基础概念。"
      />
      <LearningContext
        position="阶段 00–01 · 系统基础"
        prerequisite="无；数学内容可按需回看"
        outcome="能明确系统边界，并正确解释状态、输入、输出、扰动、参数和坐标系"
        nextLabel="四旋翼物理建模"
        nextHref="/models"
      />

      <section className="panel" id="mathematical-tools">
        <div className="panel-heading">
          <div><div className="eyebrow">00 / MATHEMATICAL LANGUAGE</div><h2>一、后续课程需要哪些数学工具</h2></div>
          <Sigma size={19} />
        </div>
        <p className="panel-intro">不要求先学完所有高等数学。只需要在遇到对应模型时，知道数学工具表达什么、为什么需要它，以及它在算法中承担什么作用。</p>
        <div className="two-col-grid">
          <div>
            <MathBlock label="向量：把同一时刻的多个状态放在一起" formula={String.raw`\mathbf{x}=\begin{bmatrix}p_N& p_E& p_D& v_N& v_E& v_D\end{bmatrix}^{T}`} note="向量不是一个新的物理量，而是把多个有明确单位和坐标含义的分量按固定顺序组织起来。改变排列顺序，就必须同步改变模型矩阵和变量定义。" />
            <MathBlock label="矩阵：描述状态之间如何耦合" formula={String.raw`\dot{\mathbf{x}}=A\mathbf{x}+B\mathbf{u}`} note="A 描述状态对状态变化率的影响，B 描述输入对状态变化率的影响。矩阵元素的单位由对应行、列变量的单位决定。" />
          </div>
          <div>
            <MathBlock label="导数：某个量此刻变化得有多快" formula={String.raw`\dot{x}(t)=\frac{dx(t)}{dt}`} note="位置对时间求导得到速度，速度对时间求导得到加速度。动力学方程通常描述状态的变化率，而不是直接描述最终位置。" />
            <MathBlock label="微分方程：用变化率定义系统如何演化" formula={String.raw`\dot{\mathbf{x}}(t)=f(\mathbf{x}(t),\mathbf{u}(t),t)`} note="给定初始状态和输入后，求解微分方程就能得到状态随时间变化的轨迹。这是连续时间物理模型的基本形式。" />
          </div>
        </div>
        <div className="concept-grid">
          <div><span className="concept-number">A</span><h3>线性代数</h3><p>用于组织状态、输入、坐标变换、线性化模型和 QP 矩阵。</p></div>
          <div><span className="concept-number">B</span><h3>微积分与微分方程</h3><p>用于描述位置、速度、姿态和电机状态如何随时间变化。</p></div>
          <div><span className="concept-number">C</span><h3>概率与统计</h3><p>用于理解噪声、参数估计、不确定度、残差和独立验证。</p></div>
          <div><span className="concept-number">D</span><h3>最优化</h3><p>用于在目标与约束之间寻找最合适的控制序列。</p></div>
        </div>
      </section>

      <section className="panel" id="system-description">
        <div className="panel-heading">
          <div><div className="eyebrow">01 / SYSTEM ABSTRACTION</div><h2>二、先把一个物理对象描述清楚</h2></div>
          <Compass size={19} />
        </div>
        <p className="panel-intro">无论研究的是电机、四旋翼还是一维小车，都先回答六个问题：研究对象是什么、内部状态是什么、外部输入是什么、能测量什么、有哪些扰动、哪些参数未知。</p>
        <div className="flow-strip">
          {["控制输入 u", "物理系统", "内部状态 x", "可测输出 y"].map((item, index) => (
            <div className="flow-step" key={item}><span>0{index + 1}</span><strong>{item}</strong>{index < 3 && <b>→</b>}</div>
          ))}
        </div>
        <MathBlock label="连续时间状态方程" formula={String.raw`\dot{\mathbf{x}}(t)=f(\mathbf{x}(t),\mathbf{u}(t),\mathbf{d}(t);\boldsymbol\theta)`} note="x：状态；u：控制输入；d：外部扰动；θ：质量、惯量、阻尼等模型参数；f：描述状态变化率的动力学关系。每个向量分量都必须注明单位、坐标系和排列顺序。" />
        <MathBlock label="离散测量方程" formula={String.raw`\mathbf{y}_k=h(\mathbf{x}_k)+\mathbf{v}_k`} note="y：传感器或实验数据给出的测量；h：状态到测量的映射；v：测量噪声。测量值不一定等于真实状态。" />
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
        <div className="two-col-grid">
          <div className="coordinate-card"><strong>NED 世界坐标系</strong><p>N：北向为正；E：东向为正；D：向下为正。位置、速度和外力可在世界系中表达。</p></div>
          <div className="coordinate-card"><strong>FRD 机体坐标系</strong><p>F：机头前方为正；R：机体右侧为正；D：机体下方为正。角速度、机体推力和机体系力矩在机体系中表达。</p></div>
        </div>
        <p className="panel-intro">坐标系定义决定旋转方向、重力符号、推力方向和力矩符号。公式正确但坐标约定不一致，仍然会得到错误模型。</p>
      </section>

      <section className="panel" id="dynamic-response">
        <div className="panel-heading">
          <div><div className="eyebrow">03 / DYNAMIC RESPONSE</div><h2>三、从微分方程理解系统响应</h2></div>
          <BookOpen size={19} />
        </div>
        <p className="panel-intro">先用一阶系统理解时间常数。它是后续电机模型、系统辨识和离散化都会遇到的典型动态结构。</p>
        <MathBlock label="一阶系统连续模型" formula={String.raw`\dot{x}(t)=-\frac{1}{\tau}x(t)+\frac{K}{\tau}u(t)`} note="x：系统状态；u：输入；K：静态增益；τ：时间常数（s）。假设 K、τ 为正，输入在观察区间内保持常值。" />
        <MathBlock label="输入从 0 跳变为常值 u₀，且初始状态为 0" formula={String.raw`x(t)=Ku_0\left(1-e^{-t/\tau}\right)`} note="稳态值为 Ku₀；指数项描述系统逐渐接近稳态的速度。时间常数越大，响应越慢。" />
        <div className="numeric-example">
          <div><span className="eyebrow">NUMERICAL EXAMPLE</span><h3>时间常数为什么对应 63.2%</h3><p>取 K = 2、u₀ = 1、τ = 0.5 s。稳态值为 2；在 t = τ = 0.5 s 时，状态达到约 1.264。</p></div>
          <MathBlock label="代入 t = τ" formula={String.raw`\frac{x(\tau)}{Ku_0}=1-e^{-1}\approx0.6321`} note="也就是经过一个时间常数，系统完成约 63.2% 的总变化量；它不是经验猜测，而是指数响应公式直接代入 t = τ 的结果。" />
        </div>
        <MathBlock label="线性化：在某个工作点附近近似非线性模型" formula={String.raw`\delta\dot{\mathbf{x}}\approx A\,\delta\mathbf{x}+B\,\delta\mathbf{u},\quad A=\left.\frac{\partial f}{\partial\mathbf{x}}\right|_{\bar{x},\bar{u}},\quad B=\left.\frac{\partial f}{\partial\mathbf{u}}\right|_{\bar{x},\bar{u}}`} note="A、B 是动力学函数 f 对状态和输入的雅可比矩阵，在平衡点或指定工作点处计算。线性化只在该工作点附近近似有效；偏离越大，近似误差通常越明显。" />
        <div className="assumption-note"><strong>这一步为什么重要</strong><span>物理建模给出一般非线性关系；局部线性化把它转成线性状态空间模型，便于分析稳定性、设计线性控制器和构造线性 MPC。若工作范围很大或非线性显著，则需要考虑 NMPC。</span></div>
      </section>

      <section className="panel">
        <div className="panel-heading"><div><div className="eyebrow">NEXT IN THE LEARNING PATH</div><h2>接下来按什么顺序学习</h2></div></div>
        <div className="next-learning-grid">
          <Link href="/models"><strong>02 · 四旋翼物理建模</strong><span>从牛顿—欧拉方程建立连续时间模型</span><ArrowRight size={15} /></Link>
          <Link href="/identification"><strong>04 · 系统辨识</strong><span>用激励和测量数据估计未知参数</span><ArrowRight size={15} /></Link>
          <Link href="/discretization"><strong>05 · 连续系统离散化</strong><span>得到数字控制和预测需要的离散模型</span><ArrowRight size={15} /></Link>
          <Link href="/mpc"><strong>06–08 · 优化、MPC 与 NMPC</strong><span>从约束优化走到预测控制算法</span><ArrowRight size={15} /></Link>
        </div>
      </section>
    </>
  );
}
