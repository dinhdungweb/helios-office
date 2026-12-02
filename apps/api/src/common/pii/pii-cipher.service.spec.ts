import { PiiCipherService, keyFrom, normalizePiiNumber } from "./pii-cipher.service";

// CORE-21 (docs/design/employee-profile-contract.md §6, §11).
function cipher(env: Record<string, string | undefined> = {}) {
  const service = new PiiCipherService({ get: (key: string) => env[key] } as never);
  service.onModuleInit();
  return service;
}

const IDENTITY = { table: "EmployeeIdentityDocument", column: "number" };
const BANK = { table: "EmployeeBankAccount", column: "accountNumber" };

describe("PiiCipherService", () => {
  it("encrypts and decrypts, with a fresh IV every time", () => {
    const pii = cipher();
    const first = pii.encrypt("001203004567", IDENTITY);
    const second = pii.encrypt("001203004567", IDENTITY);
    expect(first).toMatch(/^pii:v1:[0-9a-f]{8}:/);
    expect(first).not.toBe(second);
    expect(first).not.toContain("001203004567");
    expect(pii.decrypt(first, IDENTITY)).toBe("001203004567");
    expect(pii.isEncrypted(first)).toBe(true);
    expect(pii.isEncrypted("001203004567")).toBe(false);
  });

  it("refuses a value copied into another column or tampered with", () => {
    const pii = cipher();
    const stored = pii.encrypt("0123456789", BANK);
    expect(() => pii.decrypt(stored, IDENTITY)).toThrow("Could not decrypt");
    const parts = stored.split(":");
    parts[5] = Buffer.from("tampered").toString("base64url");
    expect(() => pii.decrypt(parts.join(":"), BANK)).toThrow("Could not decrypt");
  });

  it("keeps salary amounts exact and refuses fractions", () => {
    const pii = cipher();
    const field = { table: "SalaryProfile", column: "basicSalary" };
    expect(pii.decryptAmount(pii.encryptAmount(18_500_000, field), field)).toBe(18_500_000);
    expect(() => pii.encryptAmount(1.5, field)).toThrow("whole number");
    expect(pii.encryptOptional("", field)).toBeNull();
    expect(pii.decryptOptional(null, field)).toBeNull();
  });

  it("decrypts values of a previous key after rotation and flags them for re-encryption", () => {
    const before = cipher({ PII_ENCRYPTION_KEY: "first key of the company long enough", PII_INDEX_KEY: "index" });
    const stored = before.encrypt("001203004567", IDENTITY);
    const after = cipher({ PII_ENCRYPTION_KEY: "second key of the company long enough", PII_ENCRYPTION_KEYS_OLD: "first key of the company long enough", PII_INDEX_KEY: "index" });
    expect(after.decrypt(stored, IDENTITY)).toBe("001203004567");
    expect(after.needsRotation(stored)).toBe(true);
    expect(after.needsRotation(after.encrypt("x", IDENTITY))).toBe(false);
    const withoutOld = cipher({ PII_ENCRYPTION_KEY: "second key of the company long enough", PII_INDEX_KEY: "index" });
    expect(() => withoutOld.decrypt(stored, IDENTITY)).toThrow("PII_ENCRYPTION_KEYS_OLD");
  });

  it("gives the same blind index for the same number however it is written, per kind", () => {
    const pii = cipher();
    expect(pii.index("001 203-004.567", "national_id")).toBe(pii.index("001203004567", "national_id"));
    expect(pii.index("001203004567", "tax_code")).not.toBe(pii.index("001203004567", "national_id"));
    expect(pii.index("001203004567", "national_id")).not.toContain("4567");
    expect(cipher({ PII_INDEX_KEY: "another index key" }).index("001203004567", "national_id")).not.toBe(pii.index("001203004567", "national_id"));
  });

  it("masks with the last four characters", () => {
    const pii = cipher();
    expect(pii.last4("0123 4567 89")).toBe("6789");
    expect(pii.mask("6789")).toBe("•••• 6789");
    expect(pii.mask(null)).toBe("••••");
    expect(normalizePiiNumber("b12 345-678")).toBe("B12345678");
  });

  it("will not start in production without keys, with short keys or with one key for both uses", () => {
    expect(() => cipher({ NODE_ENV: "production" })).toThrow("required in production");
    expect(() => cipher({ NODE_ENV: "production", PII_ENCRYPTION_KEY: "short", PII_INDEX_KEY: "x".repeat(40) })).toThrow("at least 32 characters");
    const same = `base64:${Buffer.alloc(32, 7).toString("base64")}`;
    expect(() => cipher({ NODE_ENV: "production", PII_ENCRYPTION_KEY: same, PII_INDEX_KEY: same })).toThrow("must differ");
    expect(() => keyFrom("base64:abcd", "PII_ENCRYPTION_KEY", true)).toThrow("32 bytes");
    expect(cipher({ NODE_ENV: "production", PII_ENCRYPTION_KEY: same, PII_INDEX_KEY: `hex:${"ab".repeat(32)}` }).decrypt(cipher({ PII_ENCRYPTION_KEY: same }).encrypt("x", BANK), BANK)).toBe("x");
  });
});
