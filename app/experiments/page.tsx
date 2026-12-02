import Link from "next/link";
import { ArrowUpRight, Plus } from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { ExperimentRegistry } from "@/components/experiment-registry";

export default function ExperimentsPage() {
  return <>
    <PageHeading
      eyebrow="EXPERIMENT REGISTRY / REPRODUCIBILITY"
      title="仿真实验与记录"
      description="统一登记实验目的、模型版本、输入激励、噪声假设、算法配置、结果指标和结论。当前已接入浏览器本地的系统辨识运行记录。"
      action={<Link href="/identification" className="primary-button"><Plus size={15} />新建辨识实验</Link>}
    />
    <div className="metric-grid compact-metrics">
      <div className="metric-card"><div className="metric-label">数据原则</div><div className="metric-value">可复现</div><div className="metric-detail">参数与随机种子随运行保存</div></div>
      <div className="metric-card"><div className="metric-label">原始信号</div><div className="metric-value">保留</div><div className="metric-detail">导出输入、测量、预测与残差</div></div>
      <div className="metric-card"><div className="metric-label">存储位置</div><div className="metric-value">LOCAL</div><div className="metric-detail">浏览器本地，非云端</div></div>
    </div>
    <ExperimentRegistry />
    <div className="callout"><strong>每次实验的最低记录要求</strong><span>实验目的、数据来源、输入输出定义、单位、采样周期、噪声模型、算法与超参数、评价指标、异常情况、结论和适用边界。原始数据不覆盖，预处理数据另建版本。</span></div>
  </>;
}
