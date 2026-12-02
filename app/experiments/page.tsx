import { ArrowUpRight, Download, FlaskConical, Plus, Search } from "lucide-react";
import { PageHeading } from "@/components/page-heading";

const rows = [
  { id: "EXP-0001", name: "ARX(1,1) 带噪声参数辨识", kind: "系统辨识", noise: "0.04", status: "示例记录", date: "演示数据" },
  { id: "EXP-0002", name: "ZOH 与 RK4 离散化对比", kind: "离散化", noise: "—", status: "待运行", date: "未创建" },
  { id: "EXP-0003", name: "MPC 预测步长敏感性", kind: "MPC", noise: "—", status: "待运行", date: "未创建" },
];
export default function ExperimentsPage() {
  return <><PageHeading eyebrow="EXPERIMENT REGISTRY / REPRODUCIBILITY" title="仿真实验与记录" description="统一登记实验目的、模型版本、输入激励、噪声假设、算法配置、结果指标和结论。" action={<button className="primary-button" disabled title="实验记录持久化将在数据库阶段接入"><Plus size={15} />新建实验（待接入）</button>} />
    <div className="metric-grid compact-metrics"><div className="metric-card"><div className="metric-label">实验记录</div><div className="metric-value">03</div><div className="metric-detail">含演示与待运行条目</div></div><div className="metric-card"><div className="metric-label">可复现实验</div><div className="metric-value">01</div><div className="metric-detail">当前教学辨识实验</div></div><div className="metric-card"><div className="metric-label">正式数据集</div><div className="metric-value">00</div><div className="metric-detail">尚未导入真实飞控数据</div></div></div>
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">RUN HISTORY</div><h2>实验登记表</h2></div><div className="toolbar"><button className="icon-button" aria-label="搜索"><Search size={15} /></button><button className="icon-button" aria-label="导出" disabled><Download size={15} /></button></div></div><div className="table-wrap"><table><thead><tr><th>实验编号</th><th>实验名称</th><th>类型</th><th>噪声配置</th><th>状态</th><th>记录时间</th><th></th></tr></thead><tbody>{rows.map((r) => <tr key={r.id}><td className="mono-cell">{r.id}</td><td>{r.name}</td><td>{r.kind}</td><td>{r.noise}</td><td><span className="tiny-tag">{r.status}</span></td><td>{r.date}</td><td><ArrowUpRight size={14} className="muted-icon" /></td></tr>)}</tbody></table></div><div className="footnote"><FlaskConical size={14} /> 当前为结构示例。记录保存、筛选、导出与模型关联将在数据层接入后启用。</div></section>
    <div className="callout"><strong>每次实验的最低记录要求</strong><span>实验目的、数据来源、输入输出定义、单位、采样周期、噪声模型、算法与超参数、评价指标、异常情况、结论和适用边界。</span></div>
  </>;
}
