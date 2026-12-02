import type { Metadata } from "next";
import "katex/dist/katex.min.css";
import "./globals.css";
import { AppShell } from "@/components/app-shell";

export const metadata: Metadata = {
  title: "UAV Control Lab | 无人机控制知识体系与交互实验平台",
  description: "从数学工具、系统建模、系统辨识到 MPC/NMPC 与闭环仿真的递进式无人机控制教学平台。",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
