import { BookMarked } from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { MathBlock } from "@/components/math-block";
import { equationTraces } from "@/lib/equation-traces";
import { ReferenceDictionary } from "@/components/reference-dictionary";

export default function ReferencePage() {
  return <>
    <PageHeading eyebrow="KNOWLEDGE INDEX / NOTATION STANDARD" title="公式与变量索引" description="统一符号、上下标、单位和物理含义，避免同一变量在不同章节中被重复定义或混用。" />
    <div className="info-strip"><BookMarked size={16} /><span>公式展示使用 KaTeX；分式采用标准上下结构。新增公式必须注明变量单位、坐标系和连续/离散时间域。</span></div>
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">CORE EQUATIONS</div><h2>核心公式索引</h2></div></div><div className="formula-grid"><MathBlock label="连续状态空间" formula={String.raw`\dot{x}(t)=Ax(t)+Bu(t)`}  trace={equationTraces.linearStateEquation} /><MathBlock label="离散状态空间" formula={String.raw`x_{k+1}=A_dx_k+B_du_k`}  trace={equationTraces.discreteStep} /><MathBlock label="最小二乘估计" formula={String.raw`\hat{\theta}=\arg\min_\theta\|Y-\Phi\theta\|_2^2`}  trace={equationTraces.leastSquares} /><MathBlock label="MPC 目标函数" formula={String.raw`J=\sum_{i=0}^{N-1}\ell(x_{k+i},u_{k+i})+V_f(x_{k+N})`}  trace={equationTraces.mpcCost} /></div></section>
    <ReferenceDictionary />
  </>;
}
