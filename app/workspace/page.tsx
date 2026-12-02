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
      <section className="panel">
        <div className="panel-heading"><div><div className="eyebrow">REFERENCE HIERARCHY</div><h2>全局目标如何变成 MPC 的局部参考</h2></div></div>
        <p className="panel-intro">完整控制链路中，任务目标不会直接变成 MPC 的单个目标点。通常先形成全局路径，再由轨迹生成层产生带时间信息的局部参考，MPC 只在当前预测窗口内优化跟踪行为。</p>
        <div className="concept-grid">
          <div><span className="concept-number">01</span><h3>任务层目标</h3><p>任务规划描述要到达的航点、区域或任务约束，关注全局目标，不负责逐采样点控制。</p></div>
          <div><span className="concept-number">02</span><h3>轨迹层参考</h3><p>把路径转成随时间变化的位置、速度和姿态参考，处理平滑性、速度和加速度限制。</p></div>
          <div><span className="concept-number">03</span><h3>MPC 局部窗口</h3><p>从参考轨迹中截取未来 N 步，在当前状态和约束下优化局部控制序列。</p></div>
          <div><span className="concept-number">04</span><h3>不可行反馈</h3><p>把不可行原因和约束活动反馈给上层，必要时降低参考速度或重新生成轨迹，而不是盲目放宽所有约束。</p></div>
        </div>
        <div className="assumption-note"><strong>当前工作台的实现边界</strong><span>当前闭环实验使用局部位置参考，重点验证 NMPC 与六自由度被控模型的闭环关系；任务规划器和完整轨迹生成器作为后续教学场景扩展，不假装已经实现。</span></div>
      </section>
      <div className="info-strip">
        <span>控制器使用名义模型求解；被控仿真模型可以单独设置质量、惯量、推进参数偏差和外力扰动；测量噪声单独作用于反馈测量。通过对比预测状态、测量状态和实际仿真状态，定位误差来源。</span>
      </div>
      <ClosedLoopWorkbench />
    </>
  );
}
