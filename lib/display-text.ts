export function formatDate(value: string) {
  return value.slice(0, 10).replaceAll("-", "/");
}

// 大きな金額は億・万で丸めて読みやすくする
export function formatCurrency(value: number) {
  const absolute = Math.abs(value);
  if (absolute >= 100_000_000) {
    return `${(value / 100_000_000).toLocaleString("ja-JP", { maximumFractionDigits: absolute >= 10_000_000_000 ? 0 : 1 })}億円`;
  }
  if (absolute >= 10_000) return `${Math.round(value / 10_000).toLocaleString("ja-JP")}万円`;
  return `${value.toLocaleString("ja-JP")}円`;
}

// The Cabinet Office sheet uses a horizontal bar in this bank's name.
// The bank writes it with a long vowel mark. Keep identifiers and source records intact.
export function corporationDisplayName(name: string) {
  return name.replace("JPモルガン・チェ―ス銀行", "JPモルガン・チェース銀行");
}

// 公表表の再就職先欄が「自営」「自営業」の記録は法人ではないため、
// ランキングや「主な再就職先」には出さず、法人ページは「自営」側に1つにまとめる。
const SELF_EMPLOYED_NAMES = new Set(["自営", "自営業"]);

export function isSelfEmployed(name: string) {
  return SELF_EMPLOYED_NAMES.has(name.trim());
}
