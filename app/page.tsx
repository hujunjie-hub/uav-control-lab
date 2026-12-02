import Link from "next/link";
import {
  Activity, ArrowUpRight, Atom, BookOpen, BookOpenCheck, BrainCircuit,
  ChartNoAxesCombined, Clock3, Database, FlaskConical, Library, MoveRight,
  Sigma, Waypoints, Workflow,
} from "lucide-react";
import { MetricCard } from "@/components/metric-card";
import { PageHeading } from "@/components/page-heading";
import { curriculumLayers, curriculumStages } from "@/lib/learning-curriculum";

const modules = [
  { title: "基础理论与系统描述", desc: "补齐数学语言、系统边界、状态变量与坐标约定。", href: "/foundations", icon: BookOpen, tag: "知识起点" },
  { title: "四旋翼物理模型", desc: "从平动、转动和推进关系建立连续时间动力学模型。", href: "/models", icon: Atom, tag: "物理建模" },
  { title: "系统响应与线性化", desc: "理解时间常数、阻尼、状态空间和工作点附近的线性模型。", href: "/dynamics", icon: Activity, tag: "动态分析" },
  { title: "系统辨识实验室", desc: "设计激励、区分噪声、估计参数并检查模型可信度。", href: "/identification", icon: Activity, tag: "数据建模" },
  { title: "连续系统离散化", desc: "理解采样、ZOH 矩阵指数、RK4 和数值误差。", href: "/discretization", icon: Sigma, tag: "数字模型" },
  { title: "优化与预测控制", desc: "从约束优化、KKT、QP 逐步进入线性 MPC 与 NMPC。", href: "/mpc", icon: BrainCircuit, tag: "控制算法" },
  { title: "综合闭环仿真", desc: "连接参考、控制器、被控模型、噪声、扰动和结果分析。", href: "/workspace", icon: Workflow, tag: "综合实验" },
  { title: "公式与变量索引", desc: "统一符号、单位、坐标系和连续/离散时间域。", href: "/reference", icon: Library, tag: "知识索引" },
  { title: "实验运行记录", desc: "检索、回放、比较和导出可复现实验。", href: "/experiments", icon: FlaskConical, tag: "实验管理" },
  { title: "学习与复习记录", desc: "沉淀推导过程、未解问题、实验结论和掌握状态。", href: "/records", icon: BookOpenCheck, tag: "知识沉淀" },
];

export default function DashboardPage() {
  return (
    <>
      <PageHeading
        eyebrow="UAV CONTROL / KNOWLEDGE & INTERACTIVE LEARNING"
        title="无人机控制知识体系与交互实验平台"
        description="沿着数学工具 → 系统描述 → 物理建模 → 动态响应 → 系统辨识 → 离散化 → 约束优化 → MPC/NMPC → 闭环仿真逐层学习。每个主题都要把概念、公式、推导、数值案例和实验连接起来。"
        action={<span className="build-status"><span className="status-dot" /> 教学与仿真模式</span>}
      />
      <div className="metric-grid">
        <MetricCard label="学习主线" value={`${curriculumStages.length} 阶段`} detail="从数学工具到闭环仿真" icon={Waypoints} />
        <MetricCard label="知识层级" value="05 层" detail="基础 / 建模 / 数据 / 控制 / 综合" icon={Sigma} accent="blue" />
        <MetricCard label="实验数据" value="LOCAL" detail="浏览器本地保存，可导出复现" icon={Database} accent="amber" />
        <MetricCard label="学习方法" value="问题驱动" detail="推导、数值、图形与交互实验" icon={ChartNoAxesCombined} />
      </div>

      <div className="dashboard-grid">
        <section className="panel stage-panel">
          <div className="panel-heading">
            <div><div className="eyebrow">KNOWLEDGE STRUCTURE</div><h2>五层知识主干</h2></div>
            <Link href="/learning" className="text-link">查看完整路线 <ArrowUpRight size={14} /></Link>
          </div>
          <div className="stage-list">
            {curriculumLayers.map((layer) => (
              <div className="stage-row" key={layer.range}>
                <div className="stage-number">{layer.range}</div>
                <div className="stage-main"><div className="stage-title-line"><strong>{layer.title}</strong></div><p>{layer.summary}</p></div>
              </div>
            ))}
          </div>
        </section>
        <section className="panel response-panel">
          <div className="panel-heading">
            <div><div className="eyebrow">TEACHING METHOD</div><h2>每个知识点都走完一条学习闭环</h2></div>
            <span className="tiny-tag">统一教学结构</span>
          </div>
          <div className="flow-strip dashboard-learning-flow">
            {["提出问题", "建立模型", "逐步推导", "数值复核", "图形解释", "交互实验"].map((item, index) => (
              <div className="flow-step" key={item}><span>0{index + 1}</span><strong>{item}</strong>{index < 5 && <b>→</b>}</div>
            ))}
          </div>
          <p className="chart-caption"><Clock3 size={12} /> 每节最后明确适用条件、常见误区和下一阶段需要的输入。</p>
        </section>
      </div>

      <section className="module-section">
        <div className="panel-heading"><div><div className="eyebrow">LEARNING & EXPERIMENT MODULES</div><h2>知识模块与实验入口</h2></div><span className="section-meta">理论、模型和实验按同一条主线组织</span></div>
        <div className="module-grid">
          {modules.map((module) => {
            const Icon = module.icon;
            return <Link href={module.href} className="module-card" key={module.title}>
              <div className="module-card-top"><span className="module-icon"><Icon size={19} /></span><ArrowUpRight size={16} className="module-arrow" /></div>
              <div className="module-tag">{module.tag}</div><h3>{module.title}</h3><p>{module.desc}</p>
              <span className="module-open">进入模块 <MoveRight size={14} /></span>
            </Link>;
          })}
        </div>
      </section>

      <section className="bottom-grid">
        <div className="panel next-task">
          <div className="eyebrow">START HERE</div>
          <h2>第一步：建立数学工具与系统语言</h2>
          <p>先明确状态、输入、输出、扰动和参数分别是什么，再进入四旋翼动力学。这样后续每个方程都有明确的物理指代。</p>
          <Link href="/foundations" className="primary-link">从基础理论开始 <MoveRight size={15} /></Link>
        </div>
        <div className="panel principles">
          <div className="eyebrow">PLATFORM PRINCIPLES</div>
          <div className="principle-line"><BookOpen size={16} /><span>知识必须有前置、有推导、有阶段产出</span></div>
          <div className="principle-line"><ChartNoAxesCombined size={16} /><span>参数变化要同步影响公式、数值与图表</span></div>
          <div className="principle-line"><Database size={16} /><span>模型来源、实验数据与仿真结果明确区分</span></div>
        </div>
      </section>
    </>
  );
}
