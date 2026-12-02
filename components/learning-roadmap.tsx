"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight } from "lucide-react";

type Phase = {
  id: string;
  title: string;
  duration: string;
  status: string;
  href: string;
  topics: string[];
  output: string;
};

const STORAGE_KEY = "uav-control-lab:learning-progress:v1";
const phases: Phase[] = [
  { id: "01", title: "物理建模与状态空间", duration: "建议 1–2 周", status: "当前重点", href: "/reference", topics: ["坐标系、姿态表示与旋转矩阵", "四旋翼平动与转动动力学", "电机推力、力矩与控制分配", "状态变量、控制输入与扰动建模"], output: "四旋翼连续时间状态方程与变量表" },
  { id: "02", title: "连续系统离散化", duration: "建议 1 周", status: "下一阶段", href: "/discretization", topics: ["采样与零阶保持假设", "ZOH 矩阵指数推导", "RK4 的 k₁、k₂、k₃、k₄ 构造", "离散化误差与采样周期选择"], output: "可对比的离散模型与误差报告" },
  { id: "03", title: "带噪声系统辨识", duration: "建议 2 周", status: "待开始", href: "/identification", topics: ["激励信号设计：PRBS、Chirp、多正弦", "测量噪声、过程噪声与偏差", "最小二乘、递推最小二乘", "ABCD 参数估计、可辨识性与残差检验"], output: "带数据来源与置信评估的模型版本" },
  { id: "04", title: "线性 MPC 数学基础", duration: "建议 2 周", status: "待开始", href: "/mpc", topics: ["有限时域最优控制问题", "拉格朗日乘子与 KKT 条件", "QP 标准形式与求解器", "代价函数、硬约束与软约束"], output: "可运行的线性 MPC 与约束测试" },
  { id: "05", title: "NMPC 与非线性求解", duration: "建议 2 周", status: "待开始", href: "/mpc", topics: ["非线性状态转移模型", "直接多重打靶与数值积分", "SQP / 内点法与 warm start", "求解失败、超时与安全回退"], output: "四旋翼 NMPC 仿真基线" },
  { id: "06", title: "MPC 联调与滚动优化", duration: "建议 1–2 周", status: "待开始", href: "/mpc", topics: ["参考轨迹与局部目标的层级关系", "滚动优化与时间一致性", "预测步长、控制周期与计算预算", "约束不可行诊断与上层重规划"], output: "FMS—MPC—执行器联调记录" },
  { id: "07", title: "Host / SIL / 真实飞控", duration: "持续迭代", status: "待开始", href: "/experiments", topics: ["调度抖动、传感器时间戳与延迟", "任务周期、控制频率与数据更新频率", "执行器饱和、限幅与故障回退", "模型失配、负载变化与在线监测"], output: "真实飞控验证报告与部署约束" },
];

export function LearningRoadmap() {
  const [completed, setCompleted] = useState<Record<string, boolean>>({});
  const [loaded, setLoaded] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const saved = raw ? JSON.parse(raw) : {};
      if (saved && typeof saved === "object" && !Array.isArray(saved)) setCompleted(saved as Record<string, boolean>);
    } catch {
      window.localStorage.removeItem(STORAGE_KEY);
    } finally {
      setLoaded(true);
    }
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (loaded) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(completed));
  }, [completed, loaded]);

  const totals = useMemo(() => {
    const total = phases.reduce((sum, phase) => sum + phase.topics.length, 0);
    const done = Object.entries(completed).filter(([key, value]) => value && phases.some((phase) => key.startsWith(`${phase.id}:`))).length;
    return { total, done, percent: Math.round((done / total) * 100) };
  }, [completed]);

  function toggleTopic(key: string, value: boolean) {
    setCompleted((previous) => ({ ...previous, [key]: value }));
  }

  return (
    <>
      <section className="panel learning-progress-panel">
        <div className="learning-progress-heading"><div><div className="eyebrow">YOUR ENGINEERING PROGRESS</div><h2>整体学习进度</h2></div><strong>{totals.percent}%</strong></div>
        <div className="progress-track learning-total-track"><span style={{ width: `${totals.percent}%` }} /></div>
        <p>{totals.done} / {totals.total} 个学习目标已完成 · 勾选状态仅保存在当前浏览器</p>
      </section>

      <div className="phase-list">
        {phases.map((phase, index) => {
          const done = phase.topics.filter((_, topicIndex) => completed[`${phase.id}:${topicIndex}`]).length;
          const percent = Math.round((done / phase.topics.length) * 100);
          return (
            <section className={`phase-card ${index === 0 ? "phase-active" : ""}`} key={phase.id}>
              <div className="phase-index">{phase.id}</div>
              <div className="phase-content">
                <div className="phase-head">
                  <div><div className="phase-meta">{phase.duration} · {phase.status}</div><h2>{phase.title}</h2></div>
                  <span className={index === 0 ? "state-current" : "state-muted"}>{done}/{phase.topics.length} 已完成</span>
                </div>
                <div className="phase-progress"><div className="progress-track"><span style={{ width: `${percent}%` }} /></div><small>{percent}%</small></div>
                <div className="topic-grid">
                  {phase.topics.map((topic, topicIndex) => {
                    const key = `${phase.id}:${topicIndex}`;
                    return (
                      <label className={completed[key] ? "topic-item topic-complete" : "topic-item"} key={key}>
                        <input type="checkbox" checked={Boolean(completed[key])} onChange={(event) => toggleTopic(key, event.target.checked)} />
                        <span>{topic}</span>
                      </label>
                    );
                  })}
                </div>
                <div className="phase-output"><span>阶段产出</span><strong>{phase.output}</strong><Link href={phase.href} className="phase-module-link">进入相关工作区 <ArrowUpRight size={13} /></Link></div>
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
