"use client";

import { useMemo, useState } from "react";
import { Copy, Search } from "lucide-react";

const variables = [
  { id: "x", symbol: "x", name: "状态向量", meaning: "位置、速度、姿态、角速度等系统内部状态；必须注明坐标系与排列顺序。", units: "按状态分量定义", domain: "连续 x(t) / 离散 xₖ" },
  { id: "u", symbol: "u", name: "控制输入", meaning: "电机推力/力矩、期望加速度或分配后的执行器输入。", units: "N、N·m、m/s² 等", domain: "连续 u(t) / 离散 uₖ" },
  { id: "a-b", symbol: "A, B", name: "连续状态矩阵", meaning: "A 将状态映射为状态变化率；B 将输入映射为状态变化率。元素量纲由状态与输入分量决定。", units: "依状态和输入定义", domain: "连续时间" },
  { id: "ad-bd", symbol: "A_d, B_d", name: "离散状态矩阵", meaning: "A_d 是一个采样周期内的状态转移矩阵；B_d 是零阶保持输入对下一采样状态的映射。", units: "依状态和输入定义", domain: "离散时间" },
  { id: "ts", symbol: "T_s", name: "采样周期", meaning: "相邻离散状态更新之间的时间间隔；预测时长通常为 N·T_s。", units: "s", domain: "采样系统" },
  { id: "q-r-p", symbol: "Q, R, P", name: "MPC 权重矩阵", meaning: "分别权衡阶段状态误差、控制输入和终端状态；权重应结合量纲归一化。", units: "取决于代价函数定义", domain: "优化问题" },
  { id: "n", symbol: "N", name: "预测步长", meaning: "预测窗口包含的离散状态转移步数；预测时长为 N·T_s。预测时域与控制时域是不同概念。", units: "无量纲整数", domain: "离散优化" },
  { id: "w-v", symbol: "w, v", name: "过程噪声 / 测量噪声", meaning: "w 进入状态演化；v 进入传感器测量。两者进入模型的位置不同，不能混为同一种噪声。", units: "与对应状态或测量分量一致", domain: "随机系统" },
  { id: "mass", symbol: "m", name: "飞行器质量", meaning: "平动动力学中的质量；同一合力作用下，质量越大，加速度越小。", units: "kg", domain: "连续物理模型" },
  { id: "inertia", symbol: "I", name: "转动惯量矩阵", meaning: "描述刚体绕各轴抵抗角加速度的程度；本项目教学模型使用 FRD 机体系对角惯量矩阵 diag(Iₓ,Iᵧ,I_z)。", units: "kg·m²", domain: "连续物理模型" },
  { id: "rotation", symbol: "R_b^n", name: "机体到 NED 的旋转矩阵", meaning: "把 FRD 机体系向量变换到 NED 世界坐标系；本项目使用 body-to-NED 姿态约定。", units: "无量纲", domain: "坐标变换" },
  { id: "gravity", symbol: "g^n", name: "NED 重力向量", meaning: "NED 的 D 轴向下为正，因此重力向量为 [0, 0, g]ᵀ。", units: "m/s²", domain: "世界坐标系 NED" },
  { id: "force", symbol: "F", name: "力与合力", meaning: "包括机体推力、重力、外部扰动力和阻力；向量相加前必须统一到同一坐标系。", units: "N", domain: "力学模型" },
  { id: "thrust", symbol: "T", name: "总旋翼推力", meaning: "四个旋翼推力的合力大小；FRD 机体系中推力沿负 z 轴。", units: "N", domain: "连续物理模型" },
  { id: "linear-drag", symbol: "c_v", name: "线性平动阻尼系数", meaning: "简化阻力模型 F_drag = −c_v v；把速度映射为与运动方向相反的阻力。", units: "N·s/m", domain: "连续物理模型" },
  { id: "omega", symbol: "ω = [p,q,r]ᵀ", name: "机体系角速度", meaning: "绕 FRD 机体 x、y、z 轴的角速度分量。", units: "rad/s", domain: "连续物理模型" },
  { id: "torque", symbol: "τ", name: "机体系力矩", meaning: "绕 FRD 机体轴的合力矩；决定角动量变化率。", units: "N·m", domain: "连续物理模型" },
  { id: "angular-damping", symbol: "c_ω", name: "线性角阻尼系数", meaning: "简化角阻尼力矩 τ_d = −c_ω ω；与角速度方向相反。", units: "N·m·s/rad", domain: "连续物理模型" },
  { id: "phi", symbol: "Φ", name: "回归矩阵", meaning: "把每个采样时刻的已知回归量按行堆叠形成的矩阵；列数等于待估参数个数。", units: "由回归量决定", domain: "系统辨识" },
  { id: "theta", symbol: "θ", name: "待估参数向量", meaning: "模型中需要由数据估计的未知参数，例如 ARX 模型的 a、b、c。", units: "依参数定义", domain: "系统辨识" },
  { id: "epsilon", symbol: "ε", name: "回归残差", meaning: "观测目标与模型拟合值之差；残差结构用于检查模型和噪声假设。", units: "与输出量一致", domain: "统计验证" },
  { id: "sigma2", symbol: "σ̂²", name: "残差方差估计", meaning: "经典线性回归假设下以 RSS/(n−p) 估计误差方差；不覆盖误差变量偏差或模型结构错误。", units: "输出单位的平方", domain: "统计估计" },
  { id: "hessian", symbol: "H", name: "QP Hessian 矩阵", meaning: "QP 目标函数的二次项矩阵；在线性 MPC 中由预测输入矩阵、状态权重和控制权重共同构成。", units: "依决策变量和代价函数定义", domain: "二次规划" },
  { id: "gradient", symbol: "q", name: "QP 梯度向量", meaning: "QP 目标函数的一次项系数；在线性 MPC 中随当前状态和参考轨迹改变。", units: "依决策变量和代价函数定义", domain: "二次规划" },
  { id: "sample-count", symbol: "n, p", name: "样本数与参数数", meaning: "n 是回归样本数，p 是待估参数数；经典残差方差估计使用 n−p 个自由度。", units: "无量纲整数", domain: "统计估计" },
  { id: "rss", symbol: "RSS", name: "残差平方和", meaning: "所有回归残差平方的总和；用于估计残差方差和比较拟合误差。", units: "输出单位的平方", domain: "统计估计" },
  { id: "instruments", symbol: "Z, P_Z", name: "工具变量与投影矩阵", meaning: "Z 是工具变量矩阵；P_Z = Z(ZᵀZ)⁻¹Zᵀ 把回归量投影到工具变量张成的空间。", units: "依工具变量定义", domain: "IV / 2SLS" },
  { id: "stacked-state-control", symbol: "X, U", name: "堆叠预测状态与控制序列", meaning: "X 堆叠预测窗口内各步状态；U 堆叠待优化的控制输入序列。", units: "各分量单位", domain: "线性 MPC" },
  { id: "prediction-matrices", symbol: "Ā, B̄", name: "堆叠预测矩阵", meaning: "Ā 把当前状态映射为未来状态序列；B̄ 把未来控制序列映射为未来状态变化。", units: "依状态与输入定义", domain: "线性 MPC" },
  { id: "stacked-weights", symbol: "Q̄, R̄", name: "堆叠代价权重", meaning: "Q̄ 汇总各预测步状态误差权重；R̄ 汇总各控制步输入权重。", units: "依代价函数定义", domain: "线性 MPC" },
  { id: "reference-stack", symbol: "X_r", name: "参考状态堆叠向量", meaning: "把预测窗口内每一步的参考状态按时间顺序堆叠形成的向量。", units: "与状态分量一致", domain: "线性 MPC" }
];

