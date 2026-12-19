import type { PersonnelCard } from "./personnel-id-scan";

export type OcrCard = Partial<PersonnelCard> & {
  nationality?: string;
  hometown?: string;
  issuedPlace?: string;
};
export type PersonnelOcrResult = { card: OcrCard | null; conflict: boolean };

// Match labels on a separate copy. The value shown for review retains its
// original diacritics. Never infer missing digits from misrecognized letters.
const fold = (value: string) => value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d");
const labels = [
  ["number", /^(?:so(?: dinh danh ca nhan| can cuoc(?: cong dan)?| cccd)?(?:\s*[/|]\s*(?:no\.?|personal identification number|identity number))?|no\.?|personal identification number|identity number)(?=[.:\s]|$)/],
  ["fullName", /^(?:ho(?: va ten|,? chu dem va ten)(?: khai sinh)?(?:\s*[/|]\s*(?:full )?name)?|full name)\b/],
  ["birthDate", /^(?:ngay(?:,? thang,? nam)? sinh(?:\s*[/|]\s*date of birth)?|date of birth)\b/],
  ["gender", /^(?:gioi tinh(?:\s*[/|]\s*(?:sex|gender))?|sex|gender)\b/],
  ["nationality", /^(?:quoc tich(?:\s*[/|]\s*nationality)?|nationality)\b/],
  ["hometown", /^(?:(?:que quan|nguyen quan)(?:\s*[/|]\s*place of origin)?|place of origin)\b/],
  ["issuedPlace", /^(?:noi cap(?:\s*[/|]\s*place of issue)?|place of issue)\b/],
  ["permanentAddress", /^(?:(?:noi )?(?:thuong tru|cu tru)(?:\s*[/|]\s*place of residence)?|place of residence)\b/],
  ["issuedDate", /^(?:ngay(?:,? thang,? nam)? cap(?:\s*[/|]\s*date of issue)?|date of issue|ngay,? thang,? nam\s*[/|]\s*date,? month,? year)\b/]
] as const;
const otherFields = /^(?:co gia tri|gia tri den|ngay het han|date of expiry|dac diem|nhom mau|van tay|noi dang ky|noi sinh|cuc truong|bo cong an|bo truong|noi dk|idvnm|vn[mn]<|ho ten cha|ho ten me)\b/;
const withoutLabel = (value: string) => value.replace(/^[\s.:–-]+/, "").trim();
const hasLabel = (text: string) => otherFields.test(text) || labels.some(([, pattern]) => pattern.test(text));

