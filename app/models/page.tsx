import { PageHeading } from "@/components/page-heading";
import { ModelRegistry } from "@/components/model-registry";
import { QuadrotorWorkbench } from "@/components/quadrotor-workbench";

export default function ModelsPage() {
  return <>
    <PageHeading
      eyebrow="MODEL REGISTRY / VERSION CONTROL"
      title="四旋翼物理建模与模型库"
      description="从六自由度刚体动力学、电机推力与力矩分配开始，建立系统辨识、MPC 和 NMPC 共用的四旋翼物理模型；辨识模型版本独立登记，不覆盖历史结果。"
    />
    <div className="info-strip"><span>模型版本必须与数据来源和工况绑定。当前登记的是教学合成数据模型，不能直接用于真实飞控；需要独立数据验证后才能提高验证等级。</span></div>
    <QuadrotorWorkbench />
    <ModelRegistry />
  </>;
}
