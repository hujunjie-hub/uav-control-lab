import { MathBlock } from "@/components/math-block";
import {
  NewtonEulerWorkbench,
  QpMatrixWorkbench,
  StatisticsDerivationWorkbench,
  ZohDerivationWorkbench,
} from "@/components/derivation-workbenches";

const modelCode = "https://github.com/hujunjie-hub/uav-control-lab/blob/main/backend/app/routers/quadrotor.py";
const discretizationCode = "https://github.com/hujunjie-hub/uav-control-lab/blob/main/backend/app/routers/discretization.py";
const mpcCode = "https://github.com/hujunjie-hub/uav-control-lab/blob/main/backend/app/routers/mpc.py";

export function NewtonEulerLesson() {
  return (
    <section className="panel derivation-lesson" id="newton-euler-model">
      <div className="panel-heading">
        <div><div className="eyebrow">02 / NEWTON–EULER DERIVATION</div><h2>从牛顿—欧拉方程建立四旋翼动力学</h2></div>
        <span className="tiny-tag">连续时间 · 17 状态</span>
      </div>
      <p className="panel-intro">先分别建立平动与转动方程，再组合成状态空间。符号约定与六自由度仿真器一致：NED 世界系、FRD 机体系、四元数表示机体到 NED 的姿态。</p>
      <h3 className="subsection-title">一、平动：从牛顿第二定律到 NED 加速度</h3>
      <MathBlock label="牛顿第二定律（在惯性 NED 世界系表达）" formula={"m\\dot{\\mathbf v}^{\\,n}=\\sum\\mathbf F^{\\,n}"} note="m：质量（kg）；vⁿ=[vN,vE,vD]ᵀ：NED 速度（m/s）；点号表示对时间求导；ΣFⁿ：统一转换到 NED 的合力（N）。" trace={{
        prerequisites: [{ label: "状态、输入与系统边界", href: "/foundations#system-description" }, { label: "NED / FRD 坐标约定", href: "/foundations#coordinate-frames" }],
        variables: [{ label: "质量 m", href: "/reference#variable-mass" }, { label: "状态 x", href: "/reference#variable-x" }, { label: "力 F", href: "/reference#variable-force" }],
        modelSource: { label: "六自由度模型实现", href: modelCode }, experiment: { label: "逐项计算工作台", href: "#newton-euler-workbench" },
      }} />
      <MathBlock label="把各项力放到同一坐标系" formula={"m\\dot{\\mathbf v}^{\\,n}=R_b^n\\begin{bmatrix}0\\\\0\\\\-T\\end{bmatrix}+m\\begin{bmatrix}0\\\\0\\\\g\\end{bmatrix}-c_v\\mathbf v^{\\,n}+\\mathbf F_d^{\\,n}"} note="FRD 的 z 轴向下为正，旋翼推力沿机体 −z 轴；R_b^n 把机体系向量转换到 NED。NED 重力沿 D 轴为正；c_v 是简化线性平动阻尼系数（N·s/m）；F_dⁿ 是外部 NED 扰动力。" trace={{
        prerequisites: [{ label: "旋转矩阵与姿态表示", href: "/foundations#coordinate-frames" }],
        variables: [{ label: "质量 m", href: "/reference#variable-mass" }, { label: "总推力 T", href: "/reference#variable-thrust" }, { label: "平动阻尼 c_v", href: "/reference#variable-linear-drag" }, { label: "旋转矩阵 R_b^n", href: "/reference#variable-rotation" }, { label: "重力 gⁿ", href: "/reference#variable-gravity" }, { label: "力 F", href: "/reference#variable-force" }],
        modelSource: { label: "仿真器平动状态导数", href: modelCode }, experiment: { label: "改变姿态与外力", href: "#newton-euler-workbench" },
      }} />
      <MathBlock label="整理为加速度方程" formula={"\\dot{\\mathbf v}^{\\,n}=\\begin{bmatrix}0\\\\0\\\\g\\end{bmatrix}-\\frac{T}{m}R_b^n\\mathbf e_3-\\frac{c_v}{m}\\mathbf v^{\\,n}+\\frac{1}{m}\\mathbf F_d^{\\,n},\\quad \\mathbf e_3=\\begin{bmatrix}0\\\\0\\\\1\\end{bmatrix}"} note="每一项单位都是 m/s²。悬停且姿态水平、无外力和速度时，T=mg，推力项与重力项抵消；倾斜后推力投影产生水平加速度，同时减少垂直方向的支撑分量。" />

      <h3 className="subsection-title">二、转动：从角动量定理到欧拉刚体方程</h3>
      <MathBlock label="机体系角动量" formula={"\\mathbf H^b=I\\boldsymbol\\omega^b"} note="Hᵇ：FRD 机体系角动量（kg·m²/s）；I：机体系转动惯量矩阵（kg·m²）；ωᵇ=[p,q,r]ᵀ：机体系角速度（rad/s）。本项目采用对角惯量近似 I=diag(Iₓ,Iᵧ,I_z)。" trace={{
        prerequisites: [{ label: "向量与矩阵", href: "/foundations#mathematical-tools" }, { label: "机体坐标系", href: "/foundations#coordinate-frames" }],
        variables: [{ label: "惯量矩阵 I", href: "/reference#variable-inertia" }, { label: "角速度 ω", href: "/reference#variable-omega" }],
        modelSource: { label: "六自由度模型实现", href: modelCode }, experiment: { label: "惯量与角速度交互实验", href: "#newton-euler-workbench" },
      }} />
      <MathBlock label="旋转坐标系中的角动量变化率" formula={"\\boldsymbol\\tau^b=\\left.\\frac{d\\mathbf H}{dt}\\right|_n=\\left.\\frac{d\\mathbf H}{dt}\\right|_b+\\boldsymbol\\omega^b\\times\\mathbf H^b=I\\dot{\\boldsymbol\\omega}^b+\\boldsymbol\\omega^b\\times(I\\boldsymbol\\omega^b)"} note="惯性系中的角动量导数，等于机体系导数加上坐标系自身旋转产生的 ω×H 项。刚体在机体系中 I 固定，因此机体系导数为 Iω̇。" trace={{
        prerequisites: [{ label: "向量叉乘与旋转坐标系", href: "/foundations#mathematical-tools" }],
        variables: [{ label: "力矩 τ", href: "/reference#variable-torque" }, { label: "角速度 ω", href: "/reference#variable-omega" }, { label: "惯量矩阵 I", href: "/reference#variable-inertia" }],
        modelSource: { label: "角加速度计算", href: modelCode }, experiment: { label: "观察陀螺耦合项", href: "#newton-euler-workbench" },
      }} />
      <MathBlock label="求出角加速度（含模型中的线性角阻尼）" formula={"\\dot{\\boldsymbol\\omega}^b=I^{-1}\\left(\\boldsymbol\\tau^b-\\boldsymbol\\omega^b\\times(I\\boldsymbol\\omega^b)-c_\\omega\\boldsymbol\\omega^b\\right)"} note="cω：简化角阻尼系数（N·m·s/rad）。若忽略阻尼，回到经典欧拉刚体方程 Iω̇=τ−ω×(Iω)。" trace={{ variables: [{ label: "惯量矩阵 I", href: "/reference#variable-inertia" }, { label: "角速度 ω", href: "/reference#variable-omega" }, { label: "力矩 τ", href: "/reference#variable-torque" }, { label: "角阻尼 c_ω", href: "/reference#variable-angular-damping" }], modelSource: { label: "角加速度计算", href: modelCode }, experiment: { label: "观察陀螺耦合与阻尼", href: "#newton-euler-workbench" } }} />
      <MathBlock label="对角惯量下的三个分量" formula={"\\begin{aligned}I_x\\dot p&=\\tau_x-(I_z-I_y)qr-c_\\omega p\\\\I_y\\dot q&=\\tau_y-(I_x-I_z)rp-c_\\omega q\\\\I_z\\dot r&=\\tau_z-(I_y-I_x)pq-c_\\omega r\\end{aligned}"} note="p、q、r 分别是绕机体 x、y、z 轴角速度；τx、τy、τz 是对应机体系力矩。惯量差与角速度乘积形成陀螺耦合；即使外加力矩不变，改变角速度或惯量也会改变角加速度。" />

      <h3 className="subsection-title">三、把方程组织成四旋翼状态模型</h3>
      <MathBlock label="17 维状态与 4 维控制输入" formula={"\\mathbf x=\\begin{bmatrix}(\\mathbf p^n)^T&(\\mathbf v^n)^T&\\mathbf q_b^{n\\,T}&(\\boldsymbol\\omega^b)^T&\\boldsymbol\\Omega^T\\end{bmatrix}^{T},\\quad \\mathbf u=\\begin{bmatrix}u_1&u_2&u_3&u_4\\end{bmatrix}^{T}"} note="状态由 NED 位置 3、NED 速度 3、标量在前的 body-to-NED 四元数 4、FRD 角速度 3、电机角速度 4 组成，共 17 维。输入是四个 0–1 归一化目标转速指令，不是 PWM 或真实 ESC 协议。" />
      <div className="assumption-note"><strong>模型边界</strong><span>当前仿真器包含六自由度刚体动力学、X 型四电机推力/反扭矩映射、一阶电机滞后、简化平动与角阻尼；不包含旋翼陀螺力矩、地面效应、桨叶挥舞和复杂气动耦合。模型是教学软件仿真，不代表真实飞行性能。</span></div>
      <div id="newton-euler-workbench"><NewtonEulerWorkbench /></div>
    </section>
  );
}

