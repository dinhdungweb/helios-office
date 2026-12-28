for (const button of document.querySelectorAll(".login-field button[aria-controls]")) {
  const input = document.getElementById(button.getAttribute("aria-controls"));
  button.hidden = false;
  button.addEventListener("click", () => {
    const visible = input.type === "password";
    input.type = visible ? "text" : "password";
    button.setAttribute("aria-pressed", String(visible));
    button.setAttribute("aria-label", visible ? "Ẩn mật khẩu" : "Hiện mật khẩu");
  });
  input.addEventListener("invalid", () => input.setCustomValidity("Vui lòng nhập mật khẩu."));
  input.addEventListener("input", () => input.setCustomValidity(""));
}
