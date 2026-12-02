"use client";

import { useMemo, useState } from "react";
import { Copy, Search } from "lucide-react";

const variables = [
  { id: "x", symbol: "x", name: "状态向量", meaning: "位置、速度、姿态、角速度等系统内部状态；必须注明坐标系与排列顺序。", units: "按状态分量定义", domain: "连续 x(t) / 离散 xₖ" },
  { id: "u", symbol: "u", name: "控制输入", meaning: "电机推力/力矩、期望加速度或分配后的执行器输入。", units: "N、N·m、m/s² 等", domain: "连续 u(t) / 离散 uₖ" },
  { id: "a-b", symbol: "A, B", name: "连续状态矩阵", meaning: "A 将状态映射为状态变化率；B 将输入映射为状态变化率。元素量纲由状态与输入分量决定。", units: "依状态和输入定义", domain: "连续时间" },
  { id: "ad-bd", symbol: "A_d, B_d", name: "离散状态矩阵", meaning: "A_d 是一个采样周期内的状态转移矩阵；B_d 是零阶保持输入对下一采样状态的映射。", units: "依状态和输入定义", domain: "离散时间" },
  { id: "ts", symbol: "T_s", name: "采样周期", meaning: "相邻离散状态更新之间的时间间隔；预测时长通常为 N·T_s。", units: "s", domain: "采样系统" },
  { id: "rhs", symbol: "f(x,u,t)", name: "连续状态方程右端函数", meaning: "根据当前状态、输入和时间返回状态变化率；RK4 的每个阶段都会重新计算该函数。", units: "各状态分量单位 / s", domain: "连续动力学" },
  { id: "rk-step", symbol: "h", name: "RK 积分步长", meaning: "一次数值积分推进的时间长度；若一个控制周期细分为 M 个子步，则 h = T_s/M。", units: "s", domain: "数值积分" },
  { id: "rk-substeps", symbol: "M", name: "每控制周期积分子步数", meaning: "把控制采样周期 T_s 划分为 M 个数值积分子步；M 增大时 h 变小、模型求值次数增加。", units: "无量纲正整数", domain: "数值积分 / NMPC" },
  { id: "rk-stage", symbol: "k_1, k_2, k_3, k_4", name: "RK4 阶段斜率", meaning: "在起点、两个中点预测状态和终点预测状态处重新计算的状态变化率；k_i 是斜率，不是状态增量。", units: "各状态分量单位 / s", domain: "经典 RK4" },
  { id: "butcher", symbol: "A_RK, b, c", name: "Butcher 系数", meaning: "A_RK 描述阶段之间的斜率依赖；c 给出阶段时间位置；b 给出最终加权系数。它们与连续状态矩阵 A 无关。", units: "无量纲", domain: "Runge–Kutta 方法" },
  { id: "local-error", symbol: "e_local", name: "局部截断误差", meaning: "从精确初始状态出发执行一个数值积分步后，与精确解之间的误差；经典 RK4 为 O(h⁵)。", units: "与状态分量一致", domain: "数值分析" },
  { id: "global-error", symbol: "e_global", name: "全局积分误差", meaning: "在固定总时间内连续执行多个积分步后，与精确轨迹之间的累计误差；经典 RK4 在适用条件下为 O(h⁴)。", units: "与状态分量一致", domain: "数值分析" },
  { id: "q-r-p", symbol: "Q, R, P", name: "MPC 权重矩阵", meaning: "分别权衡阶段状态误差、控制输入和终端状态；权重应结合量纲归一化。", units: "取决于代价函数定义", domain: "优化问题" },
  { id: "n", symbol: "N", name: "预测步长", meaning: "预测窗口包含的离散状态转移步数；预测时长为 N·T_s。预测时域与控制时域是不同概念。", units: "无量纲整数", domain: "离散优化" },
  { id: "w-v", symbol: "w, v", name: "过程噪声 / 测量噪声", meaning: "w 进入状态演化；v 进入传感器测量。两者进入模型的位置不同，不能混为同一种噪声。", units: "与对应状态或测量分量一致", domain: "随机系统" },
  { id: "mass", symbol: "m", name: "飞行器质量", meaning: "平动动力学中的质量；同一合力作用下，质量越大，加速度越小。", units: "kg", domain: "连续物理模型" },
  { id: "inertia", symbol: "I", name: "转动惯量矩阵", meaning: "描述刚体绕各轴抵抗角加速度的程度；本项目教学模型使用 FRD 机体系对角惯量矩阵 diag(Iₓ,Iᵧ,I_z)。", units: "kg·m²", domain: "连续物理模型" },
  { id: "rotation", symbol: "R_b^n", name: "机体到 NED 的旋转矩阵", meaning: "把 FRD 机体系向量变换到 NED 世界坐标系；本项目使用 body-to-NED 姿态约定。", units: "无量纲", domain: "坐标变换" },
  { id: "gravity", symbol: "g^n", name: "NED 重力向量", meaning: "NED 的 D 轴向下为正，因此重力向量为 [0, 0, g]ᵀ。", units: "m/s²", domain: "世界坐标系 NED" },
  { id: "force", symbol: "F", name: "力与合力", meaning: "包括机体推力、重力、外部扰动力和阻力；向量相加前必须统一到同一坐标系。", units: "N", domain: "力学模型" },
  { id: "thrust", symbol: "T", name: "总旋翼推力", meaning: "四个旋翼推力的合力大小；FRD 机体系中推力沿负 z 轴。", units: "N", domain: "连续物理模型" },
  { id: "linear-drag", symbol: "c_v", name: "线性平动阻尼系数", meaning: "简化阻力模型 F_drag = −c_v v；把速度映射为与运动方向相反的阻力。", units: "N·s/m", domain: "连续物理模型" },
  { id: "velocity", symbol: "v", name: "线速度", meaning: "RK4 一维平动示例中的单轴速度；其变化率由合外力和阻力共同决定。", units: "m/s", domain: "连续数值积分示例" },
  { id: "velocity-regularizer", symbol: "v_reg", name: "速度正则化量", meaning: "用于平滑二次阻力 v√(v²+v_reg²) 在零速附近的变化，避免数值示例在 v=0 处出现高阶导数不光滑。", units: "m/s", domain: "数值教学模型" },
  { id: "quadratic-drag", symbol: "c_d", name: "二次阻力系数", meaning: "将速度平方量级映射为阻力；工作台使用正则化项 v√(v²+v_reg²) 以保持零速附近光滑。", units: "N/(m/s)²", domain: "非线性平动示例" },
  { id: "omega", symbol: "ω = [p,q,r]ᵀ", name: "机体系角速度", meaning: "绕 FRD 机体 x、y、z 轴的角速度分量。", units: "rad/s", domain: "连续物理模型" },
  { id: "torque", symbol: "τ", name: "机体系力矩", meaning: "绕 FRD 机体轴的合力矩；决定角动量变化率。", units: "N·m", domain: "连续物理模型" },
  { id: "angular-damping", symbol: "c_ω", name: "线性角阻尼系数", meaning: "简化角阻尼力矩 τ_d = −c_ω ω；与角速度方向相反。", units: "N·m·s/rad", domain: "连续物理模型" },
  { id: "phi", symbol: "Φ", name: "回归矩阵", meaning: "把每个采样时刻的已知回归量按行堆叠形成的矩阵；列数等于待估参数个数。", units: "由回归量决定", domain: "系统辨识" },
  { id: "theta", symbol: "θ", name: "待估参数向量", meaning: "模型中需要由数据估计的未知参数，例如 ARX 模型的 a、b、c。", units: "依参数定义", domain: "系统辨识" },
  { id: "epsilon", symbol: "ε", name: "回归残差", meaning: "观测目标与模型拟合值之差；残差结构用于检查模型和噪声假设。", units: "与输出量一致", domain: "统计验证" },
  { id: "sigma2", symbol: "σ̂²", name: "残差方差估计", meaning: "经典线性回归假设下以 RSS/(n−p) 估计误差方差；不覆盖误差变量偏差或模型结构错误。", units: "输出单位的平方", domain: "统计估计" },
  { id: "hessian", symbol: "H", name: "QP Hessian 矩阵", meaning: "QP 目标函数的二次项矩阵；在线性 MPC 中由预测输入矩阵、状态权重和控制权重共同构成。", units: "依决策变量和代价函数定义", domain: "二次规划" },
  { id: "gradient", symbol: "q", name: "QP 梯度向量", meaning: "QP 目标函数的一次项系数；在线性 MPC 中随当前状态和参考轨迹改变。", units: "依决策变量和代价函数定义", domain: "二次规划" },
  { id: "sample-count", symbol: "n, p", name: "样本数与参数数", meaning: "n 是回归样本数，p 是待估参数数；经典残差方差估计使用 n−p 个自由度。", units: "无量纲整数", domain: "统计估计" },
  { id: "rss", symbol: "RSS", name: "残差平方和", meaning: "所有回归残差平方的总和；用于估计残差方差和比较拟合误差。", units: "输出单位的平方", domain: "统计估计" },
  { id: "instruments", symbol: "Z, P_Z", name: "工具变量与投影矩阵", meaning: "Z 是工具变量矩阵；P_Z = Z(ZᵀZ)⁻¹Zᵀ 把回归量投影到工具变量张成的空间。", units: "依工具变量定义", domain: "IV / 2SLS" },
  { id: "stacked-state-control", symbol: "X, U", name: "堆叠预测状态与控制序列", meaning: "X 堆叠预测窗口内各步状态；U 堆叠待优化的控制输入序列。", units: "各分量单位", domain: "线性 MPC" },
  { id: "prediction-matrices", symbol: "Ā, B̄", name: "堆叠预测矩阵", meaning: "Ā 把当前状态映射为未来状态序列；B̄ 把未来控制序列映射为未来状态变化。", units: "依状态与输入定义", domain: "线性 MPC" },
  { id: "stacked-weights", symbol: "Q̄, R̄", name: "堆叠代价权重", meaning: "Q̄ 汇总各预测步状态误差权重；R̄ 汇总各控制步输入权重。", units: "依代价函数定义", domain: "线性 MPC" },
  { id: "reference-stack", symbol: "X_r", name: "参考状态堆叠向量", meaning: "把预测窗口内每一步的参考状态按时间顺序堆叠形成的向量。", units: "与状态分量一致", domain: "线性 MPC" },
  { id: "nmpc-decision", symbol: "z = [X₁…X_N, U₀…U_N−1]", name: "NMPC 堆叠决策向量", meaning: "多重打靶把所有未来状态节点和控制节点按固定顺序打包；当前四旋翼后端先存 N 个 17 维状态，再存 N 个 4 维电机输入的缩放值。", units: "混合状态与输入单位", domain: "非线性 MPC / 多重打靶" },
  { id: "nmpc-dynamics-constraint", symbol: "g_i = X_{i+1} − F(X_i,U_i)", name: "多重打靶动力学缺陷", meaning: "相邻预测状态与 RK4 模型推进结果之差；优化收敛时应接近零。首个区间的 X₀ 是固定测量状态。", units: "与状态分量一致", domain: "非线性 MPC" },
  { id: "nmpc-transition-jacobians", symbol: "A_i = ∂F/∂X_i, B_i = ∂F/∂U_i", name: "离散状态转移雅可比", meaning: "非线性 RK4 状态转移在当前预测节点处对状态和输入的局部敏感度；随节点状态、输入和模型参数变化，不是固定的线性系统 A_d、B_d。", units: "状态比 / 输入比", domain: "NMPC / SQP" },
  { id: "nmpc-dynamics-jacobian", symbol: "J_g = ∂g/∂z", name: "多重打靶动力学雅可比", meaning: "由每个区间的 −A_i、单位阵 I 和 −B_i 组成的块稀疏矩阵；当前 SLSQP 接口以稠密 NumPy 数组传入。", units: "约束比 / 决策变量比", domain: "NMPC / SQP" },
  { id: "nmpc-fd-step", symbol: "ε_j, η_m", name: "有限差分扰动步长", meaning: "当前后端用前向差分估计 RK4 状态转移对状态和电机输入的雅可比；状态步长为 10⁻⁵·max(1,|x_j|)，控制步长为 10⁻⁵。", units: "与被扰动变量一致", domain: "数值微分" },
  { id: "sqp-step", symbol: "d^(j)", name: "SQP 决策修正步", meaning: "第 j 次 SQP 局部 QP 求出的决策变量变化量；经线搜索系数 α 缩放后更新当前非线性规划迭代点。", units: "与决策向量分量一致", domain: "序列二次规划" },
  { id: "sqp-hessian", symbol: "B_j", name: "SQP Hessian 近似", meaning: "局部 QP 目标的二次项矩阵，近似拉格朗日函数关于决策变量的 Hessian；可由准牛顿方法更新，当前 SLSQP 内部矩阵不向 API 暴露。", units: "依目标与决策变量定义", domain: "序列二次规划" },
  { id: "sqp-multipliers", symbol: "λ, μ", name: "QP 等式与不等式乘子", meaning: "λ 对应活动等式约束，μ 对应活动不等式约束；与修正步共同满足 QP 的 KKT 条件。", units: "依目标与约束定义", domain: "QP / SQP" },
  { id: "nmpc-warm-start", symbol: "U_(k+1)^(0)", name: "NMPC Warm Start 控制初值", meaning: "将上一轮最优控制序列删除已执行的首项、其余向前平移，并重复末端控制量保持预测长度；新状态节点再从当前测量状态重新滚动生成。", units: "归一化电机指令", domain: "滚动 NMPC" },
  { id: "y", symbol: "y", name: "测量/输出向量", meaning: "传感器或实验系统实际提供的观测量；由测量函数 h 将真实状态映射到输出空间，并叠加测量噪声。", units: "依传感器量定义", domain: "测量模型" },
  { id: "disturbance", symbol: "d", name: "外部扰动", meaning: "不由控制器直接决定、但会作用于被控对象的外部输入，例如 NED 世界系风力或外力。", units: "依扰动类型定义", domain: "连续/离散系统" },
  { id: "measurement-map", symbol: "h(x)", name: "测量映射函数", meaning: "把内部状态映射为传感器可观测输出；不要与优化问题中常用的等式约束函数 h(z) 混淆。", units: "输出单位", domain: "测量模型" },
  { id: "static-gain", symbol: "K", name: "一阶系统静态增益", meaning: "在稳定的一阶线性模型中，常值输入达到稳态后，输出与输入之比。", units: "输出单位 / 输入单位", domain: "一阶动态模型" },
  { id: "time-constant", symbol: "τ", name: "一阶系统时间常数", meaning: "描述一阶指数响应快慢的时间尺度；对稳定一阶阶跃响应，经过一个时间常数完成总变化量的 1−e⁻¹，约 63.2%。", units: "s", domain: "连续动态模型" },
  { id: "step-input", symbol: "u₀", name: "阶跃输入幅值", meaning: "阶跃实验中从初始输入跳变到的常值输入幅值。", units: "与输入 u 相同", domain: "阶跃响应" },
  { id: "damping-ratio", symbol: "ζ", name: "二阶系统阻尼比", meaning: "描述标准二阶系统阻尼强弱的无量纲参数；ζ<1 欠阻尼，ζ=1 临界阻尼，ζ>1 过阻尼。", units: "无量纲", domain: "二阶动态模型" },
  { id: "natural-frequency", symbol: "ω_n", name: "无阻尼自然角频率", meaning: "标准二阶系统的固有角频率，决定主要动态时间尺度。", units: "rad/s", domain: "二阶动态模型" },
  { id: "c-d", symbol: "C, D", name: "输出矩阵与直接传递矩阵", meaning: "C 将状态映射为输出，D 描述输入对当前输出的直接作用；与连续/离散状态矩阵 A、B 的职责不同。", units: "依状态、输入与输出单位", domain: "状态空间模型" },
  { id: "operating-point", symbol: "x̄, ū", name: "线性化工作点", meaning: "用于计算局部雅可比矩阵的状态与输入基准；若称为平衡点，还必须满足 f(x̄,ū)=0。", units: "与状态、输入一致", domain: "局部线性化" },
  { id: "delta-state", symbol: "δx, δu", name: "工作点偏差变量", meaning: "当前状态/输入减去线性化工作点得到的小扰动变量；局部线性模型描述这些偏差的演化。", units: "与状态、输入一致", domain: "局部线性化" },
  { id: "eigenvalue", symbol: "λᵢ(A)", name: "状态矩阵特征值", meaning: "连续线性系统局部稳定性由特征值实部决定；离散线性系统则检查特征值是否位于单位圆内。", units: "s⁻¹（连续）/ 无量纲（离散）", domain: "线性稳定性" },
  { id: "lagrange-multiplier", symbol: "λ", name: "拉格朗日乘子", meaning: "把约束梯度引入拉格朗日函数的乘子；最优点处用于表达目标梯度与活动约束法向之间的平衡。", units: "依目标函数和约束尺度", domain: "约束优化 / KKT" },
  { id: "time", symbol: "t", name: "连续时间", meaning: "连续系统的时间变量；采样系统使用整数索引 k 和采样周期 Tₛ。", units: "s", domain: "连续时间" },
  { id: "objective", symbol: "J(z)", name: "优化目标函数", meaning: "对候选决策变量进行评分并由优化器最小化；其数值单位由各代价项和权重决定。", units: "依代价函数定义", domain: "约束优化" },
  { id: "decision", symbol: "z", name: "优化决策变量", meaning: "优化器要选择的未知量；在 QP 中通常是控制序列，在多重打靶 NMPC 中还包括未来状态节点。", units: "依决策量定义", domain: "约束优化" },
  { id: "constraints", symbol: "g(z), h(z)", name: "不等式与等式约束函数", meaning: "g(z)≤0 表示不等式约束，h(z)=0 表示等式约束；与测量函数 h(x) 是不同语境下的符号复用。", units: "约束残差单位", domain: "约束优化" },
  { id: "constraint-sets", symbol: "𝒳, 𝒰", name: "状态与输入可行集合", meaning: "𝒳 定义允许的状态范围，𝒰 定义允许的控制输入范围；硬约束要求预测轨迹每一步都留在集合内。", units: "由状态/输入分量定义", domain: "MPC 约束" },
  { id: "alpha", symbol: "α_m", name: "电机离散衰减系数", meaning: "一阶电机模型在一个采样区间内保留的初始转速误差比例；α_m=e^(−Tₛ/τₘ)，在稳定一阶模型中位于 0 与 1 之间。", units: "无量纲", domain: "离散电机模型" },
  { id: "rotor-speed", symbol: "Ωᵢ", name: "第 i 个旋翼角速度", meaning: "第 i 个电机/旋翼的实际角速度；推力和反扭矩在简化模型中与其平方成正比。", units: "rad/s", domain: "推进系统" },
  { id: "max-rotor-speed", symbol: "Ω_max", name: "最大旋翼角速度", meaning: "推进系统标定或模型约束给出的最大转速；归一化指令 u 乘以该值形成电机目标转速。", units: "rad/s", domain: "推进系统" },
  { id: "thrust-coefficient", symbol: "k_f", name: "推力系数", meaning: "把旋翼角速度平方映射为推力的系数；必须注明单位、桨叶/电机/电压工况与标定来源。", units: "N/(rad/s)²", domain: "推进系统辨识" },
  { id: "torque-coefficient", symbol: "k_m", name: "反扭矩系数", meaning: "把旋翼角速度平方映射为绕旋翼轴反扭矩的系数；辨识结果依赖旋向符号和台架标定工况。", units: "N·m/(rad/s)²", domain: "推进系统辨识" },
  { id: "thrust-bias", symbol: "b_T, b_τ", name: "推力/扭矩测量零偏", meaning: "回归模型中的截距项，用于吸收推力台或扭矩台的恒定零点偏差；不应与真实气动力混为一谈。", units: "N / N·m", domain: "推进系统辨识" },
  { id: "rotor-signs", symbol: "s_i", name: "旋翼反扭矩旋向符号", meaning: "根据四个旋翼的顺/逆时针旋转方向设置的 ±1 符号，决定各旋翼反扭矩对偏航轴的贡献方向。", units: "无量纲", domain: "推进系统" },
  { id: "arm-length", symbol: "l", name: "电机到质心的力臂长度", meaning: "X 型或十字型布局中旋翼推力到机体质心的力臂距离；与旋翼布局和坐标约定共同决定滚转/俯仰力矩映射。", units: "m", domain: "推进系统 / 力矩映射" },
  { id: "qp-constraints", symbol: "G, h, A, b", name: "QP 约束矩阵与边界", meaning: "Gz≤h 表示不等式约束，Az=b 表示等式约束；A 在此处是 QP 等式约束矩阵，不是连续状态矩阵 A。", units: "依决策变量和约束定义", domain: "二次规划" },
  { id: "arx-parameters", symbol: "a, b, c", name: "ARX(1,1) 回归参数", meaning: "离散一阶模型 xₖ₊₁=axₖ+buₖ+c+wₖ 中的动态系数、输入系数与常值偏置。", units: "依输入输出单位", domain: "系统辨识" },
  { id: "arx-data", symbol: "Y, Φ", name: "ARX 回归数据与设计矩阵", meaning: "Y 堆叠待预测输出，Φ 每行包含上一时刻测量输出、输入和常值项；若回归量含测量噪声，OLS 可能违反外生性。", units: "依输出和回归量定义", domain: "系统辨识" },
  { id: "angular-frequency", symbol: "ω", name: "角频率/机体角速度语境", meaning: "必须结合上下文区分二阶系统自然角频率 ω_n 与四旋翼机体系角速度向量 ω=[p,q,r]ᵀ。", units: "rad/s", domain: "动态系统 / 刚体运动" },
  { id: "running-cost", symbol: "ℓ(x,u)", name: "MPC 阶段运行代价", meaning: "每个预测步对状态误差、输入幅值或输入变化量进行惩罚的代价项。", units: "依权重和量纲定义", domain: "MPC / NMPC" },
  { id: "terminal-cost", symbol: "V_f(x)", name: "MPC 终端代价", meaning: "对预测窗口末端状态施加的代价；它影响有限时域终端效应，不自动等同于真实无限时域 cost-to-go。", units: "依权重和量纲定义", domain: "MPC / NMPC" },
  { id: "sqp-line-search", symbol: "α_j", name: "SQP 线搜索步长", meaning: "第 j 次 SQP 迭代接受修正方向 dʲ 的比例，zʲ⁺¹=zʲ+αⱼdʲ；与电机离散衰减系数 α_m 完全不同。", units: "无量纲，0<αⱼ≤1", domain: "SQP 数值优化" },
  { id: "nonlinear-drag-factor", symbol: "c_nl", name: "标量 NMPC 教学模型非线性阻力系数", meaning: "两步标量示例 F(x,u)=x+h(u−c_nl x²) 中的非线性阻力系数；它是教学模型参数，不是四旋翼真实气动阻力系数。", units: "无量纲（本标量示例）", domain: "NMPC 教学模型" },
  { id: "shooting-defect-amplitude", symbol: "δ₀", name: "初始节点缺陷幅值", meaning: "在多重打靶教学示例中人为加入初始状态节点猜测的偏差，用来观察动力学等式残差和 SQP 修正过程；不是状态扰动变量 δx。", units: "与标量状态 x 相同", domain: "多重打靶教学模型" },
  { id: "euler-angles", symbol: "φ, θ, ψ", name: "滚转、俯仰与偏航欧拉角", meaning: "用于描述姿态的三个角度；本工作台以度为交互输入，构造机体到 NED 的旋转矩阵时转换为弧度。", units: "deg（界面）/ rad（计算）", domain: "姿态表示" },
  { id: "noise-std", symbol: "σ_w, σ_v", name: "过程噪声与测量噪声标准差", meaning: "分别表示过程噪声 w 和测量噪声 v 的标准差；只有在噪声分布和单位已说明时，标准差才有明确统计解释。", units: "与对应状态/测量相同", domain: "统计辨识实验" }
];

