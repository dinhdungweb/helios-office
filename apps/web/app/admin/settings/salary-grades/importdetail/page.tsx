import { GradeDetail, GradeIO } from "@/components/admin/salary-grade-io";
import { getGradeDetail } from "@/lib/personnel-grade-actions";

export default async function GradeDetailPage({searchParams}: {searchParams: Promise<{ID?: string}>}) {
  const result = await getGradeDetail((await searchParams).ID ?? "");
  return <GradeIO title="Chi tiết import Ngạch bậc lương" detail error={result.ok ? undefined : result.error}>
    {result.ok && <GradeDetail record={result.data}/>}
  </GradeIO>;
}
