import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 同一份代码既可部署在 Vercel，也可导出到 Gitee Pages、腾讯云静态网站等国内托管平台。
  output: "export",
};

export default nextConfig;

