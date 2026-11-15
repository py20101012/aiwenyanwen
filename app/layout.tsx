import type { Metadata } from "next";
import "./globals.css";
import "./scholar-theme.css";

export const metadata: Metadata = {
  title: "文言小径｜读古文，见天地",
  description: "五级训练册、四级入门短课、84 篇名篇选读与真题研读。读全文、找证据，整组作答并对照评分点；学习记录保存在本机。",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}