export function ReferenceDictionary() {
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState("");

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return variables;
    return variables.filter((item) => [item.symbol, item.name, item.meaning, item.units, item.domain]
      .some((value) => value.toLowerCase().includes(needle)));
  }, [query]);

  async function copySymbol(symbol: string) {
    try {
      await navigator.clipboard.writeText(symbol);
      setCopied(symbol);
    } catch {
      setCopied("复制失败");
    }
  }

  return (
    <section className="panel">
      <div className="panel-heading"><div><div className="eyebrow">VARIABLE DICTIONARY</div><h2>变量、单位与定义</h2></div><span className="tiny-tag">{filtered.length} / {variables.length}</span></div>
      <p className="panel-intro">公式中的变量链接会直接定位到这里。坐标系、单位和连续/离散时间域是变量定义的一部分，不应只记住符号。</p>
      <label className="experiment-search reference-search"><Search size={15} /><input aria-label="搜索变量索引" placeholder="搜索符号、名称、物理意义、单位或时间域…" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <div className="table-wrap">
        <table className="reference-table">
          <thead><tr><th>符号</th><th>名称</th><th>工程含义</th><th>单位</th><th>适用域</th><th></th></tr></thead>
          <tbody>
            {filtered.map((item) => (
              <tr id={"variable-" + item.id} key={item.id}>
                <td className="symbol-cell">{item.symbol}</td>
                <td>{item.name}</td>
                <td>{item.meaning}</td>
                <td>{item.units}</td>
                <td>{item.domain}</td>
                <td><button className="icon-button" aria-label={"复制符号 " + item.symbol} title="复制符号" onClick={() => copySymbol(item.symbol)}><Copy size={13} /></button></td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan={6}>没有匹配的变量定义。</td></tr>}
          </tbody>
        </table>
      </div>
      {copied && <p className="registry-footnote">{copied === "复制失败" ? copied : "已复制符号：" + copied}</p>}
    </section>
  );
}
