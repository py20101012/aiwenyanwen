import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "文言小径｜L1 初级",
  description: "通过语境学习文言文的 L1 初级演示版",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}

