import { PageHeading } from "@/components/page-heading";
import { LearningContext } from "@/components/learning-context";
import { ModelRegistry } from "@/components/model-registry";
import { QuadrotorWorkbench } from "@/components/quadrotor-workbench";
import { NewtonEulerLesson } from "@/components/derivation-lessons";

export default function ModelsPage() {
  return (
    <>
      <PageHeading
        eyebrow="PHYSICAL MODELLING / MODEL REGISTRY"
        title="四旋翼物理模型与模型库"
        description="从坐标约定、六自由度刚体动力学、电机响应和推力/力矩关系建立连续时间模型，并将模型假设与参数版本清晰记录。"
      />
      <LearningContext
        position="阶段 02 · 物理建模"
        prerequisite="数学工具、系统边界、NED/FRD 坐标与姿态表示"
        outcome="带完整变量定义、坐标约定和假设的连续时间非线性模型"
        nextLabel="系统响应与局部线性化"
        nextHref="/dynamics"
      />
      <div className="info-strip"><span>模型库用于教学推导、数值实验和软件仿真。每个模型都应记录参数来源、适用工况与验证边界；拟合效果、模型结构正确性和仿真表现是不同层次的证据。</span></div>
      <NewtonEulerLesson />
      <div id="quadrotor-simulator"><QuadrotorWorkbench /></div>
      <ModelRegistry />
    </>
  );
}
