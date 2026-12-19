"use client";

import { useEffect, useRef } from "react";

const ADSENSE_CLIENT_ID = "ca-pub-3079010919771931";
// AdSense の広告ユニット「amakudari-display」（レスポンシブのディスプレイ広告）
const DISPLAY_SLOT = "2334733182";

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

/** 手で置く広告枠。広告が付かない時は AdSense が枠ごと畳む。 */
export default function AdSlot({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLModElement>(null);

  useEffect(() => {
    const slot = ref.current;
    if (!slot || slot.dataset.adsbygoogleStatus) return;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // 広告ブロックなどで読み込めない時は何もしない
    }
  }, []);

  return (
    <div className={`min-w-0 ${className}`}>
      <ins
        ref={ref}
        className="adsbygoogle block"
        style={{ display: "block" }}
        data-ad-client={ADSENSE_CLIENT_ID}
        data-ad-slot={DISPLAY_SLOT}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </div>
  );
}
