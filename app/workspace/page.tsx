import { PageHeading } from "@/components/page-heading";
import { LearningContext } from "@/components/learning-context";
import { ClosedLoopWorkbench } from "@/components/closed-loop-workbench";

export default function WorkspacePage() {
  return (
    <>
      <PageHeading
        eyebrow="INTEGRATED SIMULATION / IDENTIFICATION → NMPC"
        title="综合闭环仿真实验"
        description="把辨识得到的模型参数、控制器名义模型、六自由度被控模型、测量噪声和外部扰动连接起来，观察滚动优化在闭环中的实际表现。"
        action={<span className="build-status"><span className="status-dot" /> 软件仿真实验</span>}
      />
      <LearningContext
        position="阶段 09 · 综合实验"
        prerequisite="物理模型、系统辨识、离散化、约束优化与 MPC/NMPC"
        outcome="可复现、可回放、可比较，并能解释误差来源的闭环仿真实验"
        nextLabel="沉淀问题、推导与实验结论"
        nextHref="/records"
      />
      <div className="info-strip">
        <span>控制器使用名义模型求解；被控仿真模型可以单独设置质量、惯量、推进参数偏差和外力扰动；测量噪声单独作用于反馈测量。通过对比预测状态、测量状态和实际仿真状态，定位误差来源。</span>
      </div>
      <ClosedLoopWorkbench />
    </>
  );
}