export function StatisticsDerivationLesson() {
  return (
    <section className="panel derivation-lesson" id="arx-model">
      <div className="panel-heading">
        <div><div className="eyebrow">04 / STATISTICAL IDENTIFICATION</div><h2>从统计假设到最小二乘估计</h2></div>
        <span className="tiny-tag">OLS · Covariance · IV</span>
      </div>
      <p className="panel-intro">先明确真实状态、过程噪声和传感器测量，再把模型写成线性回归。最小二乘只负责在给定回归结构下拟合参数；参数是否无偏，还取决于噪声是否满足统计假设。</p>
      <MathBlock label="真实状态演化与传感器测量" formula={"x_{k+1}=a x_k+b u_k+c+w_k,\\quad y_k=x_k+v_k"} note="wₖ：过程噪声，进入状态演化；vₖ：测量噪声，进入传感器读数。二者应分别建模。此处 a、b、c 是离散 ARX(1,1) 教学模型参数。" trace={{
        prerequisites: [{ label: "随机模型与两类噪声", href: "/foundations#mathematical-tools" }, { label: "状态、输入与测量", href: "/foundations#system-description" }],
        variables: [{ label: "过程噪声 / 测量噪声", href: "/reference#variable-w-v" }, { label: "控制输入 u", href: "/reference#variable-u" }],
        modelSource: { label: "辨识 API 与回归实现", href: "https://github.com/hujunjie-hub/uav-control-lab/blob/main/backend/app/routers/identification.py" },
        experiment: { label: "带噪声辨识工作台", href: "#statistics-derivation-workbench" },
      }} />
      <MathBlock label="堆叠成矩阵回归" formula={"\\mathbf Y=\\Phi\\boldsymbol\\theta+\\boldsymbol\\varepsilon,\\quad \\mathbf Y=\\begin{bmatrix}y_1\\\\\\vdots\\\\y_n\\end{bmatrix},\\quad \\Phi=\\begin{bmatrix}y_0&u_0&1\\\\\\vdots&\\vdots&\\vdots\\\\y_{n-1}&u_{n-1}&1\\end{bmatrix},\\quad \\boldsymbol\\theta=\\begin{bmatrix}a\\\\b\\\\c\\end{bmatrix}"} note="Y：下一采样时刻的输出向量；Φ：回归矩阵；θ：待估参数向量；ε：回归误差。每一行把上一时刻输出、当前输入和偏置项对应到下一时刻输出。" trace={{
        prerequisites: [{ label: "向量与矩阵", href: "/foundations#mathematical-tools" }],
        variables: [{ label: "回归矩阵 Φ", href: "/reference#variable-phi" }, { label: "参数向量 θ", href: "/reference#variable-theta" }, { label: "残差 ε", href: "/reference#variable-epsilon" }],
        modelSource: { label: "ARX(1,1) 回归实现", href: "https://github.com/hujunjie-hub/uav-control-lab/blob/main/backend/app/routers/identification.py" },
        experiment: { label: "查看回归矩阵数值", href: "#statistics-derivation-workbench" },
      }} />
      <MathBlock label="最小二乘目标函数" formula={"J(\\boldsymbol\\theta)=\\frac{1}{2}\\|\\mathbf Y-\\Phi\\boldsymbol\\theta\\|_2^2"} note="选择 θ，使所有样本的平方残差之和最小。这里的 1/2 只为求导方便，不改变最优解。" />
      <MathBlock label="逐步求导并得到正规方程" formula={"\\begin{aligned}\\nabla_{\\theta}J&=-\\Phi^T(\\mathbf Y-\\Phi\\boldsymbol\\theta)\\\\\\Phi^T\\Phi\\hat{\\boldsymbol\\theta}&=\\Phi^T\\mathbf Y\\\\\\hat{\\boldsymbol\\theta}&=(\\Phi^T\\Phi)^{-1}\\Phi^T\\mathbf Y\\end{aligned}"} note="最后一行要求 Φ 满列秩。公式用于解释解析解；数值实现通常优先使用 QR 或 SVD，避免显式求逆放大病态矩阵误差。" />
      <MathBlock label="残差方差与参数协方差近似" formula={"\\hat\\sigma^2=\\frac{\\hat{\\boldsymbol\\varepsilon}^{T}\\hat{\\boldsymbol\\varepsilon}}{n-p},\\quad \\operatorname{Cov}(\\hat{\\boldsymbol\\theta})\\approx\\hat\\sigma^2(\\Phi^T\\Phi)^{-1}"} note="p 是待估参数个数；本例 p=3。该协方差公式依赖误差独立同分布、同方差、回归量外生且 Φ 满列秩等经典假设；若存在自相关或异方差，应使用相应稳健协方差估计。" trace={{
        prerequisites: [{ label: "方差、协方差与统计假设", href: "/foundations#mathematical-tools" }],
        variables: [{ label: "残差 ε", href: "/reference#variable-epsilon" }, { label: "残差平方和 RSS", href: "/reference#variable-rss" }, { label: "样本数与参数数 n,p", href: "/reference#variable-sample-count" }, { label: "残差方差 σ̂²", href: "/reference#variable-sigma2" }, { label: "回归矩阵 Φ", href: "/reference#variable-phi" }],
        modelSource: { label: "参数不确定度计算", href: "https://github.com/hujunjie-hub/uav-control-lab/blob/main/backend/app/routers/identification.py" },
        experiment: { label: "比较样本量与噪声影响", href: "#statistics-derivation-workbench" },
      }} />
      <h3 className="subsection-title">为什么测量噪声可能让 OLS 有偏</h3>
      <MathBlock label="测量值进入回归量" formula={"y_k=x_k+v_k\\quad\\Longrightarrow\\quad \\operatorname{Cov}(y_k,\\varepsilon_{k+1})\\ne 0"} note="ARX 回归把测量值 yₖ 放入 Φ；测量噪声 vₖ 因而进入解释变量。此时经典 OLS 的外生性条件可能不成立，增加样本量不保证消除误差变量偏差。" />
      <MathBlock label="工具变量 / 两阶段最小二乘的结构" formula={"\\hat\\Phi=P_Z\\Phi,\\quad P_Z=Z(Z^TZ)^{-1}Z^T,\\quad \\hat{\\theta}_{2SLS}=(\\Phi^TP_Z\\Phi)^{-1}\\Phi^TP_Z\\mathbf Y"} note="Z 是与回归误差不相关、但与内生回归量相关的工具变量矩阵。第一阶段用 Z 提取 Φ 中可由工具变量解释的部分；第二阶段用该部分估计参数。工具变量的相关性、外生性和排除限制都必须论证；第一阶段 F 统计量只是诊断，不是有效性证明。" trace={{ variables: [{ label: "工具变量与投影矩阵 Z、P_Z", href: "/reference#variable-instruments" }, { label: "参数向量 θ", href: "/reference#variable-theta" }], experiment: { label: "含噪辨识数据", href: "#statistics-derivation-workbench" } }} />
      <div id="statistics-derivation-workbench"><StatisticsDerivationWorkbench /></div>
      <div className="assumption-note"><strong>本工作台的解释边界</strong><span>交互实验使用可复现合成数据，估计的是教学 ARX 参数。图中真实状态、测量值和参数真值只对这组模拟数据成立；不能把它当作实测飞行器参数或真实数据的置信保证。</span></div>
    </section>
  );
}

