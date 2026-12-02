import { Boxes, GitCompareArrows, ShieldCheck } from "lucide-react";
import { PageHeading } from "@/components/page-heading";

export default function ModelsPage() {
  return <><PageHeading eyebrow="MODEL REGISTRY / VERSION CONTROL" title="动力学模型库" description="每个辨识模型必须绑定数据集、估计方法、工况、采样周期和验证结果。模型更新采用新版本，不覆盖历史版本。" />
    <div className="info-strip"><ShieldCheck size={16} /><span>模型版本管理是工程追溯的核心。当前页面只定义登记结构，尚无真实模型数据。</span></div>
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">MODEL VERSIONS</div><h2>模型版本登记模板</h2></div><Boxes size={18} /></div><div className="table-wrap"><table><thead><tr><th>版本</th><th>模型类型</th><th>工况/负载</th><th>采样周期</th><th>辨识数据</th><th>验证误差</th><th>状态</th></tr></thead><tbody><tr><td className="mono-cell">MODEL-V001</td><td>线性化状态空间</td><td>待登记</td><td>待登记</td><td>待关联</td><td>待验证</td><td><span className="tiny-tag">模板</span></td></tr></tbody></table></div></section>
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">MODEL COMPARISON</div><h2>模型对比维度</h2></div><GitCompareArrows size={18} /></div><div className="concept-grid"><div><h3>预测精度</h3><p>一步预测误差、多步预测误差、频域响应差异。</p></div><div><h3>工况覆盖</h3><p>负载、温度、电池电压、飞行速度与姿态范围。</p></div><div><h3>鲁棒性</h3><p>噪声、异常点、参数漂移与未建模动态。</p></div><div><h3>部署成本</h3><p>计算量、内存占用、数值稳定性和实时预算。</p></div></div></section>
  </>;
}
