<#import "hoffice.ftl" as hoff>
<#assign confirming = actionUri?has_content && requiredActions?? && requiredActions?seq_contains("UPDATE_PASSWORD")>
<#assign updated = !actionUri?has_content && (!pageRedirectUri?has_content || pageRedirectUri == properties.hofficeLogin) && message?? && message.type == "success" &&
  (message.summary == msg("accountUpdatedMessage") || message.summary == msg("accountPasswordUpdatedMessage"))>
<#if confirming>
  <@hoff.card title="Đặt lại mật khẩu">
    <p class="login-card-intro">Bạn đã yêu cầu đặt lại mật khẩu HOffice. Chọn Tiếp tục để tạo mật khẩu mới.</p>
    <#if requiredActions?size gt 1>
      <ul><#list requiredActions as action><li>${msg("requiredAction." + action)}</li></#list></ul>
    </#if>
    <#if !skipLink??><a class="login-submit" href="${actionUri}">Tiếp tục</a></#if>
  </@hoff.card>
<#elseif updated>
  <@hoff.card title="Cập nhật thành công" done=true>
    <p class="login-notice" role="status">${message.summary} Bạn sẽ được chuyển về trang đăng nhập HOffice sau 3 giây.</p>
  </@hoff.card>
<#else>
  <@hoff.card title="Thông báo">
    <#if message??><p class="login-card-intro">${message.summary}</p></#if>
    <#if requiredActions??>
      <ul><#list requiredActions as action><li>${msg("requiredAction." + action)}</li></#list></ul>
    </#if>
    <#if !skipLink??>
      <#if pageRedirectUri?has_content><a class="login-submit" href="${pageRedirectUri}">Về ứng dụng</a>
      <#elseif actionUri?has_content><a class="login-submit" href="${actionUri}">Tiếp tục</a>
      <#elseif (client.baseUrl)?has_content><a class="login-submit" href="${client.baseUrl}">Về ứng dụng</a></#if>
    </#if>
  </@hoff.card>
</#if>
