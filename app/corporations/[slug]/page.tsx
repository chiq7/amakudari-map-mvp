import { formatCurrency, formatDate } from "@/lib/display-text";
import Link from "next/link";
import AdSlot from "@/components/AdSlot";
import type { Metadata } from "next";
import type { Corporation, GbizInfoCollection, PublicSpendingMinistry, ReemploymentRecord } from "@/lib/types";
import {
  isOriginDepartment,
  ministryDisplayName,
  originMinistries,
  parentMinistry,
  spendingTiming,
  spendingTimingLabel,
  splitSpendingByOrigin,
  subsidyTiming,
} from "@/lib/public-spending";
import CorporationBusinessContext from "@/components/CorporationBusinessContext";
import { Breadcrumb, DataNotice, HighlightStatCard, StatCard, TagChip } from "@/components/ui";
import ShareButton from "@/components/ShareButton";
import { newsArticles } from "@/lib/news";
import { canonicalUrl } from "@/lib/seo";
import {
  corporations,
  getCorporation,
  getCorporationPersonHighlights,
  publicSpending,
  records,
  selfEmployedCanonicalSlug,
  selfEmployedSlugs,
} from "@/lib/static-content";
import { isSelfEmployed } from "@/lib/display-text";
import { getMinistryPath } from "@/lib/ministry-pages";

const numberFormatter = new Intl.NumberFormat("ja-JP");

function formatNumber(value: number) {
  return numberFormatter.format(value);
}

// 「出身の役所」の札と、再就職の前後を示す札
const originBadge =
  "inline-flex shrink-0 items-center rounded-full border border-secondary/30 bg-secondary-fixed px-2 py-0.5 text-[11px] font-extrabold text-secondary";
const neutralBadge =
  "inline-flex shrink-0 items-center rounded-full border border-outline-variant bg-white px-2 py-0.5 text-[11px] font-bold text-on-surface-variant";

function getFormerPositionLabels(value: string) {
  return value
    .split(/[、,]/)
    .map((label) => label.trim())
    .filter(Boolean);
}