export function ZohDerivationLesson() {
  return (
    <section className="panel derivation-lesson" id="zoh-derivation">
      <div className="panel-heading">
        <div><div className="eyebrow">05 / ZERO-ORDER HOLD DERIVATION</div><h2>从连续微分方程推导 ZOH 矩阵指数</h2></div>
        <span className="tiny-tag">精确采样点转移</span>
      </div>
      <p className="panel-intro">ZOH 不是数值积分器。对线性时不变连续模型，若输入在每个采样区间保持常值，可以把连续状态方程积分成精确的采样点更新式。</p>
      <MathBlock label="连续时间线性状态空间模型" formula={"\\dot{\\mathbf x}(t)=A\\mathbf x(t)+B\\mathbf u(t),\\quad t\\in[t_k,t_k+T_s)"} note="A、B 在该区间内视为常矩阵；Tₛ 是采样周期；零阶保持条件为 u(t)=uₖ。前置状态空间概念见系统响应章节。" trace={{
        prerequisites: [{ label: "连续状态空间模型", href: "/dynamics#state-space-model" }, { label: "微分方程与积分", href: "/foundations#mathematical-tools" }],
        variables: [{ label: "连续矩阵 A、B", href: "/reference#variable-a-b" }, { label: "采样周期 Tₛ", href: "/reference#variable-ts" }, { label: "输入 u", href: "/reference#variable-u" }],
        modelSource: { label: "ZOH 数值实现", href: discretizationCode }, experiment: { label: "调节采样周期", href: "#zoh-derivation-workbench" },
      }} />
      <MathBlock label="常值输入下的变参数公式" formula={"\\mathbf x(t_k+T_s)=e^{AT_s}\\mathbf x_k+\\int_0^{T_s}e^{A(T_s-\\tau)}B\\mathbf u_k\\,d\\tau"} note="第一项是初始状态在无输入作用下传播到采样末端；积分项把采样区间内每一时刻输入的影响累积到末端。指数矩阵来自齐次方程的状态转移解。" />
      <MathBlock label="变量代换得到 B_d 的标准积分形式" formula={"s=T_s-\\tau\\quad\\Longrightarrow\\quad B_d=\\int_0^{T_s}e^{As}B\\,ds"} note="当 τ 从 0 增加到 Tₛ 时，s 从 Tₛ 减少到 0；反转积分上下限后得到 0 到 Tₛ。于是离散模型为 xₖ₊₁=A_dxₖ+B_duₖ。" />
      <MathBlock label="离散状态转移矩阵" formula={"A_d=e^{AT_s},\\quad B_d=\\int_0^{T_s}e^{A\\tau}B\\,d\\tau,\\quad \\mathbf x_{k+1}=A_d\\mathbf x_k+B_d\\mathbf u_k"} note="Ad 是状态转移；Bd 是输入在一个采样周期内的累计影响。ZOH 在 LTI 模型和区间内输入保持的假设下给出精确采样点模型。" trace={{
        prerequisites: [{ label: "矩阵指数与连续状态方程", href: "/dynamics#state-space-model" }],
        variables: [{ label: "A_d、B_d", href: "/reference#variable-ad-bd" }, { label: "Tₛ", href: "/reference#variable-ts" }, { label: "状态 x", href: "/reference#variable-x" }],
        modelSource: { label: "ZOH 增广矩阵指数 API", href: discretizationCode }, experiment: { label: "查看 A_d、B_d 的数值", href: "#zoh-derivation-workbench" },
      }} />
      <MathBlock label="用增广矩阵指数一次得到 A_d 与 B_d" formula={"\\exp\\!\\left(\\begin{bmatrix}A&B\\\\0&0\\end{bmatrix}T_s\\right)=\\begin{bmatrix}A_d&B_d\\\\0&I\\end{bmatrix}"} note="把输入看成区间内常值的附加状态，其导数为零。增广系统的矩阵指数右上角块正好是输入积分项，因此工程上可通过一次矩阵指数运算同时计算 Ad 和 Bd。" />
      <h3 className="subsection-title">用双积分器把矩阵指数算到具体数字</h3>
      <MathBlock label="位置—速度双积分器" formula={"A=\\begin{bmatrix}0&1\\\\0&0\\end{bmatrix},\\quad B=\\begin{bmatrix}0\\\\1\\end{bmatrix},\\quad A^2=0"} note="状态 x=[p,v]ᵀ，输入 u 为加速度。由于 A²=0，矩阵指数级数在一次项后终止。" />
      <MathBlock label="指数展开与最终离散矩阵" formula={"\\begin{aligned}e^{AT_s}&=I+AT_s=\\begin{bmatrix}1&T_s\\\\0&1\\end{bmatrix}\\\\B_d&=\\int_0^{T_s}\\begin{bmatrix}\\tau\\\\1\\end{bmatrix}d\\tau=\\begin{bmatrix}T_s^2/2\\\\T_s\\end{bmatrix}\\end{aligned}"} note="加速度输入对位置的影响与 Tₛ²/2 成正比，对速度的影响与 Tₛ 成正比。这是后续双积分器 MPC 预测矩阵的来源。" />
      <div id="zoh-derivation-workbench"><ZohDerivationWorkbench /></div>
      <div className="assumption-note"><strong>与 RK4 的分工</strong><span>ZOH 是线性系统在零阶保持假设下的精确采样点离散化；RK4 是对一般微分方程的数值积分。二者解决的问题不同。若输入在采样区间内变化，必须明确分段输入并重新积分。</span></div>
    </section>
  );
}

