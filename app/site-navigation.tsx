"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { View } from "@/lib/progress";
import "./site-navigation.css";

const destinations = [
  { id: "library", title: "学习书房", detail: "从一篇短课开始" },
  { id: "training", title: "五级训练", detail: "分级作答与核评" },
  { id: "texts", title: "名篇阅读", detail: "通读原文，逐篇研读" },
  { id: "exams", title: "真题研读", detail: "读选文，练证据推理" },
  { id: "play", title: "互动练习", detail: "翻卡、拼图与迁移" },
  { id: "study", title: "我的学习", detail: "错题本与学期报告" },
] as const;

type Destination = typeof destinations[number]["id"];
const readingPages = { reading: "短课阅读", practice: "篇后练习", result: "篇后复盘" } as const;

export function SiteNavigation({ view, onNavigate }: { view: View; onNavigate: (target: Destination) => void }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const nav = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const section = destinations.find(item => item.id === view);
  const current = section?.title ?? readingPages[view as keyof typeof readingPages];
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: Event) => {
      if (event.target instanceof Node && !nav.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  function navigate(target: Destination) {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
    onNavigate(target);
  }

  return <nav className="site-navigation" aria-label="主导航" ref={nav}>
    <span className="site-navigation-current" id={panelId + "-current"}><i aria-hidden="true" />{current}</span>
    <button type="button" className="site-navigation-toggle" ref={trigger} aria-label="栏目菜单"
      aria-expanded={open} aria-controls={panelId} aria-describedby={panelId + "-current"} onClick={() => setOpen(value => !value)}>
      <span className="site-navigation-icon" aria-hidden="true" />菜单
    </button>
    <div id={panelId} className="site-navigation-panel" hidden={!open}>
      {[{ label: "阅读与训练", items: destinations.slice(0, 4) }, { label: "复习与记录", items: destinations.slice(4) }].map(group =>
        <div key={group.label} className="site-navigation-group" role="group" aria-label={group.label}>
          <p aria-hidden="true">{group.label}</p>
          <div className="site-navigation-items">{group.items.map(item => {
            const active = item.id === (section?.id ?? "library");
            return <button type="button" key={item.id} aria-label={item.title} aria-current={active ? (section ? "page" : "location") : undefined} onClick={() => navigate(item.id)}>
              <strong>{item.title}</strong><small>{item.detail}</small>
            </button>;
          })}</div>
        </div>
      )}
    </div>
  </nav>;
}
