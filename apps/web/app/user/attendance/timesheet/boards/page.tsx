import Link from "next/link";
import { UserFrame } from "@/components/user/user-frame";
import { StateBlock } from "@/components/ui/primitives";
import styles from "@/components/attendance/attendance-subreport.module.css";
import { AttendanceTemplateBoard } from "@/components/attendance/attendance-template-board";
import { listAttendanceTemplates,attendanceTemplateOptions,getAttendanceTemplateReport } from "@/lib/attendance-template-actions";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { resolveAttendanceMonth } from "@/lib/attendance-api";

export default async function AttendanceBoardsPage({searchParams}:{searchParams:Promise<{month?:string;status?:string;q?:string;page?:string;template?:string;new?:string;edit?:string}>}){
  const params=await searchParams,month=resolveAttendanceMonth(params.month),page=Math.max(1,Math.floor(Number(params.page)||1)),q=params.q??"";
  if(params.template){
    const result=await getAttendanceTemplateReport(params.template,month,page,q);
    const href=(p:number)=>`/user/attendance/timesheet/boards?template=${encodeURIComponent(params.template!)}&month=${month}&q=${encodeURIComponent(q)}&page=${p}` as const;
    return <UserFrame activeModule="attendance" sidebarItem="timesheet" title={result.ok?result.data.template.name:"Bảng chấm công theo mẫu"}><main className={styles.page}>
      <form className={styles.toolbar}><Link className="secondary-button" href="/user/attendance/timesheet/boards">Danh sách mẫu</Link><input type="hidden" name="template" value={params.template}/><label>Tháng bắt đầu kỳ<input type="month" name="month" defaultValue={month}/></label><label>Tìm nhân sự<input name="q" defaultValue={q}/></label><button className="secondary-button">Xem</button></form>
      {!result.ok?<StateBlock tone="error" title={result.error}/>:<><p className={styles.notice}>Kỳ {result.data.from} – {result.data.to}. Dữ liệu công thực đã tính, không thay đổi chốt kỳ hoặc biến động lương.</p><div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Mã NV</th><th>Họ tên</th><th>Phòng ban</th><th>Vị trí</th>{result.data.dates.map(d=><th key={d} className={styles.numeric}>{d.slice(8)}/{d.slice(5,7)}</th>)}<th>Tổng công</th></tr></thead><tbody>{result.data.items.map(row=><tr key={row.employee.id}><td>{row.employee.code}</td><td>{row.employee.fullName}</td><td>{row.employee.department.name}</td><td>{row.employee.position?.name??"—"}</td>{row.cells.map(cell=><td className={styles.numeric} key={cell.date}>{cell.result?Math.round((cell.result.workUnits+cell.result.paidLeaveUnits)*100)/100:""}</td>)}<td className={styles.numeric}>{row.totalUnits}</td></tr>)}</tbody></table></div>
        {!result.data.items.length&&<StateBlock tone="empty" title="Không có nhân sự phù hợp"/>}<div className={styles.pagination}>{page>1&&<Link href={href(page-1)}>Trang trước</Link>}<span>Trang {page}/{result.data.pageCount}</span>{page<result.data.pageCount&&<Link href={href(page+1)}>Trang sau</Link>}</div></>}
      </main></UserFrame>;
  }
  const status=["active","inactive","all"].includes(params.status??"")?params.status!:"active";
  const user=await getCurrentSessionUserOrSignOut();
  const systemAdmin=user?.account?.adminRole==="system_admin";
  const canManage=systemAdmin||Boolean(user?.account?.effectivePermissionKeys?.includes("permission.attendance-timesheets.manage"));
  const [data,options]=await Promise.all([listAttendanceTemplates(status,q,page),canManage?attendanceTemplateOptions():Promise.resolve(null)]);
  const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Ho_Chi_Minh",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  return <UserFrame activeModule="attendance" sidebarItem="timesheet" title={params.new==="1"?"Thêm mới bảng chấm công":params.edit?"Chỉnh sửa bảng chấm công":"Danh sách bảng chấm công"}>{data.ok&&(!options||options.ok)?<AttendanceTemplateBoard key={JSON.stringify({status,q,page,new:params.new,edit:params.edit})} initialEdit={params.edit} initialCreate={params.new==="1"} data={data.data} options={options?.ok?options.data:null} accountId={user?.account?.id??""} systemAdmin={systemAdmin} status={status} q={q} today={today}/>:<main className={styles.page}><StateBlock tone="error" title={!data.ok?data.error:options&&!options.ok?options.error:"Không tải được mẫu"}/></main>}</UserFrame>;
}
