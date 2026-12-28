<#ftl output_format="plainText">
<#if !requiredActions?? || (requiredActions?size == 1 && requiredActions?seq_contains("UPDATE_PASSWORD"))>
Đặt lại mật khẩu HOffice

Mở liên kết dưới đây để tạo mật khẩu mới cho tài khoản HOffice của bạn.
<#else>
Cập nhật tài khoản HOffice

<#list requiredActions as action>
- ${msg("requiredAction." + action)}
</#list>
</#if>
${link}

Liên kết có hiệu lực trong <#if linkExpiration == 0>dưới một phút<#else>${linkExpirationFormatter(linkExpiration)}</#if>. Vui lòng không chia sẻ liên kết này.
Nếu bạn không yêu cầu thay đổi, hãy bỏ qua email này.