function readDate(value: string) {
  const date = value.match(/^(\d{1,2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{4})\b/);
  if (!date) return;
  const [, d, m, y] = date;
  const iso = [y, m.padStart(2, "0"), d.padStart(2, "0")].join("-");
  const parsed = new Date(iso);
  if (Number(y) >= 1800 && parsed.getTime() <= Date.now() && parsed.toISOString().slice(0, 10) === iso) return iso;
}

function readValue(field: keyof OcrCard, value: string) {
  if (!value || /[\p{C}<>\uFFFD]/u.test(value)) return;
  switch (field) {
    case "number": {
      const digits = value.replace(/\s+/g, "");
      return /^\d{12}$/.test(digits) ? digits : undefined;
    }
    case "birthDate":
    case "issuedDate":
      return readDate(value);
    case "gender": {
      const sex = fold(value).split(/\s+(?:quoc tich|nationality)\b/)[0].trim();
      if (sex === "nam" || sex === "male") return "male";
      if (sex === "nu" || sex === "female") return "female";
      return;
    }
    case "fullName":
      return /^\p{L}[\p{L}\p{M} .'’\-]{1,199}$/u.test(value) ? value : undefined;
    case "nationality":
      return /^[\p{L}\p{M} .’'\-]{2,100}$/u.test(value) ? value : undefined;
    case "issuedPlace":
      return value.length <= 300 && /\p{L}/u.test(value) && !/^pii:/i.test(value) ? value : undefined;
    case "hometown":
    case "permanentAddress":
      return value.length <= 512 && /\p{L}/u.test(value) && !/^pii:/i.test(value) ? value : undefined;
  }
}

// OCR often separates the label and value into different lines. Collect only
// recognized fields, never return the raw page, MRZ, notes or family details.
export function readPersonnelOcrText(pages: string[]): PersonnelOcrResult {
  const card: OcrCard = {};
  const conflict = { conflict: true, card: null };
  for (const page of pages) {
    if (page.length > 16_384) continue;
    const lines = page.normalize("NFC").split(/[\r\n]+/).map(s => s.trim().replace(/[ \t]+/g, " ")).filter(Boolean)
      .flatMap(line => {
        const cut = fold(line).search(/\s+(?:quoc tich|nationality)\b/);
        return cut > 0 && /^(?:gioi tinh|sex|gender)\b/.test(fold(line))
          ? [line.slice(0, cut), line.slice(cut).trim()] : [line];
      });
    for (const [i, line] of lines.entries()) {
      const text = fold(line);
      const label = labels.find(([, pattern]) => pattern.test(text));
      if (!label) continue;
      const [key, pattern] = label;
      let value = withoutLabel(line.slice(pattern.exec(text)![0].length));
      let next = i + 1;
      if (!value && lines[next] && !hasLabel(fold(lines[next]))) value = lines[next++];
      if (key === "permanentAddress" || key === "hometown") {
        // Allow wrapped administrative names without absorbing unrelated lines.
        while (value && lines[next] && next <= i + 3 && !hasLabel(fold(lines[next])) &&
          !/[:<>]/.test(lines[next]) && (value.endsWith(",") ||
            /^(?:phuong|xa|huyen|quan|tinh|thanh pho|tp[. ]|thi tran|thi xa)\b/.test(fold(lines[next])))) {
          value += " " + lines[next++];
        }
      }
      const result = readValue(key, value);
      if (!result) continue;
      if (card[key] && fold(card[key]) !== fold(result)) return conflict;
      Object.assign(card, { [key]: result });
    }
  }
  if (card.issuedDate && card.birthDate && card.issuedDate < card.birthDate) return conflict;
  return { conflict: false, card: Object.keys(card).length ? card : null };
}

async function readPage(worker: import("tesseract.js").Worker, file: File, signal: AbortSignal) {
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  try {
    signal.throwIfAborted();
    const scale = Math.min(1, 2200 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return "";
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const { data } = await worker.recognize(canvas);
    return data.confidence >= 40 ? data.text : "";
  } finally {
    image.close();
    canvas.width = canvas.height = 0;
  }
}

export async function recognizePersonnelImages(files: File[], signal: AbortSignal): Promise<PersonnelOcrResult> {
  const pages = files.filter(file => file.size && file.size <= 5 * 1024 * 1024 && /^image\/(png|jpeg|webp)$/.test(file.type));
  if (!pages.length) return {card: null, conflict: false};
  const { default: engine } = await import("tesseract.js");
  signal.throwIfAborted();
  const base = "/ocr/dist";
  let worker: import("tesseract.js").Worker | undefined;
  let stopped = false;
  const timeout = AbortSignal.timeout(45_000);
  const stop = AbortSignal.any([signal, timeout]);
  const interrupted = new Promise<never>((_, reject) => {
    stop.addEventListener("abort", () => reject(stop.reason), {once: true});
  });
  async function recognize() {
    // Set all three paths explicitly. Defaults in tesseract.js use public CDNs.
    worker = await engine.createWorker("vie", engine.OEM.LSTM_ONLY, {
      workerPath: base + "/worker.min.js", workerBlobURL: false, corePath: base, langPath: base,
      cacheMethod: "none", errorHandler: () => { /* rejected jobs are handled by the caller */ }
    });
    if (stopped) {
      await worker.terminate();
      stop.throwIfAborted();
    }
    await worker.setParameters({tessedit_pageseg_mode: engine.PSM.SPARSE_TEXT, user_defined_dpi: "300"});
    const texts: string[] = [];
    for (const file of pages) {
      stop.throwIfAborted();
      texts.push(await readPage(worker, file, stop));
    }
    return readPersonnelOcrText(texts);
  }
  try {
    return await Promise.race([recognize(), interrupted]);
  } finally {
    stopped = true;
    await worker?.terminate();
  }
}
