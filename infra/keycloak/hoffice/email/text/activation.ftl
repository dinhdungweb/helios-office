<#ftl output_format="plainText">
Chào mừng bạn đến với HOffice!

Bạn đã được cấp tài khoản HOffice.
Tên đăng nhập: ${user.username}

Thiết lập mật khẩu lần đầu:
${link}

Liên kết có hiệu lực trong <#if linkExpiration == 0>dưới một phút<#else>${linkExpirationFormatter(linkExpiration)}</#if>. Vui lòng không chia sẻ liên kết này.

Sau khi tạo mật khẩu, hãy dùng tên đăng nhập ở trên để đăng nhập tại:
${loginUrl}

Nếu bạn nhận nhầm thư, vui lòng liên hệ quản trị viên và không mở liên kết.
