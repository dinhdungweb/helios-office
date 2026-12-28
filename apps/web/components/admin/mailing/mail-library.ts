// The library is read-only. A selection is copied into the current draft, never into the user's saved list.
export type Card = { subject?: string; name: string; topic: string; object: string; html: string; mine?: boolean };
export const objectGroups: Record<string, string> = {
  "Ghi chú cuộc họp": "Lịch biểu",
  "Hồ sơ ứng viên": "Tuyển dụng",
  "Lịch phỏng vấn": "Tuyển dụng",
  "Kênh tuyển dụng": "Tuyển dụng",
  "Hồ sơ nhân sự": "Nhân sự",
  "Phiếu thu": "Tài chính",
  "Phiếu chi": "Tài chính",
  "Báo giá": "Bán hàng",
  "Khách hàng": "Bán hàng",
  "Liên hệ": "Bán hàng",
  "Cơ hội": "Bán hàng",
  "Đối tác": "Khách hàng",
};
export const objects = Object.keys(objectGroups);
export const topics = ["Sinh nhật", "Chúc mừng", "Khuyến mãi, quà tặng", "Thông báo", "Chủ đề khác"];
export type Filters = { term: string; object: string; topic: string };
export function libraryRows(rows: Card[], tab: number, { object, topic, term }: Filters) {
  const query = term.trim().toLocaleLowerCase("vi");
  return (tab === 1 ? starters : rows.filter((r) => (tab === 0 ? r.mine : !r.mine))).filter(
    (r) =>
      (tab === 1 || !object || r.object === object) &&
      (!topic || r.topic === topic) &&
      r.name.toLocaleLowerCase("vi").includes(query),
  );
}

