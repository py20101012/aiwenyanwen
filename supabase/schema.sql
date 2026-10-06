-- 文言小径 L1 Demo：Supabase/PostgreSQL 初始结构
-- 演示站默认使用 lib/content.ts 中的种子数据；建表后可逐步替换为数据库读取。

create extension if not exists pgcrypto;

create table if not exists articles (
  id text primary key,
  title text not null,
  source text,
  level text not null default 'L1' check (level in ('L1', 'L2', 'L3')),
  difficulty_score numeric(3,2) not null default 1.00 check (difficulty_score between 0 and 10),
  theme text,
  estimated_minutes integer not null default 8,
  summary text,
  published boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists article_paragraphs (
  id uuid primary key default gen_random_uuid(),
  article_id text not null references articles(id) on delete cascade,
  position integer not null,
  content text not null,
  unique(article_id, position)
);

create table if not exists word_notes (
  id text primary key,
  article_id text not null references articles(id) on delete cascade,
  term text not null,
  category text not null check (category in ('积累', '推理')),
  final_meaning text not null,
  sentence_hint text not null,
  context_hint text not null,
  article_hint text not null,
  anchor_paragraph integer,
  created_at timestamptz not null default now()
);

create table if not exists practice_questions (
  id uuid primary key default gen_random_uuid(),
  article_id text not null references articles(id) on delete cascade,
  position integer not null,
  question text not null,
  options jsonb not null,
  correct_index integer not null,
  explanation text not null,
  skill_tag text not null default '语境推理',
  unique(article_id, position)
);

create table if not exists learning_sessions (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid,
  article_id text not null references articles(id) on delete cascade,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  correct_count integer not null default 0,
  total_count integer not null default 0
);

create table if not exists session_answers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references learning_sessions(id) on delete cascade,
  question_id uuid not null references practice_questions(id) on delete cascade,
  selected_index integer not null,
  is_correct boolean not null,
  answered_at timestamptz not null default now(),
  unique(session_id, question_id)
);

-- 生产版接入登录后开启 RLS；Demo 阶段由服务端身份执行写入。
alter table articles enable row level security;
alter table article_paragraphs enable row level security;
alter table word_notes enable row level security;
alter table practice_questions enable row level security;
create policy "公开读取已发布文章" on articles for select using (published = true);
create policy "公开读取文章段落" on article_paragraphs for select using (true);
create policy "公开读取字词提示" on word_notes for select using (true);
create policy "公开读取练习题" on practice_questions for select using (true);

