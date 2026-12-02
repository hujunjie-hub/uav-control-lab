import { MathBlock } from "@/components/math-block";
import {
  NewtonEulerWorkbench,
  QpMatrixWorkbench,
  Rk4DerivationWorkbench,
  StatisticsDerivationWorkbench,
  ZohDerivationWorkbench,
} from "@/components/derivation-workbenches";

const modelCode = "https://github.com/hujunjie-hub/uav-control-lab/blob/main/backend/app/routers/quadrotor.py";
const discretizationCode = "https://github.com/hujunjie-hub/uav-control-lab/blob/main/backend/app/routers/discretization.py";
const mpcCode = "https://github.com/hujunjie-hub/uav-control-lab/blob/main/backend/app/routers/mpc.py";
const nmpcCode = "https://github.com/hujunjie-hub/uav-control-lab/blob/main/backend/app/routers/nmpc.py";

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


export function Rk4DerivationLesson() {
  return (
    <section className="panel derivation-lesson" id="rk4-derivation">
      <div className="panel-heading">
        <div><div className="eyebrow">05 / RUNGE–KUTTA FOURTH ORDER</div><h2>从泰勒展开到 RK4：四次斜率为什么这样组合？</h2></div>
        <span className="tiny-tag">4 stages · 4th order</span>
      </div>
      <p className="panel-intro">RK4 要解决的不是“多算几次斜率”这么简单，而是：只知道微分方程和当前状态，怎样构造一个离散更新，使它在有限步长下仍能高精度逼近连续轨迹。</p>

      <h3 className="subsection-title">一、先明确数值积分要逼近什么</h3>
      <MathBlock label="一般非线性连续状态方程" formula={"\\dot{\\mathbf{x}}(t)=f(\\mathbf{x}(t),\\mathbf{u}(t),t)"} note="x 是状态向量；f 是连续模型给出的状态变化率；u 是输入；t 是连续时间。RK4 不改变 f 的物理模型，只近似求出一个时间步之后的状态。" trace={{
        prerequisites: [{ label: "连续状态空间模型", href: "/dynamics#state-space-model" }, { label: "微分与积分基础", href: "/foundations#mathematical-tools" }],
        variables: [{ label: "状态 x", href: "/reference#variable-x" }, { label: "控制输入 u", href: "/reference#variable-u" }, { label: "右端函数 f", href: "/reference#variable-rhs" }],
        modelSource: { label: "四旋翼连续状态导数", href: "https://github.com/hujunjie-hub/uav-control-lab/blob/main/backend/app/routers/quadrotor.py" },
        experiment: { label: "四次斜率工作台", href: "#rk4-derivation-workbench" },
      }} />
      <MathBlock label="精确解在一个小时间步内的泰勒展开" formula={"\\mathbf{x}(t+h)=\\mathbf{x}(t)+h\\dot{\\mathbf{x}}(t)+\\frac{h^2}{2!}\\ddot{\\mathbf{x}}(t)+\\frac{h^3}{3!}\\mathbf{x}^{(3)}(t)+\\frac{h^4}{4!}\\mathbf{x}^{(4)}(t)+O(h^5)"} note="h 是积分步长。这个展开告诉我们：若离散更新能正确匹配到 h⁴ 项，单步局部误差就能达到 O(h⁵)。RK4 的设计目标正是让数值公式与精确解在这些低阶项上匹配。" trace={{
        variables: [{ label: "积分步长 h", href: "/reference#variable-rk-step" }, { label: "局部截断误差", href: "/reference#variable-local-error" }],
        experiment: { label: "观察步长减半后的误差", href: "#rk4-derivation-workbench" },
      }} />
      <MathBlock label="把增广状态的高阶导数改写成 F 的导数" formula={"\\begin{aligned}\\dot{\\mathbf{z}}&=\\mathbf{F}\\\\\\ddot{\\mathbf{z}}&=D\\mathbf{F}\\,\\mathbf{F}\\\\\\mathbf{z}^{(3)}&=D^2\\mathbf{F}[\\mathbf{F},\\mathbf{F}]+D\\mathbf{F}\\,D\\mathbf{F}\\,\\mathbf{F}\\\\\\mathbf{z}^{(4)}&=D^3\\mathbf{F}[\\mathbf{F},\\mathbf{F},\\mathbf{F}]+3D^2\\mathbf{F}[\\mathbf{F},D\\mathbf{F}\\,\\mathbf{F}]+D\\mathbf{F}\\,D^2\\mathbf{F}[\\mathbf{F},\\mathbf{F}]+(D\\mathbf{F})^3\\mathbf{F}\\end{aligned}"} note="D F 是增广向量场的雅可比；D²F、D³F 是二阶、三阶多线性导数；(DF)³F 表示雅可比连续作用三次。该式给出精确解泰勒展开中需要匹配的导数结构；Runge–Kutta 的 Butcher 条件就是让数值更新逐项匹配这些结构。" trace={{ variables: [{ label: "连续状态方程右端 f", href: "/reference#variable-rhs" }], experiment: { label: "查看四阶段数值斜率", href: "#rk4-derivation-workbench" } }} />

      <h3 className="subsection-title">二、先构造四个评估点，再决定如何加权</h3>
      <MathBlock label="显式 Runge–Kutta 的一般结构" formula={"\\begin{aligned}k_i&=f\\!\\left(\\mathbf{x}_k+h\\sum_{j=1}^{i-1}a_{ij}k_j,\\ \\mathbf{u}(t_k+c_i h),\\ t_k+c_i h\\right)\\\\\\mathbf{x}_{k+1}&=\\mathbf{x}_k+h\\sum_{i=1}^{s}b_i k_i\\end{aligned}"} note="aᵢⱼ 决定第 i 个阶段如何利用前面阶段预测状态；cᵢ 决定评估时刻；bᵢ 决定最终加权。这里 kᵢ 是斜率（状态/秒），不是状态增量；h 乘上加权斜率后才是状态增量。若输入在区间内零阶保持，所有阶段使用同一个 uₖ；若输入随时间变化，则应在各阶段时刻取 u(tₖ+cᵢh)。" trace={{
        variables: [{ label: "积分步长 h", href: "/reference#variable-rk-step" }, { label: "阶段斜率 kᵢ", href: "/reference#variable-rk-stage" }, { label: "Butcher 系数 aᵢⱼ、bᵢ、cᵢ", href: "/reference#variable-butcher" }],
        experiment: { label: "查看四个阶段状态和斜率", href: "#rk4-derivation-workbench" },
      }} />
      <MathBlock label="经典四阶段的 Butcher 表" formula={"\\begin{array}{c|cccc}c_i&a_{i1}&a_{i2}&a_{i3}&a_{i4}\\\\\\hline 0&0&0&0&0\\\\[2pt]\\frac12&\\frac12&0&0&0\\\\[2pt]\\frac12&0&\\frac12&0&0\\\\[2pt]1&0&0&1&0\\\\\\hline &\\frac16&\\frac13&\\frac13&\\frac16\\end{array}"} note="表的左列 cᵢ 是时间位置；中间区域是阶段之间的依赖关系；最下面一行 bᵢ 是最终权重。经典 RK4 选择两个中点阶段和一个终点阶段。不同 RK 方法可以有不同 Butcher 表；这里推导的是经典四阶段 RK4。" trace={{
        variables: [{ label: "Butcher 系数", href: "/reference#variable-butcher" }],
        experiment: { label: "逐行查看阶段预测值", href: "#rk4-derivation-workbench" },
      }} />
      <MathBlock label="把阶段位置写成 c 与 A_RK c" formula={"\\mathbf{c}=\\begin{bmatrix}0\\\\\\frac12\\\\\\frac12\\\\1\\end{bmatrix},\\qquad A_{\\mathrm{RK}}\\mathbf{c}=\\begin{bmatrix}0\\\\0\\\\\\frac14\\\\\\frac12\\end{bmatrix}"} note="c 表示各阶段在时间轴上的位置；A_RK 是 Butcher 阶段系数矩阵，不是连续系统状态矩阵 A。A_RK c 表示各阶段预测状态中已经包含的前序斜率时间权重。它决定了 k₃、k₄ 的状态预测不是简单地把同一个斜率重复使用。" />

      <h3 className="subsection-title">三、权重 1、2、2、1 从哪里来？</h3>
      <p className="panel-intro">将一般 Runge–Kutta 更新式代入精确解的泰勒展开，并逐项匹配 h、h²、h³、h⁴ 的系数，会得到四阶精度条件。对上面的阶段结构，先用其中四个条件求出 b，再检查其余四个条件是否成立。</p>
      <MathBlock label="四阶精度条件：先求解权重的四个方程" formula={"\\begin{cases}b_1+b_2+b_3+b_4=1\\\\[2pt]\\frac12b_2+\\frac12b_3+b_4=\\frac12\\\\[2pt]\\frac14b_2+\\frac14b_3+b_4=\\frac13\\\\[2pt]\\frac14b_3+\\frac12b_4=\\frac16\\end{cases}"} note="四个方程分别来自一阶条件 bᵀ1=1、二阶条件 bᵀc=1/2，以及三阶的两个条件 bᵀc²=1/3、bᵀA_RK c=1/6；A_RK 是 Butcher 阶段系数矩阵，不是连续模型的状态矩阵 A。它们是泰勒系数匹配条件，不是人为规定的平均比例。" />
      <MathBlock label="逐步解出四个权重" formula={"\\begin{aligned}\\text{第二式}-\\text{第三式}:&\\quad b_2+b_3=\\frac23\\\\\\text{代入第二式}:&\\quad b_4=\\frac16\\\\\\text{代入第四式}:&\\quad b_3=\\frac13\\\\\\text{回代第一式}:&\\quad b_2=\\frac13,\\quad b_1=\\frac16\\end{aligned}"} note="因此 b=[1/6, 1/3, 1/3, 1/6]ᵀ。乘以 6 后就是熟悉的 1:2:2:1。这个结果依赖前面选定的阶段位置和依赖结构，并不是所有四阶 Runge–Kutta 方法都必须采用同一组权重。" />
      <MathBlock label="再检查剩余四个四阶条件" formula={"\\begin{aligned}\\mathbf{b}^T\\mathbf{c}^{\\circ3}&=\\frac14,&\\quad \\mathbf{b}^TC A_{\\mathrm{RK}}\\mathbf{c}&=\\frac18\\\\\\mathbf{b}^TA_{\\mathrm{RK}}\\mathbf{c}^{\\circ2}&=\\frac1{12},&\\quad \\mathbf{b}^TA_{\\mathrm{RK}}^2\\mathbf{c}&=\\frac1{24}\\end{aligned}"} note="C=diag(c)，A_RK 是 Butcher 系数矩阵（不是连续状态矩阵 A），c^{∘r} 表示逐元素 r 次幂。四个检查值都与精确解泰勒展开对应的系数一致；因此该 Butcher 表满足完整的四阶条件，而不只是满足前面用于求 b 的四个方程。" />

      <h3 className="subsection-title">四、得到经典 RK4 的完整计算式</h3>
      <MathBlock label="四个阶段的斜率" formula={"\\begin{aligned}k_1&=f(\\mathbf{x}_k,\\mathbf{u}_k,t_k)\\\\k_2&=f(\\mathbf{x}_k+\\frac h2k_1,\\mathbf{u}_k,t_k+\\frac h2)\\\\k_3&=f(\\mathbf{x}_k+\\frac h2k_2,\\mathbf{u}_k,t_k+\\frac h2)\\\\k_4&=f(\\mathbf{x}_k+h k_3,\\mathbf{u}_k,t_k+h)\\end{aligned}"} note="k₁ 在真实起点计算；k₂ 用 k₁ 预测半步状态；k₃ 用更新后的 k₂ 再预测半步状态；k₄ 用 k₃ 预测整步终点。每个 k 都重新调用原始连续模型 f。" trace={{
        variables: [{ label: "状态 x", href: "/reference#variable-x" }, { label: "输入 u", href: "/reference#variable-u" }, { label: "积分步长 h", href: "/reference#variable-rk-step" }, { label: "阶段斜率 kᵢ", href: "/reference#variable-rk-stage" }],
        modelSource: { label: "四旋翼 RK4 实现", href: "https://github.com/hujunjie-hub/uav-control-lab/blob/main/backend/app/routers/quadrotor.py" },
        experiment: { label: "查看 k₁ 至 k₄ 的数值", href: "#rk4-derivation-workbench" },
      }} />
      <MathBlock label="按 1:2:2:1 加权更新状态" formula={"\\boxed{\\mathbf{x}_{k+1}=\\mathbf{x}_k+\\frac h6(k_1+2k_2+2k_3+k_4)}"} note="四个斜率先按权重求平均，再乘以积分步长 h，得到状态增量。注意：k₂ 与 k₃ 的时间都在半步，但状态预测不同，因此它们提供的是两个不同的中点斜率。" trace={{
        variables: [{ label: "积分步长 h", href: "/reference#variable-rk-step" }, { label: "阶段斜率 kᵢ", href: "/reference#variable-rk-stage" }],
        modelSource: { label: "四旋翼 RK4 更新", href: "https://github.com/hujunjie-hub/uav-control-lab/blob/main/backend/app/routers/quadrotor.py" },
        experiment: { label: "查看加权状态增量", href: "#rk4-derivation-workbench" },
      }} />

      <h3 className="subsection-title">五、四阶精度意味着什么？</h3>
      <MathBlock label="局部截断误差与全局误差" formula={"e_{\\mathrm{local}}=O(h^5),\\qquad e_{\\mathrm{global}}=O(h^4)"} note="局部误差指从精确初始状态出发，只做一个积分步产生的误差；全局误差指在固定总时间内连续推进许多步后累计的误差。这里假设 f 足够光滑且数值解处于方法的稳定工作范围。" trace={{
        variables: [{ label: "局部截断误差", href: "/reference#variable-local-error" }, { label: "全局误差", href: "/reference#variable-global-error" }, { label: "积分步长 h", href: "/reference#variable-rk-step" }],
        experiment: { label: "比较 M 与 2M 的收敛阶", href: "#rk4-derivation-workbench" },
      }} />
      <MathBlock label="步长减半时的误差缩放" formula={"\\frac{e_{\\mathrm{global}}(h)}{e_{\\mathrm{global}}(h/2)}\\approx 2^4=16"} note="在渐近收敛区间内，把步长减半，RK4 全局误差约缩小到原来的 1/16。代价是积分步数翻倍，每步需要四次右端函数求值，因此总模型求值次数约翻倍。" />
      <MathBlock label="工作台使用的一维非线性平动模型" formula={"\\dot x=v,\\qquad m\\dot v=F-c_d v\\sqrt{v^2+v_{\\mathrm{reg}}^2}"} note="x 是沿单一轴的位置，v 是该轴速度，m 是等效质量，F 是恒定合外力，c_d 是二次阻力系数；v_reg=0.02 m/s 是固定的小速度正则化量，使零速附近的阻力函数足够光滑，便于观察经典 RK4 的四阶收敛。该模型是数值教学例子，不是完整四旋翼模型。" trace={{ variables: [{ label: "质量 m", href: "/reference#variable-mass" }, { label: "力 F", href: "/reference#variable-force" }, { label: "位置 x", href: "/reference#variable-x" }, { label: "速度 v", href: "/reference#variable-velocity" }, { label: "二次阻力系数 c_d", href: "/reference#variable-quadratic-drag" }, { label: "速度正则化量 v_reg", href: "/reference#variable-velocity-regularizer" }], experiment: { label: "运行非线性积分对比", href: "#rk4-derivation-workbench" } }} />
      <div id="rk4-derivation-workbench"><Rk4DerivationWorkbench /></div>

      <h3 className="subsection-title">六、RK4 如何进入四旋翼 NMPC？</h3>
      <MathBlock label="一个控制区间内的 RK4 离散状态转移" formula={"h=\\frac{T_s}{M},\\qquad \\mathbf{x}_{k+1}=F_{\\mathrm{RK4}}(\\mathbf{x}_k,\\mathbf{u}_k;\\boldsymbol\\theta,T_s)"} note="Tₛ 是控制采样周期；M 是一个控制周期内的积分子步数；θ 包含质量、惯量、推力系数、电机时间常数等模型参数。当前项目 NMPC 后端使用 M=1，即每个控制区间执行一次 RK4；工作台允许增大 M 观察数值精度变化。" trace={{
        prerequisites: [{ label: "牛顿—欧拉四旋翼动力学", href: "/models#newton-euler-model" }],
        variables: [{ label: "采样周期 Tₛ", href: "/reference#variable-ts" }, { label: "积分子步数 M", href: "/reference#variable-rk-substeps" }, { label: "模型参数 θ", href: "/reference#variable-theta" }],
        modelSource: { label: "NMPC 多重打靶实现", href: nmpcCode },
        experiment: { label: "进入 NMPC 求解工作台", href: "/mpc#rk4-nmpc-connection" },
      }} />
      <MathBlock label="多重打靶把 RK4 映射变成动力学等式约束" formula={"\\mathbf{X}_{i+1}-F_{\\mathrm{RK4}}(\\mathbf{X}_i,\\mathbf{U}_i;\\boldsymbol\\theta,T_s)=0"} note="优化器的决策变量是预测节点状态 Xᵢ 和控制输入 Uᵢ；k₁ 至 k₄ 是每次评估状态转移函数时内部重新计算的中间斜率，不是额外的控制变量。SLSQP 反复评估这些动力学等式，并据此调整状态与电机控制序列。" trace={{
        prerequisites: [{ label: "NMPC 非线性优化结构", href: "/mpc#nonlinear-mpc" }],
        variables: [{ label: "状态 x", href: "/reference#variable-x" }, { label: "控制输入 u", href: "/reference#variable-u" }, { label: "阶段斜率 kᵢ", href: "/reference#variable-rk-stage" }],
        modelSource: { label: "NMPC 动力学等式约束", href: nmpcCode },
        experiment: { label: "观察 NMPC 预测和约束残差", href: "/mpc#rk4-nmpc-connection" },
      }} />
      <div className="assumption-note"><strong>项目实现中的两个工程细节</strong><span>第一，四个阶段在同一个控制区间内使用相同电机指令；如果指令在区间中途发生跳变，仿真器会在跳变时刻切开积分区间，避免一个 RK4 步跨过不连续输入。第二，四元数在 RK4 更新后会做单位化，维持姿态表示的单位范数；这是模型实现的几何约束处理，不是第五个 RK 阶段。</span></div>
      <div className="assumption-note"><strong>适用边界</strong><span>经典 RK4 是显式方法，不是对任意刚性系统都稳定。电机时间常数、采样周期和姿态动力学的快慢尺度差异较大时，需要通过步长收敛与稳定性检查决定是否增加子步，或评估隐式积分方法。数值积分精度提高也不会自动消除物理模型误差。</span></div>
    </section>
  );
}
