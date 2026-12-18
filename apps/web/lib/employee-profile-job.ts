// The API derives the display title from either catalog, or accepts a free-text title.
export function readEmployeeJob(data: FormData) {
  const field = (key: string) => {
    const value = data.get(key);
    const text = typeof value === "string" ? value.trim() : "";
    return text && text !== "none" ? text : undefined;
  };
  const departmentId = field("departmentId");
  const positionId = field("positionId");
  const jobTitleId = field("jobTitleId");
  const title = field("title");
  if (!departmentId) {
    return { ok: false, error: "Vui lòng chọn phòng ban trong thẻ Hợp đồng." } as const;
  }
  if (title && title.length < 2) {
    return { ok: false, error: "Tên công việc phải có ít nhất 2 ký tự." } as const;
  }
  if (!title && !positionId && !jobTitleId) {
    return {
      ok: false,
      error: data.has("title")
        ? "Vui lòng nhập tên công việc khi chưa có vị trí hoặc chức danh."
        : "Vui lòng chọn vị trí hoặc chức danh trong thẻ Hợp đồng."
    } as const;
  }
  return { ok: true, job: { departmentId, positionId, jobTitleId, title } } as const;
}

export function employeeJobError(message: string) {
  if (/^(?:Job position .+ was not found|Archived positions cannot be assigned to employees)$/.test(message)) {
    return "Vị trí đã chọn không còn khả dụng. Vui lòng tải lại danh sách và chọn vị trí khác.";
  }
  if (/^(?:Job title .+ was not found|Archived job titles cannot be assigned to employees)$/.test(message)) {
    return "Chức danh đã chọn không còn khả dụng. Vui lòng tải lại danh sách và chọn chức danh khác.";
  }
  if (/^(?:Department .+ was not found|Archived departments cannot be assigned to employees)$/.test(message)) {
    return "Phòng ban đã chọn không còn khả dụng. Vui lòng tải lại danh sách và chọn phòng ban khác.";
  }
  return undefined;
}
