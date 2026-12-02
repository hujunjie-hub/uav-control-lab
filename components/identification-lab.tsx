"use client";

import { useState } from "react";
import { Play, RotateCcw } from "lucide-react";

type Result = { a: number; b: number; c: number; rmse: number; r2: number; samples: number };

export function IdentificationLab() {
  const [noise, setNoise] = useState(0.04);
  const [amplitude, setAmplitude] = useState(0.8);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function runExperiment() {
    setBusy(true); setError("");
    try {
      const n = 120; const y = [0]; const u: number[] = [];
      let seed = 19;
      const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let k = 0; k < n; k++) {
        const uk = (Math.floor(k / 8) % 2 ? 1 : -1) * amplitude;
        u.push(uk);
        y.push(0.91 * y[k] + 0.16 * uk + (rand() - 0.5) * 2 * noise);
      }
      const base = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1";
      const response = await fetch(`${base}/identification/least-squares`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: u, output: y, model: "arx_1_1" }),
      });
      if (!response.ok) throw new Error(`API 返回 ${response.status}。请确认 Python 后端已启动。`);
      setResult(await response.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : "实验运行失败");
    } finally { setBusy(false); }
  }

  return <div className="lab-panel"><div className="lab-controls">
    <div className="control-row"><label htmlFor="noise">测量噪声幅值</label><strong>{noise.toFixed(2)}</strong></div>
    <input id="noise" type="range" min="0" max="0.25" step="0.01" value={noise} onChange={(e) => setNoise(Number(e.target.value))} />
    <div className="control-row"><label htmlFor="amplitude">激励信号幅值</label><strong>{amplitude.toFixed(2)}</strong></div>
    <input id="amplitude" type="range" min="0.2" max="1.5" step="0.05" value={amplitude} onChange={(e) => setAmplitude(Number(e.target.value))} />
    <div className="button-row"><button className="primary-button" onClick={runExperiment} disabled={busy}><Play size={15} />{busy ? "计算中…" : "运行辨识实验"}</button><button className="ghost-button" onClick={() => { setResult(null); setError(""); }}><RotateCcw size={14} />重置结果</button></div>
    <p className="small-hint">当前示例使用确定性伪随机噪声与阶跃序列激励，便于复现实验。它是教学用 ARX(1,1) 示例，不代表真实飞行器辨识结果。</p>
  </div>
  <div className="result-panel"><div className="result-title">辨识结果</div>{error ? <div className="error-message">{error}</div> : result ? <>
    <div className="parameter-grid"><div><span>估计 a</span><b>{result.a.toFixed(5)}</b></div><div><span>估计 b</span><b>{result.b.toFixed(5)}</b></div><div><span>偏置 c</span><b>{result.c.toFixed(5)}</b></div></div>
    <div className="result-foot"><span>RMSE <b>{result.rmse.toFixed(5)}</b></span><span>R² <b>{result.r2.toFixed(4)}</b></span><span>样本 <b>{result.samples}</b></span></div>
  </> : <div className="empty-result"><div className="empty-glyph">Σ</div><p>调整噪声和激励幅值，然后运行实验。</p><span>结果将在这里显示</span></div>}</div></div>;
}
