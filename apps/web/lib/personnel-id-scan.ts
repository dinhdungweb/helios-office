// Only the six fields shown for review can leave the QR reader. Do not retain
// the payload, old national numbers or any extra fields about family members.
export type PersonnelCard = {
  number: string;
  issuedDate: string;
  fullName: string;
  birthDate: string;
  gender: "male" | "female";
  permanentAddress: string;
};

function cardDate(text: string) {
  if (!/^\d{8}$/.test(text)) return;
  const year = text.slice(4);
  const iso = year + "-" + text.slice(2, 4) + "-" + text.slice(0, 2);
  const date = new Date(iso);
  if (Number(year) < 1800 || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return;
  return iso;
}

export function parsePersonnelCard(raw: string): PersonnelCard | null {
  if (raw.length > 2048) return null;
  const fields = raw.trim().normalize("NFC").split("|").map(part => part.trim());
  if (fields.length < 6 || fields.length > 12 || !/^\d{12}$/.test(fields[0])) return null;
  // The slot after the ID is often an old nine-digit number or empty.
  const offset = /^(?:\d{9}|\d{12})?$/.test(fields[1]) ? 2 : 1;
  if (fields.length < offset + 5) return null;
  const [fullName, birth, sex, permanentAddress, issued] = fields.slice(offset);
  if (!/^\p{L}[\p{L}\p{M} .'’\-]{1,199}$/u.test(fullName) || !permanentAddress ||
    permanentAddress.length > 512 || /[\p{C}<>\uFFFD]/u.test(permanentAddress) || /^pii:/i.test(permanentAddress)) return null;
  const birthDate = cardDate(birth);
  const issuedDate = cardDate(issued);
  if (!birthDate || !issuedDate || birthDate > issuedDate) return null;
  const gender = /^nam$/i.test(sex) ? "male" : /^(?:nữ|nu)$/iu.test(sex) ? "female" : null;
  if (!gender) return null;
  return {number: fields[0], fullName, birthDate, gender, permanentAddress, issuedDate};
}

export async function readPersonnelCardPixels({data, width, height}: Pick<ImageData, "data" | "width" | "height">) {
  const {default: jsQR} = await import("jsqr");
  const qr = jsQR(data, width, height, {inversionAttempts: "dontInvert"});
  return qr && parsePersonnelCard(qr.data);
}

export async function readPersonnelCardImage(file: File) {
  if (!file.size || file.size > 5 * 1024 * 1024 || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) return null;
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  try {
    const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return readPersonnelCardPixels(ctx.getImageData(0, 0, canvas.width, canvas.height));
  } finally {
    image.close();
    canvas.width = canvas.height = 0;
  }
}

export function resolvePersonnelCards(first: PersonnelCard | null, second: PersonnelCard | null) {
  if (first && second && Object.keys(first).some(key =>
    first[key as keyof PersonnelCard] !== second[key as keyof PersonnelCard])) {
    return {conflict: true, card: null};
  }
  return {conflict: false, card: first ?? second};
}
