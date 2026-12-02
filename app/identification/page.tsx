import { AudioWaveform, Database, Info, Waves } from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { MathBlock } from "@/components/math-block";
import { IdentificationLab } from "@/components/identification-lab";

export default function IdentificationPage() {
  return <><PageHeading eyebrow="SYSTEM IDENTIFICATION / DATA TO MODEL" title="系统辨识实验室" description="从输入激励与输出响应中估计模型参数。重点检查激励是否充分、噪声如何进入、模型是否可辨识，以及残差是否仍有结构。" />
    <div className="info-strip"><Info size={16} /><span>当前提供一个可运行的 ARX(1,1) 教学实验。真实四旋翼辨识需要接入经过时间同步、单位校验和安全审查的飞行数据。</span></div>
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">INTERACTIVE EXPERIMENT 01</div><h2>带噪声的一阶模型参数辨识</h2></div><span className="tiny-tag">最小二乘 · ARX(1,1)</span></div><p className="panel-intro">使用离散模型作为示例：由上一时刻状态、当前输入和偏置项预测下一时刻输出。调整噪声幅值与激励幅值，观察参数估计和拟合误差的变化。</p>
      <MathBlock label="辨识模型" formula={String.raw`y_{k+1}=a y_k+b u_k+c+v_k`} note="yₖ：测量输出；uₖ：控制输入；a、b：待估参数；c：常值偏置；vₖ：测量噪声或未建模项。" />
      <MathBlock label="最小二乘估计" formula={String.raw`\hat{\theta}=\left(\Phi^T\Phi\right)^{-1}\Phi^T Y,\qquad \theta=\begin{bmatrix}a&b&c\end{bmatrix}^T`} note="实际实现使用数值稳定的最小二乘求解器，而不是显式计算矩阵逆。" />
      <IdentificationLab />
    </section>
    <div className="three-col-grid"><div className="panel mini-panel"><AudioWaveform size={18} /><h3>激励信号设计</h3><p>PRBS、Chirp、多正弦与分段阶跃。激励频带应覆盖目标动力学，且不能突破飞行安全边界。</p></div><div className="panel mini-panel"><Waves size={18} /><h3>噪声与偏差</h3><p>区分传感器测量噪声、过程扰动、时间同步误差、量化误差和结构性模型失配。</p></div><div className="panel mini-panel"><Database size={18} /><h3>数据可追溯</h3><p>保存原始数据、预处理、激励参数、估计算法、参数协方差、残差与模型版本。</p></div></div>
    <div className="panel"><div className="eyebrow">ENGINEERING CHECKLIST</div><h2>辨识结果不能只看拟合优度</h2><div className="check-grid"><div><strong>数据质量</strong><p>时间戳连续、单位一致、无明显丢包和饱和。</p></div><div><strong>激励充分性</strong><p>输入具备足够变化，参数不会因激励不足而耦合。</p></div><div><strong>残差检查</strong><p>残差均值、方差、自相关和输入相关性符合假设。</p></div><div><strong>独立验证</strong><p>使用未参与拟合的数据验证模型预测能力。</p></div></div></div>
  </>;
}
