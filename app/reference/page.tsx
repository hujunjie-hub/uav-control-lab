import { BookMarked, Search, Variable } from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { MathBlock } from "@/components/math-block";

const vars = [
  ["x", "状态向量", "位置、速度、姿态、角速度等系统状态"],
  ["u", "控制输入", "电机推力/力矩指令或分配后的执行器输入"],
  ["A, B", "连续状态矩阵", "线性化模型的状态与输入矩阵"],
  ["A_d, B_d", "离散状态矩阵", "按采样周期离散后的状态转移矩阵"],
  ["T_s", "采样周期", "离散状态更新之间的时间间隔"],
  ["Q, R, P", "MPC 权重矩阵", "状态误差、控制量与终端状态的权衡"],
  ["N", "预测步长", "MPC 预测窗口包含的离散步数"],
  ["v, w", "噪声/扰动", "测量噪声与过程扰动，需区分定义"],
];
export default function ReferencePage() {
  return <><PageHeading eyebrow="KNOWLEDGE INDEX / NOTATION STANDARD" title="公式与变量索引" description="统一符号、上下标、单位和物理含义，避免同一变量在不同章节中被重复定义或混用。" />
    <div className="info-strip"><BookMarked size={16} /><span>公式展示使用 KaTeX；分式采用标准上下结构。正式课程内容会补齐每个公式的来源、逐步推导、数值案例和程序映射。</span></div>
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">CORE EQUATIONS</div><h2>核心公式索引</h2></div><Search size={17} /></div><div className="formula-grid"><MathBlock label="连续状态空间" formula={String.raw`\dot{x}(t)=Ax(t)+Bu(t)`} /><MathBlock label="离散状态空间" formula={String.raw`x_{k+1}=A_dx_k+B_du_k`} /><MathBlock label="最小二乘估计" formula={String.raw`\hat{\theta}=\arg\min_\theta\|Y-\Phi\theta\|_2^2`} /><MathBlock label="MPC 目标函数" formula={String.raw`J=\sum_{i=0}^{N-1}\ell(x_{k+i},u_{k+i})+V_f(x_{k+N})`} /></div></section>
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">VARIABLE DICTIONARY</div><h2>变量与矩阵定义</h2></div><Variable size={18} /></div><div className="table-wrap"><table><thead><tr><th>符号</th><th>名称</th><th>工程含义</th></tr></thead><tbody>{vars.map((v) => <tr key={v[0]}><td className="symbol-cell">{v[0]}</td><td>{v[1]}</td><td>{v[2]}</td></tr>)}</tbody></table></div><div className="footnote">此表为项目初始符号规范。新增公式必须引用统一变量定义，并注明坐标系、单位、离散/连续域和下标含义。</div></section>
  </>;
}
