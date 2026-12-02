export type CurriculumTopic = { id: string; title: string };

export type CurriculumStage = {
  id: string;
  layer: string;
  title: string;
  duration: string;
  href: string;
  prerequisiteStageIds: string[];
  prerequisite: string;
  purpose: string;
  topics: CurriculumTopic[];
  output: string;
  checkpoint: {
    question: string;
    options: string[];
    correctIndex: number;
    hint: string;
    explanation: string;
  };
  nextStep: string;
  continuation?: { label: string; href: string };
};

export const curriculumStages: CurriculumStage[] = [
  {
    "id": "00",
    "prerequisiteStageIds": [],
    "layer": "基础准备",
    "title": "数学工具与系统语言",
    "duration": "按需补齐",
    "href": "/foundations#mathematical-tools",
    "prerequisite": "无；数学内容可按需要补齐和回看",
    "purpose": "先统一向量、矩阵、变化率、微分方程、噪声和优化问题的语言。后续每个公式都建立在这些基本概念上。",
    "topics": [
      {
        "id": "vectors",
        "title": "向量与矩阵：状态、输入和坐标变换"
      },
      {
        "id": "calculus",
        "title": "导数、积分与常微分方程：描述变化过程"
      },
      {
        "id": "statistics",
        "title": "概率统计：均值、方差与两类噪声"
      },
      {
        "id": "optimization",
        "title": "优化语言：决策变量、目标函数、约束与可行域"
      }
    ],
    "output": "能够读懂状态方程、噪声模型和约束优化表达。",
    "checkpoint": {
      "question": "在连续状态方程 ẋ = f(x, u, t) 中，函数 f 的输出代表什么？",
      "options": ["状态向量的变化率","传感器直接测量值","优化器求出的控制序列"],
      "correctIndex": 0,
      "hint": "注意等号左侧是 x 对时间的导数。",
      "explanation": "f 根据当前状态、输入和时间返回状态变化率。给定初始状态和输入后，积分 ẋ 才能得到状态轨迹。"
    },
    "nextStep": "用统一的数学语言定义研究对象、输入、输出和状态。"
  },
  {
    "id": "01",
    "prerequisiteStageIds": ["00"],
    "layer": "系统认知",
    "title": "系统描述与坐标体系",
    "duration": "建议 2–3 次学习",
    "href": "/foundations#system-description",
    "prerequisite": "需要能够读懂向量、矩阵、变化率和基础随机变量。",
    "purpose": "把真实对象抽象成系统边界、状态、输入、输出、扰动和参数，并明确每个量的坐标系、单位与含义。",
    "topics": [
      {
        "id": "boundary",
        "title": "系统边界：被控对象、输入、输出、扰动和测量"
      },
      {
        "id": "frames",
        "title": "NED 世界坐标系与 FRD 机体坐标系"
      },
      {
        "id": "attitude",
        "title": "姿态表示：旋转矩阵、欧拉角与四元数"
      },
      {
        "id": "model-types",
        "title": "连续/离散、线性/非线性、确定/随机模型"
      }
    ],
    "output": "统一的系统边界图、变量表、单位和坐标约定。",
    "checkpoint": {
      "question": "真实状态 x 与传感器测量 y 应如何区分？",
      "options": ["二者始终相等","y = h(x) + v，且可能只观测部分状态","y 是控制器主动施加的输入"],
      "correctIndex": 1,
      "hint": "考虑测量映射以及传感器噪声。",
      "explanation": "x 是模型内部状态，y 是通过测量函数 h 得到的观测，并受到测量噪声 v 影响。测量值不一定等于真实状态。"
    },
    "nextStep": "从力、力矩和运动学关系建立四旋翼物理模型。"
  },
  {
    "id": "02",
    "prerequisiteStageIds": ["00", "01"],
    "layer": "物理建模",
    "title": "四旋翼物理建模",
    "duration": "建议 1–2 周",
    "href": "/models",
    "prerequisite": "需要明确系统边界、状态/输入/输出及 NED/FRD 坐标约定。",
    "purpose": "从牛顿—欧拉方程和推进系统关系出发，解释每个模型项的物理来源，而不是直接记忆完整状态方程。",
    "topics": [
      {
        "id": "translation",
        "title": "平动动力学：位置、速度、重力、推力与阻力"
      },
      {
        "id": "rotation",
        "title": "转动动力学：角速度、惯量、力矩与刚体方程"
      },
      {
        "id": "propulsion",
        "title": "推进模型：电机一阶响应、推力系数与反扭矩系数"
      },
      {
        "id": "state-model",
        "title": "状态、控制输入、扰动和模型参数的组织方式"
      }
    ],
    "output": "带有假设、坐标约定和变量定义的连续时间非线性模型。",
    "checkpoint": {
      "question": "在本项目采用的 FRD 机体系中，四旋翼总推力沿哪个方向？",
      "options": ["机体 +z 方向","机体 −z 方向","NED 世界系 +D 方向"],
      "correctIndex": 1,
      "hint": "FRD 的 D 轴正方向朝下，而旋翼推力使飞行器向上。",
      "explanation": "FRD 的 z 轴向下为正，因此旋翼推力沿机体 −z。必须先用 body-to-NED 旋转矩阵变换到世界系，再与 NED 重力相加。"
    },
    "nextStep": "分析模型在不同输入下如何响应，并理解局部线性近似。"
  },
  {
    "id": "03",
    "prerequisiteStageIds": ["02"],
    "layer": "物理建模",
    "title": "系统响应与局部线性化",
    "duration": "建议 1 周",
    "href": "/dynamics",
    "prerequisite": "需要连续时间物理模型和微分方程基础。",
    "purpose": "从微分方程理解系统响应、时间常数、稳定性和局部线性化，为系统辨识与线性 MPC 建立桥梁。",
    "topics": [
      {
        "id": "response",
        "title": "一阶/二阶响应：阶跃响应、时间常数与阻尼"
      },
      {
        "id": "state-space",
        "title": "状态空间：A、B、C、D 矩阵各自描述什么"
      },
      {
        "id": "linearization",
        "title": "平衡点附近线性化：雅可比矩阵 A、B 的来源"
      },
      {
        "id": "stability",
        "title": "特征值、稳定性与线性模型的适用范围"
      }
    ],
    "output": "能够解释动态响应，并得到一个有明确工作点的局部线性模型。",
    "checkpoint": {
      "question": "非线性模型在工作点附近线性化得到的 A、B 矩阵，通常在哪个范围内有效？",
      "options": ["对所有状态和输入都精确","仅在选定工作点附近的小扰动范围","只在传感器无噪声时有效"],
      "correctIndex": 1,
      "hint": "线性化保留了一阶泰勒项，舍弃了高阶项。",
      "explanation": "A 和 B 是动力学函数在工作点处的雅可比矩阵。偏离工作点越远，高阶非线性影响通常越明显，局部线性近似误差也可能增大。"
    },
    "nextStep": "模型结构明确后，使用输入输出数据估计未知参数。"
  },
  {
    "id": "04",
    "prerequisiteStageIds": ["01", "02", "03"],
    "layer": "数据建模",
    "title": "系统辨识与统计验证",
    "duration": "建议 1–2 周",
    "href": "/identification",
    "prerequisite": "需要明确模型结构，并理解动态响应与基本统计假设。",
    "purpose": "当模型结构已选定、但参数未知时，通过有设计的激励和测量数据估计参数，并判断估计结果是否可信。",
    "topics": [
      {
        "id": "structure",
        "title": "辨识问题：模型结构、参数与可辨识性"
      },
      {
        "id": "excitation",
        "title": "激励设计：阶跃、PRBS、多正弦与持续激励"
      },
      {
        "id": "least-squares",
        "title": "最小二乘：从回归方程到参数估计"
      },
      {
        "id": "noise-validation",
        "title": "过程噪声、测量噪声、偏差、IV/2SLS、残差与独立验证"
      }
    ],
    "output": "带数据来源、工况、参数不确定度和独立验证指标的模型版本。",
    "checkpoint": {
      "question": "当 ARX 最小二乘回归量中含有带测量噪声的上一时刻输出时，可能发生什么？",
      "options": ["OLS 一定无偏，只要样本足够多","测量噪声进入解释变量，破坏外生性并造成偏差","只会增加计算时间，不影响估计"],
      "correctIndex": 1,
      "hint": "检查回归量是否与回归误差相关。",
      "explanation": "测量噪声进入回归矩阵后，经典 OLS 外生性假设可能不成立。增加样本量不能保证消除误差变量偏差；可在工具变量满足相关性与外生性时考虑 IV/2SLS。"
    },
    "nextStep": "把连续模型转换成数字计算与预测使用的离散模型。"
  },
  {
    "id": "05",
    "prerequisiteStageIds": ["02", "03", "04"],
    "layer": "数字模型",
    "title": "采样与数值离散化",
    "duration": "建议 1 周",
    "href": "/discretization",
    "prerequisite": "需要连续时间模型、采样数据和输入保持假设。",
    "purpose": "区分物理模型与数值计算方法：ZOH 解决线性系统在保持假设下的采样点离散化，RK4 近似积分一般非线性微分方程。",
    "topics": [
      {
        "id": "sampling",
        "title": "采样周期、采样点与零阶保持假设"
      },
      {
        "id": "zoh",
        "title": "ZOH：矩阵指数与输入积分项的完整推导"
      },
      {
        "id": "rk4",
        "title": "RK4：k₁、k₂、k₃、k₄ 中间斜率与加权来源"
      },
      {
        "id": "error",
        "title": "步长、局部/全局误差与采样周期权衡"
      }
    ],
    "output": "具有明确采样假设、离散状态方程和误差评估的预测模型。",
    "checkpoint": {
      "question": "ZOH 与 RK4 的关键区别是什么？",
      "options": ["ZOH 在线性系统且输入区间内保持常值时给出精确采样点转移；RK4 是一般微分方程的数值积分近似","RK4 会把非线性系统转换成线性系统","ZOH 不需要定义输入在采样区间内如何变化"],
      "correctIndex": 0,
      "hint": "一个是输入保持假设下的解析采样转移，另一个是数值积分方法。",
      "explanation": "ZOH 的精确性依赖线性时不变模型和区间内常值输入假设；RK4 通过四个阶段斜率近似积分一般非线性状态方程，有限步长下仍有截断误差。"
    },
    "nextStep": "在离散模型上建立有目标、有边界的数学优化问题。"
  },
  {
    "id": "06",
    "prerequisiteStageIds": ["00", "05"],
    "layer": "优化基础",
    "title": "约束优化与数值求解",
    "duration": "建议 1 周",
    "href": "/mpc#optimization-foundations",
    "prerequisite": "需要掌握优化基本语言，并能使用离散模型。",
    "purpose": "先理解在约束边界内寻找最优解的数学过程，再进入 MPC；KKT 和 QP 不是孤立公式，而是优化问题的结构化表达。",
    "topics": [
      {
        "id": "problem",
        "title": "决策变量、目标函数、约束集合与可行域"
      },
      {
        "id": "lagrange",
        "title": "拉格朗日函数：乘子如何把约束引入目标"
      },
      {
        "id": "kkt",
        "title": "KKT：驻点、原始可行、对偶可行与互补松弛"
      },
      {
        "id": "qp",
        "title": "QP 标准形式：H、q、G、h 与求解器诊断"
      }
    ],
    "output": "能够从一个有约束的二次优化问题写出 QP，并解释求解结果。",
    "checkpoint": {
      "question": "KKT、QP 和数值求解器分别承担什么职责？",
      "options": ["三者都是同一种优化算法","KKT 描述最优性条件，QP 是优化问题形式，求解器负责数值求解","QP 是传感器模型，KKT 是状态方程"],
      "correctIndex": 1,
      "hint": "区分数学条件、问题结构和计算实现。",
      "explanation": "KKT 是带约束优化的一阶最优性条件；QP 是二次目标与线性约束构成的问题类型；OSQP、SLSQP 等求解器通过数值算法寻找解。"
    },
    "nextStep": "把单次优化扩展成对未来多个采样点的预测控制。"
  },
  {
    "id": "07",
    "prerequisiteStageIds": ["05", "06"],
    "layer": "预测控制",
    "title": "线性 MPC 与滚动优化",
    "duration": "建议 1–2 周",
    "href": "/mpc#linear-mpc",
    "prerequisite": "需要离散状态空间模型和约束优化基础。",
    "purpose": "把离散模型、有限时域预测、代价函数和约束组合成 QP，理解为什么预测 N 步、只执行第一个控制量并在下一采样点重算。",
    "topics": [
      {
        "id": "prediction",
        "title": "预测模型：从单步状态方程展开 N 步"
      },
      {
        "id": "objective",
        "title": "代价函数：Q、R、P 的作用与量纲归一化"
      },
      {
        "id": "constraints",
        "title": "状态/输入硬约束、软约束与不可行性"
      },
      {
        "id": "receding",
        "title": "滚动优化、首个控制量、时间一致性与预测时域"
      }
    ],
    "output": "可调参数、可观察预测序列和约束活动的一维线性 MPC 实验。",
    "checkpoint": {
      "question": "线性 MPC 为什么预测 N 步，却通常只执行当前最优序列的第一个控制量？",
      "options": ["后续控制量没有参与优化","未来控制量帮助当前决策预见后果；执行一步后用新测量状态重新优化","因为预测模型只能计算一个控制量"],
      "correctIndex": 1,
      "hint": "把 N 步看作前瞻规划窗口，而不是一次性执行的开环命令。",
      "explanation": "未来控制序列参与当前优化，帮助当前控制考虑未来状态、约束和代价；实际只执行首个输入，下一采样点再用最新状态滚动求解，以反馈修正模型误差和扰动。"
    },
    "nextStep": "将线性预测模型替换为四旋翼非线性动力学，进入 NMPC。"
  },
  {
    "id": "08",
    "prerequisiteStageIds": ["02", "05", "07"],
    "layer": "预测控制",
    "title": "非线性 MPC 与数值求解",
    "duration": "建议 1–2 周",
    "href": "/mpc#nonlinear-mpc",
    "prerequisite": "需要非线性物理模型、数值积分和线性 MPC 基础。",
    "purpose": "理解非线性模型如何进入有限时域优化，以及多重打靶、RK4 和 SQP 各自在求解链路中承担什么工作。",
    "topics": [
      {
        "id": "nonlinear",
        "title": "非线性状态转移：状态、输入与物理参数耦合"
      },
      {
        "id": "shooting",
        "title": "直接多重打靶：预测节点与动力学等式约束"
      },
      {
        "id": "sqp",
        "title": "SQP 迭代、局部近似与 Warm Start"
      },
      {
        "id": "diagnostics",
        "title": "可行性、残差、约束活动、软截止与失败原因"
      }
    ],
    "output": "能够检查四旋翼 NMPC 的预测节点、RK4 残差、约束和求解诊断。",
    "checkpoint": {
      "question": "在当前四旋翼 NMPC 求解链路中，RK4、多重打靶和 SQP 分别是什么？",
      "options": ["三种可互换的积分器","RK4 负责数值积分，多重打靶把节点与动力学关系写成优化约束，SQP 迭代求解非线性规划","RK4 是求解器，多重打靶是传感器，SQP 是控制输入"],
      "correctIndex": 1,
      "hint": "它们位于模型推进、优化问题转录和数值求解三个不同层次。",
      "explanation": "RK4 将连续动力学推进一个采样区间；多重打靶把未来状态节点作为决策变量并用动力学缺陷约束连接；SQP 在当前迭代点构造局部 QP 并更新决策变量。"
    },
    "nextStep": "把控制器、被控对象、测量噪声和扰动放入同一个闭环实验。"
  },
  {
    "id": "09",
    "prerequisiteStageIds": ["01", "02", "03", "04", "05", "06", "07", "08"],
    "layer": "综合实验",
    "title": "闭环仿真与实验分析",
    "duration": "持续迭代",
    "href": "/workspace",
    "prerequisite": "需要理解参考目标、控制器模型、被控对象、噪声与扰动的分工。",
    "purpose": "将参考目标、控制器模型、被控对象、测量噪声、外部扰动和模型失配放进同一闭环，解释预测与实际为何出现差异。",
    "topics": [
      {
        "id": "reference",
        "title": "全局任务目标、局部参考轨迹与预测窗口"
      },
      {
        "id": "plant-controller",
        "title": "控制器名义模型与被控仿真模型的分工"
      },
      {
        "id": "uncertainty",
        "title": "测量噪声、外部扰动和参数失配分别如何影响闭环"
      },
      {
        "id": "analysis",
        "title": "逐周期重求解、预测/实际对比、复现与结论"
      }
    ],
    "output": "可复现、可回放、可比较，并能解释误差来源的闭环仿真实验。",
    "checkpoint": {
      "question": "闭环 SIL 的一步预测误差与最终目标跟踪误差有什么区别？",
      "options": ["二者是同一个量，只是画图方式不同","一步预测误差比较被控对象实际下一状态与控制器预测；跟踪误差比较实际状态与参考目标","一步预测误差只由求解器耗时决定"],
      "correctIndex": 1,
      "hint": "确认误差两端分别是什么状态或参考量。",
      "explanation": "一步预测误差衡量模型对下一采样状态的预测准确性，可能包含测量噪声、模型失配、外部扰动和求解残差；跟踪误差衡量实际状态相对目标/参考的偏差。两者不能混为一谈。"
    },
    "nextStep": "将实验结论沉淀为模型版本、知识卡片和下一轮待验证问题。",
    "continuation": {
      "label": "实验记录与知识沉淀",
      "href": "/records"
    }
  }
];

export const curriculumLayers = [
  {
    "range": "00–01",
    "title": "系统基础",
    "summary": "数学工具、系统边界、变量与坐标约定"
  },
  {
    "range": "02–03",
    "title": "物理建模",
    "summary": "动力学方程、系统响应与局部线性化"
  },
  {
    "range": "04–05",
    "title": "数据与数字模型",
    "summary": "参数估计、噪声验证、ZOH 与 RK4"
  },
  {
    "range": "06–08",
    "title": "优化与预测控制",
    "summary": "KKT/QP、线性 MPC 与非线性 MPC"
  },
  {
    "range": "09",
    "title": "综合实验",
    "summary": "闭环仿真、误差分析与实验复现"
  }
];
