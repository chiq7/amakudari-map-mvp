"use client";

import { useEffect } from "react";

// スクロールで現れる（data-reveal）・棒が伸びる（.bar）。1回だけ。
// 最初から画面内にある物は即座に出す。
export function Reveal() {
  useEffect(() => {
    const items = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal], .bar"));
    const show = (el: Element) => el.classList.add("in");
    if (!("IntersectionObserver" in window)) {
      items.forEach(show);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            show(entry.target);
            io.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 },
    );
    const limit = window.innerHeight * 0.95;
    items.forEach((el) => {
      if (el.getBoundingClientRect().top < limit) show(el);
      else io.observe(el);
    });
    return () => io.disconnect();
  }, []);
  return null;
}
