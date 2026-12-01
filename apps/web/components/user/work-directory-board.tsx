"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { ListPagination } from "@/components/ui/list-pagination";
import { Button, FormInput } from "@/components/ui/primitives";
import type { DirectoryPage } from "@/lib/employee-directory-api";
import { MagnifyingGlass } from "@/lib/icons";
import { initials } from "@/lib/request-format";

function safeAvatarUrl(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function workEmailHref(email: string) {
  const separator = email.lastIndexOf("@");
  return `mailto:${encodeURIComponent(email.slice(0, separator))}@${encodeURIComponent(email.slice(separator + 1))}`;
}

export function WorkDirectoryBoard({ data, q }: { data: DirectoryPage | null; q: string }) {
  const router = useRouter();
  const start = data?.total ? (data.page - 1) * data.limit + 1 : 0;
  const end = data?.items.length ? start + data.items.length - 1 : 0;

  return (
    <main className="admin-user-list-page work-directory-page" aria-label="Danh bạ nhân viên">
      <div className="admin-user-toolbar department-directory-toolbar work-directory-toolbar">
        <div className="admin-user-toolbar-left work-directory-paging">
          {data ? (
            <>
              <span>Hiển thị {start} - {end} / {data.total} bản ghi</span>
              <ListPagination
                ariaLabel="Chọn trang danh bạ"
                currentPage={data.page}
                pageCount={data.pageCount}
                onPageChange={(page) => {
                  const params = new URLSearchParams({ view: "directory", q, page: String(page) });
                  router.push(`/apps/personnel-profile-profile?${params}`);
                }}
              />
            </>
          ) : null}
        </div>
        <form action="/apps/personnel-profile-profile" className="work-directory-search" aria-label="Tìm trong danh bạ">
          <input name="view" type="hidden" value="directory" />
          <FormInput
            aria-label="Tên, mã, chức danh hoặc phòng ban"
            defaultValue={q}
            maxLength={100}
            name="q"
            placeholder="Tên, mã, chức danh hoặc phòng ban"
            type="search"
          />
          <Button icon={<MagnifyingGlass size={16} aria-hidden="true" />} type="submit">Tìm kiếm</Button>
        </form>
      </div>

      {data ? (
        <div className="admin-user-table-shell" tabIndex={0} aria-label="Bảng danh bạ có thể cuộn ngang">
          <table className="admin-user-table work-directory-table">
            <thead>
              <tr>
                <th scope="col">Mã NS</th>
                <th scope="col">Họ và tên</th>
                <th scope="col">Phòng ban</th>
                <th scope="col">Chức danh</th>
                <th scope="col">Email công việc</th>
                <th scope="col">Số điện thoại nội bộ</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((entry) => {
                const avatarUrl = safeAvatarUrl(entry.avatarUrl);
                return (
                  <tr key={entry.id}>
                    <td>{entry.code}</td>
                    <th scope="row">
                      <span className="work-directory-person">
                        <span aria-hidden="true" className="request-avatar work-directory-avatar">
                          {initials(entry.fullName)}
                          {avatarUrl ? (
                            <Image
                              alt=""
                              height={32}
                              onError={(event) => { event.currentTarget.hidden = true; }}
                              referrerPolicy="no-referrer"
                              src={avatarUrl}
                              unoptimized
                              width={32}
                            />
                          ) : null}
                        </span>
                        {entry.fullName}
                      </span>
                    </th>
                    <td>{entry.department.name}</td>
                    <td>{entry.title || "—"}</td>
                    <td>{entry.workEmail ? <a href={workEmailHref(entry.workEmail)}>{entry.workEmail}</a> : "—"}</td>
                    <td>{entry.workPhone ? <a href={`tel:${entry.workPhone.replace(/[^+\d]/g, "")}`}>{entry.workPhone}</a> : "—"}</td>
                  </tr>
                );
              })}
              {data.items.length === 0 ? (
                <tr><td colSpan={6}><span className="account-empty-state">{q ? "Không tìm thấy nhân viên phù hợp." : "Chưa có nhân viên trong danh bạ."}</span></td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
      ) : <p className="account-api-banner admin-user-api-banner" role="alert">Không tải được danh bạ nhân viên. Vui lòng thử lại.</p>}
    </main>
  );
}
