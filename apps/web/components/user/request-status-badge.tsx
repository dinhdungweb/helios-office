import { Badge } from "@/components/ui/badge";
import { REQUEST_STATUS_LABEL, REQUEST_STATUS_TONE, type RequestStatus } from "@/lib/request-format";

export function StatusBadge({ status, label }: { status: RequestStatus; label?: string }) {
  return <Badge className={`request-badge request-badge--${status}`} tone={REQUEST_STATUS_TONE[status]}>{label ?? REQUEST_STATUS_LABEL[status]}</Badge>;
}
