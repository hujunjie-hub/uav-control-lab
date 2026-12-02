import { AudioWaveform, Database, Info, Waves } from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { LearningContext } from "@/components/learning-context";
import { KnowledgeCheckpoints } from "@/components/knowledge-checkpoints";
import { MathBlock } from "@/components/math-block";
import { equationTraces } from "@/lib/equation-traces";
import { IdentificationLab } from "@/components/identification-lab";
import { QuadrotorMotorIdentificationLab } from "@/components/quadrotor-motor-identification-lab";
import { StatisticsDerivationLesson } from "@/components/derivation-lessons";

export default function IdentificationPage() {
  return <><PageHeading eyebrow="SYSTEM IDENTIFICATION / DATA TO MODEL" title="系统辨识实验室" description="在模型结构已经明确的前提下，通过输入激励和输出数据估计未知参数，并使用残差、不确定度和独立数据判断模型是否可信。" />
    <LearningContext stageIds={["04"]} />
    <StatisticsDerivationLesson />
    <div className="info-strip"><Info size={16} /><span>ARX(1,1) 教学实验使用可复现合成数据；四旋翼推进系统辨识支持合成数据和同步测量 CSV 导入。导入数据必须保留单位、时间同步、工况和数据来源，并使用独立数据验证。质量、惯量和气动参数的扩展辨识属于后续高级建模专题。</span></div>
    <div className="assumption-note"><strong>辨识与离散化不是一回事</strong><span>ARX 可以直接用采样输入/输出数据估计离散模型参数；推进模型也可以从采样响应估计物理参数。后面的 ZOH/RK4 则是把已知连续模型转换成离散状态更新关系。数据采样是辨识的条件之一，但不等于完成了连续模型离散化。</span></div>
    <section className="panel" id="arx-identification-lab"><div className="panel-heading"><div><div className="eyebrow">INTERACTIVE EXPERIMENT 01</div><h2>带噪声的一阶模型参数辨识</h2></div><span className="tiny-tag">最小二乘 · ARX(1,1)</span></div><p className="panel-intro">分别调整激励类型、采样点数、过程噪声和测量噪声。运行后同时检查输入、测量输出、模型预测、一步残差和参数不确定度；相同随机种子可复现实验。</p>
      <MathBlock label="状态方程（过程噪声）" formula={String.raw`x_{k+1}=a x_k+b u_k+c+w_k`} note="xₖ：系统真实状态；uₖ：输入激励；a、b：待估动态参数；c：常值偏置；wₖ：过程噪声，作用于系统状态演化。"  trace={equationTraces.arxState} />
      <MathBlock label="测量方程（传感器噪声）" formula={String.raw`y_k=x_k+v_k`} note="yₖ：传感器测量值；vₖ：测量噪声。普通 ARX 最小二乘直接使用测量输出作为回归量，因此测量噪声可能引入误差变量偏差。"  trace={equationTraces.arxMeasurement} />
      <MathBlock label="最小二乘估计" formula={String.raw`\hat{\theta}=\arg\min_\theta\|Y-\Phi\theta\|_2^2,\qquad \theta=\begin{bmatrix}a&b&c\end{bmatrix}^T`} note="Y=[y₁,…,yₙ]ᵀ 是下一采样点的测量输出；Φ 的每一行是 [yₖ,uₖ,1]，分别对应上一时刻测量输出、当前输入和常值偏置；θ=[a,b,c]ᵀ。由于 yₖ 含测量噪声，噪声会进入回归量，普通最小二乘可能产生误差变量偏差。实现返回拟合序列、残差、参数标准差近似值与回归矩阵条件数。"  trace={equationTraces.leastSquares} />
      <IdentificationLab />
    </section>
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">PHYSICAL PARAMETER IDENTIFICATION / QUADROTOR</div><h2>从一阶黑箱模型走向四旋翼物理参数</h2></div><span className="tiny-tag">台架数据 · 最小二乘</span></div><p className="panel-intro">这组实验直接估计六自由度模型使用的推进系统参数。与上面的 ARX 教学模型不同，这里利用电机转速瞬态、总推力和偏航反扭矩数据建立物理参数回归。注意：系统辨识估计的是已选模型结构中的未知参数，不会自动证明模型结构本身正确。</p><MathBlock label="电机一阶响应的精确离散模型" formula={String.raw`\Omega_{i,k+1}=\alpha_m\Omega_{i,k}+(1-\alpha_m)u_{i,k}\Omega_{\max},\qquad \alpha_m=e^{-T_s/\tau_m},\qquad \tau_m=-\frac{T_s}{\ln\alpha_m}`} note="Ωᵢ：第 i 个电机实测角速度（rad/s）；uᵢ：归一化转速指令；Ωmax：最大角速度；Ts：采样周期；τm：电机时间常数；该式假设每个采样区间内指令零阶保持。"  trace={equationTraces.motorLag} /><MathBlock label="推力与偏航反扭矩回归" formula={String.raw`T=k_f\sum_{i=1}^{4}\Omega_i^2+b_T,\qquad \tau_z=-k_m\sum_{i=1}^{4}s_i\Omega_i^2+b_\tau,\qquad \boldsymbol s=[1,-1,1,-1]^T`} note="T：推力台测得的总推力（N）；τz：扭矩台测得的偏航反扭矩（N·m）；kf、km：待辨识系数；bT、bτ：用于吸收传感器零偏的回归截距。转子顺序与物理模型一致。"  trace={equationTraces.propulsionRegression} /><QuadrotorMotorIdentificationLab /></section>
    <div className="three-col-grid"><div className="panel mini-panel"><AudioWaveform size={18} /><h3>激励信号设计</h3><p>当前可切换 PRBS、分段阶跃和多正弦。下一步加入 Chirp、频谱覆盖和持续激励检查。</p></div><div className="panel mini-panel"><Waves size={18} /><h3>噪声与偏差</h3><p>分别注入过程噪声与传感器测量噪声，观察参数偏差、残差结构和预测误差的变化。</p></div><div className="panel mini-panel"><Database size={18} /><h3>数据可追溯</h3><p>当前实验历史保存在本浏览器，可导出 CSV；云端数据集、模型版本和用户同步将在数据库阶段接入。</p></div></div>
    <div className="panel"><div className="eyebrow">ENGINEERING CHECKLIST</div><h2>辨识结果不能只看拟合优度</h2><div className="check-grid"><div><strong>数据质量</strong><p>时间戳连续、单位一致、无明显丢包和饱和。</p></div><div><strong>激励充分性</strong><p>输入具备足够变化，参数不会因激励不足而耦合。</p></div><div><strong>残差检查</strong><p>残差均值、方差、自相关和输入相关性符合假设。</p></div><div><strong>独立验证</strong><p>使用未参与拟合的数据验证模型预测能力。</p></div></div></div>
    <KnowledgeCheckpoints stageIds={["04"]} />
  </>;
}
