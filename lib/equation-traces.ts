import type { EquationTraceData } from "@/components/math-block";

const variable = (id: string, label: string) => ({
  label,
  href: `/reference#variable-${id}`,
});
const concept = (label: string, href: string) => ({ label, href });
const model = (label: string, path: string) => ({
  label,
  href: `https://github.com/hujunjie-hub/uav-control-lab/blob/main/${path}`,
});
const experiment = (label: string, href: string) => ({ label, href });

export const equationTraces = {
  stateVector: {
    prerequisites: [concept("向量与状态定义", "/foundations#mathematical-tools")],
    variables: [variable("x", "状态向量 x")],
    modelSource: model("四旋翼 17 状态模型", "backend/app/routers/quadrotor.py"),
    experiment: experiment("四旋翼物理模型实验", "/models#quadrotor-simulator"),
  },
  linearStateEquation: {
    prerequisites: [concept("状态与输入", "/foundations#system-description"), concept("导数与微分方程", "/foundations#mathematical-tools")],
    variables: [variable("x", "状态 x"), variable("u", "输入 u"), variable("a-b", "矩阵 A、B")],
    modelSource: model("线性 MPC 状态转移", "backend/app/routers/mpc.py"),
    experiment: experiment("线性 MPC 工作台", "/mpc#linear-mpc-workbench"),
  },
  derivative: {
    prerequisites: [concept("连续时间与变化率", "/foundations#mathematical-tools")],
    variables: [variable("x", "状态 x"), variable("time", "时间 t")],
    modelSource: model("连续动力学方程", "backend/app/routers/quadrotor.py"),
    experiment: experiment("系统响应实验", "/dynamics"),
  },
  nonlinearOde: {
    prerequisites: [concept("导数与积分", "/foundations#mathematical-tools"), concept("状态、输入与扰动", "/foundations#system-description")],
    variables: [variable("x", "状态 x"), variable("u", "输入 u"), variable("rhs", "状态方程 f")],
    modelSource: model("四旋翼连续状态导数", "backend/app/routers/quadrotor.py"),
    experiment: experiment("六自由度物理模型", "/models#quadrotor-simulator"),
  },
  stochasticModel: {
    prerequisites: [concept("概率与随机变量", "/foundations#mathematical-tools"), concept("状态与测量", "/foundations#system-description")],
    variables: [variable("x", "状态 x"), variable("u", "输入 u"), variable("w-v", "过程噪声 w 与测量噪声 v")],
    modelSource: model("含噪系统辨识实现", "backend/app/routers/identification.py"),
    experiment: experiment("带噪系统辨识实验", "/identification#arx-identification-lab"),
  },
  optimizationProblem: {
    prerequisites: [concept("向量与优化语言", "/foundations#mathematical-tools")],
    variables: [variable("decision", "决策变量 z"), variable("objective", "目标 J"), variable("constraints", "约束函数 g、h")],
    modelSource: model("约束优化与 MPC", "backend/app/routers/mpc.py"),
    experiment: experiment("约束优化基础", "/mpc#optimization-foundations"),
  },
  continuousSystem: {
    prerequisites: [concept("系统边界与变量分类", "/foundations#system-description"), concept("连续动力学", "/foundations#mathematical-tools")],
    variables: [variable("x", "状态 x"), variable("u", "输入 u"), variable("disturbance", "扰动 d"), variable("theta", "参数 θ"), variable("rhs", "动力学函数 f")],
    modelSource: model("四旋翼物理模型", "backend/app/routers/quadrotor.py"),
    experiment: experiment("物理模型实验", "/models"),
  },
  measurementEquation: {
    prerequisites: [concept("状态与测量的区别", "/foundations#system-description"), concept("测量噪声", "/foundations#mathematical-tools")],
    variables: [variable("y", "测量输出 y"), variable("measurement-map", "测量映射 h(x)"), variable("x", "真实状态 x"), variable("w-v", "测量噪声 v")],
    modelSource: model("测量数据与辨识接口", "backend/app/routers/identification.py"),
    experiment: experiment("测量噪声辨识实验", "/identification#arx-identification-lab"),
  },
  firstOrder: {
    prerequisites: [concept("微分方程与导数", "/foundations#mathematical-tools")],
    variables: [variable("x", "状态 x"), variable("static-gain", "静态增益 K"), variable("time-constant", "时间常数 τ"), variable("u", "输入 u")],
    modelSource: model("电机一阶响应模型", "backend/app/routers/identification.py"),
    experiment: experiment("系统响应章节", "/dynamics"),
  },
  firstOrderStep: {
    prerequisites: [concept("一阶系统微分方程", "/dynamics")],
    variables: [variable("x", "状态 x"), variable("static-gain", "静态增益 K"), variable("step-input", "阶跃幅值 u₀"), variable("time-constant", "时间常数 τ"), variable("time", "时间 t")],
    modelSource: model("电机一阶离散模型", "backend/app/routers/identification.py"),
    experiment: experiment("电机时间常数辨识", "/identification"),
  },
  timeConstantFraction: {
    prerequisites: [concept("一阶阶跃响应", "/dynamics")],
    variables: [variable("x", "状态 x"), variable("static-gain", "静态增益 K"), variable("step-input", "阶跃幅值 u₀"), variable("time-constant", "时间常数 τ")],
    experiment: experiment("观察一阶响应", "/dynamics"),
  },
  secondOrder: {
    prerequisites: [concept("一阶响应与微分方程", "/dynamics")],
    variables: [variable("x", "状态 x"), variable("damping-ratio", "阻尼比 ζ"), variable("natural-frequency", "自然频率 ωₙ"), variable("static-gain", "静态增益 K"), variable("u", "输入 u")],
    experiment: experiment("系统响应章节", "/dynamics"),
  },
  stateSpace: {
    prerequisites: [concept("状态、输入与输出", "/foundations#system-description")],
    variables: [variable("x", "状态 x"), variable("u", "输入 u"), variable("y", "输出 y"), variable("a-b", "状态/输入矩阵 A、B"), variable("c-d", "输出矩阵 C、D")],
    modelSource: model("状态空间与四旋翼模型", "backend/app/routers/quadrotor.py"),
    experiment: experiment("局部线性化章节", "/dynamics#state-space-model"),
  },
  nonlinearState: {
    prerequisites: [concept("非线性状态方程", "/foundations#system-description")],
    variables: [variable("x", "状态 x"), variable("u", "输入 u"), variable("rhs", "非线性函数 f")],
    modelSource: model("连续非线性动力学", "backend/app/routers/quadrotor.py"),
    experiment: experiment("四旋翼动力学实验", "/models"),
  },
  perturbation: {
    prerequisites: [concept("工作点与平衡点", "/dynamics#state-space-model")],
    variables: [variable("operating-point", "工作点 x̄、ū"), variable("delta-state", "偏差 δx、δu")],
    experiment: experiment("局部线性化章节", "/dynamics"),
  },
  localLinearization: {
    prerequisites: [concept("非线性模型与泰勒展开", "/dynamics"), concept("工作点定义", "/dynamics#state-space-model")],
    variables: [variable("delta-state", "偏差 δx、δu"), variable("a-b", "雅可比矩阵 A、B"), variable("rhs", "非线性函数 f")],
    modelSource: model("四旋翼连续状态方程", "backend/app/routers/quadrotor.py"),
    experiment: experiment("局部线性化章节", "/dynamics"),
  },
  stability: {
    prerequisites: [concept("线性状态空间模型", "/dynamics#state-space-model")],
    variables: [variable("eigenvalue", "特征值 λᵢ"), variable("a-b", "状态矩阵 A")],
    experiment: experiment("系统响应与稳定性", "/dynamics"),
  },
  arxState: {
    prerequisites: [concept("状态方程与过程噪声", "/foundations#mathematical-tools")],
    variables: [variable("x", "状态 x"), variable("u", "输入 u"), variable("arx-parameters", "ARX 参数 a、b、c"), variable("w-v", "过程噪声 w")],
    modelSource: model("ARX 参数辨识", "backend/app/routers/identification.py"),
    experiment: experiment("带噪 ARX 辨识", "/identification#arx-identification-lab"),
  },
  arxMeasurement: {
    prerequisites: [concept("状态与测量", "/foundations#system-description")],
    variables: [variable("y", "测量 y"), variable("x", "真实状态 x"), variable("w-v", "测量噪声 v")],
    modelSource: model("测量模型", "backend/app/routers/identification.py"),
    experiment: experiment("测量噪声实验", "/identification#arx-identification-lab"),
  },
  leastSquares: {
    prerequisites: [concept("向量、矩阵与统计误差", "/foundations#mathematical-tools"), concept("含噪 ARX 模型", "/identification#arx-identification-lab")],
    variables: [variable("arx-data", "回归数据 Y、Φ"), variable("theta", "参数 θ"), variable("epsilon", "残差 ε"), variable("phi", "回归矩阵 Φ")],
    modelSource: model("最小二乘与统计诊断", "backend/app/routers/identification.py"),
    experiment: experiment("最小二乘辨识工作台", "/identification#arx-identification-lab"),
  },
  motorLag: {
    prerequisites: [concept("一阶系统与 ZOH 假设", "/dynamics"), concept("采样周期", "/discretization")],
    variables: [variable("rotor-speed", "旋翼转速 Ωᵢ"), variable("alpha", "电机离散衰减系数 α_m"), variable("max-rotor-speed", "最大转速 Ωmax"), variable("ts", "采样周期 Tₛ"), variable("time-constant", "时间常数 τₘ")],
    modelSource: model("推进系统辨识模型", "backend/app/routers/identification.py"),
    experiment: experiment("推进系统参数辨识", "/identification"),
  },
  propulsionRegression: {
    prerequisites: [concept("旋翼推力与反扭矩", "/models#newton-euler-model"), concept("线性回归", "/identification")],
    variables: [variable("thrust", "总推力 T"), variable("thrust-coefficient", "推力系数 kf"), variable("torque-coefficient", "反扭矩系数 km"), variable("thrust-bias", "测量零偏"), variable("rotor-signs", "旋翼旋向 sᵢ")],
    modelSource: model("四旋翼推进参数辨识", "backend/app/routers/identification.py"),
    experiment: experiment("推进系统台架数据辨识", "/identification"),
  },
  zohContinuous: {
    prerequisites: [concept("连续状态空间模型", "/dynamics#state-space-model"), concept("微分方程", "/foundations#mathematical-tools")],
    variables: [variable("x", "状态 x"), variable("u", "输入 u"), variable("a-b", "连续矩阵 A、B")],
    modelSource: model("ZOH 矩阵指数实现", "backend/app/routers/discretization.py"),
    experiment: experiment("ZOH 离散化工作台", "/discretization#discretization-lab"),
  },
  zohDiscrete: {
    prerequisites: [concept("ZOH 变参数公式", "/discretization#zoh-derivation")],
    variables: [variable("ad-bd", "离散矩阵 Ad、Bd"), variable("ts", "采样周期 Tₛ")],
    modelSource: model("ZOH 离散化实现", "backend/app/routers/discretization.py"),
    experiment: experiment("观察 Ad、Bd", "/discretization#discretization-lab"),
  },
  zohAugmented: {
    prerequisites: [concept("矩阵指数与输入积分项", "/discretization#zoh-derivation")],
    variables: [variable("a-b", "连续矩阵 A、B"), variable("ad-bd", "离散矩阵 Ad、Bd"), variable("ts", "采样周期 Tₛ")],
    modelSource: model("增广矩阵指数", "backend/app/routers/discretization.py"),
    experiment: experiment("增广矩阵指数工作台", "/discretization#discretization-lab"),
  },
  rk4General: {
    prerequisites: [concept("连续状态方程", "/dynamics#state-space-model"), concept("积分步长", "/foundations#mathematical-tools")],
    variables: [variable("x", "状态 x"), variable("rk-step", "积分步长 h"), variable("rk-stage", "阶段斜率 kᵢ"), variable("butcher", "Butcher 系数")],
    modelSource: model("四旋翼 RK4 实现", "backend/app/routers/quadrotor.py"),
    experiment: experiment("RK4 四阶段推导", "/discretization#rk4-derivation"),
  },
  constrainedScalar: {
    prerequisites: [concept("目标函数与可行域", "/foundations#mathematical-tools")],
    variables: [variable("decision", "决策变量 x"), variable("objective", "目标函数 J"), variable("constraints", "约束 g")],
    experiment: experiment("约束优化基础", "/mpc#optimization-foundations"),
  },
  lagrangeFunction: {
    prerequisites: [concept("不等式约束与可行域", "/mpc#optimization-foundations")],
    variables: [variable("decision", "决策变量 x"), variable("objective", "目标 J"), variable("constraints", "约束 g"), variable("lagrange-multiplier", "拉格朗日乘子 λ")],
    experiment: experiment("拉格朗日乘子例题", "/mpc#optimization-foundations"),
  },
  kktConditions: {
    prerequisites: [concept("拉格朗日函数", "/mpc#optimization-foundations")],
    variables: [variable("decision", "决策变量 x"), variable("lagrange-multiplier", "乘子 λ"), variable("constraints", "约束 g")],
    experiment: experiment("KKT 条件例题", "/mpc#optimization-foundations"),
  },
  constrainedSolution: {
    prerequisites: [concept("KKT 四组条件", "/mpc#optimization-foundations")],
    variables: [variable("decision", "最优变量 x*"), variable("lagrange-multiplier", "最优乘子 λ*")],
    experiment: experiment("约束最优解例题", "/mpc#optimization-foundations"),
  },
  qpStandard: {
    prerequisites: [concept("KKT 最优性条件", "/mpc#optimization-foundations")],
    variables: [variable("decision", "决策向量 z"), variable("hessian", "Hessian H"), variable("gradient", "线性项 q"), variable("qp-constraints", "QP 约束矩阵与边界")],
    modelSource: model("QP 求解器接口", "backend/app/routers/mpc.py"),
    experiment: experiment("QP 标准形式", "/mpc#optimization-foundations"),
  },
  discreteStep: {
    prerequisites: [concept("ZOH 离散状态空间", "/discretization#zoh-derivation")],
    variables: [variable("x", "状态 xₖ"), variable("ad-bd", "离散矩阵 Ad、Bd"), variable("u", "输入 uₖ")],
    modelSource: model("线性 MPC 预测模型", "backend/app/routers/mpc.py"),
    experiment: experiment("线性 MPC 预测", "/mpc#linear-mpc"),
  },
  twoStepPrediction: {
    prerequisites: [concept("单步离散状态方程", "/mpc#linear-mpc")],
    variables: [variable("x", "状态 xₖ"), variable("ad-bd", "离散矩阵 Ad、Bd"), variable("u", "控制输入 uₖ")],
    experiment: experiment("两步预测展开", "/mpc#linear-mpc"),
  },
  stackedPrediction: {
    prerequisites: [concept("N 步递推展开", "/mpc#linear-mpc")],
    variables: [variable("stacked-state-control", "堆叠状态 X 与控制 U"), variable("prediction-matrices", "预测矩阵 Ā、B̄"), variable("n", "预测步数 N")],
    modelSource: model("Condensed MPC 预测矩阵", "backend/app/routers/mpc.py"),
    experiment: experiment("堆叠预测矩阵", "/mpc#linear-mpc-workbench"),
  },
  condensedQp: {
    prerequisites: [concept("堆叠预测关系", "/mpc#linear-mpc"), concept("QP 标准形式", "/mpc#optimization-foundations")],
    variables: [variable("stacked-state-control", "控制序列 U"), variable("hessian", "Hessian H"), variable("gradient", "梯度 q"), variable("qp-constraints", "约束矩阵 G、h")],
    modelSource: model("线性 MPC QP 组装", "backend/app/routers/mpc.py"),
    experiment: experiment("MPC H/q 工作台", "/mpc#linear-mpc-workbench"),
  },
  mpcCost: {
    prerequisites: [concept("N 步预测模型", "/mpc#linear-mpc"), concept("二次型代价", "/mpc#optimization-foundations")],
    variables: [variable("q-r-p", "权重 Q、R、P"), variable("n", "预测步数 N"), variable("reference-stack", "参考状态 r"), variable("stacked-state-control", "状态 X 与输入 U")],
    experiment: experiment("代价函数权重实验", "/mpc#linear-mpc-workbench"),
  },
  mpcConstraints: {
    prerequisites: [concept("离散状态方程", "/discretization"), concept("约束集合", "/mpc#optimization-foundations")],
    variables: [variable("constraint-sets", "状态集 𝒳 与输入集 𝒰"), variable("x", "状态 x"), variable("u", "输入 u"), variable("ad-bd", "离散矩阵 Ad、Bd")],
    modelSource: model("MPC 状态与输入约束", "backend/app/routers/mpc.py"),
    experiment: experiment("约束活动与不可行性", "/mpc#linear-mpc"),
  },
  nmpcContinuous: {
    prerequisites: [concept("四旋翼非线性动力学", "/models#newton-euler-model"), concept("RK4 数值积分", "/discretization#rk4-derivation")],
    variables: [variable("x", "状态 x"), variable("u", "输入 u"), variable("theta", "物理参数 θ"), variable("rhs", "连续动力学 f")],
    modelSource: model("NMPC RK4 状态转移", "backend/app/routers/nmpc.py"),
    experiment: experiment("四旋翼 NMPC 工作台", "/mpc#nonlinear-mpc"),
  },
  multipleShooting: {
    prerequisites: [concept("RK4 离散状态转移", "/discretization#rk4-derivation"), concept("有限时域优化", "/mpc#nonlinear-mpc")],
    variables: [variable("nmpc-decision", "决策向量 z"), variable("nmpc-dynamics-constraint", "动力学缺陷 gᵢ"), variable("nmpc-transition-jacobians", "状态转移雅可比 Aᵢ、Bᵢ")],
    modelSource: model("NMPC 多重打靶约束", "backend/app/routers/nmpc.py"),
    experiment: experiment("多重打靶与 SQP", "/mpc#nmpc-sqp-derivation"),
  },
  nmpcCost: {
    prerequisites: [concept("多重打靶决策变量", "/mpc#nonlinear-mpc"), concept("线性 MPC 代价函数", "/mpc#linear-mpc")],
    variables: [variable("running-cost", "阶段代价 ℓ"), variable("terminal-cost", "终端代价 Vf"), variable("nmpc-decision", "预测状态 X 与输入 U")],
    modelSource: model("NMPC 目标函数", "backend/app/routers/nmpc.py"),
    experiment: experiment("NMPC 参数与约束实验", "/mpc#nonlinear-mpc"),
  },
  timeConsistency: {
    prerequisites: [concept("有限时域预测与首个输入执行", "/mpc#linear-mpc")],
    variables: [variable("nmpc-warm-start", "移位控制初值"), variable("n", "预测步数 N"), variable("stacked-state-control", "控制序列 U")],
    experiment: experiment("滚动优化与时间一致性", "/mpc#nonlinear-mpc"),
  },

  newtonEulerTranslation: {
    prerequisites: [concept("NED/FRD 坐标约定", "/foundations#coordinate-frames"), concept("牛顿第二定律", "/foundations#mathematical-tools")],
    variables: [variable("mass", "质量 m"), variable("gravity", "NED 重力 gⁿ"), variable("rotation", "姿态旋转 Rᵇⁿ"), variable("thrust", "总推力 T"), variable("linear-drag", "线性阻尼 cᵥ"), variable("force", "外部力 Fᵈ")],
    modelSource: model("平动动力学实现", "backend/app/routers/quadrotor.py"),
    experiment: experiment("牛顿—欧拉中间力分解", "/models#newton-euler-workbench"),
  },
  newtonEulerRotation: {
    prerequisites: [concept("角动量定理与 FRD 坐标系", "/foundations#coordinate-frames"), concept("向量叉乘", "/foundations#mathematical-tools")],
    variables: [variable("inertia", "对角惯量 I"), variable("omega", "机体系角速度 ω"), variable("torque", "机体系力矩 τ"), variable("angular-damping", "角阻尼 cω")],
    modelSource: model("刚体转动动力学", "backend/app/routers/quadrotor.py"),
    experiment: experiment("转动耦合与角加速度", "/models#newton-euler-workbench"),
  },
  nmpcStateVector: {
    prerequisites: [concept("状态、输入与坐标约定", "/foundations#system-description"), concept("四旋翼物理模型", "/models#newton-euler-model")],
    variables: [variable("x", "17 维状态 x"), variable("u", "4 维电机输入 u"), variable("rotation", "姿态四元数"), variable("omega", "机体角速度"), variable("rotor-speed", "四个电机转速")],
    modelSource: model("NMPC 状态向量与输入定义", "backend/app/routers/nmpc.py"),
    experiment: experiment("四旋翼 NMPC 工作台", "/mpc#nonlinear-mpc"),
  },
  leastSquaresObjective: {
    prerequisites: [concept("线性回归模型", "/identification#arx-identification-lab"), concept("向量范数", "/foundations#mathematical-tools")],
    variables: [variable("arx-data", "回归数据 Y、Φ"), variable("theta", "待估参数 θ"), variable("epsilon", "回归残差 ε")],
    modelSource: model("最小二乘估计", "backend/app/routers/identification.py"),
    experiment: experiment("带噪 ARX 辨识", "/identification#arx-identification-lab"),
  },
  leastSquaresNormal: {
    prerequisites: [concept("最小二乘目标函数", "/identification#arx-identification-lab"), concept("矩阵求导", "/foundations#mathematical-tools")],
    variables: [variable("phi", "设计矩阵 Φ"), variable("theta", "参数 θ"), variable("arx-data", "观测 Y"), variable("sample-count", "样本数 n 与参数数 p")],
    modelSource: model("数值最小二乘求解", "backend/app/routers/identification.py"),
    experiment: experiment("正规方程与参数估计", "/identification#arx-identification-lab"),
  },
  errorsInVariables: {
    prerequisites: [concept("状态噪声与测量噪声", "/foundations#mathematical-tools"), concept("OLS 外生性假设", "/identification")],
    variables: [variable("y", "带噪测量 yₖ"), variable("x", "真实状态 xₖ"), variable("w-v", "测量噪声 vₖ"), variable("phi", "回归矩阵 Φ"), variable("epsilon", "预测残差 ε")],
    modelSource: model("IV/2SLS 辨识实现", "backend/app/routers/identification.py"),
    experiment: experiment("OLS 与 IV/2SLS 对照", "/identification#arx-identification-lab"),
  },
  zohVariation: {
    prerequisites: [concept("连续线性状态空间", "/dynamics#state-space-model"), concept("常值输入微分方程解", "/foundations#mathematical-tools")],
    variables: [variable("x", "连续状态 x"), variable("a-b", "连续矩阵 A、B"), variable("u", "采样区间常值输入 uₖ"), variable("ts", "采样周期 Tₛ")],
    modelSource: model("ZOH 状态转移", "backend/app/routers/discretization.py"),
    experiment: experiment("ZOH 完整推导", "/discretization#zoh-derivation"),
  },
  zohSubstitution: {
    prerequisites: [concept("变参数公式与输入积分", "/discretization#zoh-derivation")],
    variables: [variable("ad-bd", "离散矩阵 Ad、Bd"), variable("a-b", "连续矩阵 A、B"), variable("ts", "采样周期 Tₛ")],
    modelSource: model("ZOH 输入积分实现", "backend/app/routers/discretization.py"),
    experiment: experiment("Bd 输入积分项", "/discretization#discretization-lab"),
  },
  doubleIntegrator: {
    prerequisites: [concept("位置、速度与加速度", "/foundations#mathematical-tools"), concept("状态空间模型", "/dynamics#state-space-model")],
    variables: [variable("x", "位置/速度状态 x"), variable("velocity", "速度 v"), variable("u", "加速度输入 u"), variable("ad-bd", "离散矩阵 Ad、Bd")],
    modelSource: model("双积分器离散模型", "backend/app/routers/discretization.py"),
    experiment: experiment("双积分器 ZOH 实验", "/discretization#discretization-lab"),
  },
  mpcErrorStack: {
    prerequisites: [concept("堆叠预测矩阵", "/mpc#linear-mpc"), concept("参考轨迹", "/mpc#linear-mpc")],
    variables: [variable("stacked-state-control", "预测状态 X 与控制 U"), variable("prediction-matrices", "预测矩阵 Ā、B̄"), variable("reference-stack", "参考向量 Xᵣ")],
    modelSource: model("Condensed MPC 目标组装", "backend/app/routers/mpc.py"),
    experiment: experiment("MPC H/q 推导工作台", "/mpc#linear-mpc-workbench"),
  },
  mpcQuadraticExpansion: {
    prerequisites: [concept("预测误差向量", "/mpc#linear-mpc"), concept("二次型展开", "/mpc#optimization-foundations")],
    variables: [variable("prediction-matrices", "预测矩阵 B̄"), variable("stacked-weights", "状态/输入权重 Q̄、R̄"), variable("hessian", "Hessian H"), variable("gradient", "梯度 q")],
    modelSource: model("H/q 矩阵构造", "backend/app/routers/mpc.py"),
    experiment: experiment("二次型展开与 H/q", "/mpc#linear-mpc-workbench"),
  },
  mpcConstraintConversion: {
    prerequisites: [concept("状态约束集合", "/mpc#linear-mpc"), concept("堆叠预测模型", "/mpc#linear-mpc")],
    variables: [variable("constraint-sets", "状态集合 𝒳"), variable("prediction-matrices", "预测矩阵 Ā、B̄"), variable("qp-constraints", "QP 约束 G、h"), variable("x", "初始状态 x₀")],
    modelSource: model("线性 MPC 约束组装", "backend/app/routers/mpc.py"),
    experiment: experiment("状态约束转换", "/mpc#linear-mpc-workbench"),
  },
  rk4StageCoordinates: {
    prerequisites: [concept("Runge–Kutta 阶段定义", "/discretization#rk4-derivation")],
    variables: [variable("butcher", "Butcher 系数 A_RK、b、c"), variable("rk-stage", "阶段斜率 kᵢ"), variable("rk-step", "积分步长 h")],
    modelSource: model("经典 RK4 积分实现", "backend/app/routers/quadrotor.py"),
    experiment: experiment("RK4 阶段位置与中间状态", "/discretization#rk4-derivation"),
  },
  rk4OrderConditions: {
    prerequisites: [concept("泰勒展开与 Runge–Kutta 通用形式", "/discretization#rk4-derivation")],
    variables: [variable("butcher", "Butcher 系数 A_RK、b、c"), variable("rk-stage", "阶段斜率 kᵢ")],
    modelSource: model("RK4 方法实现", "backend/app/routers/quadrotor.py"),
    experiment: experiment("四阶条件求解", "/discretization#rk4-derivation"),
  },
  rk4WeightSolution: {
    prerequisites: [concept("RK4 四阶精度条件", "/discretization#rk4-derivation")],
    variables: [variable("butcher", "Butcher 权重 b 与阶段位置 c")],
    experiment: experiment("RK4 权重数值求解", "/discretization#rk4-derivation"),
  },
  rk4FourthOrderCheck: {
    prerequisites: [concept("RK4 权重与阶段矩阵", "/discretization#rk4-derivation")],
    variables: [variable("butcher", "Butcher 系数 A_RK、b、c")],
    experiment: experiment("完整四阶条件验证", "/discretization#rk4-derivation"),
  },
  rk4ErrorScaling: {
    prerequisites: [concept("局部与全局截断误差", "/discretization#rk4-derivation")],
    variables: [variable("local-error", "局部误差"), variable("global-error", "全局误差"), variable("rk-step", "步长 h")],
    experiment: experiment("RK4 步长收敛实验", "/discretization#rk4-derivation"),
  },
  nmpcNlp: {
    prerequisites: [concept("非线性状态转移", "/mpc#nonlinear-mpc"), concept("约束优化问题", "/mpc#optimization-foundations")],
    variables: [variable("nmpc-decision", "NMPC 决策向量 z"), variable("objective", "目标函数 J"), variable("constraints", "非线性约束 g、h"), variable("qp-constraints", "变量上下界 l、u")],
    modelSource: model("NMPC 非线性规划与约束", "backend/app/routers/nmpc.py"),
    experiment: experiment("四旋翼 NMPC 工作台", "/mpc#nonlinear-mpc"),
  },
  sqpIteration: {
    prerequisites: [concept("SQP 局部 QP 与 KKT", "/mpc#nmpc-sqp-derivation")],
    variables: [variable("nmpc-decision", "NMPC 决策向量 z"), variable("sqp-step", "SQP 修正步 d"), variable("sqp-line-search", "线搜索步长 αⱼ"), variable("sqp-hessian", "Hessian 近似 B"), variable("lagrange-multiplier", "约束乘子")],
    modelSource: model("SLSQP 非线性优化调用", "backend/app/routers/nmpc.py"),
    experiment: experiment("SQP 迭代与线搜索", "/mpc#nmpc-sqp-workbench"),
  },
} satisfies Record<string, EquationTraceData>;
