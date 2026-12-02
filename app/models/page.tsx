import { PageHeading } from "@/components/page-heading";
import { ModelRegistry } from "@/components/model-registry";
import { QuadrotorWorkbench } from "@/components/quadrotor-workbench";

export default function ModelsPage() {
  return <>
    <PageHeading
      eyebrow="MODEL REGISTRY / VERSION CONTROL"
      title="四旋翼物理建模与模型库"
      description="统一管理 ARX 系统辨识、四旋翼推进辨识和六自由度物理模型版本，并追溯每个模型关联的原始校准数据集与独立验证数据集；历史版本独立保留，可比较和导出。"
    />
    <div className="info-strip"><span>模型库兼容迁移旧版本地记录。系统辨识模型、推进参数模型和六自由度物理模型使用统一版本编号与来源关系；本地登记不代表已完成实机验证。</span></div>
    <QuadrotorWorkbench />
    <ModelRegistry />
  </>;
}
