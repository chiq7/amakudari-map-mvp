// 国の事業の支出先（行政事業レビュー）を、再就職した人の「出身の役所」と照らすための道具
import type { Corporation, PublicSpendingMinistry, ReemploymentRecord } from "@/lib/types";

// 庁・委員会 → 記録側の省庁名。scripts/build-public-spending.js の表と同じ内容にしておく
const PARENT_MINISTRY: Record<string, string> = {
  国税庁: "財務省",
  林野庁: "農林水産省",
  水産庁: "農林水産省",
  文化庁: "文部科学省",
  スポーツ庁: "文部科学省",
  特許庁: "経済産業省",
  中小企業庁: "経済産業省",
  資源エネルギー庁: "経済産業省",
  消防庁: "総務省",
  公安調査庁: "法務省",
  出入国在留管理庁: "法務省",
  観光庁: "国土交通省",
  海上保安庁: "国土交通省",
  気象庁: "国土交通省",
  運輸安全委員会: "国土交通省",
  中央労働委員会: "厚生労働省",
  公害等調整委員会: "総務省",
  防衛装備庁: "防衛省",
};

export function parentMinistry(name: string) {
  const cleaned = name.replace(/　/g, " ").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  const last = parts[parts.length - 1] ?? cleaned;
  return parts.length > 1 ? parts[0] : PARENT_MINISTRY[last] ?? last;
}

// 支出先データの年度（2025年度シート → 令和6年度 = 2024-04-01〜2025-03-31）
export function fiscalYearRange(sheetYear: number) {
  return { start: `${sheetYear - 1}-04-01`, end: `${sheetYear}-03-31` };
}

export type SpendingTiming = "before" | "same" | "after";

// 再就職日から見て、その年度の支出が「再就職より前」「同じ年度」「再就職より後」のどれか
export function spendingTiming(reemploymentDate: string, sheetYear: number): SpendingTiming {
  const { start, end } = fiscalYearRange(sheetYear);
  const date = reemploymentDate.slice(0, 10);
  if (date > end) return "before";
  if (date < start) return "after";
  return "same";
}

export const spendingTimingLabel: Record<SpendingTiming, string> = {
  before: "再就職より前の年度の支出",
  same: "再就職と同じ年度の支出",
  after: "再就職より後の年度の支出",
};

// 補助金などの日付が、その法人への最初の再就職より前か後か
export function subsidyTiming(date: string | undefined, records: ReemploymentRecord[]): "before" | "after" | null {
  if (!date || records.length === 0) return null;
  const earliest = records.map((record) => record.reemploymentDate.slice(0, 10)).sort()[0];
  return date.slice(0, 10) >= earliest ? "after" : "before";
}

export function originMinistries(corporation: Corporation, records: ReemploymentRecord[]) {
  return new Set([
    ...records.map((record) => parentMinistry(record.fromMinistry)),
    ...corporation.ministries.map(parentMinistry),
  ]);
}

export function isOriginDepartment(department: string | undefined, origins: Set<string>) {
  return Boolean(department) && origins.has(parentMinistry(department as string));
}

// 出身の役所の事業からの支出と、ほかの役所の事業からの支出に分ける
export function splitSpendingByOrigin(corporation: Corporation, records: ReemploymentRecord[]) {
  const spending = corporation.publicSpending;
  if (!spending) return { fromOrigin: [] as PublicSpendingMinistry[], fromOthers: [] as PublicSpendingMinistry[] };
  const origins = originMinistries(corporation, records);
  return {
    fromOrigin: spending.ministries.filter((ministry) => origins.has(ministry.name)),
    fromOthers: spending.ministries.filter((ministry) => !origins.has(ministry.name)),
  };
}

// 省庁ページ用：その省の事業からの支出
export function spendingFromMinistry(corporation: Corporation, ministryName: string) {
  const parent = parentMinistry(ministryName);
  return corporation.publicSpending?.ministries.find((ministry) => ministry.name === parent);
}

export function ministryDisplayName(ministry: PublicSpendingMinistry) {
  if (ministry.agencies.length === 0) return ministry.name;
  const shown = ministry.agencies.slice(0, 2).join("・");
  return `${ministry.name}（${shown}${ministry.agencies.length > 2 ? "など" : ""}）`;
}
