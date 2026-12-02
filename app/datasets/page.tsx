import { PageHeading } from "@/components/page-heading";
import { DatasetRegistry } from "@/components/dataset-registry";

export default function DatasetsPage() {
  return <>
    <PageHeading
      eyebrow="DATASET REGISTRY / PROVENANCE"
      title="数据集版本库"
      description="统一登记合成数据、原始台架 CSV 和派生数据集。使用内容校验值、父子版本关系和样本时间信息，保证系统辨识与独立验证的数据来源可追溯。"
    />
    <div className="info-strip"><span>原始数据只读；清洗、裁剪或重采样必须生成新的派生版本。相同数据内容不能通过更换批次编号伪装成独立验证数据。</span></div>
    <DatasetRegistry />
  </>;
}
