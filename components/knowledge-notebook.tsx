"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Search, Trash2 } from "lucide-react";

type Status = "待理解" | "理解中" | "待实验" | "已掌握";
type KnowledgeCard = {
  id: string;
  title: string;
  question: string;
  tag: string;
  status: Status;
  notes: string;
  updatedAt: string;
};

const STORAGE_KEY = "uav-control-lab:knowledge-cards:v1";
const INITIAL_CARDS: KnowledgeCard[] = [
  {
    id: "K-001",
    title: "MPC 时间一致性",
    question: "在无扰动、模型完全准确且预测状态等于实际状态时，第一次求解的剩余控制序列是否等于下一次重新求解的最优序列？",
    tag: "滚动优化",
    status: "待实验",
    notes: "需要明确目标轨迹、终端代价和终端约束是否保持一致。",
    updatedAt: "2026-12-02",
  },
  {
    id: "K-002",
    title: "ZOH 与 RK4 的区别",
    question: "ZOH 在保持假设下给出采样点精确离散模型；RK4 是对一般微分方程的数值积分近似。两者的适用边界是什么？",
    tag: "离散化",
    status: "理解中",
    notes: "ZOH 对线性模型和采样周期内恒定输入成立；RK4 是积分算法。",
    updatedAt: "2026-12-02",
  },
  {
    id: "K-003",
    title: "参考轨迹与局部目标",
    question: "FMS 提供全局/分段参考，MPC 在有限预测窗口内跟踪局部参考；不可行时如何向上层反馈？",
    tag: "系统联调",
    status: "待理解",
    notes: "",
    updatedAt: "2026-12-02",
  },
];

export function KnowledgeNotebook() {
  const [cards, setCards] = useState<KnowledgeCard[]>(INITIAL_CARDS);
  const [query, setQuery] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newQuestion, setNewQuestion] = useState("");
  const [loaded, setLoaded] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as KnowledgeCard[];
        if (Array.isArray(saved)) setCards(saved);
      }
    } catch {
      window.localStorage.removeItem(STORAGE_KEY);
    } finally {
      setLoaded(true);
    }
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (loaded) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cards));
  }, [cards, loaded]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return cards;
    return cards.filter((card) => [card.title, card.question, card.tag, card.notes]
      .some((value) => value.toLowerCase().includes(needle)));
  }, [cards, query]);

  const counts = {
    total: cards.length,
    review: cards.filter((card) => card.status !== "已掌握").length,
    mastered: cards.filter((card) => card.status === "已掌握").length,
  };

  function updateCard(id: string, patch: Partial<KnowledgeCard>) {
    setCards((previous) => previous.map((card) => card.id === id
      ? { ...card, ...patch, updatedAt: new Date().toISOString() }
      : card));
  }

  function addCard() {
    const title = newTitle.trim();
    const question = newQuestion.trim();
    if (!title || !question) return;
    const card: KnowledgeCard = {
      id: `K-${Date.now()}`,
      title,
      question,
      tag: "自定义问题",
      status: "待理解",
      notes: "",
      updatedAt: new Date().toISOString(),
    };
    setCards((previous) => [card, ...previous]);
    setNewTitle("");
    setNewQuestion("");
  }

  return (
    <div className="knowledge-notebook">
      <div className="metric-grid compact-metrics">
        <div className="metric-card"><div className="metric-label">知识卡片</div><div className="metric-value">{counts.total}</div><div className="metric-detail">浏览器本地保存</div></div>
        <div className="metric-card"><div className="metric-label">待复习 / 待验证</div><div className="metric-value">{counts.review}</div><div className="metric-detail">理解中、待理解或待实验</div></div>
        <div className="metric-card"><div className="metric-label">已掌握</div><div className="metric-value">{counts.mastered}</div><div className="metric-detail">可继续安排周期复习</div></div>
      </div>

      <section className="panel">
        <div className="panel-heading">
          <div><div className="eyebrow">KNOWLEDGE CARDS</div><h2>问题、理解与验证记录</h2></div>
          <span className="tiny-tag">自动保存在本浏览器</span>
        </div>
        <label className="experiment-search knowledge-search"><Search size={15} /><input aria-label="搜索知识卡片" placeholder="搜索问题、主题或自己的理解…" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <div className="knowledge-list editable-knowledge-list">
          {filtered.map((card) => (
            <article className="knowledge-card editable-knowledge-card" key={card.id}>
              <div className="knowledge-card-top"><span className="module-tag">{card.tag}</span><span className="registry-id">{card.id}</span></div>
              <h3>{card.title}</h3>
              <p>{card.question}</p>
              <label className="field-label" htmlFor={`notes-${card.id}`}>我的理解 / 推导 / 实验结论</label>
              <textarea id={`notes-${card.id}`} className="knowledge-notes" rows={3} value={card.notes} onChange={(event) => updateCard(card.id, { notes: event.target.value })} placeholder="记录公式推导、数值案例、程序映射和仍未解决的问题…" />
              <div className="knowledge-card-footer">
                <label className="knowledge-status-label" htmlFor={`status-${card.id}`}>掌握状态</label>
                <select id={`status-${card.id}`} className="field-select knowledge-status" value={card.status} onChange={(event) => updateCard(card.id, { status: event.target.value as Status })}>
                  <option value="待理解">待理解</option>
                  <option value="理解中">理解中</option>
                  <option value="待实验">待实验</option>
                  <option value="已掌握">已掌握</option>
                </select>
                <span className="knowledge-updated">更新于 {new Date(card.updatedAt).toLocaleDateString()}</span>
                <button className="icon-button" title="删除卡片" aria-label={`删除 ${card.title}`} onClick={() => setCards((previous) => previous.filter((item) => item.id !== card.id))}><Trash2 size={13} /></button>
              </div>
            </article>
          ))}
          {filtered.length === 0 && <div className="history-empty">没有匹配的问题卡片。</div>}
        </div>
      </section>

      <section className="panel add-knowledge-panel">
        <div className="panel-heading"><div><div className="eyebrow">CAPTURE A QUESTION</div><h2>新增问题卡片</h2></div><Plus size={18} /></div>
        <label className="field-label" htmlFor="new-card-title">问题标题</label>
        <input id="new-card-title" className="field-number knowledge-title-input" value={newTitle} onChange={(event) => setNewTitle(event.target.value)} placeholder="例如：测量噪声为什么会导致最小二乘偏差？" />
        <label className="field-label" htmlFor="new-card-question">需要解决的问题</label>
        <textarea id="new-card-question" className="knowledge-notes" rows={3} value={newQuestion} onChange={(event) => setNewQuestion(event.target.value)} placeholder="把具体疑问、适用条件或工程现象写清楚…" />
        <div className="button-row"><button className="primary-button" onClick={addCard} disabled={!newTitle.trim() || !newQuestion.trim()}><Plus size={14} />添加问题</button></div>
      </section>
      <p className="registry-footnote">知识卡片保存在当前浏览器，不会自动同步到其他设备。云端同步和账户级学习进度将在 Supabase 接入阶段实现。</p>
    </div>
  );
}
