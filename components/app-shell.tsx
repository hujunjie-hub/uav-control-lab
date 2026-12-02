"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity, Atom, BookOpen, BrainCircuit, ClipboardList,
  Database, FlaskConical, Gauge, GraduationCap, Home, Library, RadioTower,
  Sigma, Workflow,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

const groups: { title: string; items: { label: string; href: string; icon: LucideIcon }[] }[] = [
  { title: "学习主线", items: [
    { label: "总览", href: "/", icon: Home },
    { label: "知识体系", href: "/learning", icon: GraduationCap },
  ] },
  { title: "理论与模型", items: [
    { label: "基础理论", href: "/foundations", icon: BookOpen },
    { label: "四旋翼物理模型", href: "/models", icon: Atom },
    { label: "系统响应与线性化", href: "/dynamics", icon: Activity },
    { label: "系统辨识", href: "/identification", icon: Activity },
    { label: "连续系统离散化", href: "/discretization", icon: Sigma },
    { label: "优化与 MPC/NMPC", href: "/mpc", icon: BrainCircuit },
    { label: "公式与变量索引", href: "/reference", icon: Library },
  ] },
  { title: "实验与沉淀", items: [
    { label: "综合闭环仿真", href: "/workspace", icon: Workflow },
    { label: "实验运行记录", href: "/experiments", icon: FlaskConical },
    { label: "数据集版本库", href: "/datasets", icon: Database },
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
          <span><strong>UAV CONTROL LAB</strong><small>CONTROL LEARNING PLATFORM</small></span>
        </Link>
        <div className="workspace-pill"><span className="status-dot" /> 本地教学工作区 <span className="pill-tail">LAB</span></div>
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
          <div className="sidebar-note"><div className="note-icon"><Gauge size={16} /></div><div><strong>学习原则</strong><p>概念、推导、模型与实验保持连续。</p></div></div>
          <div className="version-line"><span>UAV CONTROL LAB</span><span>v0.2.0</span></div>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb"><span>UAV CONTROL LAB</span><span className="crumb-sep">/</span><span>KNOWLEDGE & INTERACTIVE LEARNING</span></div>
          <div className="topbar-right"><span className="topbar-chip"><span className="status-dot" /> LOCAL MODE</span><span className="avatar">U</span></div>
        </header>
        <div className="page-content">{children}</div>
        <footer className="app-footer"><span>UAV CONTROL LAB · SYSTEM MODELLING & PREDICTIVE CONTROL</span><span>知识教学与交互仿真平台</span></footer>
      </main>
    </div>
  );
}
