import { PageHeading } from "@/components/page-heading";
import { KnowledgeNotebook } from "@/components/knowledge-notebook";

export default function RecordsPage() {
  return <>
    <PageHeading
      eyebrow="PERSONAL KNOWLEDGE / REVIEW LOOP"
      title="理解、疑问与复习记录"
      description="把学习过程中的问题、阶段性理解、实验验证和修正历史沉淀下来。每张卡片可以持续补充推导、数值案例和工程结论。"
    />
    <KnowledgeNotebook />
  </>;
}
