<#macro card title done=false>
<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="referrer" content="no-referrer">
  <meta name="robots" content="noindex,nofollow">
  <title>${title} · HOffice</title>
  <link rel="stylesheet" href="${url.resourcesPath}/login.css">
  <link rel="stylesheet" href="${url.resourcesPath}/reset.css">
  <#if done><meta http-equiv="refresh" content="3;url=${properties.hofficeLogin}"></#if>
</head>
<body>
<main class="login-page">
  <section class="login-brand-panel" aria-label="HOffice">
    <div class="login-wave-field" aria-hidden="true"></div>
    <div class="login-brand-copy">
      <div class="login-brand-logo"><span>H</span><strong>Office</strong></div>
      <h1>Hơn cả một <span>GIẢI PHÁP QUẢN TRỊ</span></h1>
      <p>Làm việc mọi lúc, mọi nơi</p>
    </div>
    <div class="login-illustration" aria-hidden="true">
      <div class="login-books"><span></span><span></span><span></span></div>
      <div class="login-laptop">
        <div class="login-laptop-screen"><div class="login-dashboard-preview">
          <#list 1..6 as tile><span></span></#list>
        </div></div>
        <div class="login-laptop-base"></div>
      </div>
      <div class="login-plant"><span></span><span></span><span></span><span></span></div>
      <div class="login-note"></div>
    </div>
  </section>
  <section class="login-form-panel" aria-labelledby="heading">
    <div class="login-card">
      <header class="login-card-header"><h2 id="heading">${title}</h2></header>
      <#nested>
      <a class="login-back-link" href="${properties.hofficeLogin}">Về trang đăng nhập</a>
    </div>
  </section>
</main>
</body>
</html>
</#macro>
