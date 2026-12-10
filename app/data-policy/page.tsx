import InternationalDataGuide from "@/components/InternationalDataGuide";
import { formatDate } from "@/lib/display-text";
import Link from "next/link";
import InformationProvisionForm from "@/components/InformationProvisionForm";
import { records, recordCoverage, sources, corporations, persons, publicOfficers, meta, publicSpending } from "@/lib/static-content";
import { newsArticles } from "@/lib/news";
import { SITE_OPERATOR, CONTACT_EMAIL, CONTACT_EMAIL_HREF } from "@/lib/site-contact";
import { buttonLink } from "@/lib/ui-classes";

const usedSourceIds = new Set([
  ...records.map((record) => record.sourceId),
  ...persons.flatMap((person) => person.sourceIds),
  ...corporations.flatMap((corporation) => corporation.sources),
  ...publicOfficers.flatMap((officer) => officer.sourceIds),
]);
// 法人ごとの法人番号・gBizINFO の照会ページは資料一覧に並べず、件数だけを1行で示す
const isCorporationRegistrySource = (source: { id: string; url: string }) =>
  source.id.startsWith("corporation-info-") || /(^|\.)gbiz\.go\.jp$/.test(new URL(source.url).hostname);
const registrySourceCount = sources.filter((source) => usedSourceIds.has(source.id) && isCorporationRegistrySource(source)).length;
const usedSources = sources.filter((source) => usedSourceIds.has(source.id) && new URL(source.url).pathname !== "/" && !isCorporationRegistrySource(source));
const recordCorporations = new Set(records.map((record) => record.corporationSlug)).size;
const publicSpendingCorporations = Object.keys(publicSpending.corporations).length;
const allSources = [...new Map<string, {url: string; title: string; publisher: string}>([
  ...usedSources.map((source) => [source.url, source] as const),
  ...newsArticles.flatMap((article) => article.sources.map((source) => [source.url, source] as const)),
]).values()];

