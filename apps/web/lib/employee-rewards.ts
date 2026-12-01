export const rewardForms = {
  certificate: "Bằng khen",
  training: "Khóa đào tạo",
  gift: "Quà tặng",
  sticker: "Tặng Sticker",
  cash: "Tiền mặt"
} as const;

export const rewardPayments = {
  paid: "Đã thanh toán",
  payroll: "Cộng vào kỳ lương"
} as const;

export type EmployeeReward = {
  id: string;
  decisionNumber: string;
  decisionDate: string;
  effectiveDate: string;
  issuingAuthority: string | null;
  form: keyof typeof rewardForms;
  reason: string | null;
  amount: number | null;
  payment: keyof typeof rewardPayments | null;
};

export type EmployeeRewards = {
  permissions: { canAdd: boolean; canViewAmount: boolean; canSetAmount: boolean };
  entries: EmployeeReward[];
};

export type EmployeeRewardsResult = { ok: true; data: EmployeeRewards } | { ok: false; error: string };
