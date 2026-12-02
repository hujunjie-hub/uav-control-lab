import Link from "next/link";
import { Activity, ArrowUpRight, Atom, BookOpenCheck, BrainCircuit, ChartNoAxesCombined, CircleDot, Clock3, FlaskConical, Layers3, MoveRight, RadioTower, ShieldCheck, Waypoints } from "lucide-react";
import { MetricCard } from "@/components/metric-card";
import { PageHeading } from "@/components/page-heading";
import { ResponseChart } from "@/components/response-chart";

const stages = [
  { n: "01", title: "物理建模与状态空间", detail: "刚体动力学、坐标系、状态变量、输入变量", state: "进行中" },
  { n: "02", title: "连续系统离散化", detail: "ZOH、矩阵指数、RK4 与采样周期", state: "待深入" },
  { n: "03", title: "带噪声系统辨识", detail: "激励设计、最小二乘、残差与模型验证", state: "待开始" },
  { n: "04", title: "MPC 数学与工程实现", detail: "KKT、QP、约束、滚动优化与 NMPC", state: "待开始" },
];
const modules = [
  { title: "闭环工程实验工作台", desc: "把推进辨识、六自由度仿真和四旋翼 NMPC 串成可追溯实验。", href: "/workbench", icon: RadioTower, tag: "统一实验会话" },
  { title: "系统辨识实验室", desc: "设计激励、注入噪声、估计模型参数并分析残差。", href: "/identification", icon: Activity, tag: "数据驱动建模" },
  { title: "离散化实验室", desc: "对比 ZOH 与 RK4，观察采样周期对模型的影响。", href: "/discretization", icon: Atom, tag: "连续到离散" },
  { title: "MPC 数学中心", desc: "从约束优化推导 KKT、QP，再落到滚动时域控制。", href: "/mpc", icon: BrainCircuit, tag: "预测控制" },
  { title: "实验运行记录", desc: "检索、筛选和导出可复现实验数据。", href: "/experiments", icon: FlaskConical, tag: "实验追溯" },
  { title: "动力学模型库", desc: "保存模型版本，比较参数和验证指标。", href: "/models", icon: Layers3, tag: "模型版本" },
];

export default function DashboardPage() {
  return <>
    <PageHeading eyebrow="FLIGHT CONTROL / LEARNING & ENGINEERING" title="无人机系统辨识与 MPC 工程实验室" description="从四旋翼物理模型出发，把数学推导、数据辨识、优化求解与飞控实现放在同一条可验证链路中。" action={<span className="build-status"><span className="status-dot" /> 交互实验已接通</span>} />
    <div className="metric-grid">
      <MetricCard label="学习主线" value="07 阶段" detail="从物理模型到真实飞控" icon={Waypoints} />
      <MetricCard label="核心实验模块" value="03 实验室" detail="系统辨识 / 离散化 / MPC" icon={FlaskConical} accent="blue" />
      <MetricCard label="工程验证状态" value="LOCAL" detail="当前为本地开发骨架" icon={ShieldCheck} accent="amber" />
      <MetricCard label="知识与实验记录" value="LOCAL" detail="实验历史、模型版本与学习笔记" icon={BookOpenCheck} />
    </div>
    <div className="dashboard-grid">
      <section className="panel stage-panel">
        <div className="panel-heading"><div><div className="eyebrow">LEARNING ROADMAP</div><h2>分阶段学习路线</h2></div><Link href="/learning" className="text-link">查看完整路线 <ArrowUpRight size={14} /></Link></div>
        <div className="stage-list">{stages.map((s) => <div className="stage-row" key={s.n}><div className="stage-number">{s.n}</div><div className="stage-main"><div className="stage-title-line"><strong>{s.title}</strong><span className={s.state === "进行中" ? "state-current" : "state-muted"}>{s.state}</span></div><p>{s.detail}</p></div></div>)}</div>
      </section>
      <section className="panel response-panel"><div className="panel-heading"><div><div className="eyebrow">MODEL RESPONSE / DEMO</div><h2>闭环状态响应示意</h2></div><span className="tiny-tag">示例数据</span></div><ResponseChart /><p className="chart-caption"><CircleDot size={12} /> 当前曲线仅用于展示图表组件；后续将绑定真实模型仿真输出。</p></section>
    </div>
    <section className="module-section"><div className="panel-heading"><div><div className="eyebrow">ENGINEERING MODULES</div><h2>学习与实验入口</h2></div><span className="section-meta">围绕四旋翼控制链路组织</span></div><div className="module-grid">{modules.map((m) => { const Icon = m.icon; return <Link href={m.href} className="module-card" key={m.title}><div className="module-card-top"><span className="module-icon"><Icon size={19} /></span><ArrowUpRight size={16} className="module-arrow" /></div><div className="module-tag">{m.tag}</div><h3>{m.title}</h3><p>{m.desc}</p><span className="module-open">进入模块 <MoveRight size={14} /></span></Link>; })}</div></section>
    <section className="bottom-grid"><div className="panel next-task"><div className="eyebrow">NEXT ENGINEERING TASK</div><h2>建立第一个可验证的动力学模型</h2><p>从单轴速度模型开始，明确状态、控制输入、采样周期与噪声来源，再逐步扩展到四旋翼六自由度模型。</p><Link href="/learning" className="primary-link">从学习路线开始 <MoveRight size={15} /></Link></div><div className="panel principles"><div className="eyebrow">WORKSPACE RULES</div><div className="principle-line"><Layers3 size={16} /><span>每个公式都有完整变量定义与推导来源</span></div><div className="principle-line"><ChartNoAxesCombined size={16} /><span>每次实验保留数据、参数、误差与结论</span></div><div className="principle-line"><Clock3 size={16} /><span>区分理论验证、Host/SIL 与真实硬件结果</span></div></div></section>
  </>;
}
