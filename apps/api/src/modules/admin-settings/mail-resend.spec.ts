import { validateSync } from "class-validator";
import { retryDecision, defaultResend, MailResendDto } from "./mail-resend";
import { cleanTemplateEmail } from "./mail-template-html";
import { cleanWarningEmail } from "../../common/html/warning-email";
const policy = { ...defaultResend, enabled: true, since: 10 };
describe("ST-08 mail", () => {
  it("only accepts the four sets of resend options", () => {
    for (const key of ["delay", "hours", "attempts", "batch"])
      expect(validateSync(Object.assign(new MailResendDto(), policy, { [key]: 0 }))).toHaveLength(1);
    expect(validateSync(Object.assign(new MailResendDto(), defaultResend))).toHaveLength(0);
  });
  it("expires and bounds exponential delays without replaying the backlog", () => {
    for (let i = 0; i < 3; i++) {
      const threshold = 100 + 900000 * 2 ** i;
      expect(retryDecision(policy, 100, 10, i, threshold - 1)).toBe("wait");
      expect(retryDecision(policy, 100, 10, i, threshold)).toBe("due");
    }
    expect(retryDecision(policy, 100, 9, 0, 2000000)).toBe("ignore");
    expect(retryDecision({ ...policy, enabled: false }, 100, 10, 0, 2000000)).toBe("ignore");
    expect(retryDecision(policy, 100, 10, 3, 2000000)).toBe("limit");
    expect(retryDecision(policy, 100, 10, 0, 86400010)).toBe("expired");
  });
  it("allows safe formatted templates, without changing alerts", () => {
    const image = '<img src="https://example.invalid/qa.png" onerror="alert(1)">';
    expect(cleanTemplateEmail(image)).toContain("qa.png");
    expect(cleanWarningEmail(image)).toBe("");
    expect(
      cleanTemplateEmail(
        image + '<img src="data:image/svg+xml;base64,YQ=="><a href="javascript:alert(1)">bad</a><script>bad()</script>',
      ),
    ).not.toMatch(/onerror|alert|svg|script/);
  });
});
