import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { LearningRoadmap } from "@/components/learning-roadmap";

export default function LearningPage() {
  return <>
    <PageHeading
      eyebrow="CURRICULUM / PROGRESSIVE MASTERY"
      title="分阶段学习路线"
      description="按数学依赖关系和飞控工程落地顺序推进。每个阶段都有明确产出，不以看完内容作为完成标准。"
    />
    <div className="callout"><strong>学习完成标准</strong><span>理解推导 → 独立计算数值案例 → 运行实验 → 解释工程意义 → 保存结论与适用边界。</span></div>
    <LearningRoadmap />
    <div className="panel bottom-note"><div><div className="eyebrow">LEARNING LOOP</div><h3>问题驱动，而不是章节驱动</h3><p>遇到不理解的公式或工程现象时，先建立问题卡片，再补齐推导、数值验证和程序映射。已掌握内容保留复习入口。</p></div><Link href="/records" className="text-link">查看学习记录 <ArrowUpRight size={14} /></Link></div>
  </>;
}