export default function DataPolicyPage() {
  return (
    <div className="flex max-w-4xl flex-col gap-10">
      <section className="border-b-2 border-primary pb-8">
        <h1 className="mt-3 text-3xl font-extrabold text-primary md:text-4xl">データについて</h1>
        <p className="mt-4 text-base leading-8 text-on-surface-variant">天下りマップでは、再就職の公表記録を、人・法人・省庁・日付の切り口で検索しやすく整理しています。</p>
      </section>

      <section id="coverage" className="border-t border-outline-variant pt-6">
        <h2 className="text-2xl font-extrabold text-primary">掲載している記録の範囲</h2>
        <p className="mt-3 leading-8 text-on-surface-variant">公表資料から当サイトに取り込んだ範囲は、{persons.length}人の再就職記録{records.length}件です。1人が複数の役職に就いた場合は、就任ごとに1件と数えます。この記録に登場する再就職先は{recordCorporations}法人です。法人一覧の{corporations.length}法人には、役員情報をもとに掲載した法人も含まれます。</p>
        <dl className="mt-4 grid gap-2 text-sm text-on-surface-variant">
          <div><dt className="inline font-bold">掲載記録の離職日　</dt><dd className="inline">{recordCoverage.retirement}</dd></div>
          <div><dt className="inline font-bold">掲載記録の再就職日　</dt><dd className="inline">{recordCoverage.reemployment}</dd></div>
          <div><dt className="inline font-bold">データ反映日　</dt><dd className="inline">{formatDate(meta.lastUpdated)}</dd></div>
        </dl>
        <p className="mt-3 text-sm leading-7 text-on-surface-variant">両日付は収録済みの記録の最も早い日と遅い日です。各年度の対象者全体を調べる場合は、下の資料一覧から内閣人事局の年度別・届出区分別の公表表を参照できます。</p>
        <p className="mt-2 text-sm leading-7 text-on-surface-variant">法人の種類が「未分類」の場合は、当サイトのデータに法人種別を登録していません。法人名と再就職の記録は一覧で確認できます。</p>
        <p className="mt-2 text-sm leading-7 text-on-surface-variant">掲載人数は人物ページ単位で集計します。氏名が同じでも、公表表の官職などが異なり本人の一致を確定できない場合は、別の記録として表示します。</p>
        <p className="mt-2 text-sm leading-7 text-on-surface-variant">法人一覧の掲載数は再就職先の登録単位です。公表表の再就職先欄が「自営」の記録も含みます。</p>
      </section>

      <section id="sources" className="border-t border-outline-variant pt-6">
        <h2 className="text-2xl font-extrabold text-primary">元資料・情報の提供元</h2>
        <p className="mt-3 leading-8 text-on-surface-variant">内閣官房などが公表した再就職情報、Gビズインフォの法人情報、法人の公式発表、制度に関する行政資料をもとに、天下りマップが検索・集計・解説用に整理しています。</p>
        <details className="mt-5 rounded-xl border border-outline-variant bg-white p-5">
          <summary className="cursor-pointer font-bold text-primary">人物・法人・解説で使っている資料を見る（{allSources.length + (registrySourceCount > 0 ? 1 : 0) + (publicSpendingCorporations > 0 ? 1 : 0)}件）</summary>
          <ul className="mt-4 divide-y divide-outline-variant">
            {allSources.map((source) => <li key={source.url}><a href={source.url} data-analytics-event="source_link" data-analytics-location="data_sources" className="block rounded-lg px-3 py-3 transition hover:bg-surface-container-low"><span className="block text-xs text-on-surface-variant">{source.publisher}</span><span className="mt-1 block text-sm font-bold leading-6 text-primary">{source.title}</span></a></li>)}
            {registrySourceCount > 0 ? <li><a href="https://info.gbiz.go.jp/" className="block rounded-lg px-3 py-3 transition hover:bg-surface-container-low"><span className="block text-xs text-on-surface-variant">経済産業省・国税庁</span><span className="mt-1 block text-sm font-bold leading-6 text-primary">Gビズインフォ・法人番号公表サイトの法人情報（{registrySourceCount}法人）</span></a></li> : null}
            {publicSpendingCorporations > 0 ? <li><a href={publicSpending.sourceUrl} data-analytics-event="source_link" data-analytics-location="data_sources" className="block rounded-lg px-3 py-3 transition hover:bg-surface-container-low"><span className="block text-xs text-on-surface-variant">出典：{publicSpending.sourceName}（{publicSpending.sourceUrl}）</span><span className="mt-1 block text-sm font-bold leading-6 text-primary">{publicSpending.sheetYear}年度の行政事業レビューシート「支出先」の情報（{publicSpending.fiscalYear}の支出）。天下りマップが法人番号で法人と照らし、府省庁ごとに集計して編集・加工したものです（{publicSpendingCorporations}法人{publicSpending.dataAsOf ? `、${formatDate(publicSpending.dataAsOf)}時点のデータ` : ""}）</span></a></li> : null}
          </ul>
        </details>
      </section>

      <section id="dataset-license" className="border-t border-outline-variant pt-6">
        <h2 className="text-2xl font-extrabold text-primary">データの利用条件</h2>
        <p className="mt-3 leading-8 text-on-surface-variant">公表データを再利用する場合は、提供元の利用条件を確認してください。編集・加工した内容は、その旨と元資料の提供元・URLを示し、行政機関や法人が作成した原資料そのものと区別してください。当サイト独自の文章・画像の利用は利用規約、紹介用素材はリンク・紹介素材で案内しています。</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <a href="https://www.cas.go.jp/jp/tyosakuken/index.html" className={buttonLink}>内閣官房のコピーライトポリシー</a>
          <a href="https://help.info.gbiz.go.jp/hc/ja/articles/4795140981406-%E5%88%A9%E7%94%A8%E8%A6%8F%E7%B4%84" className={buttonLink}>Gビズインフォの利用規約</a>
          <a href="https://info.gbiz.go.jp/" className={buttonLink}>Gビズインフォのトップページ</a>
          <a href="https://rssystem.go.jp/terms" className={buttonLink}>行政事業レビュー見える化サイトの利用規約</a>
          <Link href="/terms" className={buttonLink}>利用規約</Link>
          <Link href="/link-to-us" className={buttonLink}>リンク・紹介素材</Link>
        </div>
        <p className="mt-2 text-sm leading-7 text-on-surface-variant">Gビズインフォの規約ページにアクセス確認画面が表示された場合は、Gビズインフォのトップページからも利用案内を開けます。</p>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        {[
          ["人物", "離職時の所属・官職、再就職先、役職、日付"],
          ["法人", "業務内容、公表された人物記録、関連する省庁・テーマ"],
          ["集計", "公表記録数、待機日数、期間ごとの比較"],
        ].map(([title, text]) => (
          <div key={title} className="border-t-4 border-secondary bg-surface-container-low px-5 py-6">
            <h2 className="text-lg font-extrabold text-primary">{title}</h2>
            <p className="mt-3 text-sm leading-7 text-on-surface-variant">{text}</p>
          </div>
        ))}
      </section>

      <section id="waiting-period" className="border border-outline-variant bg-surface-container-lowest p-6">
        <h2 className="text-2xl font-extrabold text-primary">待機日数の見方</h2>
        <p className="mt-3 leading-8 text-on-surface-variant">公表された離職日から再就職日までを暦日で数えます。同じ日は0日、翌日は1日です。「30日以内」には0日から30日までの記録を含みます。たとえば3月31日に離職し4月1日に再就職した記録は、退職翌日と30日以内の両方に入ります。</p>
      </section>

      <section id="contact" className="scroll-mt-36 border border-outline-variant bg-surface-container-low p-6 text-center">
        <h2 className="text-2xl font-extrabold text-primary">情報提供・お問い合わせ</h2>
        <p className="mt-3 text-sm text-on-surface-variant">{SITE_OPERATOR}</p>
        <a href={CONTACT_EMAIL_HREF} className={`mx-auto mt-3 break-all ${buttonLink}`}>{CONTACT_EMAIL}</a>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-7 text-on-surface-variant">下のフォームで連絡文を用意し、メールアプリで内容を確認して送信してください。</p>
        <InformationProvisionForm />
      </section>

      <InternationalDataGuide />
      <Link href="/" className={buttonLink}>TOPへ戻る</Link>
    </div>
  );
}
