import { GradeHistory, GradeIO } from "@/components/admin/salary-grade-io";
import { getGradeHistory } from "@/lib/personnel-grade-actions";

export default async function GradeHistoryPage() {
  const result = await getGradeHistory();
  return <GradeIO title="Lịch sử import Ngạch bậc lương" error={result.ok ? undefined : result.error}>
    {result.ok && <GradeHistory items={result.data.items}/>}
  </GradeIO>;
}
