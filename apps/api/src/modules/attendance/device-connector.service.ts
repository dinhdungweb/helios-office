import { BadRequestException, Injectable } from "@nestjs/common";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import type { AttendanceDeviceConnectorDto, CreateAttendanceDeviceDto } from "./attendance-devices.dto";
const FIELD = { table: "AttendanceDevice", column: "connectorConfigEncrypted" };
const SECRETS = ["clientSecret", "token", "appKey", "secretKey", "password"] as const;
const FIELDS: Record<string, Array<keyof AttendanceDeviceConnectorDto>> = { hanet: ["clientId", "clientSecret", "token"], hanet_on_premise: ["apiUrl", "token"], dahahi: ["domain", "appKey", "secretKey"], sunbeam: ["username", "password", "apiUrl"] };
const LABELS: Record<string, string> = { clientId: "ID Khách hàng", clientSecret: "ID bảo mật", token: "Mã token", apiUrl: "API URL", domain: "Tên miền", appKey: "App key", secretKey: "Secret key", username: "User", password: "Password" };
@Injectable()
export class DeviceConnectorService {
  constructor(private readonly cipher: PiiCipherService) {}
  private decode(stored?: string | null): AttendanceDeviceConnectorDto { return stored ? JSON.parse(this.cipher.decrypt(stored, FIELD)) as AttendanceDeviceConnectorDto : {}; }
  view(stored?: string | null) {
    const data = this.decode(stored);
    return { clientId: data.clientId ?? "", apiUrl: data.apiUrl ?? "", domain: data.domain ?? "", username: data.username ?? "", configuredSecrets: SECRETS.filter(key => !!data[key]) };
  }
  prepare(dto: Partial<CreateAttendanceDeviceDto>, before?: { machineType: string | null; connectorConfigEncrypted: string | null }) {
    const type = dto.machineType === undefined ? before?.machineType : dto.machineType;
    const fields = FIELDS[type ?? ""];
    if (!fields) return dto.machineType !== undefined && dto.machineType !== before?.machineType ? { connectorConfigEncrypted: null } : {};
    if (dto.connector === undefined && dto.machineType === undefined) return {};
    const old = before?.machineType === type ? this.decode(before?.connectorConfigEncrypted) : {};
    const next: AttendanceDeviceConnectorDto = {};
    for (const key of fields) {
      const value = dto.connector?.[key];
      next[key] = value === undefined || (SECRETS.includes(key as typeof SECRETS[number]) && value === "") ? old[key] : value.trim();
      if (!next[key]) throw new BadRequestException(`Nhập ${LABELS[key]}.`);
    }
    if (next.apiUrl && !/^https?:\/\/[^\s]+$/i.test(next.apiUrl)) throw new BadRequestException("API URL không hợp lệ.");
    return { connectorConfigEncrypted: this.cipher.encrypt(JSON.stringify(next), FIELD) };
  }
}
