import { PageHeading } from "@/components/page-heading";
import { ModelRegistry } from "@/components/model-registry";

export default function ModelsPage() {
  return <>
    <PageHeading
      eyebrow="MODEL REGISTRY / VERSION CONTROL"
      title="动力学模型库"
      description="将系统辨识结果登记为独立模型版本，保留来源实验、采样周期、激励与噪声配置、参数不确定度和验证指标。模型更新不覆盖旧版本。"
    />
    <div className="info-strip"><span>模型版本必须与数据来源和工况绑定。当前登记的是教学合成数据模型，不能直接用于真实飞控；需要独立数据验证后才能提高验证等级。</span></div>
    <ModelRegistry />
  </>;
}
