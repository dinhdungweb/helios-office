// Only the loopback development pair uses direct session termination.
export function localLogoutPair(issuer: string, target: string) {
  return [issuer, target].every((value) => {
    const url = new URL(value);
    return (
      ["http:", "https:"].includes(url.protocol) && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
    );
  });
}
