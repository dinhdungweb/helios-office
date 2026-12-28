<#import "hoffice.ftl" as hoff>
<@hoff.card title="Không thể tiếp tục">
  <p class="login-error" role="alert">${(message.summary)!"Liên kết không còn hiệu lực."}</p>
  <#if traceId??><p>Mã hỗ trợ ${traceId}</p></#if>
  <a class="login-submit" href="${properties.hofficeLogin}/forgot-password">Yêu cầu liên kết mới</a>
</@hoff.card>
