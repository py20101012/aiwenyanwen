import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 导出不依赖服务器的静态页面，可部署到 Vercel 或腾讯云 EdgeOne Pages。
  output: "export",
};

export default nextConfig;
