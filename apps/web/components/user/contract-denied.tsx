import { UserFrame } from "./user-frame";

export function ContractDenied() {
  return <UserFrame activeModule="hcns-contracts" title="Hợp đồng lao động">
    <main className="account-api-banner" role="alert">Bạn không có quyền truy cập đối tượng này</main>
  </UserFrame>;
}
