<#ftl output_format="HTML">
<!doctype html>
<html lang="vi">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Kích hoạt tài khoản HOffice</title></head>
<body style="margin:0;background:#f4f4fc;color:#1d232e;font:15px/1.6 Arial,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;background:#fff;border-radius:12px;border-top:4px solid #6b5cff">
      <tr><td style="padding:30px 28px">
        <strong style="color:#f15a24;font-size:24px">H<span style="color:#555e69">Office</span></strong>
        <h1 style="font-size:23px;line-height:1.3;margin:22px 0 12px">Chào mừng bạn đến với HOffice!</h1>
        <p>Bạn đã được cấp tài khoản HOffice.<br>Tên đăng nhập: <strong style="overflow-wrap:anywhere">${user.username}</strong></p>
        <p style="margin:24px 0"><a href="${link}" style="display:inline-block;padding:13px 24px;border-radius:8px;background:#5e50eb;color:#fff;font-weight:bold;text-decoration:none">Thiết lập mật khẩu lần đầu</a></p>
        <p>Liên kết có hiệu lực trong <strong><#if linkExpiration == 0>dưới một phút<#else>${linkExpirationFormatter(linkExpiration)}</#if></strong>. Vui lòng không chia sẻ liên kết này.</p>
        <p>Sau khi tạo mật khẩu, hãy dùng tên đăng nhập ở trên để đăng nhập tại <a href="${loginUrl}" style="color:#5045cf;overflow-wrap:anywhere">${loginUrl}</a>.</p>
        <p style="font-size:13px;color:#59606c;border-top:1px solid #e5e6eb;padding-top:16px;margin-bottom:0">Nếu bạn nhận nhầm thư, vui lòng liên hệ quản trị viên và không mở liên kết.</p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>