export function ReferenceDictionary() {
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState("");

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return variables;
    return variables.filter((item) => [item.symbol, item.name, item.meaning, item.units, item.domain]
      .some((value) => value.toLowerCase().includes(needle)));
  }, [query]);

  async function copySymbol(symbol: string) {
    try {
      await navigator.clipboard.writeText(symbol);
      setCopied(symbol);
    } catch {
      setCopied("复制失败");
    }
  }

  return (
    <section className="panel">
      <div className="panel-heading"><div><div className="eyebrow">VARIABLE DICTIONARY</div><h2>变量、单位与定义</h2></div><span className="tiny-tag">{filtered.length} / {variables.length}</span></div>
      <p className="panel-intro">公式中的变量链接会直接定位到这里。坐标系、单位和连续/离散时间域是变量定义的一部分，不应只记住符号。</p>
      <div className="reference-convention-note">
        <strong>容易混淆的符号</strong>
        <p>
          <a href="#variable-alpha">αₘ</a> 电机离散衰减，
          <a href="#variable-sqp-line-search">αⱼ</a> SQP 线搜索；
          <a href="#variable-linear-drag">cᵥ</a> 线性平动阻尼，
          <a href="#variable-quadratic-drag">c_d</a> 四旋翼二次阻力，
          <a href="#variable-nonlinear-drag-factor">cₙₗ</a> 标量 NMPC 教学模型阻力；
          <a href="#variable-omega">ω=[p,q,r]ᵀ</a> 机体系角速度，
          <a href="#variable-natural-frequency">ωₙ</a> 二阶系统自然频率；
          <a href="#variable-delta-state">δx</a> 状态偏差，
          <a href="#variable-shooting-defect-amplitude">δ₀</a> 打靶节点缺陷。
        </p>
      </div>
      <label className="experiment-search reference-search"><Search size={15} /><input aria-label="搜索变量索引" placeholder="搜索符号、名称、物理意义、单位或时间域…" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <div className="table-wrap">
        <table className="reference-table">
          <thead><tr><th>符号</th><th>名称</th><th>工程含义</th><th>单位</th><th>适用域</th><th></th></tr></thead>
          <tbody>
            {filtered.map((item) => (
              <tr id={"variable-" + item.id} key={item.id}>
                <td className="symbol-cell">{item.symbol}</td>
                <td>{item.name}</td>
                <td>{item.meaning}</td>
                <td>{item.units}</td>
                <td>{item.domain}</td>
                <td><button className="icon-button" aria-label={"复制符号 " + item.symbol} title="复制符号" onClick={() => copySymbol(item.symbol)}><Copy size={13} /></button></td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan={6}>没有匹配的变量定义。</td></tr>}
          </tbody>
        </table>
      </div>
      {copied && <p className="registry-footnote">{copied === "复制失败" ? copied : "已复制符号：" + copied}</p>}
    </section>
  );
}
