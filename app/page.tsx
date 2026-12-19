import { formatCurrency, formatDate, isSelfEmployed } from "@/lib/display-text";
import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import {
  corporations,
  meta,
  publicSpending,
  records,
  totals,
} from "@/lib/static-content";
import { newsArticles } from "@/lib/news";
import { SearchBox } from "@/components/ui";
import { Reveal } from "@/components/Reveal";
import { ArrowRightIcon } from "@/components/icons";
import { getMinistryPath, ministryPages } from "@/lib/ministry-pages";
import { splitSpendingByOrigin } from "@/lib/public-spending";
import { buttonLink } from "@/lib/ui-classes";
import AdSlot from "@/components/AdSlot";

const homeTitle = "天下りはなぜ悪い？｜財務省・警察庁など省庁別の天下り先一覧";
export const metadata = {
  ...pageMetadata(homeTitle, "財務省・警察庁・国土交通省などの元国家公務員が、どの企業・団体のどの役職に再就職したかを、公表記録から省庁・法人・氏名で調べられます。天下りがなぜ悪いと言われるのか、どこから規制違反になるのかも解説しています。", "/"),
  title: { absolute: `${homeTitle}｜天下りマップ` },
};

// 省庁ページがある省庁を、公表記録の多い順に並べる
const ministryRows = ministryPages
  .map(({ name }) => {
    const ministryRecords = records.filter((record) => record.fromMinistry === name);
    return {
      name,
      path: getMinistryPath(name),
      recordCount: ministryRecords.length,
      corporationCount: new Set(ministryRecords.map((record) => record.corporationSlug)).size,
    };
  })
  .filter((ministry) => ministry.corporationCount > 0)
  .sort((left, right) => right.recordCount - left.recordCount || left.name.localeCompare(right.name, "ja"));
const ministryBoard = ministryRows.slice(0, 12);
const ministryMax = ministryBoard[0]?.recordCount ?? 1;
const ministryCount = new Set(records.map((record) => record.fromMinistry)).size;

// 出身の役所の事業からの支出が多い法人（ランキングページと同じ数え方）
const originSpendingRows = corporations
  .filter((corporation) => corporation.publicSpending && !isSelfEmployed(corporation.name))
  .map((corporation) => {
    const { fromOrigin } = splitSpendingByOrigin(
      corporation,
      records.filter((record) => record.corporationSlug === corporation.slug),
    );
    return {
      corporation,
      ministries: fromOrigin.map((ministry) => ministry.name),
      amount: fromOrigin.reduce((total, ministry) => total + ministry.amount, 0),
    };
  })
  .filter((row) => row.amount > 0)
  .sort((left, right) => right.amount - left.amount || left.corporation.name.localeCompare(right.corporation.name, "ja"));
const originSpendingTop = originSpendingRows.slice(0, 5);
const latestArticles = newsArticles.slice(0, 3);

const nodeClass =
  "press group flex min-w-0 flex-col gap-1.5 rounded-[20px] border-2 bg-white px-5 py-5 transition hover:-translate-y-0.5 hover:shadow-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary";
const nodeButton =
  "mt-3 inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-secondary px-4 text-base font-extrabold text-white transition group-hover:bg-primary";
const sectionTitle = "text-xl font-extrabold tracking-tight text-primary md:text-[22px]";
const sectionNote = "mt-1 text-sm text-on-surface-variant";
const cardLink =
  "press grid grid-cols-[5.5em_minmax(0,1fr)] items-baseline gap-3 rounded-[14px] border border-outline-variant bg-white px-4 py-3.5 font-extrabold text-primary transition hover:border-secondary";

function FlowNode({
  href,
  label,
  value,
  unit,
  detail,
  action,
  accent = false,
  index,
}: {
  href: string;
  label: string;
  value: string;
  unit: string;
  detail: string;
  action: string;
  accent?: boolean;
  index: number;
}) {
  return (
    <Link
      href={href}
      className={`rise ${nodeClass} ${accent ? "border-accent" : "border-primary"}`}
      style={{ "--i": index } as React.CSSProperties}
    >
      <span className="text-[15px] font-extrabold text-on-surface-variant">{label}</span>
      <span className={`text-[clamp(34px,4.6vw,52px)] font-extrabold leading-[1.1] tracking-[-0.03em] tabular-nums ${accent ? "text-accent" : "text-primary"}`}>
        {value}
        <span className="ml-1 text-base tracking-normal">{unit}</span>
      </span>
      <span className="text-sm text-on-surface-variant">{detail}</span>
      <span className={nodeButton}>
        {action} <ArrowRightIcon size={18} />
      </span>
    </Link>
  );
}