export const noticeStyle = "max-width:640px;margin:0 auto;background-color:#ffffff";
// The iframe is sandboxed. Keep the same fallback fonts and wrapping when opening a draft.
export const mailPreviewHead = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: https:">
<style>
body{overflow-wrap:anywhere}img{max-width:100%}
span[style*="Calibri"]{font-family:Calibri,Arial,sans-serif!important;line-height:1.2}
body:has(span[style*="Calibri"]) p:first-child{margin-top:0}
body:has(table[data-mail-notice]){background:#f5f6f8;padding:40px 0}
body:has([data-mail-format="slip"]) {padding-top:58px}
table[data-mail-notice]{color:#222;line-height:28px;table-layout:fixed}
table[data-mail-notice] td{padding:56px 50px 24px}
table[data-mail-notice] h1{font-size:48px;line-height:56px;margin:0}
table[data-mail-notice] hr{border:0;border-top:1px solid #eee;margin:32px 0}
@media(max-width:520px){table[data-mail-notice] td{padding:14px}}
</style>`;

// Only preset declarations survive editor round trips. Never take arbitrary CSS from the imported HTML.
export const mailFormats = {
  offer: "margin:0;line-height:1.38",
  relationship: "line-height:24px;margin:0 0 16px",
  justified: "line-height:24px;margin:0 0 16px;text-align:justify",
  heading: "font-family:Times New Roman;font-size:48px;line-height:56px;color:#222222;margin:0",
  greeting: "font-family:Times New Roman;font-size:17px;line-height:30px;color:#555555;margin:28px 0 0",
  intro: "font-family:Times New Roman;font-size:17px;line-height:30px;color:#555555;margin:16px 0 0",
  action: "margin:24px 0 0",
  section: "font-family:Times New Roman;font-size:20px;color:#222222;margin:0 0 12px",
  detail: "font-family:Times New Roman;font-size:16px;line-height:28px;color:#555555;margin:0",
  footnote: "font-family:Times New Roman;font-size:13px;line-height:22px;color:#888888;margin:0",
};
export const payrollUrl = "https://office.sunrockgroup.vn/user/payroll";
const buttonBase =
  "display:inline-block;color:#ffffff;font-family:Times New Roman;font-size:16px;font-weight:700;text-decoration:none;line-height:normal";
export const payrollButtons = {
  slip: buttonBase + ";background-color:#ff3621;padding:16px 34px",
  month: buttonBase + ";background-color:#cc2021;padding:16px 40px",
};
function format(kind: keyof typeof mailFormats) {
  return `data-mail-format="${kind}" style="${mailFormats[kind]}"`;
}
function notice(kind: keyof typeof payrollButtons, heading: string, greeting: string, intro: string) {
  const slip = kind === "slip";
  const section = (title: string, text: string) =>
    `<hr><h3 ${format("section")}>${title}</h3><p ${format("detail")}>${text}</p>`;
  const deadline = "Từ [thời điểm mở] đến [hạn phản hồi].";
  const review = slip
    ? "Vui lòng kiểm tra các khoản sau trên Helios Office.<br>• Thu nhập<br>• Phụ cấp<br>• Làm thêm giờ (OT)<br>• Các khoản khấu trừ<br>• Các khoản thanh toán khác (nếu có)"
    : "Vui lòng kiểm tra thu nhập, phụ cấp, OT, khấu trừ và các khoản thanh toán khác trên Helios Office.";
  const feedback =
    "Nếu có sai sót, hãy phản hồi cho [đầu mối C&B] qua [kênh liên hệ] trước hạn và gửi kèm thông tin đối soát.";
  const note =
    "Sau thời hạn phản hồi, nếu không có ý kiến, bảng lương được xem là đã xác nhận và công ty sẽ chi trả theo thông tin đã công bố. Sai sót phát hiện sau khi chi trả sẽ được xử lý theo quy trình điều chỉnh hiện hành.";
  return `<table data-mail-notice="" width="100%" align="center" cellpadding="40" cellspacing="0" style="${noticeStyle}"><tbody><tr><td>
<h1 ${format("heading")}>${heading}</h1>
<p ${format("greeting")}>Xin chào <strong>${greeting}</strong>,</p>
<p ${format("intro")}>${intro}</p>
<p ${format("action")}><a data-mail-format="${kind}" style="${payrollButtons[kind]}" href="${payrollUrl}">${slip ? "Xem Payslip" : "Xem bảng lương trên Helios Office→"}</a></p>
${section("Thời gian kiểm tra", `<strong>${deadline}</strong><br><br>${review}`)}
${slip ? section("Nếu phát hiện sai sót", feedback) : ""}
${section("Lưu ý", slip ? note : feedback + " " + note)}
<hr><p ${format("footnote")}>Đây là thông báo tự động. Vui lòng không trả lời trực tiếp email này.</p></td></tr></tbody></table>`;
}
// Square brackets identify details the sender must complete. Curly braces are supported merge fields.
export const starters: Card[] = [
  {
    name: "Triển khai dùng thử phần mềm",
    object: "Khách hàng",
    topic: "Thông báo",
    html: `
<p><span style="font-family:Helvetica;font-size:16px">Kính gửi {name},</span></p>
<p><span style="font-family:Helvetica;font-size:16px">Cảm ơn anh/chị đã trao đổi về nhu cầu quản lý của doanh nghiệp. Tôi gửi anh/chị hướng dẫn bắt đầu dùng thử [tên phần mềm].</span></p>
<h3>Thông tin đăng nhập</h3>
<p><span style="font-family:Helvetica;font-size:16px">Trang dùng thử &nbsp; [đường dẫn]<br>Tài khoản &nbsp; [tên đăng nhập]<br>Thời hạn trải nghiệm &nbsp; [ngày kết thúc]</span></p>
<p><span style="font-family:Helvetica;font-size:16px">Vui lòng dùng liên kết kích hoạt được gửi riêng để đặt mật khẩu. Anh/chị có thể dùng dữ liệu minh họa có sẵn để thử các chức năng mà không cần nhập thông tin nhân sự thật.</span></p>
<h3>Cài đặt trên điện thoại</h3>
<p><span style="font-family:Helvetica;font-size:16px">Android &nbsp; [liên kết Google Play]<br>iOS &nbsp; [liên kết App Store]</span></p>
<h3>Chuyển sang sử dụng chính thức</h3>
<p><span style="font-family:Helvetica;font-size:16px">Khi sẵn sàng, anh/chị liên hệ [đầu mối hỗ trợ] để làm sạch dữ liệu thử, thiết lập cơ cấu tổ chức và thống nhất cách nhập hồ sơ. Tài liệu hướng dẫn và quy trình triển khai sẽ được gửi qua [kênh nhận tài liệu].</span></p>
<p><span style="font-family:Helvetica;font-size:16px">Trân trọng,<br>[Người phụ trách triển khai]</span></p>`,
  },
  {
    name: "Chúc mừng sinh nhật",
    object: "Khách hàng",
    topic: "Sinh nhật",
    html: `<p>Kính chúc Quý khách {name} một ngày sinh nhật thật vui và ấm áp bên những người thân yêu!<br>Cảm ơn Quý khách đã tin tưởng và đồng hành cùng [tên công ty]. Chúc Quý khách tuổi mới nhiều sức khỏe, hạnh phúc và thành công.</p><p>Trân trọng,<br>[Tên công ty]</p>`,
  },
  {
    name: "Gửi chương trình khuyến mãi",
    object: "Khách hàng",
    topic: "Khuyến mãi, quà tặng",
    html: `
<p>Kính chào Quý khách {name},</p><p>Nhân dịp [sự kiện], [tên công ty] gửi tặng Quý khách chương trình ưu đãi dành cho [đối tượng áp dụng].</p>
<p><strong>Quà tặng</strong> &nbsp; [số tháng] tháng sử dụng thêm khi đăng ký [gói dịch vụ].</p>
<p>Thời gian áp dụng từ [ngày bắt đầu] đến hết [ngày kết thúc]. Quý khách vui lòng cung cấp mã [mã ưu đãi] khi đăng ký qua [kênh tiếp nhận].</p>
<p>Để được tư vấn về điều kiện áp dụng, vui lòng liên hệ [đầu mối hỗ trợ].</p><p>Trân trọng,<br>[Tên công ty]</p>`,
  },
  {
    name: "Thông báo nghỉ lễ Tết",
    object: "Khách hàng",
    topic: "Thông báo",
    html: `
<h2 style="text-align:center"><span style="font-family:Arial;font-size:18px">Thông báo nghỉ lễ cho khách hàng</span></h2>
<p><span style="font-family:Arial;font-size:16px">Kính gửi Quý khách hàng và Quý đối tác,</span></p>
<p><span style="font-family:Arial;font-size:16px">[Tên công ty] chân thành cảm ơn Quý khách đã tin tưởng sử dụng sản phẩm và dịch vụ của chúng tôi.</span></p>
<p><span style="font-family:Arial;font-size:16px">Để thuận tiện cho việc sắp xếp công việc, chúng tôi xin thông báo lịch nghỉ [dịp lễ].</span></p>
<p><span style="font-family:Arial;font-size:16px"><strong>Thời gian nghỉ</strong> từ [ngày bắt đầu] đến hết [ngày kết thúc], tổng cộng [số ngày] ngày.<br><strong>Thời gian làm việc trở lại</strong> từ [giờ, ngày].</span></p>
<p><span style="font-family:Arial;font-size:16px">Trong kỳ nghỉ, Quý khách cần hỗ trợ khẩn cấp vui lòng liên hệ [đầu mối trực lễ]. Các yêu cầu khác sẽ được tiếp nhận khi chúng tôi trở lại làm việc.</span></p><p><span style="font-family:Arial;font-size:16px">Kính chúc Quý khách một kỳ nghỉ vui vẻ, an lành.</span></p><p><span style="font-family:Arial;font-size:16px">Trân trọng cảm ơn!</span></p>`,
  },
  {
    name: "Mẫu thư mời nhận việc",
    object: "Hồ sơ ứng viên",
    topic: "Chúc mừng",
    html: `
<p ${format("offer")}><span style="font-family:Tahoma;font-size:11pt;line-height:1.38">Thân gửi {name},</span></p>
<p ${format("offer")}><span style="font-family:Tahoma;font-size:11pt;line-height:1.38">Cảm ơn bạn đã tham dự phỏng vấn cho vị trí <strong>{campaign_current_id}</strong>. Chúng tôi đánh giá cao kinh nghiệm và những chia sẻ của bạn tại buổi gặp.</span></p>
<p ${format("offer")}><span style="font-family:Tahoma;font-size:11pt;line-height:1.38">Chúc mừng bạn đã trúng tuyển! [Tên công ty] trân trọng mời bạn gia nhập đội ngũ với các thông tin sau.</span></p>
<p ${format("offer")}><span style="font-family:Tahoma;font-size:11pt;line-height:1.38"><strong>Ngày bắt đầu làm việc</strong> &nbsp; {job_probationary_join}<br><strong>Thời gian thử việc</strong> &nbsp; [thời hạn]<br><strong>Thu nhập thử việc</strong> &nbsp; {probationary_salary}<br><strong>Hỗ trợ ăn trưa</strong> &nbsp; [chính sách]<br><strong>Giờ làm việc</strong> &nbsp; [lịch làm việc]</span></p>
<p ${format("offer")}><span style="font-family:Tahoma;font-size:11pt;line-height:1.38">Ngày đầu tiên, bạn vui lòng tới [địa điểm], gặp [người tiếp nhận] và mang theo [hồ sơ cần chuẩn bị].</span></p>
<p ${format("offer")}><span style="font-family:Tahoma;font-size:11pt;line-height:1.38">Trang phục &nbsp; [hướng dẫn]<br>Phương tiện đi lại &nbsp; [hướng dẫn]</span></p>
<p ${format("offer")}><span style="font-family:Tahoma;font-size:11pt;line-height:1.38">Mong bạn xác nhận trước [thời hạn]. Chúng tôi rất mong được làm việc cùng bạn!</span></p><p ${format("offer")}><span style="font-family:Tahoma;font-size:11pt;line-height:1.38">Trân trọng,<br>[Bộ phận tuyển dụng]</span></p>`,
  },
  {
    name: "Mẫu thư ngỏ mời hợp tác",
    object: "Đối tác",
    topic: "Chủ đề khác",
    html: `
<p style="text-align:center"><strong>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</strong><br><u>Độc lập – Tự do – Hạnh phúc</u></p>
<h2 style="text-align:center">THƯ NGỎ MỜI HỢP TÁC</h2>
<p>Kính gửi Quý đối tác {name},</p><p>Thay mặt [tên công ty], tôi xin gửi tới Quý đối tác lời chào trân trọng. Chúng tôi hoạt động trong lĩnh vực [lĩnh vực], tập trung vào [sản phẩm, dịch vụ] cho [nhóm khách hàng].</p>
<p>Qua tìm hiểu về [thế mạnh của đối tác], chúng tôi nhận thấy hai bên có thể cùng giải quyết [nhu cầu chung]. Chúng tôi đề xuất hai hình thức hợp tác.</p>
<p><strong>1. [Hình thức hợp tác thứ nhất]</strong><br>[Phạm vi tư vấn, trách nhiệm của mỗi bên và quyền lợi dự kiến].</p>
<p><strong>2. [Hình thức hợp tác thứ hai]</strong><br>[Cách thức phối hợp, nguồn lực và kết quả mong đợi].</p>
<p>Chúng tôi mong có dịp trao đổi cụ thể về phương án phù hợp với kế hoạch của Quý đối tác. Xin vui lòng liên hệ [người phụ trách] qua [kênh liên hệ].</p>
<p>Văn phòng giao dịch &nbsp; [địa chỉ]</p><p style="text-align:right"><strong>Đại diện công ty</strong><br>[Họ tên và chức vụ]</p>`,
  },
  {
    name: "Mẫu email chào hàng ngành dịch vụ vận tải",
    object: "Khách hàng",
    topic: "Chủ đề khác",
    html: `
<p><span style="font-family:Times New Roman;font-size:11pt">Kính gửi Quý công ty,</span></p><p><span style="font-family:Times New Roman;font-size:11pt">[Tên đơn vị vận tải] xin giới thiệu dịch vụ giao nhận hàng hóa trong nước và quốc tế dành cho doanh nghiệp.</span></p>
<h3>Giao nhận tận nơi</h3><p><span style="font-family:Times New Roman;font-size:11pt">Chúng tôi tiếp nhận hàng tại [địa chỉ lấy hàng], hỗ trợ đóng gói, kiểm đếm và bàn giao đến địa chỉ người nhận theo lịch đã thống nhất.</span></p>
<p><span style="font-family:Times New Roman;font-size:11pt"><strong>Hình thức vận chuyển</strong> &nbsp; [đường bộ, đường hàng không hoặc đường biển]<br><strong>Loại hàng nhận vận chuyển</strong> &nbsp; [quy cách, trọng lượng và điều kiện tiếp nhận]<br><strong>Tuyến khai thác</strong> &nbsp; [điểm đi – điểm đến]<br><strong>Thời gian dự kiến</strong> &nbsp; [thời gian toàn trình]</span></p>
<h3>Theo dõi và bàn giao</h3><p><span style="font-family:Times New Roman;font-size:11pt">Quý công ty có thể theo dõi hành trình qua [kênh tra cứu]. Chúng tôi cung cấp xác nhận giao hàng và xử lý phát sinh theo [điều khoản dịch vụ].</span></p>
<p><span style="font-family:Times New Roman;font-size:11pt">Để nhận báo giá, xin gửi cho [người phụ trách] thông tin tuyến, số kiện, kích thước, khối lượng và ngày dự kiến gửi hàng.</span></p><p><span style="font-family:Times New Roman;font-size:11pt">Trân trọng,<br>[Đơn vị vận tải]<br>[Thông tin liên hệ]</span></p>`,
  },
  {
    name: "Thư cám ơn",
    object: "Liên hệ",
    topic: "Chủ đề khác",
    html: "<p>Thư cám ơn</p><p>Cảm ơn {name} đã [nội dung cảm ơn].</p><p>[Chữ ký]</p>",
  },
  {
    name: "Đề nghị mua hàng",
    object: "Đối tác",
    topic: "Chủ đề khác",
    html: "<p>Thư đề nghị báo giá</p><p>Kính gửi {name},</p><p>Xin gửi báo giá cho [tên hàng, quy cách và số lượng], bao gồm thuế, phí vận chuyển, thời hạn báo giá và thời gian giao đến [địa điểm].</p><p>Mong nhận được phản hồi trước [thời hạn].</p><p>Trân trọng,<br>[Người phụ trách mua hàng]</p>",
  },
  {
    name: "Mẫu email để xây dựng mối quan hệ",
    object: "Liên hệ",
    topic: "Chúc mừng",
    html: `
<h4 ${format("relationship")}>Xin chào {name},</h4><h3>Chúc mừng bạn đảm nhận vị trí mới!</h3>
<p ${format("justified")}><span style="font-family:Times New Roman;font-size:16px;line-height:24px">Tôi được biết từ [người giới thiệu] rằng bạn vừa tiếp quản [mảng công việc]. Trước đây tôi đã phối hợp với đồng nghiệp của bạn về [nội dung].</span></p>
<p ${format("justified")}><span style="font-family:Times New Roman;font-size:16px;line-height:24px">Tôi là [họ tên], phụ trách [vai trò]. Nếu bạn cần tài liệu bàn giao hoặc muốn trao đổi về công việc đang triển khai, tôi rất sẵn lòng hỗ trợ.</span></p>
<p ${format("justified")}><span style="font-family:Times New Roman;font-size:16px;line-height:24px">Tháng đầu tiên ở vị trí mới của bạn thế nào? Bạn có thể dành ít phút vào [thời gian] để chúng ta làm quen và trao đổi về ưu tiên sắp tới không?</span></p><p ${format("justified")}><span style="font-family:Times New Roman;font-size:16px;line-height:24px">Trân trọng,<br>[Chữ ký]</span></p>`,
  },
  {
    name: "Thư mời nhận việc và hướng dẫn chuẩn bị hồ sơ",
    object: "Hồ sơ ứng viên",
    topic: "Thông báo",
    html: `
<p><span style="font-family:Times New Roman;font-size:16px">Thân chào {name},</span></p><p><span style="font-family:Times New Roman;font-size:16px">Hội đồng tuyển dụng [tên công ty] cảm ơn bạn đã dành thời gian tìm hiểu và ứng tuyển. Sau buổi trao đổi, chúng tôi vui mừng mời bạn nhận việc tại vị trí {campaign_current_id}.</span></p>
<p><span style="font-family:Times New Roman;font-size:16px">Vui lòng xác nhận trước [thời hạn] và có mặt tại [địa điểm] vào {job_probationary_join}. [Người tiếp nhận] sẽ hướng dẫn bạn trong ngày đầu tiên.</span></p>
<h3>Hồ sơ cần chuẩn bị</h3><ul><li><span style="font-family:Times New Roman;font-size:16px">Sơ yếu lý lịch theo hướng dẫn của bộ phận nhân sự.</span></li><li><span style="font-family:Times New Roman;font-size:16px">Giấy tờ tùy thân và các giấy tờ hộ tịch theo danh mục được yêu cầu.</span></li><li><span style="font-family:Times New Roman;font-size:16px">Giấy khám sức khỏe, văn bằng và chứng chỉ phù hợp với vị trí.</span></li></ul>
<p><span style="font-family:Times New Roman;font-size:16px">Bạn vui lòng chuẩn bị [thiết bị làm việc] và liên hệ [đầu mối nhân sự] nếu cần hỗ trợ. Hồ sơ cá nhân được tiếp nhận qua [kênh bảo mật].</span></p>
<p><span style="font-family:Times New Roman;font-size:16px">Chào mừng bạn đến với đội ngũ!</span></p><p><span style="font-family:Times New Roman;font-size:16px">Trân trọng,<br>[Bộ phận nhân sự]</span></p>`,
  },
  {
    name: "Thông báo thay đổi thông tin khách hàng",
    object: "Khách hàng",
    topic: "Thông báo",
    html: "<p>Kính gửi Quý khách {name},</p><p>Chúng tôi đã cập nhật thông tin của khách hàng mã {code} theo yêu cầu.</p><p>Thông tin cũ &nbsp; [giá trị trước thay đổi]<br>Thông tin mới &nbsp; [giá trị sau thay đổi]</p><p>Nếu Quý khách không yêu cầu thay đổi này, vui lòng liên hệ [bộ phận hỗ trợ].</p><p>Trân trọng,<br>[Tên công ty]</p>",
  },
  {
    name: "Nhắc kiểm tra phiếu lương",
    object: "Hồ sơ nhân sự",
    topic: "Thông báo",
    subject: "Anh em vào check Payslip nhé",
    html: notice(
      "slip",
      'Phiếu <span style="color:#ff3621">lương</span><br>đã sẵn sàng',
      "{name}",
      "Phiếu lương của bạn đã sẵn sàng. Hãy đối chiếu thông tin trước khi công ty thực hiện chi trả để bộ phận phụ trách có thời gian xử lý sai sót.",
    ),
  },
  {
    name: "Mẫu email mời phỏng vấn",
    object: "Lịch phỏng vấn",
    topic: "Thông báo",
    html: `
<p><span style="font-family:Calibri;font-size:14pt">{candidate_number} thân mến,</span></p><p><span style="font-family:Calibri;font-size:14pt">Cảm ơn bạn đã quan tâm đến cơ hội làm việc tại [tên công ty]. Tôi là [họ tên], phụ trách tuyển dụng vị trí [tên vị trí].</span></p>
<p><span style="font-family:Calibri;font-size:14pt">Sau khi xem xét hồ sơ, chúng tôi trân trọng mời bạn tham gia buổi phỏng vấn để trao đổi về kinh nghiệm của bạn và công việc tại công ty.</span></p>
<p><span style="font-family:Calibri;font-size:14pt"><strong>Thời gian</strong> &nbsp; [ngày, giờ]<br><strong>Địa điểm hoặc liên kết họp</strong> &nbsp; [địa chỉ]<br><strong>Người phỏng vấn</strong> &nbsp; [họ tên và chức danh]</span></p>
<p><span style="font-family:Calibri;font-size:14pt">Bạn vui lòng trả lời email này trước [thời hạn] để xác nhận tham gia. Nếu cần thay đổi lịch, hãy cho chúng tôi biết thời gian phù hợp qua [kênh liên hệ].</span></p><p><span style="font-family:Calibri;font-size:14pt">Rất mong được gặp bạn!</span></p><p><span style="font-family:Calibri;font-size:14pt">Trân trọng,<br>[Chữ ký]</span></p>`,
  },
  {
    name: "Thông báo kiểm tra bảng lương tháng",
    object: "Hồ sơ nhân sự",
    topic: "Thông báo",
    subject: "Anh em vào check Payslip nhé",
    html: notice(
      "month",
      'Thông báo kiểm tra <span style="color:#cc2021">bảng lương</span> tháng [tháng/năm]',
      "{code} – {name}",
      "Bảng lương tháng [tháng/năm] đã có trên Helios Office. Bạn vui lòng đối chiếu các khoản trong kỳ với bảng công và những điều chỉnh đã được xác nhận.",
    ),
  },
];
