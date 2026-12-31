import { BadRequestException } from "@nestjs/common";
import { Resolver } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

export const DDNS_INTERVAL_MS = 5 * 60_000;
export const DDNS_MAX_AGE_MS = 2 * DDNS_INTERVAL_MS;

export function freshDdnsCheck(checkedAt?: Date | null) {
  const age = checkedAt ? Date.now() - checkedAt.getTime() : Infinity;
  return age >= 0 && age < DDNS_MAX_AGE_MS;
}

export function normalizeDdnsHost(value?: string | null) {
  const host = value?.trim().toLowerCase().replace(/\.$/, "") ?? "";
  if (!host && !value?.trim()) return null;
  const labels = host.split(".");
  const tld = labels[labels.length - 1];
  if (host.length > 253 || labels.length < 2 || !/^[a-z]/.test(tld)
    || ["localhost", "local", "internal", "lan", "home", "arpa", "onion"].includes(tld)
    || labels.some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) {
    throw new BadRequestException("Nhập tên miền DDNS của cửa hàng, không kèm giao thức, cổng hoặc đường dẫn.");
  }
  return host;
}

// Only ordinary public addresses are eligible. Exclude the IANA special-purpose registries,
// multicast and reserved space. Do not interpret mapped IPv4 or CIDR as a DNS answer.
const excluded = new BlockList();
for (const cidr of [
  "0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16", "172.16.0.0/12",
  "192.0.0.0/24", "192.0.2.0/24", "192.31.196.0/24", "192.52.193.0/24", "192.88.99.0/24",
  "192.168.0.0/16", "192.175.48.0/24", "198.18.0.0/15", "198.51.100.0/24", "203.0.113.0/24",
  "224.0.0.0/3", "2001::/23", "2001:db8::/32", "2002::/16", "2620:4f:8000::/48", "3fff::/20"
]) {
  const [network, prefix] = cidr.split("/");
  excluded.addSubnet(network, Number(prefix), network.includes(":") ? "ipv6" : "ipv4");
}
const unicast6 = new BlockList();
unicast6.addSubnet("2000::", 3, "ipv6");

export function publicDdnsAddress(ip: string) {
  if (isIP(ip) === 4) return !excluded.check(ip);
  return isIP(ip) === 6 && !ip.includes("%") && unicast6.check(ip, "ipv6") && !excluded.check(ip, "ipv6");
}

type Lookup = Pick<Resolver, "resolve4" | "resolve6">;

async function records(query: Promise<string[]>): Promise<string[]> {
  try {
    return await query;
  } catch (error) {
    if (["ENODATA", "ENOTFOUND"].includes((error as NodeJS.ErrnoException).code ?? "")) return [];
    throw error;
  }
}

export async function resolveDdns(host: string, dns: Lookup = new Resolver({ timeout: 2000, tries: 1 })) {
  const checked = (ddnsAddresses: string[], ddnsError: string | null) => ({
    ddnsAddresses, ddnsError, ddnsCheckedAt: new Date()
  });
  try {
    const name = normalizeDdnsHost(host);
    if (!name) return checked([], "Thiếu tên miền DDNS.");
    const fqdn = name + ".";
    const answers = await Promise.all([records(dns.resolve4(fqdn)), records(dns.resolve6(fqdn))]);
    const addresses = [...new Set(answers.flat())].sort();
    if (!addresses.length) return checked([], "Không tìm thấy IP của tên miền.");
    if (!addresses.every(publicDdnsAddress)) return checked([], "Tên miền trả về IP không công cộng.");
    return checked(addresses, null);
  } catch {
    return checked([], "Không thể kết nối DNS. Hệ thống sẽ tự thử lại.");
  }
}

// Resolve on enable/change, before opening the write transaction. Unrelated edits must not
// overwrite a newer result obtained by the worker. A batch import defers lookups to the worker.
export async function ddnsSettings(
  ddnsHost: string | null, status: string,
  before?: { ddnsHost: string | null; status: string }, defer = false
) {
  if (!ddnsHost && !before?.ddnsHost) return {};
  if (before && ddnsHost === before.ddnsHost && status === before.status) return {};
  const state = ddnsHost && status === "active" && !defer
    ? await resolveDdns(ddnsHost)
    : { ddnsAddresses: [] as string[], ddnsCheckedAt: null, ddnsError: null };
  return { ddnsHost, ...state };
}
