import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { LearningRoadmap } from "@/components/learning-roadmap";

export default function LearningPage() {
  return (
    <>
      <PageHeading
        eyebrow="CURRICULUM / PROGRESSIVE MASTERY"
        title="知识体系与学习路线"
        description="按知识依赖关系从数学工具、系统描述和物理模型逐步进入系统辨识、离散化、优化、MPC/NMPC，最后完成闭环仿真实验。"
      />
      <div className="callout">
        <strong>学习顺序为什么这样安排</strong>
        <span>先知道研究对象和变量是什么，再建立模型；先理解模型如何变化，再从数据估计参数；先得到离散预测模型和优化工具，再构建 MPC。每一阶段都要产出下一阶段真正会用到的知识或模型。模型版本、公式索引、实验记录和学习笔记贯穿所有阶段，不另设成孤立的知识章节。</span>
      </div>
      <LearningRoadmap />
      <div className="panel bottom-note">
        <div>
          <div className="eyebrow">LEARNING LOOP</div>
          <h3>从疑问出发，用推导和实验闭环</h3>
          <p>遇到不理解的概念，记录具体问题；回到前置知识补齐推导；用数值例子和交互实验验证；最后把结论、适用条件和未解决的问题沉淀下来。</p>
        </div>
        <Link href="/records" className="text-link">查看学习与复习记录 <ArrowUpRight size={14} /></Link>
      </div>
    </>
  );
}
