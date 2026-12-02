import { BookmarkCheck, CircleHelp, Clock3, NotebookPen, RefreshCw } from "lucide-react";
import { PageHeading } from "@/components/page-heading";

const cards = [
  { title: "MPC 时间一致性", question: "在无扰动、模型完全准确且预测状态等于实际状态时，第一次求解的剩余控制序列是否等于下一次重新求解的最优序列？", status: "重点复习", tag: "滚动优化" },
  { title: "ZOH 与 RK4 的区别", question: "ZOH 在保持假设下给出采样点精确离散模型；RK4 是对一般微分方程的数值积分近似。两者的适用边界是什么？", status: "已建立认知", tag: "离散化" },
  { title: "参考轨迹与局部目标", question: "FMS 提供全局/分段参考，MPC 在有限预测窗口内跟踪局部参考；不可行时如何向上层反馈？", status: "待补充实验", tag: "系统联调" },
];
export default function RecordsPage() {
  return <><PageHeading eyebrow="PERSONAL KNOWLEDGE / REVIEW LOOP" title="理解、疑问与复习记录" description="把学习过程中的问题、阶段性理解、实验验证和修正历史沉淀下来，后续继续学习时不丢失上下文。" />
    <div className="three-col-grid"><div className="metric-card"><NotebookPen size={18} className="metric-inline-icon" /><div className="metric-label">知识卡片</div><div className="metric-value">03</div><div className="metric-detail">初始化示例卡片</div></div><div className="metric-card"><CircleHelp size={18} className="metric-inline-icon" /><div className="metric-label">待解决问题</div><div className="metric-value">02</div><div className="metric-detail">需后续补推导与实验</div></div><div className="metric-card"><RefreshCw size={18} className="metric-inline-icon" /><div className="metric-label">复习队列</div><div className="metric-value">03</div><div className="metric-detail">示例复习项目</div></div></div>
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">KNOWLEDGE CARDS</div><h2>关键问题卡片</h2></div><BookmarkCheck size={18} /></div><div className="knowledge-list">{cards.map((c, i) => <article className="knowledge-card" key={c.title}><div className="knowledge-card-top"><span className="module-tag">{c.tag}</span><span className={i === 1 ? "state-current" : "state-muted"}>{c.status}</span></div><h3>{c.title}</h3><p>{c.question}</p><div className="knowledge-meta"><span><Clock3 size={12} /> 待关联学习记录</span><span>卡片 K-{String(i + 1).padStart(3, "0")}</span></div></article>)}</div></section>
    <div className="callout"><strong>记录机制说明</strong><span>当前卡片为预置示例，尚未接入云端持久化。数据库接入后，将按用户、主题、理解状态、最后复习时间和关联实验进行管理。</span></div>
  </>;
}
