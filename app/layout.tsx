import type { Metadata } from "next";
import "./globals.css";
import "./scholar-theme.css";

export const metadata: Metadata = {
  title: "文言小径｜读古文，见天地",
  description: "四级语境学习、84 篇名篇选读与 17 组真题研读。读全文、找线索、用证据推理；收藏、配套练习与手记保存在本机。",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}

