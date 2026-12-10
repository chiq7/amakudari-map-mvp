export const ministryPages = [
  { slug: "finance", name: "財務省" },
  { slug: "mlit", name: "国土交通省" },
  { slug: "mhlw", name: "厚生労働省" },
  { slug: "meti", name: "経済産業省" },
  { slug: "maff", name: "農林水産省" },
  { slug: "npa", name: "警察庁" },
  { slug: "mic", name: "総務省" },
  { slug: "cao", name: "内閣府" },
  // 公開記録が5件以上ある省庁等にページを作る（2026-11-26）
  { slug: "moj", name: "法務省" },
  { slug: "cas", name: "内閣官房" },
  { slug: "fsa", name: "金融庁" },
  { slug: "env", name: "環境省" },
  { slug: "jftc", name: "公正取引委員会" },
] as const;

// 特定地方警務官（都道府県警察の幹部）の記録は、出身を「都道府県警察」にまとめる。
// 人物の所属としては、離職時の官職から「千葉県警察」「警視庁」のように具体名で出す。
export const PREFECTURAL_POLICE = "都道府県警察";

export function prefecturalPoliceName(position: string) {
  const title = position.trim();
  if (title.startsWith("警視庁")) return "警視庁";
  const prefecture = title.match(/^(北海道|東京都|(?:京都|大阪)府|.{2,3}?県)/)?.[1];
  if (!prefecture) return "";
  return prefecture === "東京都" ? "警視庁" : `${prefecture}警察`;
}

export function ministryDisplayName(ministry: string, position: string) {
  if (ministry !== PREFECTURAL_POLICE) return ministry;
  return prefecturalPoliceName(position) || PREFECTURAL_POLICE;
}

export function getMinistryPath(name: string) {
  const ministry = ministryPages.find((candidate) => candidate.name === name);
  return ministry ? `/ministries/${ministry.slug}` : `/corporations?ministry=${encodeURIComponent(name)}`;
}

const ministryAliases: Record<string, string> = {
  経産: "経済産業省", 経産省: "経済産業省",
  国交: "国土交通省", 国交省: "国土交通省",
  厚労: "厚生労働省", 厚労省: "厚生労働省",
  農水: "農林水産省", 農水省: "農林水産省",
  文科: "文部科学省", 文科省: "文部科学省",
  公取: "公正取引委員会", 公取委: "公正取引委員会",
};

export function expandMinistryName(query: string) {
  return ministryAliases[query] ?? query;
}
