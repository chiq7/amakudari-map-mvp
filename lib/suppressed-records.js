// 掲載しない記録（data/editorial/suppressed-records.json）の照合。Node のスクリプトから使う。
const fs = require("node:fs");
const path = require("node:path");
const { recordMatchKey } = require("./record-match.js");

function loadSuppression(root = process.cwd()) {
  const filePath = path.join(root, "data", "editorial", "suppressed-records.json");
  const document = fs.existsSync(filePath) ? JSON.parse(fs.readFileSync(filePath, "utf8")) : { records: [] };
  const dedupeKeys = new Set();
  const rawIds = new Set();
  const matchKeys = new Set();
  for (const entry of document.records ?? []) {
    if (entry.dedupeKey) dedupeKeys.add(entry.dedupeKey);
    for (const rawId of entry.rawIds ?? []) rawIds.add(rawId);
    for (const matchKey of entry.matchKeys ?? []) matchKeys.add(matchKey);
  }
  // 別の資料（年次・四半期など）から同じ記録が戻ってきても、照合キーで止める
  return (record) =>
    dedupeKeys.has(record.dedupeKey) ||
    rawIds.has(record.rawId) ||
    (matchKeys.size > 0 && matchKeys.has(recordMatchKey(record)));
}

module.exports = { loadSuppression };
