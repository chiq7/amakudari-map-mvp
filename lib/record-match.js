// 資料が違っても同じ再就職の記録かを見分けるための照合キー。Node のスクリプトから使う。
// dedupeKey は官職名などの書き方（空白・全角半角）や出身府省庁の判定で変わるため、
// 年次公表と四半期報告のように別の資料から同じ記録を取り込むと二重に入ることがある。
// 氏名・再就職先・再就職日を、空白を除き NFKC でならしてから照らす。
const crypto = require("node:crypto");

function normalizePart(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .replace(/\s+/g, "");
}

function recordMatchKey(record) {
  const parts = [
    record.name ?? record.personName,
    record.corporationName,
    record.reemploymentDate,
  ].map(normalizePart);
  if (parts.some((part) => part === "")) return "";
  return crypto.createHash("sha256").update(parts.join("\u001f"), "utf8").digest("hex");
}

module.exports = { recordMatchKey };
