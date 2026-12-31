import { DDNS_MAX_AGE_MS, ddnsSettings, normalizeDdnsHost, publicDdnsAddress, resolveDdns } from "./attendance-ddns";
import { type LocationRule, matchLocations } from "./engine/location-check";

const host = "branch.example.com";
const first = "113.160.12.8";
const second = "113.160.12.9";
const v6 = "2402:800:abcd::8";
const site: LocationRule = {
  id: "s", name: "Cửa hàng", type: "ip", ipRanges: [first], ssid: null, bssid: null,
  latitude: null, longitude: null, radiusMeters: 100, ddnsHost: host, ddnsAddresses: [second, v6]
};

describe("DV-08 DDNS", () => {
  it("normalizes a single hostname and rejects URLs, IPs, local and malformed names", () => {
    expect(normalizeDdnsHost(" Branch.Example.com. ")).toBe(host);
    expect(normalizeDdnsHost("  ")).toBeNull();
    for (const bad of ["localhost", "shop.local", "127.0.0.1", "https://example.org", "a.org/path",
      "a.org:80", "a@b.org", "*.org", "shop..org", "a-.org", "a.org..", "a".repeat(64) + ".org"]) {
      expect(() => normalizeDdnsHost(bad)).toThrow(/DDNS/);
    }
  });

  it("accepts only public host addresses from the resolver", () => {
    for (const ip of [first, second, v6]) expect(publicDdnsAddress(ip)).toBe(true);
    for (const ip of ["0.0.0.0", "10.2.3.4", "127.0.0.1", "172.17.0.2", "192.168.0.1", "100.90.1.1",
      "169.254.169.254", "192.0.2.1", "198.18.1.2", "224.0.0.1", "255.255.255.255", "::1", "fe80::1",
      "::ffff:113.160.12.8", "fc00::1", "ff02::1", "2001:db8::1", "3fff::1", first + "/8"]) {
      expect(publicDdnsAddress(ip)).toBe(false);
    }
  });

  it("looks up absolute names, sorts, deduplicates and allows single-stack stores", async () => {
    const dns = { resolve4: jest.fn().mockResolvedValue([second, first, first]), resolve6: jest.fn().mockResolvedValue([v6]) };
    expect(await resolveDdns(host, dns)).toEqual({ ddnsAddresses: [first, second, v6], ddnsError: null, ddnsCheckedAt: expect.any(Date) });
    expect(dns.resolve4).toHaveBeenCalledWith(host + ".");
    expect(dns.resolve6).toHaveBeenCalledWith(host + ".");
    dns.resolve6.mockRejectedValue({ code: "ENODATA" });
    expect((await resolveDdns(host, dns)).ddnsAddresses).toEqual([first, second]);
    dns.resolve4.mockRejectedValue({ code: "ENOTFOUND" });
    expect(await resolveDdns(host, dns)).toMatchObject({ ddnsAddresses: [], ddnsError: expect.any(String) });
  });

  it("fails closed on partial timeouts or mixed internal and public answers", async () => {
    const dns = { resolve4: jest.fn().mockResolvedValue([first]), resolve6: jest.fn().mockRejectedValue({ code: "ETIMEOUT" }) };
    expect(await resolveDdns(host, dns)).toMatchObject({ ddnsAddresses: [], ddnsError: expect.any(String) });
    dns.resolve6.mockResolvedValue(["fe80::1"]);
    expect(await resolveDdns(host, dns)).toMatchObject({ ddnsAddresses: [], ddnsError: expect.stringContaining("không công cộng") });
  });

  it("preserves a concurrent worker result on unrelated edits and clears it when disabled", async () => {
    const existing = { ddnsHost: host, status: "active" };
    expect(await ddnsSettings(host, "active", existing)).toEqual({});
    expect(await ddnsSettings(host, "inactive", existing)).toEqual({ ddnsHost: host, ddnsAddresses: [], ddnsCheckedAt: null, ddnsError: null });
    expect(await ddnsSettings(null, "active", existing)).toMatchObject({ ddnsHost: null, ddnsAddresses: [] });
  });

  it("does not authorize a stale result or fall back to manual IP until DDNS is removed", () => {
    const current = { ...site, ddnsCheckedAt: new Date() };
    expect(matchLocations([current], { ip: first }).network).toBeNull();
    expect(matchLocations([current], { ip: "::ffff:" + second }).network).toBe(current);
    expect(matchLocations([current], { ip: "2402:0800:abcd:0:0:0:0:8" }).network).toBe(current);
    expect(matchLocations([{ ...current, ddnsHost: null }], { ip: first }).network).toBeTruthy();
    for (const state of [{ ddnsError: "Lỗi" }, { ddnsCheckedAt: null }, { ddnsCheckedAt: new Date(Date.now() - DDNS_MAX_AGE_MS) }]) {
      for (const ip of [first, second]) expect(matchLocations([{ ...current, ...state }], { ip }).network).toBeNull();
    }
  });
});
