"use client";
import { Fragment, useId, useRef, useState, type ReactNode } from "react";
import { useFloatingMenu, FormCheckbox } from "@/components/ui/form-controls";
import { CaretDown, Eye, LinkSimple, MagnifyingGlass, X } from "@/lib/icons";
import { mailAction } from "./mail-actions";
import { paths, type Sender, type Accounts, type Option } from "./mail-types";
import type { Card } from "./mail-library";
import { MailEditor } from "./mail-editor";
import css from "./mail.module.css";

export function Modal({
  title,
  close,
  children,
  small = false,
  headerAction,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  small?: boolean;
  headerAction?: ReactNode;
}) {
  return (
    <dialog
      className={css.dialog}
      data-small={small}
      aria-label={title}
      ref={(node) => {
        if (node && !node.open) node.showModal();
      }}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        {title}
        {headerAction}
        <button type="button" aria-label="Đóng" onClick={close}>
          <X size={19} />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function Alert({ text, close }: { text: string; close: () => void }) {
  return (
    <Modal title="Thông báo" close={close} small>
      <ul>
        {text.split("\n").map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </Modal>
  );
}
export function Field({
  label,
  value,
  set,
  required = false,
  disabled = false,
  type = "text",
  placeholder,
  inputRef,
  children,
}: {
  label: string;
  value: string;
  set: (s: string) => void;
  required?: boolean;
  disabled?: boolean;
  type?: string;
  placeholder?: string;
  inputRef?: React.Ref<HTMLInputElement>;
  children?: ReactNode;
}) {
  return (
    <div className={css.field} data-filled={!!value} data-disabled={disabled}>
      <input
        ref={inputRef}
        aria-label={label}
        autoComplete={type === "password" ? "new-password" : "off"}
        aria-required={required}
        disabled={disabled}
        value={value}
        onChange={(e) => set(e.target.value)}
        type={type}
        placeholder={placeholder}
      />
      <span>
        {label}
        {required && <b> *</b>}
      </span>
      {children}
    </div>
  );
}
export function Select({
  label,
  value,
  set,
  options,
  disabled = false,
  required = false,
  groups = {},
  clearable = false,
  placeholder,
  searchIcon = false,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  options: string[];
  disabled?: boolean;
  required?: boolean;
  groups?: Record<string, string>;
  clearable?: boolean;
  placeholder?: string;
  searchIcon?: boolean;
}) {
  const id = useId(),
    anchor = useRef<HTMLDivElement>(null),
    menu = useRef<HTMLDivElement>(null),
    input = useRef<HTMLInputElement>(null);
  const [open, toggle] = useState(false),
    [search, filter] = useState(""),
    [index, focus] = useState(-1);
  const normal = (s: string) =>
    s
      .toLocaleLowerCase("vi")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replaceAll("đ", "d");
  const choices = options.filter((v) => normal(v + " " + (groups[v] || "")).includes(normal(search.trim())));
  const groupCount = new Set(choices.map((v) => groups[v]).filter(Boolean)).size;
  const size = choices.length * 40 + groupCount * 42 + (groupCount ? 32 : 30);
  const hint = label === "Đối tượng" ? "Tất cả" : label === "Chủ đề" ? "Sinh nhật, giới thiệu,..." : "";
  useFloatingMenu(
    open,
    anchor,
    menu,
    label === "Nhà cung cấp" ? 191 : undefined,
    Math.max(66, Math.min(groupCount ? 450 : 390, size)),
    { margin: 5, gap: 8 },
  );
  function close() {
    toggle(false);
    filter("");
    focus(-1);
  }
  function choose(next: string) {
    set(next);
    close();
    input.current?.focus();
  }
  function move(next: number) {
    if (!choices.length) return;
    const i = (next + choices.length) % choices.length;
    focus(i);
    menu.current?.querySelectorAll<HTMLElement>("[role=option]")[i]?.scrollIntoView({ block: "nearest" });
  }
  return (
    <div
      className={css.select}
      data-filled={!!value}
      data-disabled={disabled}
      ref={anchor}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close();
      }}
    >
      <div className="form-control">
        <input
          ref={input}
          role="combobox"
          aria-label={label}
          aria-required={required}
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          aria-activedescendant={open && index >= 0 ? id + "-" + index : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          disabled={disabled}
          value={open ? search : value}
          placeholder={open ? value || placeholder || hint : placeholder || ""}
          onClick={() => {
            if (!open) toggle(true);
          }}
          onChange={(e) => {
            toggle(true);
            filter(e.target.value);
            focus(-1);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              close();
            }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              toggle(true);
              move(
                index < 0 ? (e.key === "ArrowDown" ? 0 : choices.length - 1) : index + (e.key === "ArrowDown" ? 1 : -1),
              );
            }
            if (e.key === "Enter") {
              e.preventDefault();
              if (!open) toggle(true);
              else if (choices[index] || choices[0]) choose(choices[index] || choices[0]);
            }
          }}
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          aria-label={clearable && value ? "Xóa hết " + label : (open ? "Đóng " : "Mở ") + label}
          title={clearable && value ? "Xóa hết" : undefined}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            input.current?.focus();
            if (clearable && value) {
              choose("");
              return;
            }
            if (open) close();
            else toggle(true);
          }}
        >
          {(clearable && value) || (!clearable && open) ? (
            <X size={16} />
          ) : searchIcon ? (
            <MagnifyingGlass size={18} />
          ) : (
            <CaretDown size={16} />
          )}
        </button>
      </div>
      <span>
        {label}
        {required && <b> *</b>}
      </span>
      {open && (
        <div
          className={css.options}
          role="listbox"
          data-grouped={groupCount > 0}
          aria-label={label}
          ref={menu}
          id={id}
          onMouseDown={(e) => e.preventDefault()}
        >
          {choices.map((v, i) => (
            <Fragment key={v}>
              {groups[v] && groups[v] !== groups[choices[i - 1]] && <div role="presentation">{groups[v]}</div>}
              <button
                type="button"
                role="option"
                id={id + "-" + i}
                tabIndex={-1}
                aria-selected={value === v}
                data-active={index === i}
                onClick={() => choose(v)}
              >
                {v}
              </button>
            </Fragment>
          ))}
          {!choices.length && <p>Không tìm thấy kết quả nào</p>}
        </div>
      )}
    </div>
  );
}
export function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className={css.section} open>
      <summary>
        <CaretDown size={15} />
        {label}
      </summary>
      {children}
    </details>
  );
}
function Grants({ options, ids, set }: { options: Option[]; ids: string[]; set: (v: string[]) => void }) {
  const [open, toggle] = useState(false),
    [query, search] = useState(""),
    [groups, group] = useState(false);
  const list = options.filter(
    (o) =>
      (!groups || o.id.startsWith("group:")) &&
      [o.name, o.detail, o.email].join(" ").toLowerCase().includes(query.toLowerCase()),
  );
  const flip = (id: string) => set(ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]);
  return (
    <div
      className={css.grants}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) toggle(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") toggle(false);
      }}
    >
      <div className={css.chips}>
        {ids.map((id) => (
          <button key={id} onClick={() => flip(id)}>
            {options.find((o) => o.id === id)?.name || "Không còn hoạt động"} <X size={12} />
          </button>
        ))}
        <input
          aria-label="Cấp quyền sử dụng cho"
          onFocus={() => toggle(true)}
          onClick={() => toggle(true)}
          placeholder={open ? "Phòng ban, vị trí, người dùng,..." : ids.length ? "" : "Cấp quyền sử dụng cho"}
          value={query}
          onChange={(e) => {
            search(e.target.value);
            toggle(true);
          }}
        />
        <button aria-label="Tìm kiếm" onClick={() => toggle(!open)}>
          <MagnifyingGlass size={19} />
        </button>
        {(ids.length > 0 || open) && <span>Cấp quyền sử dụng cho</span>}
      </div>
      {open && (
        <div className={css.directory}>
          <nav>
            <button data-current={!groups} onClick={() => group(false)}>
              Tất cả
            </button>
            <button data-current={groups} onClick={() => group(true)}>
              Nhóm người dùng ({options.filter((o) => o.id.startsWith("group:")).length})
            </button>
          </nav>
          {list.map((o) => (
            <button key={o.id} role="checkbox" aria-checked={ids.includes(o.id)} onClick={() => flip(o.id)}>
              <i>{ids.includes(o.id) ? "✓" : o.name[0]}</i>
              <span>
                {o.name}
                <small>
                  {o.detail ||
                    ({ dept: "Phòng ban", position: "Vị trí", group: "Nhóm người dùng" } as Record<string, string>)[
                      o.id.split(":")[0]
                    ]}
                </small>
              </span>
            </button>
          ))}
          {!list.length && <p>Không tìm thấy kết quả nào</p>}
        </div>
      )}
    </div>
  );
}
const ms = "Office365 (OAuth 2.0)",
  builtin = "Helios Office";
