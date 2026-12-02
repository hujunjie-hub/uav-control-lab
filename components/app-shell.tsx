"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity, Boxes, BrainCircuit, ClipboardList, FlaskConical, Gauge,
  Database, GraduationCap, Home, Library, RadioTower, Workflow,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

const groups: { title: string; items: { label: string; href: string; icon: LucideIcon }[] }[] = [
  { title: "工作台", items: [{ label: "总览", href: "/", icon: Home }, { label: "学习路线", href: "/learning", icon: GraduationCap }] },
  { title: "理论中心", items: [
    { label: "连续与离散模型", href: "/discretization", icon: Workflow },
    { label: "系统辨识", href: "/identification", icon: Activity },
    { label: "MPC 与优化", href: "/mpc", icon: BrainCircuit },
    { label: "公式与变量索引", href: "/reference", icon: Library },
  ] },
  { title: "工程实验", items: [
    { label: "闭环实验工作台", href: "/workspace", icon: Workflow },
    { label: "仿真实验记录", href: "/experiments", icon: FlaskConical },
    { label: "数据集库", href: "/datasets", icon: Database },
    { label: "模型库", href: "/models", icon: Boxes },
    { label: "学习与复习记录", href: "/records", icon: ClipboardList },
  ] },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="app-frame">
      <aside className="sidebar">
        <Link href="/" className="brand-lockup">
          <span className="brand-mark"><RadioTower size={20} /></span>
          <span><strong>UAV CONTROL LAB</strong><small>FLIGHT DYNAMICS WORKSPACE</small></span>
        </Link>
        <div className="workspace-pill"><span className="status-dot" /> 本地工程工作区 <span className="pill-tail">DEV</span></div>
        <nav className="side-nav">
          {groups.map((group) => (
            <div className="nav-group" key={group.title}>
              <div className="nav-caption">{group.title}</div>
              {group.items.map((item) => {
                const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
                const Icon = item.icon;
                return <Link className={`nav-link ${active ? "active" : ""}`} href={item.href} key={item.href}>
                  <Icon size={17} strokeWidth={1.8} /><span>{item.label}</span>{active && <span className="active-rail" />}
                </Link>;
              })}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note"><div className="note-icon"><Gauge size={16} /></div><div><strong>工程原则</strong><p>模型、数据、算法与结论保持可追溯。</p></div></div>
          <div className="version-line"><span>UAV CONTROL LAB</span><span>v0.1.0</span></div>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb"><span>UAV CONTROL LAB</span><span className="crumb-sep">/</span><span>ENGINEERING WORKSPACE</span></div>
          <div className="topbar-right"><span className="topbar-chip"><span className="status-dot" /> LOCAL MODE</span><span className="avatar">U</span></div>
        </header>
        <div className="page-content">{children}</div>
        <footer className="app-footer"><span>UAV CONTROL LAB · SYSTEM IDENTIFICATION & MODEL PREDICTIVE CONTROL</span><span>理论学习与工程验证分层管理</span></footer>
      </main>
    </div>
  );
}
