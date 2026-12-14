import type { FormSelectOption } from "@/components/ui/form-controls";
import { attendanceBankDirectory } from "../../api/src/modules/employee-fields/attendance-bank-directory";

// Reuse the attendance labels and order. Preserve the values submitted by
// existing personnel forms, including the two local banks outside Trial.
const legacySpelling = new Map([["Oceanbank", "OceanBank"], ["KienLongBank", "Kienlongbank"]]);
export const VN_BANK_OPTIONS: FormSelectOption[] = attendanceBankDirectory.map(([, short, label, stored = short]) => ({
  label,
  value: legacySpelling.get(stored) ?? stored,
  description: short,
  searchTerms: [short, stored]
}));
VN_BANK_OPTIONS.push(
  { value: "VBSP", label: "Ngân hàng Chính sách Xã hội", description: "VBSP", searchTerms: ["VBSP"] },
  { value: "CIMB", label: "Ngân hàng TNHH MTV CIMB Việt Nam", description: "CIMB", searchTerms: ["CIMB"] }
);
