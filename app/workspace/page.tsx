import { PageHeading } from "@/components/page-heading";
import { ClosedLoopWorkbench } from "@/components/closed-loop-workbench";

export default function WorkspacePage() {
  return (
    <>
      <PageHeading
        eyebrow="CLOSED-LOOP ENGINEERING / SYSTEM IDENTIFICATION → NMPC"
        title="统一闭环实验工作台"
        description="从统一模型库加载推进参数或完整六自由度模型，运行可重复的 NMPC + SIL 实验，并按采样周期回放状态与求解诊断。"
        action={<span className="build-status"><span className="status-dot" /> SIL 实验链路</span>}
      />
      <div className="info-strip">
        <span>先在系统辨识实验室保存 kf、km、τm，再载入本工作台。控制器使用名义模型求解；后端在每个周期加入可复现的传感器噪声，并在被控模型上施加参数失配与外力扰动。只有获授权的首个电机指令会被执行，随后将被控模型状态反馈给下一周期。</span>
      </div>
      <ClosedLoopWorkbench />
    </>
  );
}