function PublicDataCollection({
  title,
  collection,
  showAmount = false,
  origins,
  records: relatedRecords = [],
}: {
  title: string;
  collection: GbizInfoCollection;
  showAmount?: boolean;
  // 渡すと、出身の役所からの分と、再就職の前後の札を付ける
  origins?: Set<string>;
  records?: ReemploymentRecord[];
}) {
  return (
    <div className="rounded border border-outline-variant bg-surface-container-low p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-bold text-primary">{title}</h3>
        <p className="text-sm font-semibold text-on-surface-variant">
          {formatNumber(collection.count)}件
          {collection.totalAmount !== undefined
            ? ` / 合計 ${formatCurrency(collection.totalAmount)}`
            : ""}
        </p>
      </div>
      {collection.departments?.length ? (
        <p className="mt-2 text-sm leading-6 text-primary">
          <span className="font-semibold text-on-surface-variant">主な相手先：</span>
          {collection.departments
            .map((department) =>
              `${department.name}（${formatNumber(department.count)}件${origins && isOriginDepartment(department.name, origins) ? "・出身の役所" : ""}）`)
            .join("・")}
        </p>
      ) : null}
      <ul className="mt-3 space-y-3">
        {collection.examples.map((example, index) => {
          const fromOrigin = Boolean(origins) && isOriginDepartment(example.governmentDepartment, origins as Set<string>);
          const timing = origins ? subsidyTiming(example.date, relatedRecords) : null;
          return (
            <li
              key={`${example.title}-${index}`}
              className="border-t border-outline-variant pt-3 first:border-t-0 first:pt-0"
            >
              <p className="text-sm font-semibold leading-relaxed">{example.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
                {[
                  formatDate(example.date || example.applicationDate || ""),
                  example.governmentDepartment,
                  example.registrationNumber
                    ? `登録番号 ${example.registrationNumber}`
                    : "",
                  showAmount && example.amount !== undefined
                    ? formatCurrency(example.amount)
                    : "",
                ]
                  .filter(Boolean)
                  .join(" / ")}
              </p>
              {fromOrigin || timing ? (
                <p className="mt-1.5 flex flex-wrap gap-1.5">
                  {fromOrigin ? <span className={originBadge}>出身の役所</span> : null}
                  {timing ? <span className={neutralBadge}>{timing === "after" ? "再就職の後" : "再就職の前"}</span> : null}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// 国の事業の支出先（行政事業レビュー）。再就職した人の出身の役所の事業と、ほかの役所の事業に分けて見せる
function PublicSpendingSection({
  corporation,
  records: relatedRecords,
}: {
  corporation: Corporation;
  records: ReemploymentRecord[];
}) {
  if (!corporation.publicSpending) return null;
  const { fromOrigin, fromOthers } = splitSpendingByOrigin(corporation, relatedRecords);
  const originNames = Array.from(new Set(relatedRecords.map((record) => record.fromMinistry)));
  const originsWithoutSpending = originNames.filter(
    (name) => !fromOrigin.some((ministry) => ministry.name === parentMinistry(name)),
  );
  const othersTotal = fromOthers.reduce((total, ministry) => total + ministry.amount, 0);
  const peopleFrom = (ministry: PublicSpendingMinistry) =>
    Array.from(
      relatedRecords
        .filter((record) => parentMinistry(record.fromMinistry) === ministry.name)
        .reduce((people, record) => {
          const current = people.get(record.personSlug);
          if (!current || record.reemploymentDate < current.reemploymentDate) people.set(record.personSlug, record);
          return people;
        }, new Map<string, ReemploymentRecord>())
        .values(),
    );

  return (
    <section aria-labelledby="public-spending-title" className="border-t-4 border-secondary bg-surface-container-lowest shadow-card ring-1 ring-outline-variant/70">
      <div className="border-b border-outline-variant px-5 py-5 md:px-6">
        <p className="text-xs font-extrabold tracking-[0.08em] text-secondary">出身の役所からのお金</p>
        <h2 id="public-spending-title" className="mt-1 text-2xl font-extrabold text-primary">
          国の事業からこの法人への支出（{publicSpending.fiscalYear}）
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-on-surface-variant">
          国の事業ごとの支出先の記録を法人番号で照らし、再就職した人の出身の役所の事業と、ほかの役所の事業に分けました。支出があること自体は違法ではありません。
        </p>
      </div>

      <div className="grid gap-3 p-4 md:grid-cols-2">
        {fromOrigin.map((ministry) => {
          const people = peopleFrom(ministry);
          return (
            <article key={ministry.name} className="border border-secondary/30 bg-secondary-fixed/30 p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-bold text-on-surface-variant">{ministryDisplayName(ministry)}の事業から</p>
                <span className={originBadge}>出身の役所</span>
              </div>
              <p className="mt-2 flex items-baseline gap-2 text-primary">
                <span className="text-3xl font-extrabold tracking-tight">{formatCurrency(ministry.amount)}</span>
                <span className="text-xs font-bold text-on-surface-variant">{formatNumber(ministry.count)}件</span>
              </p>
              {people.length > 0 ? (
                <ul className="mt-3 border-t border-outline-variant pt-3 text-xs leading-5 text-on-surface-variant">
                  {people.slice(0, 3).map((record) => (
                    <li key={record.personSlug}>
                      {compactName(record.name)}氏の再就職（{yearMonth(record.reemploymentDate)}）：
                      {spendingTimingLabel[spendingTiming(record.reemploymentDate, publicSpending.sheetYear)]}
                    </li>
                  ))}
                  {people.length > 3 ? <li>ほか{people.length - 3}人</li> : null}
                </ul>
              ) : null}
              <ul className="mt-3 space-y-2 border-t border-outline-variant pt-3">
                {ministry.examples.map((example) => (
                  <li key={example.project} className="flex items-baseline justify-between gap-3">
                    <p className="text-sm font-semibold leading-relaxed text-primary">{example.project}</p>
                    <p className="shrink-0 text-xs leading-relaxed text-on-surface-variant">
                      {formatCurrency(example.amount)}
                      {example.count > 1 ? `（${formatNumber(example.count)}件）` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
        {originsWithoutSpending.length > 0 ? (
          <p className="border border-outline-variant bg-white p-4 text-sm leading-6 text-on-surface-variant md:col-span-2">
            出身の役所のうち{originsWithoutSpending.join("・")}の事業からの支出は、{publicSpending.fiscalYear}の記録にありません。
          </p>
        ) : null}
      </div>

      {fromOthers.length > 0 ? (
        <details className="border-t border-outline-variant px-5 py-4 md:px-6">
          <summary className="cursor-pointer text-sm font-bold text-primary">
            ほかの役所の事業からの支出（{fromOthers.length}省庁・合計 {formatCurrency(othersTotal)}）
          </summary>
          <ul className="mt-3 divide-y divide-outline-variant">
            {fromOthers.map((ministry) => (
              <li key={ministry.name} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                <span className="text-primary">{ministryDisplayName(ministry)}</span>
                <span className="shrink-0 font-bold text-primary">
                  {formatCurrency(ministry.amount)}{" "}
                  <span className="text-xs font-semibold text-on-surface-variant">{formatNumber(ministry.count)}件</span>
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}

function compactName(name: string) {
  return name.replace(/\s/g, "");
}

function yearMonth(date: string) {
  const [year, month] = date.split("-").map(Number);
  return year && month ? `${year}年${month}月` : "";
}

// 「自営」「自営業」は1ページにまとめて、両方の記録を見せる
function getRelatedRecords(corporation: Corporation) {
  return selfEmployedSlugs.has(corporation.slug)
    ? records.filter((record) => isSelfEmployed(record.corporationName))
    : records.filter((record) => record.corporationSlug === corporation.slug);
}

function ministryCountText(entries: ReemploymentRecord[], limit = 3) {
  const counts = new Map<string, number>();
  entries.forEach((record) => counts.set(record.fromMinistry, (counts.get(record.fromMinistry) ?? 0) + 1));
  const sorted = Array.from(counts.entries()).sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0], "ja"));
  const shown = sorted.slice(0, limit).map(([name, count]) => `${name}${count}件`).join("・");
  return sorted.length > limit ? `${shown}ほか` : shown;
}

function leadSentence(corporation: Corporation, entries: ReemploymentRecord[]) {
  if (entries.length === 0) return "法人の業務と、法人が公表した役員の行政での経歴を確認できます。";
  const latest = [...entries].sort((left, right) => right.reemploymentDate.localeCompare(left.reemploymentDate))[0];
  if (selfEmployedSlugs.has(corporation.slug)) {
    return `公表表で再就職先が「自営」「自営業」と記載された${entries.length}件の記録です。出身は${ministryCountText(entries)}です。`;
  }
  if (entries.length === 1) {
    const former = latest.previousPosition.startsWith(latest.fromMinistry) ? latest.previousPosition : `${latest.fromMinistry}の${latest.previousPosition}`;
    return `${former}だった${compactName(latest.name)}氏が、${yearMonth(latest.reemploymentDate)}に${latest.newPosition}として就任した記録が公表されています。`;
  }
  return `${entries.length}件の再就職記録があり、出身は${ministryCountText(entries)}です。直近は${yearMonth(latest.reemploymentDate)}の${compactName(latest.name)}氏（${latest.newPosition}）です。`;
}

// 同じ出身省庁の別の再就職先。同じ法人種別を優先し、次に就任日が近い順
function getSameMinistryCorporations(corporation: Corporation, ministry: string, entries: ReemploymentRecord[]) {
  if (!ministry) return [];
  const anchor = entries.map((record) => record.reemploymentDate).sort().at(-1) ?? "";
  const anchorTime = anchor ? Date.parse(anchor) : 0;
  const bySlug = new Map<string, { count: number; nearest: number }>();
  records.forEach((record) => {
    if (record.fromMinistry !== ministry || record.corporationSlug === corporation.slug) return;
    if (selfEmployedSlugs.has(record.corporationSlug)) return;
    const distance = anchorTime ? Math.abs(Date.parse(record.reemploymentDate) - anchorTime) : 0;
    const current = bySlug.get(record.corporationSlug);
    bySlug.set(record.corporationSlug, {
      count: (current?.count ?? 0) + 1,
      nearest: Math.min(current?.nearest ?? Number.POSITIVE_INFINITY, distance),
    });
  });
  return Array.from(bySlug.entries())
    .flatMap(([slug, stats]) => {
      const candidate = corporations.find((item) => item.slug === slug);
      return candidate ? [{ corporation: candidate, ...stats }] : [];
    })
    .sort((left, right) =>
      Number(right.corporation.type === corporation.type) - Number(left.corporation.type === corporation.type) ||
      left.nearest - right.nearest ||
      left.corporation.name.localeCompare(right.corporation.name, "ja"))
    .slice(0, 6);
}

function ReemploymentRecordList({ entries }: { entries: ReemploymentRecord[] }) {
  return (
    <section className="border-t-4 border-primary bg-surface-container-lowest shadow-card ring-1 ring-outline-variant/70">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-outline-variant px-5 py-5 md:px-6">
        <div>
          <p className="text-xs font-extrabold tracking-[0.08em] text-secondary">確認できた人物記録</p>
          <h2 className="mt-1 text-2xl font-extrabold text-primary">公表再就職記録</h2>
        </div>
        <p className="text-sm font-bold text-on-surface-variant">
          {entries.length === 1 ? "確認できる記録は1件です" : `${entries.length}件の記録`}
        </p>
      </div>

      <div className="grid gap-3 p-4 md:grid-cols-2">
        {entries.map((record) => (
          <article key={record.rawId} className="border border-outline-variant bg-white p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-on-surface-variant">{record.fromMinistry}</p>
                <h3 className="mt-1 text-xl font-extrabold text-primary">
                  <Link href={`/persons/${record.personSlug}`} className="hover:text-secondary">{record.name}</Link>
                </h3>
              </div>
              <span className="shrink-0 border border-secondary/20 bg-secondary-fixed px-2 py-1 text-xs font-extrabold text-secondary">
                待機 {record.waitingDays}日
              </span>
            </div>
            <dl className="mt-4 grid gap-3 border-t border-outline-variant pt-4 text-sm">
              <div>
                <dt className="text-xs font-bold text-on-surface-variant">離職時官職</dt>
                <dd className="mt-1 font-semibold leading-6 text-primary">{record.previousPosition}</dd>
              </div>
              <div>
                <dt className="text-xs font-bold text-on-surface-variant">再就職先での地位</dt>
                <dd className="mt-1 font-semibold leading-6 text-primary">{record.newPosition}</dd>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><dt className="text-xs font-bold text-on-surface-variant">離職日</dt><dd className="mt-1 font-mono">{formatDate(record.retirementDate)}</dd></div>
                <div><dt className="text-xs font-bold text-on-surface-variant">再就職日</dt><dd className="mt-1 font-mono">{formatDate(record.reemploymentDate)}</dd></div>
              </div>
            </dl>
          </article>
        ))}
      </div>

    </section>
  );
}

function PublicOfficerSection({ corporation }: { corporation: Corporation }) {
  if (corporation.publicOfficers.length === 0) return null;

  return (
    <section className="border border-secondary/30 border-t-4 border-t-secondary bg-secondary-fixed/30 shadow-card">
      <div className="border-b border-secondary/20 px-5 py-5 md:px-7 md:py-6">
        <p className="text-xs font-extrabold tracking-[0.08em] text-secondary">このページの中心情報</p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-extrabold text-primary md:text-3xl">公表役員情報</h2>
            <p className="mt-2 max-w-3xl text-sm leading-7 text-on-surface-variant">
              法人公式の役員紹介・発表で確認できた、行政機関での経歴を持つ役員です。再就職状況の公表記録とは分けて掲載しています。
            </p>
          </div>
          <p className="text-sm font-extrabold text-secondary">{corporation.publicOfficers.length}人を確認</p>
        </div>
      </div>

      <div className="grid gap-px bg-secondary/20 md:grid-cols-2">
        {corporation.publicOfficers.map((officer) => (
          <article key={officer.slug} className="bg-white p-5 md:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold text-on-surface-variant">{officer.formerOrganization}での経歴</p>
                <h3 className="mt-1 text-2xl font-extrabold leading-tight text-primary">
                  <Link href={`/public-officers/${officer.slug}`} className="hover:text-secondary">
                    {officer.name}
                  </Link>
                </h3>
              </div>
              <span className="shrink-0 bg-secondary px-3 py-1.5 text-xs font-extrabold text-white">
                現在 {officer.role}
              </span>
            </div>

            <div className="mt-4 border-l-2 border-secondary pl-4">
              <p className="text-xs font-bold text-on-surface-variant">公表された主な経歴</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {getFormerPositionLabels(officer.formerPosition).map((label) => (
                  <span
                    key={label}
                    className="inline-flex border border-outline-variant bg-surface-container-low px-2.5 py-1 text-sm font-bold text-primary"
                  >
                    {label}
                  </span>
                ))}
              </div>
            </div>
            <p className="mt-4 text-sm leading-7 text-on-surface-variant">{officer.profile}</p>
            <Link
              href={`/public-officers/${officer.slug}`}
              className={`mt-4 ${buttonLink}`}
            >
              人物詳細を見る
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}

export function generateStaticParams() {
  return corporations.map((corporation) => ({ slug: corporation.slug }));
}

export async function generateMetadata(
  props: {
    params: Promise<{ slug: string }>;
  }
): Promise<Metadata> {
  const params = await props.params;
  const corporation = getCorporation(params.slug);
  const highlights = getCorporationPersonHighlights(corporation);
  const entries = getRelatedRecords(corporation);
  const peopleDescription = highlights.people
    .map((person) => {
      const former =
        person.kind === "public-officer"
          ? person.formerPosition
          : `元${person.formerOrganization}`;
      return `${person.name}（${person.role}、${former}）`;
    })
    .join("、");
  const description =
    highlights.kind === "public-officer"
      ? `${corporation.name}の公表役員${corporation.publicOfficers.length}人。法人の公式発表にある役職・元所属を確認できます。${peopleDescription}。`
      : highlights.kind === "reemployment-record"
        ? `${corporation.name}への再就職記録は${corporation.count}件、主な出身省庁は${corporation.topMinistry}です。${peopleDescription}の就任時の役職・就任日を公表記録で確認できます。`
        : `${corporation.name}の法人情報を、公表資料と公的法人情報に基づいて整理。`;
  if (selfEmployedSlugs.has(corporation.slug)) {
    const selfEmployedTitle = `再就職先が「自営」と公表された記録${entries.length}件｜天下りマップ`;
    return {
      ...pageMetadata(selfEmployedTitle, `公表表で再就職先が「自営」「自営業」と記載された${entries.length}件の記録です。出身は${ministryCountText(entries)}です。`, `/corporations/${selfEmployedCanonicalSlug}`),
      title: { absolute: selfEmployedTitle },
    };
  }
  // 法人配下は共通の型でサイト名が付かないため、ここで付ける（法人を「天下り先」と断定しない）
  const title =
    highlights.kind === "public-officer"
      ? `${corporation.name}の公表役員${corporation.publicOfficers.length}人｜役職・行政での元所属｜天下りマップ`
      : `${corporation.name}の再就職受入記録${corporation.count}件（${corporation.topMinistry}出身）｜天下りマップ`;
  return { ...pageMetadata(title, description, `/corporations/${params.slug}`), title: { absolute: title } };
}

export default async function CorporationDetailPage(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const corporation = getCorporation(params.slug);
  const pageUrl = canonicalUrl(`/corporations/${corporation.slug}`);
  const isSelfEmployedPage = selfEmployedSlugs.has(corporation.slug);
  const organizationData = isSelfEmployedPage
    ? { "@context": "https://schema.org", "@type": "WebPage", name: "公表表の再就職先「自営」の記録", url: canonicalUrl(`/corporations/${selfEmployedCanonicalSlug}`) }
    : { "@context": "https://schema.org", "@type": "Organization", name: corporation.name, url: pageUrl };
  const relatedRecords = getRelatedRecords(corporation);
  const origins = originMinistries(corporation, relatedRecords);
  const relatedArticles = newsArticles.filter((article) => article.relatedLinks.some((link) => link.href === `/corporations/${corporation.slug}`));
  const ministryCounts = relatedRecords.reduce<Map<string, number>>((counts, record) => {
    counts.set(record.fromMinistry, (counts.get(record.fromMinistry) ?? 0) + 1);
    return counts;
  }, new Map());
  const ministryBreakdown = Array.from(ministryCounts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((left, right) => right.count - left.count || left.name.localeCompare(right.name, "ja"));
  const topMinistry = ministryBreakdown[0];
  const primaryMinistry = topMinistry?.name ?? corporation.ministries.find(Boolean) ?? "";
  const sameMinistryCorporations = isSelfEmployedPage ? [] : getSameMinistryCorporations(corporation, primaryMinistry, relatedRecords);
  const averageWaitDays =
    relatedRecords.length > 0
      ? Math.round(
          (relatedRecords.reduce((total, record) => total + record.waitingDays, 0) /
            relatedRecords.length) *
            10,
        ) / 10
      : 0;
  const nextDayCount = relatedRecords.filter((record) => record.waitingDays === 1).length;
  const minimumWaitDays = relatedRecords.length > 0
    ? Math.min(...relatedRecords.map((record) => record.waitingDays))
    : 0;
  const waitDistribution = [
    {
      label: "離職当日",
      value: relatedRecords.filter((record) => record.waitingDays === 0).length,
    },
    {
      label: "退職翌日",
      value: nextDayCount,
    },
    {
      label: "2〜7日",
      value: relatedRecords.filter(
        (record) => record.waitingDays >= 2 && record.waitingDays <= 7,
      ).length,
    },
    {
      label: "8〜30日",
      value: relatedRecords.filter(
        (record) => record.waitingDays >= 8 && record.waitingDays <= 30,
      ).length,
    },
    {
      label: "31日以上",
      value: relatedRecords.filter((record) => record.waitingDays >= 31).length,
    },
  ];
  const maxWaitDistributionCount = Math.max(
    1,
    ...waitDistribution.map((item) => item.value),
  );
  const publicMovement = relatedRecords
    .slice(0, 2)
    .map(
      (record) =>
        `${record.name}氏が${record.fromMinistry}の「${record.previousPosition}」から${record.newPosition}として再就職`,
    )
    .join("。 ");

  return (
    <div className="flex flex-col gap-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationData).replace(/</g, "\\u003c") }} />
      <Breadcrumb
        items={[
          { label: "TOP", href: "/" },
          { label: "法人一覧", href: "/corporations" },
          { label: isSelfEmployedPage ? "自営" : corporation.name },
        ]}
      />

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold text-primary md:text-4xl">{isSelfEmployedPage ? "再就職先が「自営」と公表された記録" : corporation.name}</h1>
            <p className="mt-2 max-w-3xl text-sm leading-7 text-on-surface-variant md:text-base">
              {leadSentence(corporation, relatedRecords)}
            </p>
          </div>
          <ShareButton title={`${corporation.name}の公表再就職情報 | 天下りマップ`} />
        </div>
        <div className="flex flex-wrap gap-2">
          {topMinistry && (
            <TagChip href={`/corporations?ministry=${encodeURIComponent(topMinistry.name)}`}>{topMinistry.name}</TagChip>
          )}
          {isSelfEmployedPage || corporation.type === "未分類" ? null : <TagChip href={`/corporations?type=${encodeURIComponent(corporation.type)}`}>{corporation.type}</TagChip>}
          {corporation.region !== "不明" ? (
            <TagChip href={`/corporations?region=${encodeURIComponent(corporation.region)}`}>{corporation.region}</TagChip>
          ) : null}
        </div>
      </section>

      {relatedRecords.length > 1 ? (
        <section aria-label="法人の再就職記録サマリー" className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          <StatCard label="公表再就職記録" value={relatedRecords.length} unit="件" />
          <StatCard
            label="最多出身省庁"
            value={topMinistry ? `${topMinistry.name}（${topMinistry.count}件）` : "該当なし"}
          />
          <StatCard label="平均待機日数" value={averageWaitDays} unit="日" />
          {nextDayCount > 0 ? (
            <HighlightStatCard label="退職翌日再就職" value={nextDayCount} unit="件" />
          ) : minimumWaitDays !== averageWaitDays ? (
            <StatCard label="最短待機日数" value={minimumWaitDays} unit="日" />
          ) : null}
        </section>
      ) : null}

      <PublicOfficerSection corporation={corporation} />

      {relatedRecords.length === 0 && corporation.publicOfficers.length > 0 ? (
        <DataNotice>
          この{corporation.publicOfficers.length}人は法人公式の役員情報で確認した人物です。国家公務員再就職状況の公表資料にある「再就職記録」とは区別して掲載しています。
        </DataNotice>
      ) : null}

      {isSelfEmployedPage ? null : (
        <CorporationBusinessContext
          corporation={corporation}
          publicOfficerCount={corporation.publicOfficers.length}
          connection={relatedRecords.length > 1 ? publicMovement || undefined : undefined}
        />
      )}

      {relatedRecords.length > 0 ? <ReemploymentRecordList entries={relatedRecords} /> : null}
      {isSelfEmployedPage ? null : <PublicSpendingSection corporation={corporation} records={relatedRecords} />}
      {relatedArticles.length ? <section aria-label="この法人に関する解説"><h2 className="text-xl font-bold text-primary">この法人に関する解説</h2>
        <ul className="mt-3 grid gap-2 md:grid-cols-2">{relatedArticles.map((article) => <li key={article.slug}><Link href={`/news/${article.slug}`} className="block h-full rounded-lg border border-outline-variant bg-white px-4 py-3 text-sm font-bold leading-6 text-primary transition hover:border-secondary hover:text-secondary">{article.title}</Link></li>)}</ul>
      </section> : null}

      <AdSlot />

      {(corporation.basicInfo || corporation.gbizInfo) && (
        <section className="rounded-lg border border-outline-variant bg-surface-container-lowest p-4">
          <h2 className="text-xl font-bold text-primary">法人概要</h2>
          <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2.5 md:grid-cols-2">
            {corporation.gbizInfo?.representativeName && (
              <div>
                <dt className="text-sm font-semibold text-on-surface-variant">代表者</dt>
                <dd className="mt-0.5 text-sm text-primary">
                  {corporation.gbizInfo.representativeName}
                </dd>
              </div>
            )}
            {corporation.gbizInfo?.employeeNumber !== undefined && (
              <div>
                <dt className="text-sm font-semibold text-on-surface-variant">従業員数</dt>
                <dd className="mt-0.5 text-sm text-primary">
                  {formatNumber(corporation.gbizInfo.employeeNumber)}人
                </dd>
              </div>
            )}
            {corporation.gbizInfo?.establishmentDate && (
              <div>
                <dt className="text-sm font-semibold text-on-surface-variant">設立日</dt>
                <dd className="mt-0.5 text-sm text-primary">
                  {formatDate(corporation.gbizInfo.establishmentDate)}
                </dd>
              </div>
            )}
            {corporation.gbizInfo?.capitalStock !== undefined && (
              <div>
                <dt className="text-sm font-semibold text-on-surface-variant">資本金</dt>
                <dd className="mt-0.5 text-sm text-primary">
                  {formatCurrency(corporation.gbizInfo.capitalStock)}
                </dd>
              </div>
            )}
            {corporation.basicInfo &&
              [
                ["正式名称", corporation.basicInfo.officialName],
                ["所在地", corporation.basicInfo.registeredAddress],
                ["法人番号", corporation.basicInfo.corporateNumber],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm font-semibold text-on-surface-variant">{label}</dt>
                  <dd className="mt-0.5 text-sm text-primary">{value}</dd>
                </div>
              ))}
          </dl>
        </section>
      )}

      {corporation.gbizInfo &&
        (corporation.gbizInfo.subsidies ||
          corporation.gbizInfo.procurements ||
          corporation.gbizInfo.certifications ||
          corporation.gbizInfo.awards ||
          corporation.gbizInfo.patents ||
          corporation.gbizInfo.finance ||
          corporation.gbizInfo.workplaceInfo) && (
        <section className="rounded-lg border border-outline-variant bg-surface-container-lowest p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-primary">国の補助金・調達などの記録</h2>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
            {corporation.gbizInfo.subsidies && (
              <PublicDataCollection
                title="補助金"
                collection={corporation.gbizInfo.subsidies}
                showAmount
                origins={origins}
                records={relatedRecords}
              />
            )}
            {corporation.gbizInfo.procurements && (
              <PublicDataCollection
                title="調達"
                collection={corporation.gbizInfo.procurements}
                showAmount
                origins={origins}
                records={relatedRecords}
              />
            )}
            {corporation.gbizInfo.certifications && (
              <PublicDataCollection
                title="認定・届出"
                collection={corporation.gbizInfo.certifications}
              />
            )}
            {corporation.gbizInfo.awards && (
              <PublicDataCollection
                title="表彰"
                collection={corporation.gbizInfo.awards}
              />
            )}
            {corporation.gbizInfo.patents && (
              <PublicDataCollection
                title="特許"
                collection={corporation.gbizInfo.patents}
              />
            )}
          </div>

          {corporation.gbizInfo.finance && (
            <div className="mt-4 rounded border border-outline-variant bg-surface-container-low p-4">
              <h3 className="font-bold text-primary">財務情報</h3>
              {corporation.gbizInfo.finance.fiscalYear && (
                <p className="mt-1 text-xs text-on-surface-variant">
                  {corporation.gbizInfo.finance.fiscalYear}
                </p>
              )}
              <dl className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
                {[
                  ["売上・営業収益等", corporation.gbizInfo.finance.latestPeriod?.revenue],
                  ["経常損益", corporation.gbizInfo.finance.latestPeriod?.ordinaryIncome],
                  ["当期純損益", corporation.gbizInfo.finance.latestPeriod?.netIncome],
                  ["総資産", corporation.gbizInfo.finance.latestPeriod?.totalAssets],
                ].map(([label, value]) =>
                  typeof value === "number" ? (
                    <div key={label}>
                      <dt className="text-xs font-semibold text-on-surface-variant">{label}</dt>
                      <dd className="mt-1 text-sm font-bold">{formatCurrency(value)}</dd>
                    </div>
                  ) : null,
                )}
              </dl>
            </div>
          )}

          {corporation.gbizInfo.workplaceInfo && (
            <div className="mt-4 rounded border border-outline-variant bg-surface-container-low p-4">
              <h3 className="font-bold text-primary">職場情報</h3>
              <dl className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                {[
                  [
                    "平均勤続年数",
                    corporation.gbizInfo.workplaceInfo.averageContinuousServiceYears,
                    "年",
                  ],
                  [
                    "男性の平均勤続年数",
                    corporation.gbizInfo.workplaceInfo
                      .averageContinuousServiceYearsMale,
                    "年",
                  ],
                  [
                    "女性の平均勤続年数",
                    corporation.gbizInfo.workplaceInfo
                      .averageContinuousServiceYearsFemale,
                    "年",
                  ],
                  [
                    "女性労働者比率",
                    corporation.gbizInfo.workplaceInfo.femaleWorkersProportion,
                    "%",
                  ],
                  [
                    "月平均所定外労働時間",
                    corporation.gbizInfo.workplaceInfo.monthlyAverageOvertimeHours,
                    "時間",
                  ],
                ].map(([label, value, unit]) =>
                  typeof value === "number" ? (
                    <div key={label}>
                      <dt className="text-xs font-semibold text-on-surface-variant">{label}</dt>
                      <dd className="mt-1 text-sm font-bold">
                        {formatNumber(value)}
                        {unit}
                      </dd>
                    </div>
                  ) : null,
                )}
              </dl>
            </div>
          )}

        </section>
      )}

      {relatedRecords.length > 1 && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-5">
            <h2 className="mb-4 text-xl font-bold text-primary">元省庁の内訳</h2>
            <div className="space-y-3">
              {ministryBreakdown.map((ministry) => (
                <div key={ministry.name}>
                  <div className="mb-1 flex justify-between text-sm font-semibold">
                    <span>{ministry.name}</span>
                    <span>{ministry.count}件</span>
                  </div>
                  <div className="h-2 rounded-full bg-surface-container">
                    <div
                      className="h-2 rounded-full bg-secondary"
                      style={{ width: `${(ministry.count / relatedRecords.length) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-5">
            <h2 className="mb-4 text-xl font-bold text-primary">待機日数の分布</h2>
            <div className="flex h-52 items-end justify-between gap-4 px-2 pt-6">
              {waitDistribution.map((item) => (
                <div key={item.label} className="flex flex-1 flex-col items-center gap-2">
                  <div className="flex h-36 w-full items-end">
                    <div
                      className="relative w-full rounded-t bg-secondary-container"
                      style={{ height: `${(item.value / maxWaitDistributionCount) * 100}%` }}
                    >
                      <span className="absolute -top-6 left-1/2 -translate-x-1/2 text-sm font-bold">{item.value}</span>
                    </div>
                  </div>
                  <span className="text-center text-xs font-semibold text-on-surface-variant">{item.label}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <AdSlot />

      <section className="rounded-lg border border-outline-variant bg-surface-container-lowest p-4">
        <h2 className="mb-3 text-2xl font-bold text-primary">関連情報</h2>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-3">
            {corporation.topics.length > 0 ? <div>
              <h3 className="mb-2 text-sm font-bold text-on-surface-variant">関連話題</h3>
              <div className="flex flex-wrap gap-2">
                {corporation.topics.map((label) => (
                  <TagChip key={label} href={`/corporations?topic=${encodeURIComponent(label)}`}>
                    {label}
                  </TagChip>
                ))}
              </div>
            </div> : null}
            <div>
              <h3 className="mb-2 text-sm font-bold text-on-surface-variant">関連省庁</h3>
              <div className="flex flex-wrap gap-2">
                {corporation.ministries.filter(Boolean).map((ministry) => (
                  <TagChip key={ministry} href={`/corporations?ministry=${encodeURIComponent(ministry)}`}>
                    {ministry}
                  </TagChip>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {sameMinistryCorporations.length > 0 ? (
        <section aria-labelledby="same-ministry-title" className="rounded-lg border border-outline-variant bg-surface-container-lowest p-4 md:p-5">
          <h2 id="same-ministry-title" className="text-xl font-bold text-primary">{primaryMinistry}からのほかの再就職先</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {sameMinistryCorporations.map(({ corporation: candidate, count }) => (
              <li key={candidate.slug}>
                <Link href={`/corporations/${candidate.slug}`} className="group flex h-full min-h-14 items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 ring-1 ring-outline-variant/60 transition hover:ring-secondary/40">
                  <span className="min-w-0">
                    <span className="block font-bold leading-6 text-primary group-hover:text-secondary">{candidate.name}</span>
                    <span className="block text-xs text-on-surface-variant">{candidate.type}・{count}件</span>
                  </span>
                  <span aria-hidden="true" className="shrink-0 text-outline transition group-hover:translate-x-1 group-hover:text-secondary">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {[
          primaryMinistry
            ? [getMinistryPath(primaryMinistry).startsWith("/ministries/") ? `${primaryMinistry}の天下り先一覧` : `${primaryMinistry}出身者の再就職先を探す`, getMinistryPath(primaryMinistry)]
            : ["省庁別の天下り先一覧", "/ministries"],
          ["天下り先の多い企業・法人ランキング", "/rankings"],
        ].map(([label, href]) => (
          <Link key={href} href={href} className="group flex min-h-14 items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 font-bold text-primary ring-1 ring-outline-variant/60 transition hover:ring-secondary/40">
            {label}<span aria-hidden="true" className="text-outline transition group-hover:translate-x-1 group-hover:text-secondary">→</span>
          </Link>
        ))}
      </section>
    </div>
  );
}
import { pageMetadata } from "@/lib/seo";
import { buttonLink } from "@/lib/ui-classes";
