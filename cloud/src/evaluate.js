// SPDX-License-Identifier: Apache-2.0
export const MAX_CASES = 100_000;

const errors = {
  csv: [
    "Invalid CSV. Check the quotes and number of columns.",
    "CSV no válido. Revisa las comillas y el número de columnas.",
  ],
  json: [
    "Invalid JSON. Check the brackets, commas and quotes.",
    "JSON no válido. Revisa los corchetes, las comas y las comillas.",
  ],
  format: ["Choose a .csv or .json file.", "Elige un archivo .csv o .json."],
  size: [
    "Provide between 1 and 100,000 test cases.",
    "Incluye entre 1 y 100.000 casos de prueba.",
  ],
  keys: [
    "Include both expected and actual.",
    "Incluye los campos expected y actual.",
  ],
  id: [
    "Use a nonempty text ID, a safe integer or null.",
    "Usa un ID de texto no vacío, un entero seguro o null.",
  ],
  text: [
    "Question and category must be text when included.",
    "Los campos question y category deben ser texto si los incluyes.",
  ],
};

function invalid(key, lang, number) {
  const es = lang === "es";
  const where = number ? `${es ? "Caso" : "Case"} ${number}. ` : "";
  throw new Error(where + errors[key][es ? 1 : 0]);
}

// Parse quoted CSV (including escaped quotes, CRLF and multiline questions).
function csvCases(source, lang) {
  const rows = [];
  let header,
    fields = [],
    field = "",
    quoted = false,
    closed = false;
  function endRecord() {
    if (fields.length === 1 && !fields[0].trim()) return;
    if (!header) {
      header = fields.map((name) => name.trim().toLowerCase());
      if (
        !header.includes("expected") ||
        !header.includes("actual") ||
        new Set(header).size !== header.length
      )
        invalid("keys", lang);
      return;
    }
    if (fields.length !== header.length) invalid("csv", lang, rows.length + 1);
    const row = Object.fromEntries(header.map((key, i) => [key, fields[i]]));
    for (const key of ["expected", "actual"]) {
      if (/^(null)?$/i.test(row[key].trim())) row[key] = null;
    }
    rows.push(row);
    if (rows.length > MAX_CASES) invalid("size", lang);
  }
  for (let i = 0; i <= source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c === undefined) invalid("csv", lang);
      if (c !== '"') field += c;
      else if (source[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (c === "," || c === "\r" || c === "\n" || c === undefined) {
      fields.push(field);
      field = "";
      closed = false;
      if (c !== ",") {
        if (c === "\r" && source[i + 1] === "\n") i++;
        endRecord();
        fields = [];
      }
    } else if (c === '"' && !closed && !field) quoted = true;
    else if (closed || c === '"') invalid("csv", lang);
    else field += c;
  }
  return rows;
}

export function parseCases(raw, filename, lang = "en") {
  const source = raw.replace(/^\uFEFF/, "");
  if (/\.csv$/i.test(filename)) return csvCases(source, lang);
  if (!/\.json$/i.test(filename)) invalid("format", lang);
  try {
    const json = JSON.parse(source);
    return Array.isArray(json) ? json : json?.cases;
  } catch {
    invalid("json", lang);
  }
}

function noteId(value, lang, n) {
  if (value === null) return null;
  if (Number.isSafeInteger(value)) return String(value);
  if (typeof value === "string" && value.trim()) return value.trim();
  invalid("id", lang, n);
}

export function evaluate(rows, lang = "en") {
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > MAX_CASES)
    invalid("size", lang);
  let answerable = 0,
    hits = 0,
    rejected = 0;
  const cases = rows.map((row, i) => {
    if (
      !row ||
      !Object.hasOwn(row, "expected") ||
      !Object.hasOwn(row, "actual")
    )
      invalid("keys", lang, i + 1);
    const { question, category } = row;
    if ([question, category].some((v) => v != null && typeof v !== "string"))
      invalid("text", lang, i + 1);
    const expected = noteId(row.expected, lang, i + 1);
    const actual = noteId(row.actual, lang, i + 1);
    if (expected !== null) answerable++;
    let outcome;
    if (expected === actual) {
      if (expected === null) {
        outcome = "rejected";
        rejected++;
      } else {
        outcome = "hit";
        hits++;
      }
    } else if (actual === null) outcome = "missed";
    else if (expected === null) outcome = "unsupported";
    else outcome = "wrong";
    return {
      number: i + 1,
      question: question || undefined,
      category: category?.trim() || undefined,
      expected,
      actual,
      outcome,
    };
  });
  const correct = hits + rejected;
  return {
    total: cases.length,
    correct,
    answerable,
    hits,
    rejected,
    accuracy: correct / cases.length,
    cases,
  };
}

// Explicit whitelist. Never include questions, note IDs, file names or categories.
export function summary(name, { total, correct, answerable, hits, rejected }) {
  return { name: name.trim(), total, correct, answerable, hits, rejected };
}

export function badgeSVG({ total, correct }, lang = "en") {
  if (
    !Number.isSafeInteger(total) ||
    !Number.isSafeInteger(correct) ||
    total < 1 ||
    correct < 0 ||
    correct > total
  )
    throw new Error("Invalid result");
  const label = "Memora Test · local";
  const percent = ((correct / total) * 100)
    .toFixed(1)
    .replace(".", lang === "es" ? "," : ".");
  const score = `${percent}% · ${correct}/${total}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="330" height="28" role="img" aria-label="${label} · ${score}">
  <title>${label} · ${score}</title>
  <rect width="330" height="28" rx="6" fill="#2a253a"/>
  <path d="M144 0H324Q330 0 330 6V22Q330 28 324 28H144Z" fill="#6943e6"/>
  <g fill="white" font-family="system-ui,sans-serif" font-size="12" font-weight="600" text-anchor="middle">
    <text x="72" y="18">${label}</text><text x="237" y="18">${score}</text>
  </g>
</svg>`;
}
