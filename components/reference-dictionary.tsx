"use client";

import { useMemo, useState } from "react";
import { Copy, Search } from "lucide-react";

const variables = [
  { symbol: "x", name: "状态向量", meaning: "位置、速度、姿态、角速度等系统状态；必须注明坐标系与排列顺序。", units: "按状态分量定义", domain: "连续 x(t) / 离散 xₖ" },
  { symbol: "u", name: "控制输入", meaning: "电机推力/力矩、期望加速度或分配后的执行器输入。", units: "N、N·m、m/s² 等", domain: "连续 u(t) / 离散 uₖ" },
  { symbol: "A, B", name: "连续状态矩阵", meaning: "连续线性模型的状态与输入矩阵；元素量纲由状态和输入量纲共同决定。", units: "依状态与输入定义", domain: "连续时间" },
  { symbol: "A_d, B_d", name: "离散状态矩阵", meaning: "按采样周期离散后的状态转移矩阵与输入矩阵。", units: "依状态与输入定义", domain: "离散时间" },
  { symbol: "T_s", name: "采样周期", meaning: "相邻离散状态更新之间的时间间隔。", units: "s", domain: "采样系统" },
  { symbol: "Q, R, P", name: "MPC 权重矩阵", meaning: "分别权衡状态误差、控制输入和终端状态；需要结合量纲归一化。", units: "取决于代价函数定义", domain: "优化问题" },
  { symbol: "N", name: "预测步长", meaning: "预测窗口包含的离散状态转移步数；预测时长为 N·Tₛ。", units: "无量纲整数", domain: "离散优化" },
  { symbol: "w, v", name: "过程噪声 / 测量噪声", meaning: "w 进入状态演化，v 进入传感器测量；不能混为同一种噪声。", units: "与对应状态分量一致", domain: "随机系统" },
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
      <label className="experiment-search reference-search"><Search size={15} /><input aria-label="搜索变量索引" placeholder="搜索符号、名称、物理意义、单位或时间域…" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <div className="table-wrap">
        <table className="reference-table">
          <thead><tr><th>符号</th><th>名称</th><th>工程含义</th><th>单位</th><th>适用域</th><th></th></tr></thead>
          <tbody>
            {filtered.map((item) => (
              <tr key={item.symbol}>
                <td className="symbol-cell">{item.symbol}</td>
                <td>{item.name}</td>
                <td>{item.meaning}</td>
                <td>{item.units}</td>
                <td>{item.domain}</td>
                <td><button className="icon-button" aria-label={`复制符号 ${item.symbol}`} title="复制符号" onClick={() => copySymbol(item.symbol)}><Copy size={13} /></button></td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan={6}>没有匹配的变量定义。</td></tr>}
          </tbody>
        </table>
      </div>
      {copied && <p className="registry-footnote">{copied === "复制失败" ? copied : `已复制符号：${copied}`}</p>}
    </section>
  );
}
