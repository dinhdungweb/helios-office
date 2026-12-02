import { Injectable, OnModuleInit, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";

// CORE-21 (docs/design/employee-profile-contract.md §6): field-level encryption of personal data —
// identity numbers, tax / insurance numbers, bank accounts, relatives' numbers and salary amounts.
//
// A value is stored as "pii:v1:<keyId>:<iv>:<tag>:<ciphertext>" (base64url parts), AES-256-GCM with a
// random 12-byte IV. The additional authenticated data is the table and column, so a ciphertext
// copied into another column does not decrypt. Keys live outside the database:
//   PII_ENCRYPTION_KEY        current key (32 bytes: "base64:…", "hex:…", or any passphrase)
//   PII_ENCRYPTION_KEYS_OLD   comma-separated earlier keys (so no commas inside a key), still
//                             accepted for decryption (rotation)
//   PII_INDEX_KEY             HMAC key of the blind index used for exact lookups and uniqueness
// Production refuses to start without them. Development falls back to fixed keys so a fresh checkout
// works; never use those for real data.

export type PiiField = { table: string; column: string };

const PREFIX = "pii";
const VERSION = "v1";
const DEV_ENCRYPTION_SECRET = "helios-office-development-pii-key";
const DEV_INDEX_SECRET = "helios-office-development-pii-index";

const b64 = (value: Buffer) => value.toString("base64url");
const unb64 = (value: string) => Buffer.from(value, "base64url");

// Spaces, dots and dashes do not change a number; letters are compared upper case.
export function normalizePiiNumber(value: string) {
  return value.replace(/[\s.\-_/]/g, "").toUpperCase();
}

@Injectable()
export class PiiCipherService implements OnModuleInit {
  private current!: { id: string; key: Buffer };
  private readonly keys = new Map<string, Buffer>();
  private indexKey!: Buffer;

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    this.loadKeys();
  }

  encrypt(plain: string, field: PiiField): string {
    this.ensureKeys();
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.current.key, iv);
    cipher.setAAD(this.aad(field));
    const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    return [PREFIX, VERSION, this.current.id, b64(iv), b64(cipher.getAuthTag()), b64(ciphertext)].join(":");
  }

  decrypt(stored: string, field: PiiField): string {
    this.ensureKeys();
    const parts = stored.split(":");
    if (parts.length !== 6 || parts[0] !== PREFIX || parts[1] !== VERSION) throw new Error(`${field.table}.${field.column} is not an encrypted value`);
    const [, , keyId, iv, tag, ciphertext] = parts;
    const key = this.keys.get(keyId);
    if (!key) throw new ServiceUnavailableException(`No PII key ${keyId} configured for ${field.table}.${field.column}. Check PII_ENCRYPTION_KEYS_OLD.`);
    const decipher = createDecipheriv("aes-256-gcm", key, unb64(iv));
    decipher.setAAD(this.aad(field));
    decipher.setAuthTag(unb64(tag));
    try {
      return Buffer.concat([decipher.update(unb64(ciphertext)), decipher.final()]).toString("utf8");
    } catch {
      throw new ServiceUnavailableException(`Could not decrypt ${field.table}.${field.column}.`);
    }
  }

  encryptOptional(plain: string | null | undefined, field: PiiField) {
    return plain === null || plain === undefined || plain === "" ? null : this.encrypt(plain, field);
  }

  decryptOptional(stored: string | null | undefined, field: PiiField) {
    return stored ? this.decrypt(stored, field) : null;
  }

  // Salary amounts: whole VND as a decimal string, so nothing is lost to floating point.
  encryptAmount(amount: number, field: PiiField) {
    if (!Number.isSafeInteger(amount) || amount < 0) throw new Error(`${field.table}.${field.column}: amount must be a non-negative whole number of VND`);
    return this.encrypt(String(amount), field);
  }

  decryptAmount(stored: string, field: PiiField) {
    const value = Number(this.decrypt(stored, field));
    if (!Number.isSafeInteger(value)) throw new ServiceUnavailableException(`${field.table}.${field.column} holds an invalid amount.`);
    return value;
  }

  isEncrypted(value: unknown): value is string {
    return typeof value === "string" && value.startsWith(`${PREFIX}:${VERSION}:`) && value.split(":").length === 6;
  }

  // Whether the value was written with an older key (the rotation job re-encrypts those).
  needsRotation(stored: string) {
    return this.isEncrypted(stored) && stored.split(":")[2] !== this.current.id;
  }

  // Blind index: the same number always gives the same index, without storing the number. `kind`
  // keeps indexes of different kinds apart (a CCCD and a tax code that happen to be equal).
  index(value: string, kind: string) {
    this.ensureKeys();
    return createHmac("sha256", this.indexKey).update(`${kind}:${normalizePiiNumber(value)}`).digest("hex");
  }

  last4(value: string) {
    return normalizePiiNumber(value).slice(-4);
  }

  mask(last4: string | null | undefined) {
    return last4 ? `•••• ${last4}` : "••••";
  }

  private aad(field: PiiField) {
    return Buffer.from(`helios-office:pii:${field.table}.${field.column}`, "utf8");
  }

  private ensureKeys() {
    if (!this.current) this.loadKeys();
  }

  private loadKeys() {
    const production = (this.config.get<string>("NODE_ENV") ?? "development") === "production";
    const configured = this.config.get<string>("PII_ENCRYPTION_KEY")?.trim();
    const configuredIndex = this.config.get<string>("PII_INDEX_KEY")?.trim();
    if (production && (!configured || !configuredIndex)) {
      throw new ServiceUnavailableException("PII_ENCRYPTION_KEY and PII_INDEX_KEY are required in production.");
    }
    const key = keyFrom(configured || DEV_ENCRYPTION_SECRET, "PII_ENCRYPTION_KEY", production);
    this.current = { id: keyIdOf(key), key };
    this.keys.set(this.current.id, key);
    for (const old of (this.config.get<string>("PII_ENCRYPTION_KEYS_OLD") ?? "").split(",").map((item) => item.trim()).filter(Boolean)) {
      const oldKey = keyFrom(old, "PII_ENCRYPTION_KEYS_OLD", production);
      this.keys.set(keyIdOf(oldKey), oldKey);
    }
    this.indexKey = keyFrom(configuredIndex || DEV_INDEX_SECRET, "PII_INDEX_KEY", production);
    if (this.indexKey.equals(key)) throw new ServiceUnavailableException("PII_INDEX_KEY must differ from PII_ENCRYPTION_KEY.");
  }
}

function keyIdOf(key: Buffer) {
  return createHash("sha256").update(key).digest("hex").slice(0, 8);
}

// "base64:…" / "hex:…" must decode to 32 bytes; anything else is a passphrase hashed with SHA-256
// (at least 32 characters in production).
export function keyFrom(raw: string, name: string, production: boolean): Buffer {
  const decoded = raw.startsWith("base64:") ? Buffer.from(raw.slice(7), "base64") : raw.startsWith("hex:") ? Buffer.from(raw.slice(4), "hex") : null;
  if (decoded) {
    if (decoded.length !== 32) throw new ServiceUnavailableException(`${name} must decode to 32 bytes.`);
    return decoded;
  }
  if (production && raw.length < 32) throw new ServiceUnavailableException(`${name} must be at least 32 characters in production.`);
  return createHash("sha256").update(raw).digest();
}
