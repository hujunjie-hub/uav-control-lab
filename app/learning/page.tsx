import Link from "next/link";
import { ArrowUpRight, CheckCircle2, Circle, LockKeyhole } from "lucide-react";
import { PageHeading } from "@/components/page-heading";

const phases = [
  { id: "01", title: "物理建模与状态空间", duration: "建议 1–2 周", status: "当前重点", topics: ["坐标系、姿态表示与旋转矩阵", "四旋翼平动与转动动力学", "电机推力、力矩与控制分配", "状态变量、控制输入与扰动建模"], output: "四旋翼连续时间状态方程与变量表" },
  { id: "02", title: "连续系统离散化", duration: "建议 1 周", status: "下一阶段", topics: ["采样与零阶保持假设", "ZOH 矩阵指数推导", "RK4 的 k₁、k₂、k₃、k₄ 构造", "离散化误差与采样周期选择"], output: "可对比的离散模型与误差报告" },
  { id: "03", title: "带噪声系统辨识", duration: "建议 2 周", status: "待开始", topics: ["激励信号设计：PRBS、Chirp、多正弦", "测量噪声、过程噪声与偏差", "最小二乘、递推最小二乘", "ABCD 参数估计、可辨识性与残差检验"], output: "带数据来源与置信评估的模型版本" },
  { id: "04", title: "线性 MPC 数学基础", duration: "建议 2 周", status: "待开始", topics: ["有限时域最优控制问题", "拉格朗日乘子与 KKT 条件", "QP 标准形式与求解器", "代价函数、硬约束与软约束"], output: "可运行的线性 MPC 与约束测试" },
  { id: "05", title: "NMPC 与非线性求解", duration: "建议 2 周", status: "待开始", topics: ["非线性状态转移模型", "直接多重打靶与数值积分", "SQP / 内点法与 warm start", "求解失败、超时与安全回退"], output: "四旋翼 NMPC 仿真基线" },
  { id: "06", title: "MPC 联调与滚动优化", duration: "建议 1–2 周", status: "待开始", topics: ["参考轨迹与局部目标的层级关系", "滚动优化与时间一致性", "预测步长、控制周期与计算预算", "约束不可行诊断与上层重规划"], output: "FMS—MPC—执行器联调记录" },
  { id: "07", title: "Host / SIL / 真实飞控", duration: "持续迭代", status: "待开始", topics: ["调度抖动、传感器时间戳与延迟", "任务周期、控制频率与数据更新频率", "执行器饱和、限幅与故障回退", "模型失配、负载变化与在线监测"], output: "真实飞控验证报告与部署约束" },
];

export default function LearningPage() {
  return <><PageHeading eyebrow="CURRICULUM / PROGRESSIVE MASTERY" title="分阶段学习路线" description="按数学依赖关系和飞控工程落地顺序推进。每个阶段都有明确产出，不以看完内容作为完成标准。" />
    <div className="callout"><strong>学习完成标准</strong><span>理解推导 → 独立计算数值案例 → 运行实验 → 解释工程意义 → 保存结论与适用边界。</span></div>
    <div className="phase-list">{phases.map((p, i) => <section className={`phase-card ${i === 0 ? "phase-active" : ""}`} key={p.id}><div className="phase-index">{p.id}</div><div className="phase-content"><div className="phase-head"><div><div className="phase-meta">{p.duration} · {p.status}</div><h2>{p.title}</h2></div>{i === 0 ? <span className="state-current">当前重点</span> : i === 1 ? <span className="state-muted">即将开始</span> : <LockKeyhole size={15} className="muted-icon" />}</div><div className="topic-grid">{p.topics.map((t, j) => <div className="topic-item" key={t}>{i === 0 && j < 2 ? <CheckCircle2 size={14} /> : <Circle size={14} />}<span>{t}</span></div>)}</div><div className="phase-output"><span>阶段产出</span><strong>{p.output}</strong></div></div></section>)}</div>
    <div className="panel bottom-note"><div><div className="eyebrow">LEARNING LOOP</div><h3>问题驱动，而不是章节驱动</h3><p>遇到不理解的公式或工程现象时，先建立问题卡片，再补齐推导、数值验证和程序映射。已掌握内容保留复习入口。</p></div><Link href="/records" className="text-link">查看学习记录 <ArrowUpRight size={14} /></Link></div>
  </>;
}
