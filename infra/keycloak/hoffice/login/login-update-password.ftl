<#import "hoffice.ftl" as hoff>
<#import "password-commons.ftl" as passwordCommons>
<#macro password id label>
  <div class="login-field">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
      <rect x="4" y="10" width="16" height="12" rx="3"/><path d="M7 10V7a5 5 0 0 1 10 0v3M12 14v4"/>
    </svg>
    <label class="login-field-label" for="${id}">${label} *</label>
    <input type="password" id="${id}" name="${id}" autocomplete="new-password" placeholder=" " required
      <#if message?? && message.type == "error">aria-invalid="true" aria-describedby="password-error"</#if>>
    <button type="button" hidden aria-controls="${id}" aria-label="Hiện mật khẩu" aria-pressed="false">
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
        <path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>
      </svg>
    </button>
  </div>
</#macro>
<@hoff.card title="Đổi mật khẩu">
  <p class="login-card-intro">Nhập mật khẩu mới cho tài khoản HOffice của bạn.</p>
  <form id="kc-passwd-update-form" action="${url.loginAction}" method="post">
    <#if message?? && message.type == "error">
      <p id="password-error" class="login-error" role="alert">${message.summary}</p>
    </#if>
    <@password id="password-new" label="Mật khẩu mới"/>
    <@password id="password-confirm" label="Nhập lại mật khẩu mới"/>
    <@passwordCommons.logoutOtherSessions/>
    <button class="login-submit" type="submit" name="login">Đổi mật khẩu</button>
    <#if isAppInitiatedAction??>
      <button type="submit" formnovalidate name="cancel-aia" value="true">Hủy bỏ</button>
    </#if>
  </form>
  <script defer src="${url.resourcesPath}/password.js"></script>
</@hoff.card>
