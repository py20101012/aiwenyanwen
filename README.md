# 文言小径 · L1 初级 Demo

一个可直接演示的文言文 AI 学习 Demo。它先让学习者读全文，再把一个字词放回句子、上下文和全文中推理，最后通过小练习沉淀“需要积累”和“需要推理”的内容。

## 已实现

- 3 篇 L1 短文：欧阳苦读、性缓、宋濂嗜学
- 完整文章阅读；金色字词可点击
- 三层语境提示：本句 → 上下句 → 全文，最终才显示释义
- 每篇 3 道练习题，即时反馈与解释
- 结果页区分“今天需要积累的”与“今天学会推理的”
- 响应式界面，可在手机和电脑演示
- Supabase/PostgreSQL 初始表结构：文章、段落、字词提示、练习、学习记录

## 本地运行

需要 Node.js 20 或更高版本。

```bash
npm install
npm run dev
```

打开 `http://localhost:3000`。

## Supabase（可选，Demo 不配置也能运行）

当前页面为保证演示稳定，直接读取 `lib/content.ts` 的示例内容。要迁移到 Supabase：

1. 创建一个 Supabase 项目，在 SQL Editor 执行 `supabase/schema.sql`。
2. 复制 `.env.example` 为 `.env.local`，填写项目 URL 和匿名密钥。
3. 按 `articles → article_paragraphs → word_notes → practice_questions` 导入内容。
4. 生产版本接入 Supabase Auth 后，为 `learning_sessions` 与 `session_answers` 添加基于 `auth.uid()` 的读写策略。

## 海外与国内部署

1. 将本仓库导入 Vercel，框架选择 Next.js（通常会自动识别）。
2. Build Command 使用 `npm run build`，无需额外环境变量即可发布演示版。
3. 若接入 Supabase，在 Vercel 的 Environment Variables 中添加 `NEXT_PUBLIC_SUPABASE_URL` 和 `NEXT_PUBLIC_SUPABASE_ANON_KEY`，然后重新部署。

### 国内访问：Gitee Pages 或腾讯云静态网站

项目已启用静态导出。执行 `npm run build` 后会生成 `out/` 文件夹；将其中的全部文件上传到 Gitee Pages、腾讯云静态网站托管或阿里云 OSS 即可访问，不依赖 Vercel。

Gitee Pages 的最简流程：将仓库镜像到 Gitee，在仓库的 **服务 → Gitee Pages** 中选择部署目录 `out`。若平台不负责构建，先在本地或云构建中执行 `npm run build`，再上传 `out/` 内容。

## 后续最需要补的材料

- 3–10 篇已授权、可公开演示的 L1 文言文原文及准确出处
- 每篇的人工审定字词、释义、三个层级提示和 3–5 道题
- 目标学习者的年级与 L1 判定规则（例如字数、句式、常用词范围）
- 产品名称、Logo、主色和是否允许收集学习记录

