import { AudioWaveform, Database, Info, Waves } from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { MathBlock } from "@/components/math-block";
import { IdentificationLab } from "@/components/identification-lab";
import { QuadrotorMotorIdentificationLab } from "@/components/quadrotor-motor-identification-lab";

export default function IdentificationPage() {
  return <><PageHeading eyebrow="SYSTEM IDENTIFICATION / DATA TO MODEL" title="系统辨识实验室" description="从输入激励与输出响应中估计模型参数。重点检查激励是否充分、噪声如何进入、模型是否可辨识，以及残差是否仍有结构。" />
    <div className="info-strip"><Info size={16} /><span>ARX(1,1) 教学实验使用可复现合成数据；四旋翼推进系统辨识支持合成数据和同步台架 CSV 导入。只有完成传感器标定、时间同步与独立验证的台架结果，才可进一步用于物理模型；质量、惯量和气动参数的飞行日志辨识仍在后续阶段。</span></div>
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">INTERACTIVE EXPERIMENT 01</div><h2>带噪声的一阶模型参数辨识</h2></div><span className="tiny-tag">最小二乘 · ARX(1,1)</span></div><p className="panel-intro">分别调整激励类型、采样点数、过程噪声和测量噪声。运行后同时检查输入、测量输出、模型预测、一步残差和参数不确定度；相同随机种子可复现实验。</p>
      <MathBlock label="状态方程（过程噪声）" formula={String.raw`x_{k+1}=a x_k+b u_k+c+w_k`} note="xₖ：系统真实状态；uₖ：输入激励；a、b：待估动态参数；c：常值偏置；wₖ：过程噪声，作用于系统状态演化。" />
      <MathBlock label="测量方程（传感器噪声）" formula={String.raw`y_k=x_k+v_k`} note="yₖ：传感器测量值；vₖ：测量噪声。普通 ARX 最小二乘直接使用测量输出作为回归量，因此测量噪声可能引入误差变量偏差。" />
      <MathBlock label="最小二乘估计" formula={String.raw`\hat{\theta}=\arg\min_\theta\|Y-\Phi\theta\|_2^2,\qquad \theta=\begin{bmatrix}a&b&c\end{bmatrix}^T`} note="实际实现使用数值稳定的最小二乘求解器，并返回拟合序列、残差、参数标准差近似值与回归矩阵条件数。" />
      <IdentificationLab />
    </section>
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">PHYSICAL PARAMETER IDENTIFICATION / QUADROTOR</div><h2>从一阶黑箱模型走向四旋翼物理参数</h2></div><span className="tiny-tag">台架数据 · 最小二乘</span></div><p className="panel-intro">这组实验直接辨识六自由度模型使用的推进系统参数。与上面的 ARX 教学模型不同，这里分别利用电机转速瞬态、总推力和偏航反扭矩数据建立物理参数回归。</p><MathBlock label="电机一阶响应的精确离散模型" formula={String.raw`\Omega_{i,k+1}=\alpha\Omega_{i,k}+(1-\alpha)u_{i,k}\Omega_{\max},\qquad \alpha=e^{-T_s/\tau_m},\qquad \tau_m=-\frac{T_s}{\ln\alpha}`} note="Ωᵢ：第 i 个电机实测角速度（rad/s）；uᵢ：归一化转速指令；Ωmax：最大角速度；Ts：采样周期；τm：电机时间常数；该式假设每个采样区间内指令零阶保持。" /><MathBlock label="推力与偏航反扭矩回归" formula={String.raw`T=k_f\sum_{i=1}^{4}\Omega_i^2+b_T,\qquad \tau_z=-k_m\sum_{i=1}^{4}s_i\Omega_i^2+b_\tau,\qquad \boldsymbol s=[1,-1,1,-1]^T`} note="T：推力台测得的总推力（N）；τz：扭矩台测得的偏航反扭矩（N·m）；kf、km：待辨识系数；bT、bτ：用于吸收传感器零偏的回归截距。转子顺序与物理模型一致。" /><QuadrotorMotorIdentificationLab /></section>
    <div className="three-col-grid"><div className="panel mini-panel"><AudioWaveform size={18} /><h3>激励信号设计</h3><p>当前可切换 PRBS、分段阶跃和多正弦。下一步加入 Chirp、频谱覆盖和持续激励检查。</p></div><div className="panel mini-panel"><Waves size={18} /><h3>噪声与偏差</h3><p>分别注入过程噪声与传感器测量噪声，观察参数偏差、残差结构和预测误差的变化。</p></div><div className="panel mini-panel"><Database size={18} /><h3>数据可追溯</h3><p>原始台架 CSV、合成数据和派生数据集会登记到本地数据集版本库，保存内容校验值与来源关系；云端同步仍待数据库阶段接入。</p></div></div>
    <div className="panel"><div className="eyebrow">ENGINEERING CHECKLIST</div><h2>辨识结果不能只看拟合优度</h2><div className="check-grid"><div><strong>数据质量</strong><p>时间戳连续、单位一致、无明显丢包和饱和。</p></div><div><strong>激励充分性</strong><p>输入具备足够变化，参数不会因激励不足而耦合。</p></div><div><strong>残差检查</strong><p>残差均值、方差、自相关和输入相关性符合假设。</p></div><div><strong>独立验证</strong><p>使用未参与拟合的数据验证模型预测能力。</p></div></div></div>
  </>;
}
