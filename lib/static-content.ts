import corporationsData from "@/data/production/corporations.json";
import { corporationDisplayName, isSelfEmployed } from "@/lib/display-text";
import personsData from "@/data/production/persons.json";
import rankingsData from "@/data/production/rankings.json";
import recordsData from "@/data/production/records.json";
import sourcesData from "@/data/production/sources.json";
import topicsData from "@/data/production/topics.json";
import type {
  Corporation,
  CorporationData,
  CorporationPersonHighlights,
  DataMeta,
  Person,
  PersonData,
  PublicSpendingData,
  RankingDisplayItem,
  RankingItem,
  RankingsData,
  ReemploymentRecord,
  Source,
  Topic,
} from "@/lib/types";
import metaData from "@/data/production/meta.json";
import publicSpendingData from "@/data/production/public-spending.json";
import { ministryDisplayName } from "@/lib/ministry-pages";

const rawCorporations = corporationsData as CorporationData[];
const rawPersons = personsData as PersonData[];
// 国の事業の支出先（令和6年度）。法人番号で照らした法人だけ入っている
export const publicSpending = publicSpendingData as unknown as PublicSpendingData;

const officialSourceFiles: Record<string, string> = {
  "cabinet-office-r06-2-20250926": "https://www.cas.go.jp/jp/gaiyou/jimu/jinjikyoku/106-25-2/r07/files/siryou2_20250926.xlsx",
  "cabinet-office-r06-3-1-20250926": "https://www.cas.go.jp/jp/gaiyou/jimu/jinjikyoku/106-25-2/r07/files/siryou3-1_20250926.xlsx",
};
export const sources: Source[] = sourcesData.map((source) => ({
  ...source, url: officialSourceFiles[source.id] ?? source.url,
}));
export const topics = topicsData as Topic[];
export const rankings = rankingsData as RankingsData;
export const records: ReemploymentRecord[] = recordsData.map((record) => ({
  ...record, corporationName: corporationDisplayName(record.corporationName),
}));
function recordDateRange(field: "retirementDate" | "reemploymentDate") {
  const dates = records.map(record => record[field]).filter(Boolean).sort();
  if (!dates.length) return "未収録";
  return [dates[0], dates[dates.length - 1]]
    .map(date => date.replace(/^(\d{4})-0?(\d{1,2})-0?(\d{1,2})$/, "$1年$2月$3日"))
    .join("〜");
}
export const recordCoverage = {
  retirement: recordDateRange("retirementDate"),
  reemployment: recordDateRange("reemploymentDate"),
};
export const meta = metaData as DataMeta;

const sourcesById = new Map(sources.map((source) => [source.id, source]));
const ministriesByCorporation = new Map<string, Set<string>>();
const tagsByCorporation = new Map<string, Set<string>>();

records.forEach((record) => {
  const ministries = ministriesByCorporation.get(record.corporationSlug) ?? new Set<string>();
  ministries.add(record.fromMinistry);
  // 「千葉県警察」などの具体名でも法人一覧を絞り込めるようにする
  ministries.add(ministryDisplayName(record.fromMinistry, record.previousPosition));
  ministriesByCorporation.set(record.corporationSlug, ministries);
});
rawPersons.forEach((person) => {
  const tags = tagsByCorporation.get(person.corporationSlug) ?? new Set<string>();
  person.tags.forEach((tag) => tags.add(tag));
  tagsByCorporation.set(person.corporationSlug, tags);
});

export const corporations: Corporation[] = rawCorporations.map((corporation) => ({
  slug: corporation.slug,
  name: corporationDisplayName(corporation.name),
  type: corporation.type,
  region:
    corporation.prefecture !== "不明"
      ? corporation.prefecture
      : corporation.basicInfo?.prefecture || corporation.prefecture,
  count: corporation.counts.publicRecords,
  topMinistry: corporation.ministry.name,
  topMinistryCount: corporation.ministry.count,
  nextDay: corporation.counts.nextDay,
  within30Days: corporation.counts.within30Days,
  averageWaitDays: corporation.waitingDays.average,
  ministries: Array.from(
    new Set([
      ...Array.from(
        ministriesByCorporation.get(corporation.slug) ?? [corporation.ministry.name],
      ),
      ...(corporation.publicOfficers ?? []).map((officer) => officer.formerOrganization),
    ]),
  ),
  topics: corporation.topics,
  aliases: corporation.aliases ?? [],
  relatedTags: Array.from(tagsByCorporation.get(corporation.slug) ?? []),
  description: corporation.gbizInfo?.businessSummary ?? "",
  relatedPersons: corporation.relatedPersons,
  sources: corporation.sources,
  basicInfo: corporation.basicInfo,
  gbizInfo: corporation.gbizInfo,
  publicSpending: publicSpending.corporations[corporation.slug],
  publicOfficers: corporation.publicOfficers ?? [],
}));

