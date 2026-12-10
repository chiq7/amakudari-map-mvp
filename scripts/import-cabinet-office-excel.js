(() => {
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const XLSX = require("xlsx");

const DEFAULT_LIMIT = 10;
const SOURCE_TYPE = "cabinet-office-annual-excel";

const FIELD_ALIASES = {
  recordNumber: ["番号", "No.", "No"],
  personName: ["氏名", "名前"],
  originMinistry: [
    "府省庁",
    "元府省庁",
    "府省庁名",
    "府省名",
    "府省等名",
    "出身府省庁",
    "離職時の府省庁",
  ],
  titleAtRetirement: [
    "退職時役職",
    "退職時の役職",
    "退職時の官職",
    "離職時の官職",
    "離職時官職",
    "離職時の役職",
    "官職",
  ],
  retirementDate: ["退職日", "離職日", "離職年月日"],
  reemploymentDate: ["再就職日", "再就職年月日", "就職日"],
  corporationName: ["再就職先法人名", "再就職先の名称", "再就職先名称", "再就職先", "法人名"],
  corporationType: ["法人種別", "法人区分", "再就職先の区分", "再就職先区分"],
  newPosition: ["再就職先役職", "再就職先における地位", "再就職先での役職", "再就職後の役職"],
  publicationDate: ["公表日", "公表年月日"],
  remarks: ["備考", "注記"],
};

const REQUIRED_COLUMN_FIELDS = [
  { field: "personName", label: "氏名 / 名前" },
  { field: "titleAtRetirement", label: "退職時役職 / 官職" },
  { field: "corporationName", label: "再就職先 / 法人名" },
  { field: "reemploymentDate", label: "再就職日 / 就職日" },
];

const REQUIRED_RECORD_FIELDS = [
  { field: "personName", label: "氏名" },
  { field: "originMinistry", label: "元府省庁" },
  { field: "titleAtRetirement", label: "退職時役職" },
  { field: "corporationName", label: "再就職先法人名" },
  { field: "reemploymentDate", label: "再就職日" },
];

function usage() {
  console.error(
    [
      "Usage:",
      '  npm run import:excel -- --file "path/to/file.xlsx" --limit 10',
      "",
      "Options:",
      "  --file   Local .xlsx or .xls file to import (required)",
      `  --limit  Maximum records to write (default: ${DEFAULT_LIMIT})`,
      "  --all    Import every data row",
      "  --output          Output JSON path (optional)",
      "  --source-id       Source identifier stored in each record",
      "  --source-url      Source URL stored in each record",
      "  --source-title    Source title stored in each record",
      "  --published-date  Publication date stored in each record (YYYY-MM-DD)",
    ].join("\n"),
  );
}

function parseArguments(argv) {
  const options = {
    limit: DEFAULT_LIMIT,
    sourceId: "",
    sourceUrl: "",
    sourceTitle: "",
    publishedDate: "",
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (argument === "--file") {
      options.file = argv[index + 1];
      index += 1;
    } else if (argument === "--limit") {
      options.limit = Number(argv[index + 1]);
      index += 1;
    } else if (argument === "--all") {
      options.all = true;
    } else if (argument === "--output") {
      options.output = argv[index + 1];
      index += 1;
    } else if (argument === "--source-id") {
      options.sourceId = argv[index + 1] ?? "";
      index += 1;
    } else if (argument === "--source-url") {
      options.sourceUrl = argv[index + 1] ?? "";
      index += 1;
    } else if (argument === "--source-title") {
      options.sourceTitle = argv[index + 1] ?? "";
      index += 1;
    } else if (argument === "--published-date") {
      options.publishedDate = argv[index + 1] ?? "";
      index += 1;
    } else if (argument === "--help" || argument === "-h") {
      options.help = true;
    } else {
      throw new Error(`Unknown argument: ${argument}`);
    }
  }

  if (!Number.isInteger(options.limit) || options.limit < 1) {
    throw new Error("--limit must be a positive integer.");
  }
  if (options.all) options.limit = null;
  if (
    options.publishedDate &&
    !/^\d{4}-\d{2}-\d{2}$/.test(options.publishedDate)
  ) {
    throw new Error("--published-date must use YYYY-MM-DD format.");
  }

  return options;
}

function cleanString(value) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/\r?\n/g, " ").replace(/\s+/g, " ").trim();
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function normalizeHeader(value) {
  return cleanString(value)
    .normalize("NFKC")
    .replace(/[\s　・･:：()（）【】［］\[\]]/g, "")
    .replace(/注\d+$/g, "")
    .toLowerCase();
}

const NORMALIZED_ALIASES = Object.fromEntries(
  Object.entries(FIELD_ALIASES).map(([field, aliases]) => [
    field,
    aliases.map((alias) => normalizeHeader(alias)),
  ]),
);

function findFieldForHeader(header) {
  const normalized = normalizeHeader(header);
  if (!normalized) return null;

  for (const [field, aliases] of Object.entries(NORMALIZED_ALIASES)) {
    if (aliases.includes(normalized)) return field;
  }

  return null;
}

function findHeaderRow(rows) {
  let best = null;
  const scanLimit = Math.min(rows.length, 40);

  for (let rowIndex = 0; rowIndex < scanLimit; rowIndex += 1) {
    const fields = new Set(rows[rowIndex].map(findFieldForHeader).filter(Boolean));
    const requiredMatches = ["personName", "corporationName"].filter((field) =>
      fields.has(field),
    ).length;
    const score = fields.size + requiredMatches * 3;

    if (!best || score > best.score) {
      best = { rowIndex, fields, score };
    }
  }

  if (
    !best ||
    !best.fields.has("personName") ||
    !best.fields.has("corporationName")
  ) {
    throw new Error(
      "Could not find a header row containing both a person-name column and a reemployment corporation column.",
    );
  }

  return best.rowIndex;
}

function buildColumnMap(headerRow) {
  const columnMap = {};

  headerRow.forEach((header, columnIndex) => {
    const field = findFieldForHeader(header);
    if (field && columnMap[field] === undefined) {
      columnMap[field] = columnIndex;
    }
  });

  return columnMap;
}

function findMissingRequiredColumns(columnMap) {
  return REQUIRED_COLUMN_FIELDS.filter(
    ({ field }) => columnMap[field] === undefined,
  );
}

function pad(number) {
  return String(number).padStart(2, "0");
}

function formatDateParts(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${pad(month)}-${pad(day)}`;
}

function parseJapaneseEraDate(value) {
  const normalized = cleanString(value).normalize("NFKC");
  const match = normalized.match(
    /^(令和|平成|昭和)\s*(元|\d{1,2})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?$/,
  );
  if (!match) return null;

  const eraStart = { 令和: 2018, 平成: 1988, 昭和: 1925 };
  const eraYear = match[2] === "元" ? 1 : Number(match[2]);
  return formatDateParts(
    eraStart[match[1]] + eraYear,
    Number(match[3]),
    Number(match[4]),
  );
}

function parseDate(value) {
  if (value === null || value === undefined || cleanString(value) === "") {
    return { value: null, warning: null };
  }

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return {
      value: formatDateParts(
        value.getFullYear(),
        value.getMonth() + 1,
        value.getDate(),
      ),
      warning: null,
    };
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed) {
      return {
        value: formatDateParts(parsed.y, parsed.m, parsed.d),
        warning: null,
      };
    }
  }

  const text = cleanString(value).normalize("NFKC");
  const eraDate = parseJapaneseEraDate(text);
  if (eraDate) return { value: eraDate, warning: null };

  const numericDate = text.match(
    /^(\d{4})[年./-]\s*(\d{1,2})[月./-]\s*(\d{1,2})日?$/,
  );
  if (numericDate) {
    const formatted = formatDateParts(
      Number(numericDate[1]),
      Number(numericDate[2]),
      Number(numericDate[3]),
    );
    if (formatted) return { value: formatted, warning: null };
  }

  return {
    value: null,
    warning: `Could not parse date value: "${text}"`,
  };
}

function calculateWaitingDays(retirementDate, reemploymentDate) {
  if (!retirementDate || !reemploymentDate) return null;
  const milliseconds =
    Date.parse(`${reemploymentDate}T00:00:00Z`) -
    Date.parse(`${retirementDate}T00:00:00Z`);
  return Math.round(milliseconds / 86_400_000);
}

function createId(parts) {
  return crypto
    .createHash("sha256")
    .update(parts.map((part) => cleanString(part)).join("\u001f"), "utf8")
    .digest("hex");
}

function rowValue(row, columnMap, field) {
  const columnIndex = columnMap[field];
  return columnIndex === undefined ? "" : row[columnIndex];
}

// 離職時の官職から出身の府省庁を決める。上から順に照らし、最初に当たった決まりを使う。
// 年度の公表Excelには府省庁の列が無いので、官職名の頭で見分ける。
// ここで決まらない行は、importExcel で前後の行（表は府省庁の順に並んでいる）から決める。
const MINISTRY_TITLE_RULES = [
  // 事務次官・〇〇審議官（省名を縮めた形で始まる）
  [/^(?:財務|外務|総務|法務|文部科学|厚生労働|農林水産|経済産業|国土交通|環境|防衛)(?:事務次官|審議官)/, (title) => `${title.match(/^(財務|外務|総務|法務|文部科学|厚生労働|農林水産|経済産業|国土交通|環境|防衛)/)[1]}省`],
  [/^復興事務次官/, "復興庁"],

  // 警察（県警の幹部＝特定地方警務官を含む）
  [/^(?:北海道|東北|関東|中部|近畿|中国四国|九州)管区警察/, "警察庁"],
  [/^(?:警視総監|警視庁|皇宮警察|警察大学校|科学警察研究所|北海道警察|.{2,3}[都道府県]警察|.{2,3}[都道府県].+警察署)/, "警察庁"],

  // 内閣府（外局・地方機関）
  [/^(?:沖縄総合事務局|迎賓館)/, "内閣府"],
  [/^(?:独立行政法人)?国立公文書館/, "内閣府"],

  // 金融庁
  [/^(?:証券取引等監視委員会|公認会計士・監査審査会)/, "金融庁"],

  // 総務省
  [/^(?:消防庁|公害等調整委員会|政治資金適正化委員会|情報通信政策研究所|.+総合通信局|沖縄総合通信事務所|.*管区行政評価局|.+行政評価(?:支局|事務所)|自治大学校|統計研究研修所)/, "総務省"],
  [/^(?:独立行政法人)?統計センター/, "総務省"],

  // 法務省
  [/^(?:検事総長|次長検事|最高検察庁|.+高等検察庁|.+地方検察庁|.+区検察庁|.+刑務所|.+拘置所|.+少年刑務所|.+少年鑑別所|.+少年院|.*矯正管区|矯正研修所|.+保護観察所|法務局|.+法務局|.*地方更生保護委員会|法務総合研究所|出入国在留管理庁|.+出入国在留管理局|公安調査庁|.+公安調査局)/, "法務省"],

  // 外務省（在外公館）
  [/^在.+(?:大使館|総領事館|領事事務所|政府代表部|代表部)/, "外務省"],

  // 財務省
  [/^(?:財務官|会計センター|財務総合政策研究所|.+財務局|.+財務支局|.*税関|国税庁|.+国税局|沖縄国税事務所|.+税務署|税務大学校|関税中央分析所)/, "財務省"],
  [/^(?:独立行政法人)?(?:造幣局|国立印刷局)/, "財務省"],

  // 文部科学省
  [/^(?:スポーツ庁|文化庁|科学技術・学術政策研究所|国立教育政策研究所|日本学士院)/, "文部科学省"],

  // こども家庭庁（国立の児童自立支援施設は2023年4月から）
  [/^(?:国立武蔵野学院|国立きぬ川学院)/, "こども家庭庁"],

  // 農林水産省（「検疫所」より先に照らす）
  [/^(?:林野庁|水産庁|農林水産技術会議|.+森林管理局|森林技術総合研修所|.+農政局|北海道農政事務所|.*動物検疫所|.*植物防疫所|農林水産政策研究所|農林水産研修所)/, "農林水産省"],
  [/^(?:独立行政法人)?農林水産消費安全技術センター/, "農林水産省"],

  // 厚生労働省
  [/^(?:中央労働委員会|.+労働局|.+厚生局|.+厚生支局|国立障害者リハビリテーションセンター|.+検疫所|国立社会保障・人口問題研究所|国立療養所|国立.+療養所|国立感染症研究所|国立医薬品食品衛生研究所|国立保健医療科学院)/, "厚生労働省"],

  // 経済産業省
  [/^(?:特許庁|中小企業庁|資源エネルギー庁|.+経済産業局|.+産業保安監督部|経済産業研修所)/, "経済産業省"],
  [/^(?:独立行政法人)?製品評価技術基盤機構/, "経済産業省"],

  // 国土交通省
  [/^(?:海上保安庁|.*管区海上保安本部|海上保安大学校|海上保安学校|観光庁|気象庁|気象大学校|気象衛星センター|気象研究所|.+管区気象台|.+地方気象台|運輸安全委員会|海難審判所|国土地理院|国土技術政策総合研究所|国土交通大学校|.+地方整備局|北海道開発局|.+航空局|.+航空交通管制部|航空保安大学校|.+運輸局|神戸運輸監理部)/, "国土交通省"],

  // 環境省
  [/^(?:.+地方環境事務所|環境調査研修所)/, "環境省"],

  // 防衛省（行政執行法人）
  [/^(?:独立行政法人)?駐留軍等労働者労務管理機構/, "防衛省"],
];

const MINISTRY_AUTHORITIES = [
  "内閣官房",
  "内閣法制局",
  "人事院",
  "内閣府",
  "宮内庁",
  "公正取引委員会",
  "国家公安委員会",
  "個人情報保護委員会",
  "カジノ管理委員会",
  "金融庁",
  "消費者庁",
  "こども家庭庁",
  "デジタル庁",
  "復興庁",
  "警察庁",
  "総務省",
  "法務省",
  "外務省",
  "財務省",
  "文部科学省",
  "厚生労働省",
  "農林水産省",
  "経済産業省",
  "国土交通省",
  "環境省",
  "原子力規制委員会",
  "防衛省",
  "会計検査院",
];

function inferOriginMinistry(titleAtRetirement) {
  const title = cleanString(titleAtRetirement);
  const authority = MINISTRY_AUTHORITIES.find((name) => title.startsWith(name));
  if (authority) return authority;

  for (const [pattern, ministry] of MINISTRY_TITLE_RULES) {
    if (pattern.test(title)) {
      return typeof ministry === "function" ? ministry(title) : ministry;
    }
  }
  return "";
}

// 府省庁を官職名で決められなかった行を、前後の行から決める。
// 年度の公表Excelは府省庁の順に並ぶので、前と後ろで最も近い決まった行が
// 同じ府省庁なら、その間の行も同じ府省庁とみなす。前後で食い違う行は決めない。
function fillMinistriesFromNeighbors(ministries) {
  const filled = [...ministries];
  const fromNeighbors = new Set();
  for (let index = 0; index < ministries.length; index += 1) {
    if (ministries[index]) continue;
    let previous = "";
    for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
      if (ministries[cursor]) {
        previous = ministries[cursor];
        break;
      }
    }
    let next = "";
    for (let cursor = index + 1; cursor < ministries.length; cursor += 1) {
      if (ministries[cursor]) {
        next = ministries[cursor];
        break;
      }
    }
    if (previous && previous === next) {
      filled[index] = previous;
      fromNeighbors.add(index);
    }
  }
  return { ministries: filled, fromNeighbors };
}

function inferCorporationType(corporationName) {
  const rules = [
    ["独立行政法人", "独立行政法人"],
    ["国立大学法人", "国立大学法人"],
    ["公益社団法人", "公益社団法人"],
    ["公益財団法人", "公益財団法人"],
    ["一般社団法人", "一般社団法人"],
    ["一般財団法人", "一般財団法人"],
    ["学校法人", "学校法人"],
    ["社会福祉法人", "社会福祉法人"],
    ["更生保護法人", "更生保護法人"],
    ["医療法人", "医療法人"],
    ["弁護士法人", "弁護士法人"],
    ["監査法人", "監査法人"],
    ["株式会社", "営利法人"],
    ["合同会社", "営利法人"],
  ];

  for (const [legalForm, type] of rules) {
    if (corporationName.includes(legalForm)) return type;
  }
  if (/\b(?:Ltd\.?|Limited|Inc\.?|Corporation|Corp\.?)\b/i.test(corporationName)) {
    return "営利法人";
  }
  return "";
}

function convertRow(
  row,
  columnMap,
  sourceTitle,
  sourceId,
  sourceUrl,
  publishedDate,
  resolvedMinistry = null,
) {
  const personName = cleanString(rowValue(row, columnMap, "personName"));
  const titleAtRetirement = cleanString(
    rowValue(row, columnMap, "titleAtRetirement"),
  );
  const sourceOriginMinistry = cleanString(
    rowValue(row, columnMap, "originMinistry"),
  );
  const originMinistry =
    sourceOriginMinistry ||
    resolvedMinistry?.ministry ||
    inferOriginMinistry(titleAtRetirement);
  const corporationName = cleanString(
    rowValue(row, columnMap, "corporationName"),
  );
  const sourceCorporationType = cleanString(
    rowValue(row, columnMap, "corporationType"),
  );
  const corporationType =
    sourceCorporationType || inferCorporationType(corporationName);
  const newPosition = cleanString(rowValue(row, columnMap, "newPosition"));
  const retirementDateResult = parseDate(
    rowValue(row, columnMap, "retirementDate"),
  );
  const reemploymentDateResult = parseDate(
    rowValue(row, columnMap, "reemploymentDate"),
  );
  const publicationDateResult = parseDate(
    rowValue(row, columnMap, "publicationDate"),
  );
  const retirementDate = retirementDateResult.value;
  const reemploymentDate = reemploymentDateResult.value;
  const recordPublishedDate = publishedDate || publicationDateResult.value;
  const remarks = cleanString(rowValue(row, columnMap, "remarks"));
  const notes = [
    retirementDateResult.warning,
    reemploymentDateResult.warning,
    publicationDateResult.warning,
  ].filter(Boolean);

  if (remarks) notes.push(`備考: ${remarks}`);

  if (columnMap.retirementDate === undefined) {
    notes.push("Retirement date source column was not found.");
  }
  if (columnMap.reemploymentDate === undefined) {
    notes.push("Reemployment date source column was not found.");
  }
  if (
    columnMap.originMinistry === undefined &&
    originMinistry
  ) {
    notes.push(
      resolvedMinistry?.source === "neighbors"
        ? "Origin ministry was inferred from neighboring rows (the sheet is ordered by ministry)."
        : resolvedMinistry?.source === "sheet"
          ? "Origin ministry was set from the sheet type (特定地方警務官 = 都道府県警察)."
          : "Origin ministry was inferred from the retirement title.",
    );
  } else if (columnMap.originMinistry === undefined) {
    notes.push("Origin ministry source column was not found and could not be inferred.");
  }
  if (
    columnMap.corporationType === undefined &&
    corporationType
  ) {
    notes.push("Corporation type was inferred from the corporation name.");
  } else if (columnMap.corporationType === undefined) {
    notes.push("Corporation type source column was not found and could not be inferred.");
  }
  const waitingDays = calculateWaitingDays(retirementDate, reemploymentDate);

  if (waitingDays !== null && waitingDays < 0) {
    notes.push("Reemployment date is earlier than retirement date.");
  }

  const dedupeParts = [
    personName,
    originMinistry,
    titleAtRetirement,
    corporationName,
    reemploymentDate ?? "",
  ];

  return {
    rawId: createId([...dedupeParts, sourceUrl]),
    dedupeKey: createId(dedupeParts),
    personName,
    originMinistry,
    titleAtRetirement,
    retirementDate,
    reemploymentDate,
    waitingDays,
    corporationName,
    corporationType,
    newPosition,
    sourceTitle,
    sourceName: sourceTitle,
    sourceId,
    sourceUrl,
    publishedDate: recordPublishedDate,
    flags: {
      nextDay: waitingDays === 1,
      within30Days:
        waitingDays !== null && waitingDays >= 0 && waitingDays <= 30,
    },
    status: "draft",
    approved: false,
    notes,
  };
}

function findMissingRequiredRecordValues(record) {
  return REQUIRED_RECORD_FIELDS.filter(
    ({ field }) => !cleanString(record[field]),
  );
}

function isDataRow(row, columnMap) {
  if (columnMap.recordNumber !== undefined) {
    const recordNumber = rowValue(row, columnMap, "recordNumber");
    return (
      (typeof recordNumber === "number" && Number.isFinite(recordNumber)) ||
      /^\d+$/.test(cleanString(recordNumber))
    );
  }

  return Boolean(
    cleanString(rowValue(row, columnMap, "personName")) ||
      cleanString(rowValue(row, columnMap, "corporationName")),
  );
}

function validateRecords(records) {
  const errors = [];
  const rawIds = new Set();
  const dedupeKeys = new Set();

  records.forEach((record, index) => {
    if (!record.personName) errors.push(`records[${index}].personName is empty.`);
    if (!record.corporationName) {
      errors.push(`records[${index}].corporationName is empty.`);
    }
    if (!record.originMinistry) {
      errors.push(`records[${index}].originMinistry is empty.`);
    }
    if (!record.titleAtRetirement) {
      errors.push(`records[${index}].titleAtRetirement is empty.`);
    }
    if (!record.reemploymentDate) {
      errors.push(`records[${index}].reemploymentDate is empty.`);
    }
    if (!record.sourceName) {
      errors.push(`records[${index}].sourceName is empty.`);
    }
    if (record.status !== "draft") {
      errors.push(`records[${index}].status must be draft.`);
    }
    if (record.approved !== false) {
      errors.push(`records[${index}].approved must be false.`);
    }
    if (rawIds.has(record.rawId)) {
      errors.push(`records[${index}].rawId is duplicated.`);
    }
    if (dedupeKeys.has(record.dedupeKey)) {
      errors.push(`records[${index}].dedupeKey is duplicated.`);
    }
    rawIds.add(record.rawId);
    dedupeKeys.add(record.dedupeKey);
  });

  if (errors.length > 0) {
    throw new Error(`Draft validation failed:\n- ${errors.join("\n- ")}`);
  }
}

function localDateParts(date = new Date()) {
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  return {
    iso: `${year}-${month}-${day}`,
    compact: `${year}${month}${day}`,
  };
}

function importExcel(filePath, options) {
  const {
    limit,
    output,
    sourceId,
    sourceUrl,
    sourceTitle: configuredSourceTitle,
    publishedDate,
  } = options;
  const resolvedFilePath = path.resolve(filePath);
  if (!fs.existsSync(resolvedFilePath)) {
    throw new Error(`Excel file not found: ${resolvedFilePath}`);
  }
  if (![".xlsx", ".xls"].includes(path.extname(resolvedFilePath).toLowerCase())) {
    throw new Error("Unsupported file type. Use a local .xlsx or .xls file.");
  }

  let workbook;
  try {
    workbook = XLSX.readFile(resolvedFilePath, {
      cellDates: true,
      raw: true,
    });
  } catch (error) {
    throw new Error(`Failed to read Excel file: ${error.message}`);
  }

  if (workbook.SheetNames.length === 0) {
    throw new Error("The Excel workbook contains no sheets.");
  }

  let selectedSheet = null;
  for (const candidateSheetName of workbook.SheetNames) {
    const candidateRows = XLSX.utils.sheet_to_json(
      workbook.Sheets[candidateSheetName],
      {
        header: 1,
        defval: "",
        raw: true,
      },
    );
    if (candidateRows.length === 0) continue;

    try {
      selectedSheet = {
        name: candidateSheetName,
        rows: candidateRows,
        headerRowIndex: findHeaderRow(candidateRows),
      };
      break;
    } catch {
      // Annual workbooks may contain cover or notes sheets before the data sheet.
    }
  }

  if (!selectedSheet) {
    throw new Error(
      "Could not find a sheet with both a person-name column and a reemployment corporation column.",
    );
  }

  const { name: sheetName, rows, headerRowIndex } = selectedSheet;
  const columnMap = buildColumnMap(rows[headerRowIndex]);
  const missingRequiredColumns = findMissingRequiredColumns(columnMap);
  if (missingRequiredColumns.length > 0) {
    const details = missingRequiredColumns
      .map(
        ({ field, label }) =>
          `${label} (${FIELD_ALIASES[field].join(", ")})`,
      )
      .join("; ");
    throw new Error(`Missing required Excel columns: ${details}`);
  }

  const sourceTitle = configuredSourceTitle || path.basename(resolvedFilePath);
  const dataRows = rows
    .slice(headerRowIndex + 1)
    .filter((row) => isDataRow(row, columnMap));
  // 府省庁の列が無い表では、官職名で決め、決まらない行は前後の行から決める。
  // 特定地方警務官の表（都道府県警察の幹部）は、警察庁と分けて「都道府県警察」とする。
  // 国の公表でも別の表になっており、警察庁の記録と混ぜない（2026-12-10 オーナー判断）。
  const isPrefecturalPoliceSheet = /特定地方警務官/.test(sheetName);
  const titleMinistries = dataRows.map((row) =>
    columnMap.originMinistry === undefined
      ? inferOriginMinistry(cleanString(rowValue(row, columnMap, "titleAtRetirement")))
      : "",
  );
  const neighborResult =
    columnMap.originMinistry === undefined
      ? fillMinistriesFromNeighbors(titleMinistries)
      : { ministries: titleMinistries, fromNeighbors: new Set() };
  const resolvedMinistries = dataRows.map((_, index) => {
    if (columnMap.originMinistry !== undefined) return null;
    if (isPrefecturalPoliceSheet) return { ministry: "都道府県警察", source: "sheet" };
    if (titleMinistries[index]) return { ministry: titleMinistries[index], source: "title" };
    if (neighborResult.fromNeighbors.has(index)) {
      return { ministry: neighborResult.ministries[index], source: "neighbors" };
    }
    return null;
  });

  const records = [];
  const skippedRows = [];
  const importedDedupeKeys = new Set();
  let duplicateRowCount = 0;
  let processedRowCount = 0;

  for (
    let index = 0;
    index < dataRows.length && (limit === null || records.length < limit);
    index += 1
  ) {
    const record = convertRow(
      dataRows[index],
      columnMap,
      sourceTitle,
      sourceId,
      sourceUrl,
      publishedDate,
      resolvedMinistries[index],
    );
    const missingValues = findMissingRequiredRecordValues(record);

    processedRowCount += 1;
    if (missingValues.length > 0) {
      skippedRows.push({
        row: headerRowIndex + index + 2,
        missing: missingValues.map(({ label }) => label),
      });
      continue;
    }
    if (importedDedupeKeys.has(record.dedupeKey)) {
      duplicateRowCount += 1;
      skippedRows.push({
        row: headerRowIndex + index + 2,
        missing: ["Excel内の重複候補"],
      });
      continue;
    }

    importedDedupeKeys.add(record.dedupeKey);
    records.push(record);
  }

  if (records.length === 0) {
    throw new Error("No data rows were found below the detected header row.");
  }

  validateRecords(records);

  const productionRecordsPath = path.join(
    process.cwd(),
    "data",
    "production",
    "records.json",
  );
  const productionDedupeKeys = fs.existsSync(productionRecordsPath)
    ? new Set(readJson(productionRecordsPath).map((record) => record.dedupeKey))
    : new Set();
  const productionDuplicateCount = records.filter((record) =>
    productionDedupeKeys.has(record.dedupeKey),
  ).length;
  const duplicateCandidateCount =
    duplicateRowCount + productionDuplicateCount;

  const today = localDateParts();
  const outputDocument = {
    sourceType: SOURCE_TYPE,
    status: "draft",
    approved: false,
    createdAt: today.iso,
    limit: limit ?? records.length,
    rowsRead: dataRows.length,
    draftCount: records.length,
    skippedCount: skippedRows.length,
    duplicateCandidateCount,
    sources: sourceId
      ? [
          {
            id: sourceId,
            title: sourceTitle,
            publisher: "内閣官房",
            url: sourceUrl,
            publishedAt: publishedDate,
            memo: "国家公務員法第106条の25第1項等に基づく報告",
          },
        ]
      : [],
    records,
  };
  const outputDirectory = path.join(process.cwd(), "data", "draft");
  const outputSuffix = limit === null ? "all" : `sample${limit}`;
  const outputPath = output
    ? path.resolve(output)
    : path.join(
        outputDirectory,
        `${today.compact}_cabinet-office_reemployment_${outputSuffix}.json`,
      );

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(
    outputPath,
    `${JSON.stringify(outputDocument, null, 2)}\n`,
    "utf8",
  );

  const remainingRowCount = Math.max(0, dataRows.length - processedRowCount);
  console.log("Excel import completed.");
  console.log(`Input file: ${resolvedFilePath}`);
  console.log(`Sheet: ${sheetName}`);
  console.log(`Rows read: ${dataRows.length}`);
  console.log(`Draft records: ${records.length}`);
  console.log(`Skipped rows: ${skippedRows.length}`);
  console.log(`Duplicate candidates: ${duplicateCandidateCount}`);
  for (const skipped of skippedRows) {
    console.log(`  - Row ${skipped.row}: missing ${skipped.missing.join(", ")}`);
  }
  if (remainingRowCount > 0) {
    console.log(`Rows not processed after reaching limit: ${remainingRowCount}`);
  }
  console.log(`Output file: ${path.relative(process.cwd(), outputPath)}`);
  if (!sourceUrl) {
    console.warn("Warning: --source-url was not provided; sourceUrl is empty.");
  }
  if (limit !== null && records.length < limit) {
    console.warn(
      `Warning: requested ${limit} record(s), but only ${records.length} data row(s) were found.`,
    );
  }
}

try {
  const options = parseArguments(process.argv.slice(2));
  if (options.help || !options.file) {
    usage();
    process.exitCode = options.help ? 0 : 1;
  } else {
    importExcel(options.file, options);
  }
} catch (error) {
  console.error(`Excel import failed: ${error.message}`);
  usage();
  process.exitCode = 1;
}
})();