export function QpDerivationLesson() {
  return (
    <section className="panel derivation-lesson" id="qp-matrix-derivation">
      <div className="panel-heading">
        <div><div className="eyebrow">06–07 / CONDENSED MPC QP</div><h2>从 MPC 代价函数完整展开 H 与 q</h2></div>
        <span className="tiny-tag">QP Condensing</span>
      </div>
      <p className="panel-intro">这一步把离散动力学、有限时域代价函数和 QP 标准形式真正接起来。下面固定采用 1/2 二次型约定，因此 H 和 q 的系数不会出现额外的 2。</p>
      <MathBlock label="堆叠 N 步预测模型" formula={"\\mathbf X=\\bar A\\mathbf x_0+\\bar B\\mathbf U"} note="X=[x₁ᵀ,…,x_Nᵀ]ᵀ 是堆叠预测状态；U=[u₀ᵀ,…,u_{N−1}ᵀ]ᵀ 是待优化控制序列；Ā、B̄ 由离散模型 Ad、Bd 和预测步长构造。" trace={{
        prerequisites: [{ label: "ZOH 离散状态方程", href: "/discretization#zoh-derivation" }, { label: "QP 优化基础", href: "/mpc#optimization-foundations" }],
        variables: [{ label: "A_d、B_d", href: "/reference#variable-ad-bd" }, { label: "预测步长 N", href: "/reference#variable-n" }, { label: "堆叠状态与控制 X、U", href: "/reference#variable-stacked-state-control" }, { label: "预测矩阵 Ā、B̄", href: "/reference#variable-prediction-matrices" }],
        modelSource: { label: "线性 MPC 预测与 QP 实现", href: mpcCode }, experiment: { label: "查看堆叠预测矩阵", href: "#qp-matrix-workbench" },
      }} />
      <MathBlock label="状态误差与控制代价" formula={"J=\\frac{1}{2}(\\mathbf X-\\mathbf X_r)^T\\bar Q(\\mathbf X-\\mathbf X_r)+\\frac{1}{2}\\mathbf U^T\\bar R\\mathbf U"} note="Q̄ 是各预测步状态权重的块对角堆叠；R̄ 是各控制步输入权重的块对角堆叠；Xr 是参考状态堆叠向量。" trace={{ variables: [{ label: "堆叠状态与控制 X、U", href: "/reference#variable-stacked-state-control" }, { label: "堆叠权重 Q̄、R̄", href: "/reference#variable-stacked-weights" }, { label: "参考状态 X_r", href: "/reference#variable-reference-stack" }], experiment: { label: "改变 Q/R 权重", href: "#qp-matrix-workbench" } }} />
      <MathBlock label="代入预测模型并定义 e₀" formula={"\\mathbf e_0=\\bar A\\mathbf x_0-\\mathbf X_r,\\quad J=\\frac{1}{2}(\\mathbf e_0+\\bar B\\mathbf U)^T\\bar Q(\\mathbf e_0+\\bar B\\mathbf U)+\\frac{1}{2}\\mathbf U^T\\bar R\\mathbf U"} note="此处把所有待优化的控制决策集中在 U 中；x₀ 和参考轨迹在当前求解时刻是已知量。" />
      <MathBlock label="逐项展开二次型" formula={"\\begin{aligned}J={}&\\frac{1}{2}\\mathbf e_0^T\\bar Q\\mathbf e_0+\\mathbf U^T\\bar B^T\\bar Q\\mathbf e_0\\\\&+\\frac{1}{2}\\mathbf U^T\\bar B^T\\bar Q\\bar B\\mathbf U+\\frac{1}{2}\\mathbf U^T\\bar R\\mathbf U\\end{aligned}"} note="交叉项原本有两个相同标量：e₀ᵀQ̄B̄U 与 UᵀB̄ᵀQ̄e₀；二者互为转置且数值相同，因此合并后系数为 1。" />
      <MathBlock label="与 QP 标准形式逐项对照" formula={"\\begin{aligned}\\min_{\\mathbf U}\\quad&\\frac{1}{2}\\mathbf U^TH\\mathbf U+\\mathbf q^T\\mathbf U\\\\H&=\\bar B^T\\bar Q\\bar B+\\bar R\\\\\\mathbf q&=\\bar B^T\\bar Q(\\bar A\\mathbf x_0-\\mathbf X_r)\\end{aligned}"} note="H 是 Hessian，决定目标曲率；q 是梯度向量，决定当前状态和参考下目标的一次项。固定线性模型、时域与权重时，H 不直接依赖 x₀ 或 Xr；q 会随 x₀、Xr 改变。 本页用 1/2 二次型；后端 OSQP 将同一未归一化代价写入标准形式，因此传入 P=2H、q_OSQP=2q。两项同时乘以正数 2 不改变最优控制序列。" trace={{
        prerequisites: [{ label: "拉格朗日与 KKT", href: "/mpc#optimization-foundations" }, { label: "堆叠预测模型", href: "/mpc#linear-mpc" }],
        variables: [{ label: "权重 Q、R、P", href: "/reference#variable-q-r-p" }, { label: "堆叠权重 Q̄、R̄", href: "/reference#variable-stacked-weights" }, { label: "参考状态 X_r", href: "/reference#variable-reference-stack" }, { label: "QP Hessian H", href: "/reference#variable-hessian" }, { label: "QP 梯度 q", href: "/reference#variable-gradient" }],
        modelSource: { label: "OSQP 线性 MPC 后端", href: mpcCode }, experiment: { label: "调节参数观察 H 与 q", href: "#qp-matrix-workbench" },
      }} />
      <div className="assumption-note"><strong>与后端实现的权重约定</strong><span>交互工作台展示两步、等权状态代价；现有后端对最后预测状态额外乘以 5。两者用于说明相同的矩阵构造过程，但数值矩阵不会完全相同。工作台同时显示 OSQP 使用的 P=2H、q=2q。</span></div>
      <MathBlock label="状态约束转换为控制序列不等式" formula={"\\begin{bmatrix}\\bar B\\\\-\\bar B\\end{bmatrix}\\mathbf U\\leq\\begin{bmatrix}\\mathbf X_{\\max}-\\bar A\\mathbf x_0\\\\-\\mathbf X_{\\min}+\\bar A\\mathbf x_0\\end{bmatrix}"} note="原约束 Xmin≤X≤Xmax，代入 X=Āx₀+B̄U 并分别整理上界、下界，得到只含决策变量 U 的线性不等式。输入上下界也可用 [I;−I]U≤[Umax;−Umin] 表示。" />
      <div className="assumption-note"><strong>凸性与可行性</strong><span>若 Q̄ 半正定且 R̄ 正定，则 H 正定，目标函数严格凸，最优控制序列唯一（若可行）。约束仍可能彼此冲突而导致不可行；H、q 的正确构造不等于约束一定有解。</span></div>
      <div id="qp-matrix-workbench"><QpMatrixWorkbench /></div>
    </section>
  );
}
