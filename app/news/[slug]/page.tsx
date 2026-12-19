import { formatDate } from "@/lib/display-text";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumb, RelatedLinks, TagChip } from "@/components/ui";
import ShareButton from "@/components/ShareButton";
import { canonicalUrl, SHARE_IMAGE, SITE_NAME } from "@/lib/seo";
import { SITE_OPERATOR } from "@/lib/site-contact";
import { getNewsArticle, newsArticles } from "@/lib/news";
import { records } from "@/lib/static-content";
import { buttonLink } from "@/lib/ui-classes";
import AdSlot from "@/components/AdSlot";
const metiRecords = records.filter((record) => record.fromMinistry === "経済産業省");

export function generateStaticParams() {
  return newsArticles.map((article) => ({ slug: article.slug }));
}

export async function generateMetadata(props: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const params = await props.params;
  const article = getNewsArticle(params.slug);
  if (!article) return {};

  return {
    title: article.title,
    description: article.description,
    alternates: { canonical: `/news/${article.slug}` },
    openGraph: {
      type: "article",
      siteName: SITE_NAME,
      locale: "ja_JP",
      title: article.title,
      description: article.description,
      url: `/news/${article.slug}`,
      publishedTime: article.datePublished,
      modifiedTime: article.dateModified,
      images: [SHARE_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title: article.title,
      description: article.description,
      images: [SHARE_IMAGE],
    },
  };
}

function ArticleTitle({ title }: { title: string }) {
  const parts = title.split("天下りマップ");
  return (
    <>
      {parts.map((part, index) => (
        <span key={`${part}-${index}`}>
          {index > 0 ? <span className="whitespace-nowrap">天下りマップ</span> : null}
          {part}
        </span>
      ))}
    </>
  );
}

export default async function NewsArticlePage(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const article = getNewsArticle(params.slug);
  if (!article) notFound();

  const articleUrl = canonicalUrl(`/news/${article.slug}`);
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "NewsArticle",
        headline: article.title,
        author: { "@type": "Organization", name: SITE_OPERATOR, url: canonicalUrl("/about") },
        description: article.description,
        datePublished: article.datePublished,
        dateModified: article.dateModified,
        mainEntityOfPage: articleUrl,
        url: articleUrl,
        image: canonicalUrl(SHARE_IMAGE),
        inLanguage: "ja-JP",
        isBasedOn: article.sources.map((source) => source.url),
        citation: article.sources.map((source) => source.url),
      },
      {
        "@type": "FAQPage",
        mainEntity: article.faq.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: { "@type": "Answer", text: item.answer },
        })),
      },
    ],
  };

  // 見出しの指定がある記事は、読み方を「答え」として事実の前に出す
  const readingGuideSection = (
    <section>
      <h2 className="text-2xl font-bold text-primary">{article.readingGuideHeading ?? "資料とデータを確認する手順"}</h2>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {article.readingGuide.map((guide, index) => (
          <div key={guide.title} className="rounded-lg border border-outline-variant bg-surface-container-lowest p-5">
            {article.readingGuideHeading ? null : <p className="text-sm font-bold text-secondary">STEP {index + 1}</p>}
            <h3 className={`${article.readingGuideHeading ? "" : "mt-2 "}font-bold text-on-surface`}>{guide.title}</h3>
            <p className="mt-3 text-sm leading-relaxed text-on-surface-variant">{guide.body}</p>
          </div>
        ))}
      </div>
    </section>
  );

  return (
    <article className="flex max-w-4xl flex-col gap-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }}
      />
      <Breadcrumb
        items={[
          { label: "TOP", href: "/" },
          { label: "ニュース・解説", href: "/news" },
          { label: article.title },
        ]}
      />

      <header>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <TagChip>{article.kind}</TagChip>
            <h1 className="mt-4 text-3xl font-bold leading-tight text-primary md:text-4xl">
              <ArticleTitle title={article.title} />
            </h1>
          </div>
          <ShareButton title={`${article.title} | 天下りマップ`} />
        </div>
        <p className="mt-4 text-lg leading-relaxed text-on-surface-variant">{article.lead}</p>
        {article.slug === "meti-reemployment-disclosure-fy2025" ? <div className="mt-3 text-sm leading-7">
          <p>
            74件は令和7年度の公表表にある明細の数です。当サイトの経産省一覧には、複数年度から収録した{metiRecords.length}件があります。
            {!metiRecords.some((record) => record.corporationName.normalize("NFKC").includes("CRD協会")) ? "本文で紹介する鎌田篤氏のCRD協会への就任は、元資料に掲載されている事例です。当サイトの一覧には未収録です。" : null}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/ministries/meti" className={buttonLink}>経産省の天下り先一覧</Link>
            <Link href="/about#ai-editing" className={buttonLink}>AI利用と原表の照合</Link>
          </div>
        </div> : null}
        <p className="mt-4 text-sm text-on-surface-variant">
          公開日：<time dateTime={article.datePublished}>{formatDate(article.datePublished)}</time>
          {formatDate(article.datePublished) !== formatDate(article.dateModified) ? <>　更新日：<time dateTime={article.dateModified}>{formatDate(article.dateModified)}</time></> : null}
        </p>
        <p className="mt-2 text-sm text-on-surface-variant">編集・掲載　{SITE_OPERATOR}</p>
      </header>

      {article.readingGuideHeading ? readingGuideSection : null}

      <AdSlot />

      <section className="rounded-lg border border-outline-variant bg-surface-container-low p-5">
        <h2 className="text-xl font-bold text-primary">この記事で確認できた事実</h2>
        <div className="mt-4 space-y-4">
          {article.verifiedFacts.map((fact) => (
            <div key={fact.title} className="rounded border border-outline-variant bg-surface-container-lowest p-4">
              <h3 className="font-bold text-on-surface">{fact.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">{fact.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-bold text-primary">経緯・時系列</h2>
        <ol className="mt-5 space-y-4 border-l-2 border-secondary/40 pl-5">
          {article.timeline.map((item) => (
            <li key={`${item.date}-${item.label}`}>
              <time dateTime={item.date} className="text-sm font-bold text-secondary">{formatDate(item.date)}</time>
              <h3 className="mt-1 font-bold text-on-surface">{item.label}</h3>
              <p className="mt-1 text-sm leading-relaxed text-on-surface-variant">{item.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {article.readingGuideHeading ? null : readingGuideSection}

      <RelatedLinks title="関連データ・ページ" links={article.relatedLinks} />

      <section>
        <h2 className="text-2xl font-bold text-primary">よくある質問</h2>
        <div className="mt-4 space-y-3">
          {article.faq.map((item) => (
            <details key={item.question} className="rounded-lg border border-outline-variant bg-surface-container-lowest p-4">
              <summary className="cursor-pointer font-bold text-on-surface">{item.question}</summary>
              <p className="mt-3 text-sm leading-relaxed text-on-surface-variant">{item.answer}</p>
            </details>
          ))}
        </div>
      </section>
    </article>
  );
}
