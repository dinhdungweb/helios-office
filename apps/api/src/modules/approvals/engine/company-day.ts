import { localDate } from "../../attendance/engine/zoned-time";

export const COMPANY_TIME_ZONE = "Asia/Ho_Chi_Minh";

// The company's calendar date of an instant, as a DATE column value (delegation periods are dates
// in Vietnam time: from 00:00 to 07:00 the UTC date is still the day before).
export function companyDay(at: Date = new Date()) {
  return new Date(`${localDate(at.getTime(), COMPANY_TIME_ZONE)}T00:00:00.000Z`);
}