export default function Home() {
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        name: "天下りマップ",
        url: "https://amakudari.jp/",
        description:
          "政府・各省庁等の公表資料に基づく再就職情報を、人・法人・省庁から確認できるデータベースです。",
        inLanguage: "ja-JP",
        potentialAction: {
          "@type": "SearchAction",
          target: "https://amakudari.jp/search?keyword={search_term_string}",
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "Dataset",
        name: "天下りマップ公表再就職情報データセット",
        url: "https://amakudari.jp/",
        description:
          "政府・各省庁等の公表資料をもとに、再就職先法人、出身省庁、待機日数などを検索・閲覧できるよう整理したデータセットです。",
        inLanguage: "ja-JP",
        dateModified: meta.lastUpdated,
        creator: { "@type": "Organization", name: "天下りマップ", url: "https://amakudari.jp/" },
        publisher: { "@type": "Organization", name: "天下りマップ", url: "https://amakudari.jp/" },
        license: {
          "@type": "CreativeWork",
          name: "天下りマップ データ利用条件（2026年8月2日版）",
          url: "https://amakudari.jp/data-policy#dataset-license",
        },
        variableMeasured: [
          { "@type": "PropertyValue", name: "公表再就職情報", value: totals.publicRecords, unitText: "件" },
          { "@type": "PropertyValue", name: "掲載している法人（役員情報のみの法人を含む）", value: totals.corporations, unitText: "法人" },
        ],
      },
    ],
  };

  return (
    <div className="flex flex-col gap-12 md:gap-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }}
      />
      <Reveal />

      {/* 最初の画面：省庁 → 人 → 法人 の図が入口 */}
      <section aria-labelledby="home-title" data-analytics-location="home_hero">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <h1 id="home-title" className="rise text-balance text-[30px] font-extrabold leading-[1.25] tracking-[-0.03em] text-primary sm:text-[38px] xl:text-[44px]" style={{ "--i": 0 } as React.CSSProperties}>
            誰が、どこから、<br className="sm:hidden" />どこへ移ったか。
          </h1>
          <SearchBox className="rise w-full lg:max-w-[460px]" />
        </div>
        <div className="in mt-7 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_56px_minmax(0,1fr)_56px_minmax(0,1fr)]">
          <FlowNode
            href="/ministries"
            label="省庁から"
            value={ministryCount.toLocaleString()}
            unit="機関"
            detail={`${ministryBoard[0]?.name ?? ""}${ministryBoard[0]?.recordCount ?? ""}件・${ministryBoard[1]?.name ?? ""}${ministryBoard[1]?.recordCount ?? ""}件が多い`}
            action="省庁の一覧"
            index={1}
          />
          <span className="flow-arrow relative grid h-11 place-items-center lg:h-auto" aria-hidden="true" />
          <FlowNode
            href="/persons"
            label="人を通って"
            value={meta.personCount.toLocaleString()}
            unit="人"
            detail={`公表された再就職は${totals.publicRecords.toLocaleString()}件`}
            action="人の一覧"
            accent
            index={2}
          />
          <span className="flow-arrow relative grid h-11 place-items-center lg:h-auto" aria-hidden="true" />
          <FlowNode
            href="/corporations"
            label="法人へ"
            value={totals.corporations.toLocaleString()}
            unit="法人"
            detail="会社のほか学校法人・公益法人も"
            action="法人の一覧"
            index={3}
          />
        </div>
        <p className="rise mt-4 text-sm text-on-surface-variant" style={{ "--i": 4 } as React.CSSProperties}>
          内閣官房などが公表した再就職の記録を、人・法人・省庁のページにつなげています。
        </p>
      </section>

      <AdSlot />

      {/* 省庁の棒 と 解説 */}
      <section className="grid gap-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-12">
        <div data-analytics-location="home_ministry_list">
          <h2 className={sectionTitle} data-reveal>出身の省庁から探す</h2>
          <p className={sectionNote} data-reveal style={{ "--i": 1 } as React.CSSProperties}>棒は公表された再就職の件数。押すとその省庁の再就職先一覧へ。</p>
          <div className="mt-4 grid border-t border-outline-variant md:grid-cols-2 md:gap-x-10" data-reveal style={{ "--i": 2 } as React.CSSProperties}>
            {ministryBoard.map((ministry, index) => (
              <Link
                key={ministry.name}
                href={ministry.path}
                className="grid min-h-12 grid-cols-[7.5em_minmax(0,1fr)_4.2em] items-center gap-3 border-b border-outline-variant py-2.5 font-bold text-primary transition hover:bg-white"
              >
                <span className="truncate">{ministry.name}</span>
                <span className="bar h-3.5 rounded-full bg-surface-container-low" style={{ "--i": index } as React.CSSProperties}>
                  <i style={{ width: `${Math.max(1, (ministry.recordCount / ministryMax) * 100)}%` }} />
                </span>
                <span className="text-right tabular-nums">
                  {ministry.recordCount}<span className="text-xs text-on-surface-variant">件</span>
                </span>
              </Link>
            ))}
          </div>
          <div className="mt-4" data-reveal>
            <Link href="/ministries" className={`press ${buttonLink}`}>
              {ministryCount}の省庁をすべて見る <ArrowRightIcon size={16} />
            </Link>
          </div>
        </div>

        <div data-analytics-location="home_featured_news">
          <h2 className={sectionTitle} data-reveal>解説</h2>
          <div className="mt-4 grid gap-2.5">
            {latestArticles.map((article, index) => (
              <Link
                key={article.slug}
                href={`/news/${article.slug}`}
                className={cardLink}
                data-reveal
                style={{ "--i": index + 1 } as React.CSSProperties}
              >
                <time className="text-xs font-bold tabular-nums text-on-surface-variant" dateTime={article.dateModified}>
                  {formatDate(article.dateModified)}
                </time>
                <span className="leading-7">{article.title}</span>
              </Link>
            ))}
          </div>
          <div className="mt-4" data-reveal>
            <Link href="/news" className={`press ${buttonLink}`}>
              解説をすべて見る <ArrowRightIcon size={16} />
            </Link>
          </div>
        </div>
      </section>

      {/* 出身の役所からのお金 */}
      {originSpendingTop.length > 0 ? (
        <section
          className="-mx-4 grid gap-8 border-y border-outline-variant bg-white px-4 py-10 md:-mx-8 md:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-12"
          data-analytics-location="home_origin_spending"
        >
          <div>
            <h2 className={sectionTitle} data-reveal>出身の役所から、お金も出ている</h2>
            <p className="mt-2 text-[15px] leading-7 text-on-surface-variant" data-reveal style={{ "--i": 1 } as React.CSSProperties}>
              {publicSpending.fiscalYear}に国の事業から支払われた額のうち、再就職した人の出身の役所の分。{originSpendingRows.length}法人にあります。
            </p>
            <div className="mt-4" data-reveal style={{ "--i": 2 } as React.CSSProperties}>
              <Link href="/rankings#origin-spending" className="press inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-extrabold text-white transition hover:bg-secondary">
                {originSpendingRows.length}法人の一覧 <ArrowRightIcon size={16} />
              </Link>
            </div>
          </div>
          <ol className="grid">
            {originSpendingTop.map(({ corporation, ministries, amount }, index) => (
              <li key={corporation.slug} data-reveal style={{ "--i": index + 1 } as React.CSSProperties}>
                <Link
                  href={`/corporations/${corporation.slug}`}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-outline-variant py-2.5 font-extrabold text-primary transition hover:bg-surface-container-lowest"
                >
                  <span className="min-w-0">
                    <span className="block truncate">{corporation.name}</span>
                    <span className="block text-xs font-bold text-on-surface-variant">{ministries.join("・")}の事業から</span>
                    <span className="bar mt-1.5 block h-2 rounded-full bg-surface-container-low" style={{ "--i": index } as React.CSSProperties}>
                      <i style={{ width: `${Math.max(2, (amount / originSpendingTop[0].amount) * 100)}%`, background: "#d7604f" }} />
                    </span>
                  </span>
                  <span className="whitespace-nowrap text-xl font-extrabold tabular-nums">{formatCurrency(amount)}</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {/* 天下りとは */}
      <section
        className="grid items-center gap-5 rounded-[20px] bg-accent-soft px-6 py-6 md:grid-cols-[minmax(0,1fr)_auto] md:px-7"
        data-analytics-location="home_intent_definition"
        data-reveal
      >
        <div>
          <h2 className="text-lg font-extrabold text-primary md:text-xl">天下りとは？なぜ悪いと言われる？</h2>
          <p className="mt-1 text-[15px] leading-7 text-on-surface">
            役所の世話で職員を企業や団体に送ると、行政の判断が公正かどうか疑われるからです。再就職そのものは違法ではありません。
          </p>
        </div>
        <Link href="/news/why-is-amakudari-bad" className="press inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-extrabold text-white transition hover:bg-secondary">
          文科省62事案から読む <ArrowRightIcon size={16} />
        </Link>
      </section>

      <p className="flex flex-wrap gap-x-6 gap-y-1 text-[13px] text-on-surface-variant">
        <span>収録 <b className="font-extrabold text-primary">{totals.publicRecords.toLocaleString()}件</b></span>
        <span>法人 <b className="font-extrabold text-primary">{totals.corporations.toLocaleString()}</b></span>
        <span>人物 <b className="font-extrabold text-primary">{meta.personCount.toLocaleString()}人</b></span>
        <span>内閣官房などの公表資料から。最終更新 {formatDate(meta.lastUpdated)}</span>
        <Link href="/data-policy#coverage" className="inline-flex min-h-8 items-center rounded-lg border border-outline-variant bg-white px-3 text-xs font-bold text-primary transition hover:border-secondary">収録期間と数え方</Link>
      </p>
    </div>
  );
}
