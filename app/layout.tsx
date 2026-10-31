import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "文言小径｜四级语境学习",
  description: "从启蒙到拔高，100 篇梯度练习与 8 篇经典短文。读全文、找线索、用证据推理，在本机保存学习与复习记录。",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}

