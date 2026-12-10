// 行政事業レビュー見える化サイトの「支出先_支出情報」CSVを、法人番号で本番の法人と照らし、
// data/production/public-spending.json を作る。名前だけの照合はしない（同名の別団体を防ぐ）。
//
//   node scripts/build-public-spending.js <CSVのパス> --sheet-year 2025 --fiscal-year 令和6年度 --data-as-of 2026-01-19
//
// 府省庁名は、記録側の「出身の役所」（fromMinistry）と合わせるため、庁・委員会を親の省に寄せる。
// 元の庁名は agencies に残す。
(() => {
const fs = require("node:fs");
const path = require("node:path");

const root = process.cwd();
const args = process.argv.slice(2);
const csvPath = args.find((argument) => !argument.startsWith("--"));
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
if (!csvPath) {
  console.error("Usage: node scripts/build-public-spending.js <csv> [--sheet-year 2025] [--fiscal-year 令和6年度] [--data-as-of YYYY-MM-DD]");
  process.exit(1);
}
const sheetYear = Number(option("--sheet-year", "2025"));
const fiscalYearLabel = option("--fiscal-year", "令和6年度");
const dataAsOf = option("--data-as-of", "");
const EXAMPLE_LIMIT = 3;

// 庁・委員会 → 記録側の省庁名
const PARENT_MINISTRY = {
  国税庁: "財務省",
  林野庁: "農林水産省",
  水産庁: "農林水産省",
  文化庁: "文部科学省",
  スポーツ庁: "文部科学省",
  特許庁: "経済産業省",
  消防庁: "総務省",
  公安調査庁: "法務省",
  観光庁: "国土交通省",
  海上保安庁: "国土交通省",
  気象庁: "国土交通省",
  運輸安全委員会: "国土交通省",
  中央労働委員会: "厚生労働省",
  公害等調整委員会: "総務省",
};

function normalizeMinistry(raw) {
  const cleaned = raw.replace(/　/g, " ").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  const name = parts[parts.length - 1] ?? cleaned;
  const parent = parts.length > 1 ? parts[0] : PARENT_MINISTRY[name] ?? name;
  return { ministry: parent, agency: parent === name ? "" : name };
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(root, relativePath), "utf8"));
}

function amountOf(value) {
  const parsed = Number(String(value ?? "").replace(/,/g, "").trim());
  return Number.isFinite(parsed) ? Math.round(parsed) : 0;
}

const text = fs.readFileSync(csvPath, "utf8").replace(/^﻿/, "");
const rows = parseCsv(text).filter((row) => row.length > 1);
const header = rows[0];
const column = (name) => {
  const index = header.indexOf(name);
  if (index === -1) throw new Error(`CSV column not found: ${name}`);
  return index;
};
const columns = {
  ministry: column("府省庁"),
  project: column("事業名"),
  corporateNumber: column("法人番号"),
  amount: column("金額"),
};

const byCorporateNumber = new Map();
for (const row of rows.slice(1)) {
  const corporateNumber = (row[columns.corporateNumber] ?? "").trim();
  if (!/^\d{13}$/.test(corporateNumber)) continue;
  const group = byCorporateNumber.get(corporateNumber) ?? [];
  group.push(row);
  byCorporateNumber.set(corporateNumber, group);
}

const corporations = readJson("data/production/corporations.json");
const output = {};
let matchedCorporations = 0;
let matchedRows = 0;

for (const corporation of corporations) {
  const corporateNumber = corporation.basicInfo?.corporateNumber;
  if (!corporateNumber) continue;
  const group = byCorporateNumber.get(corporateNumber);
  if (!group) continue;

  const ministries = new Map();
  for (const row of group) {
    const { ministry, agency } = normalizeMinistry(row[columns.ministry] ?? "");
    const entry = ministries.get(ministry) ?? { name: ministry, agencies: new Set(), count: 0, amount: 0, items: [] };
    if (agency) entry.agencies.add(agency);
    const amount = amountOf(row[columns.amount]);
    entry.count += 1;
    entry.amount += amount;
    entry.items.push({ project: (row[columns.project] ?? "").trim(), amount });
    ministries.set(ministry, entry);
  }

  // 例は事業名ごとにまとめ、金額の大きい順に3つ
  const ministryList = [...ministries.values()]
    .sort((left, right) => right.amount - left.amount || right.count - left.count)
    .map((entry) => {
      const projects = new Map();
      for (const item of entry.items) {
        const project = projects.get(item.project) ?? { project: item.project, amount: 0, count: 0 };
        project.amount += item.amount;
        project.count += 1;
        projects.set(item.project, project);
      }
      return {
        name: entry.name,
        agencies: [...entry.agencies].sort(),
        count: entry.count,
        amount: entry.amount,
        examples: [...projects.values()].sort((left, right) => right.amount - left.amount).slice(0, EXAMPLE_LIMIT),
      };
    });

  output[corporation.slug] = {
    corporateNumber,
    count: group.length,
    amount: ministryList.reduce((total, entry) => total + entry.amount, 0),
    ministries: ministryList,
  };
  matchedCorporations += 1;
  matchedRows += group.length;
}

const document = {
  sourceName: "行政事業レビュー見える化サイト",
  sourceUrl: "https://rssystem.go.jp/",
  sheetYear,
  fiscalYear: fiscalYearLabel,
  dataAsOf: dataAsOf || undefined,
  builtAt: new Date().toISOString().slice(0, 10),
  matchedBy: "corporateNumber",
  corporations: Object.fromEntries(Object.entries(output).sort(([left], [right]) => left.localeCompare(right))),
};

const outputPath = path.join(root, "data", "production", "public-spending.json");
const previous = fs.existsSync(outputPath) ? readJson("data/production/public-spending.json") : null;
fs.writeFileSync(outputPath, `${JSON.stringify(document, null, 2)}\n`, "utf8");

// 中身が変わった法人ページと、集計を出すページの更新日を進める（サイトマップ用）
const lastmodPath = path.join(root, "data", "production", "page-lastmod.json");
if (fs.existsSync(lastmodPath)) {
  const lastmod = readJson("data/production/page-lastmod.json");
  const now = new Date().toISOString();
  const changedSlugs = new Set([
    ...Object.keys(output).filter((slug) => JSON.stringify(previous?.corporations?.[slug] ?? null) !== JSON.stringify(output[slug])),
    ...Object.keys(previous?.corporations ?? {}).filter((slug) => !output[slug]),
  ]);
  for (const slug of changedSlugs) lastmod.pages[`/corporations/${slug}`] = now;
  if (changedSlugs.size > 0) {
    for (const pathname of ["/", "/rankings", "/data-policy", ...Object.keys(lastmod.pages).filter((key) => key.startsWith("/ministries/"))]) {
      lastmod.pages[pathname] = now;
    }
  }
  fs.writeFileSync(lastmodPath, `${JSON.stringify(lastmod, null, 2)}\n`, "utf8");
  console.log(`- page-lastmod updated: ${changedSlugs.size} corporation pages`);
}
console.log("Public spending data built.");
console.log(`- csv rows: ${rows.length - 1}`);
console.log(`- rows with corporate number: ${[...byCorporateNumber.values()].reduce((total, group) => total + group.length, 0)}`);
console.log(`- matched corporations: ${matchedCorporations} / ${corporations.filter((corporation) => corporation.basicInfo?.corporateNumber).length} with corporate number`);
console.log(`- matched rows: ${matchedRows}`);
console.log(`- output: ${path.relative(root, outputPath)}`);
})();
