import { PageHeading } from "@/components/page-heading";
import { ClosedLoopWorkbench } from "@/components/closed-loop-workbench";

export default function WorkspacePage() {
  return (
    <>
      <PageHeading
        eyebrow="CLOSED-LOOP ENGINEERING / SYSTEM IDENTIFICATION → NMPC"
        title="统一闭环实验工作台"
        description="把推进系统辨识参数、六自由度被控模型与四旋翼 NMPC 串成一个可重复、可回放、可比较的 SIL 实验。"
        action={<span className="build-status"><span className="status-dot" /> SIL 实验链路</span>}
      />
      <div className="info-strip">
        <span>先在系统辨识实验室保存 kf、km、τm，再载入本工作台。控制器使用名义模型求解；被控模型可加入参数失配与外力扰动。每周期只执行首个电机指令，并把被控模型执行后的状态反馈给下一周期。</span>
      </div>
      <ClosedLoopWorkbench />
    </>
  );
}
