import { PageHeading } from "@/components/page-heading";
import { EngineeringWorkbench } from "@/components/engineering-workbench";

export default function WorkbenchPage() {
  return (
    <>
      <PageHeading
        eyebrow="CLOSED-LOOP ENGINEERING / EXPERIMENT ORCHESTRATION"
        title="闭环工程实验工作台"
        description="以统一实验会话串联推进系统辨识、六自由度物理仿真与四旋翼 NMPC。模型版本、数据来源和每次求解结果保持可追溯。"
        action={<span className="build-status"><span className="status-dot" />本地工作流已接通</span>}
      />
      <EngineeringWorkbench />
    </>
  );
}