export function accountPayload(row: Sender) {
  const dto = { ...row };
  delete dto.passwordSet;
  delete dto.connected;
  return { ...dto, fromName: dto.fromName.trim(), fromEmail: dto.fromEmail.trim(), username: dto.username.trim() };
}
export function SenderEditor({
  data,
  source,
  copy,
  microsoft,
}: {
  data: Accounts;
  source?: Sender;
  copy: boolean;
  microsoft: boolean;
}) {
  const [row, set] = useState<Sender>(() =>
    source
      ? {
          ...source,
          ...(copy ? { id: undefined, passwordSet: false, connected: false, system: false } : {}),
          password: "",
        }
      : {
          provider: microsoft ? ms : builtin,
          system: false,
          basic: false,
          anonymous: false,
          fromName: microsoft ? "" : builtin,
          fromEmail: microsoft ? "" : data.relay,
          host: "",
          port: 0,
          security: "none",
          username: "",
          grants: [],
        },
  );
  const [visible, show] = useState(false),
    [error, notify] = useState(""),
    [busy, wait] = useState(false),
    [done, finish] = useState(false);
  const change = (patch: Partial<Sender>) => set((v) => ({ ...v, ...patch }));
  const custom = row.provider === "Khác",
    managed = row.provider === builtin,
    oauth = row.provider === ms;
  const choose = (provider: string) => {
    if (provider === row.provider) return;
    const [host, port, security] = data.providers[provider];
    change({
      provider,
      host,
      port,
      security,
      anonymous: false,
      username: "",
      password: "",
      passwordSet: false,
      connected: false,
      fromName: provider === builtin ? builtin : managed ? "" : row.fromName,
      fromEmail: provider === builtin ? data.relay : managed ? "" : row.fromEmail,
    });
  };
  const act = async (action: "save" | "verify" | "oauth") => {
    const errors: string[] = [];
    if (managed && !data.relay)
      errors.push("Helios chưa cấu hình máy chủ gửi mặc định. Vui lòng chọn nhà cung cấp khác.");
    if (!row.fromName.trim()) errors.push("Tên gửi đi chưa nhập");
    if (!managed && !row.fromEmail.trim()) errors.push("Email gửi đi chưa nhập");
    else if (!managed && !/^\S+@[^\s@]+\.\S+$/.test(row.fromEmail.trim())) errors.push("Email gửi đi không hợp lệ");
    if (custom && !row.host.trim()) errors.push("Host chưa nhập");
    if (custom && !row.port) errors.push("Port chưa nhập");
    if (errors.length) return notify(errors.join("\n"));
    wait(true);
    try {
      const res = await mailAction(action, action === "oauth" ? { id: row.id } : accountPayload(row));
      if (!res.ok) return notify(res.message);
      if (res.url) {
        location.assign(res.url);
        return;
      }
      if (action === "verify") return notify("Kết nối thành công");
      if (res.warning) {
        finish(true);
        return notify(res.warning);
      }
      location.assign(paths.mail);
    } finally {
      wait(false);
    }
  };
  return (
    <main className={css.main}>
      <div className={css.tabs}>Cấu hình email gửi</div>
      <div className={css.formBody}>
        <div className={css.sheet}>
          <div className={css.narrow}>
            <Section label="Thông tin tài khoản">
              <div className={css.pair}>
                <Select
                  label="Nhà cung cấp"
                  value={row.provider}
                  options={Object.keys(data.providers)}
                  set={choose}
                  required
                />
                <Field
                  label="Tên gửi đi"
                  value={row.fromName}
                  set={(fromName) => change({ fromName })}
                  required
                  disabled={managed}
                />
              </div>
              {(row.provider === "Outlook" || row.provider === "Office365") && (
                <small>
                  Microsoft có thể từ chối đăng nhập bằng mật khẩu. Chọn Office365 (OAuth 2.0) để kết nối bằng tài khoản
                  Microsoft.
                </small>
              )}
              {managed && !data.relay && (
                <small>
                  Chưa thiết lập máy chủ gửi mặc định. Chọn nhà cung cấp email của bạn hoặc chọn Khác để nhập SMTP.
                </small>
              )}
              <FormCheckbox
                label="Email hệ thống"
                checked={row.system}
                onChange={(e) => change({ system: e.target.checked })}
              />
              {row.system && data.accounts.some((a) => a.system && a.id !== row.id) && (
                <small>Tài khoản này sẽ thay thế email hệ thống đang dùng.</small>
              )}
              <Grants options={data.options} ids={row.grants} set={(grants) => change({ grants })} />
              <Field
                label="Email gửi đi"
                value={row.fromEmail}
                set={(fromEmail) => change({ fromEmail })}
                required
                disabled={managed}
              />
              {!oauth && (
                <div className={css.triple}>
                  <Select
                    label="Phương thức"
                    options={["ssl", "tls", "Khác"]}
                    value={
                      managed || row.security === "starttls" ? "tls" : row.security === "none" ? "Khác" : row.security
                    }
                    set={(v) => change({ security: v === "tls" ? "starttls" : v === "Khác" ? "none" : v })}
                    disabled={!custom}
                  />
                  <Field
                    label="Port"
                    required
                    value={managed ? "**" : row.port ? String(row.port) : ""}
                    disabled={!custom}
                    set={(v) => change({ port: Number(v.replace(/\D/g, "").slice(0, 5)) })}
                  />
                  <Field
                    label="Host"
                    required
                    value={managed ? "**********" : row.host}
                    set={(host) => change({ host })}
                    disabled={!custom}
                  />
                </div>
              )}
              <FormCheckbox
                label="Gửi email với nội dung cơ bản"
                checked={row.basic}
                onChange={(e) => change({ basic: e.target.checked })}
              />
              {custom && (
                <FormCheckbox
                  label="Bỏ qua xác thực"
                  checked={row.anonymous}
                  onChange={(e) => change({ anonymous: e.target.checked })}
                />
              )}
            </Section>
            <Section label="Thông tin kết nối">
              <div className={css.connection}>
                {oauth ? (
                  <>
                    <button
                      className={css.light}
                      disabled={
                        !row.id || !data.oauth || busy || row.fromEmail !== source?.fromEmail || source.provider !== ms
                      }
                      onClick={() => act("oauth")}
                    >
                      <LinkSimple />
                      {row.connected ? "Kết nối lại Microsoft" : "Kết nối Microsoft"}
                    </button>
                    <small>
                      {!row.id
                        ? "Lưu tài khoản trước, sau đó mở lại màn sửa để kết nối Microsoft"
                        : !data.oauth
                          ? "Helios chưa cấu hình ứng dụng Microsoft."
                          : row.connected
                            ? "Đã kết nối Microsoft"
                            : "Chưa kết nối Microsoft"}
                    </small>
                  </>
                ) : (
                  <>
                    <Field
                      label="Tài khoản"
                      value={managed ? "**********" : row.username}
                      set={(username) => change({ username })}
                      disabled={managed || row.anonymous}
                    />
                    <Field
                      label="Mật khẩu"
                      type={visible ? "text" : "password"}
                      placeholder={row.passwordSet ? "Để trống để giữ mật khẩu hiện tại" : ""}
                      value={managed ? "**********" : row.password || ""}
                      set={(password) => change({ password })}
                      disabled={managed || row.anonymous}
                    >
                      <button
                        aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                        disabled={managed || row.anonymous}
                        onClick={() => show(!visible)}
                      >
                        <Eye size={16} />
                      </button>
                    </Field>
                  </>
                )}
                {!managed && (
                  <button
                    disabled={busy || (oauth && !row.connected)}
                    className={css.light}
                    onClick={() => act("verify")}
                  >
                    <LinkSimple size={16} />
                    Kiểm tra kết nối
                  </button>
                )}
              </div>
            </Section>
          </div>
        </div>
      </div>
      <footer className={css.footer}>
        <button className={css.primary} disabled={busy || done} onClick={() => act("save")}>
          Cập nhật
        </button>
        <a className={css.light} href={paths.mail}>
          Hủy bỏ
        </a>
      </footer>
      {error && <Alert text={error} close={() => (done ? location.assign(paths.mail) : notify(""))} />}
    </main>
  );
}
export function Composer({
  value,
  set,
  object,
  label = "Nội dung",
  onTemplate,
}: {
  onTemplate?: (item: Card) => void;
  object?: string;
  value: string;
  set: (s: string) => void;
  label?: string;
}) {
  return (
    <div className={css.compose}>
      <MailEditor onTemplate={onTemplate} value={value} set={set} object={object} />
      <span>{label}</span>
    </div>
  );
}