export const publicOfficers = corporations.flatMap((corporation) =>
  corporation.publicOfficers.map((officer) => ({
    ...officer,
    corporationSlug: corporation.slug,
    corporationName: corporation.name,
  })),
);

export const persons: Person[] = rawPersons.map((person) => {
  const primarySource = sourcesById.get(person.sources[0]);

  return {
    slug: person.person_slug,
    name: person.name,
    ministry: ministryDisplayName(person.fromMinistry, person.previousPosition),
    ministryGroup: person.fromMinistry,
    formerPosition: person.previousPosition,
    corporationSlug: person.corporationSlug,
    corporationName: corporationDisplayName(person.corporationName),
    newPosition: person.newPosition,
    retiredAt: person.retirementDate,
    reemployedAt: person.reemploymentDate,
    waitDays: person.waitingDays,
    source: primarySource ? `${primarySource.publisher}：${primarySource.title}` : "",
    sourceIds: person.sources,
    tags: person.tags,
  };
});

export function getCorporationPersonHighlights(
  corporation: Corporation,
  limit = 2,
): CorporationPersonHighlights {
  const publicOfficerHighlights = corporation.publicOfficers
    .filter((officer) => officer.name.trim())
    .map((officer) => ({
      slug: officer.slug,
      name: officer.name,
      role: officer.role,
      formerOrganization: officer.formerOrganization,
      formerPosition: officer.formerPosition,
      href: `/public-officers/${officer.slug}`,
      sourceIds: officer.sourceIds,
      kind: "public-officer" as const,
    }));

  if (publicOfficerHighlights.length > 0) {
    return {
      kind: "public-officer",
      people: publicOfficerHighlights.slice(0, limit),
      total: publicOfficerHighlights.length,
      remaining: Math.max(0, publicOfficerHighlights.length - limit),
    };
  }

  const recordHighlights = records
    .map((record, index) => ({ record, index }))
    .filter(
      ({ record }) =>
        record.corporationSlug === corporation.slug && record.name.trim(),
    )
    .sort(
      (left, right) =>
        left.record.waitingDays - right.record.waitingDays ||
        left.index - right.index,
    )
    .map(({ record }) => ({
      slug: record.personSlug,
      name: record.name,
      role: record.newPosition,
      formerOrganization: record.fromMinistry,
      formerPosition: record.previousPosition,
      href: `/persons/${record.personSlug}`,
      sourceIds: [record.sourceId],
      kind: "reemployment-record" as const,
    }));

  return {
    kind: recordHighlights.length > 0 ? "reemployment-record" : "none",
    people: recordHighlights.slice(0, limit),
    total: recordHighlights.length,
    remaining: Math.max(0, recordHighlights.length - limit),
  };
}

export function getSourceSummary(sourceIds: string[], limit = 2) {
  const labels = Array.from(
    new Set(
      sourceIds
        .map((sourceId) => sourcesById.get(sourceId)?.publisher)
        .filter((label): label is string => Boolean(label)),
    ),
  );
  const visible = labels.slice(0, limit);
  return labels.length > limit
    ? `${visible.join(" / ")} ほか`
    : visible.join(" / ");
}

function hydrateRanking(items: RankingItem[]): RankingDisplayItem[] {
  return items.flatMap((item) => {
    const corporation = corporations.find((candidate) => candidate.slug === item.corporationSlug);
    return corporation ? [{ ...item, label: corporation.name }] : [];
  });
}

export const rankingLists = {
  publicRecords: hydrateRanking(rankings.rankings.publicRecords),
  nextDay: hydrateRanking(rankings.rankings.nextDay),
  within30Days: hydrateRanking(rankings.rankings.within30Days),
  shortestAverageWaitingDays: hydrateRanking(rankings.rankings.shortestAverageWaitingDays),
};

export const totals = rankings.totals;

// 「自営」「自営業」は1ページにまとめ、「自営」側を代表のURLにする
const selfEmployedCorporations = corporations.filter((corporation) => isSelfEmployed(corporation.name));
export const selfEmployedCanonicalSlug =
  (selfEmployedCorporations.find((corporation) => corporation.name === "自営") ?? selfEmployedCorporations[0])?.slug ?? "";
export const selfEmployedSlugs = new Set(selfEmployedCorporations.map((corporation) => corporation.slug));


export function getCorporation(slug: string) {
  return corporations.find((corporation) => corporation.slug === slug) ?? corporations[0];
}

export function getPerson(slug: string) {
  return persons.find((person) => person.slug === slug) ?? persons[0];
}

export function getPublicOfficer(slug: string) {
  return publicOfficers.find((officer) => officer.slug === slug);
}
