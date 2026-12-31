import type {ReactNode} from "react";
import {getCurrentSessionUserOrSignOut} from "@/lib/auth-user";
import {REQUEST_WORKFLOW_LIST} from "@/lib/approval-workflow-scope";
import {ProfileMenu} from "./profile-menu";
import {Bell,BookmarkSimple,CaretDown,CaretLeft,ChatCircle,GearSix,House,MagnifyingGlass} from "@/lib/icons";
import {REQUEST_REASON_TABS,type RequestReasonTab} from "./request-reason-tabs";
import {PhoneSearch} from "@/components/ui/phone-search";
import css from "./employment-reasons.module.css";

export async function RequestReasonSettingsShell({children,search="",tab}:{tab?:RequestReasonTab;children:ReactNode;search?:string}){
 const session=await getCurrentSessionUserOrSignOut(),account=session?.account;
 const name=account?.displayName??session?.name??"Người dùng";
 const navigation=<nav className="personnel-settings-nav" aria-label="Cài đặt đơn từ"><section><h2><GearSix size={18}/><span>Cài đặt chung</span><CaretDown size={16}/></h2><div>{account?.adminRole==="system_admin"&&<a href="/user/requests/settings/general" className={tab?undefined:"is-current"} aria-current={tab?undefined:"page"}>Cài đặt chung</a>}<a href="/user/requests/settings/leave-types" className={tab?"is-current":undefined} aria-current={tab?"page":undefined}>Danh mục</a><a href={REQUEST_WORKFLOW_LIST}>Quy trình duyệt</a></div></section></nav>;
 return <div className={`personnel-settings-shell ${css.shell}`}>
  <aside className="personnel-settings-sidebar"><a className="personnel-settings-back" href="/user/requests"><CaretLeft size={17}/>Quay lại phân hệ</a>{navigation}</aside>
  <div className="personnel-settings-workspace"><header className="personnel-settings-topbar">
   <details className={css.mobileNavigation}><summary aria-label="Mở menu cài đặt đơn từ"><GearSix size={18}/></summary>{navigation}</details>
   <h1>Đơn từ</h1>
   {tab?<PhoneSearch><form className="personnel-settings-search" action={REQUEST_REASON_TABS[tab].href} role="search"><MagnifyingGlass size={17}/><input type="search" name="q" defaultValue={search} maxLength={200} placeholder="Tìm kiếm" aria-label={REQUEST_REASON_TABS[tab].search}/></form></PhoneSearch>:<span/>}
   <nav className="personnel-settings-top-actions" aria-label="Truy cập nhanh"><span className="personnel-settings-brand" aria-hidden="true">Λ</span><button className="icon-button" type="button" aria-label="Bài đã lưu"><BookmarkSimple size={18}/></button><a className="icon-button" href="/user" aria-label="Trang chủ"><House size={18}/></a><button className="icon-button" type="button" aria-label="Tin nhắn"><ChatCircle size={18}/></button><button className="icon-button" type="button" aria-label="Thông báo"><Bell size={18}/></button><ProfileMenu canOpenAdminSettings={account?.adminRole==="system_admin"} user={{name,status:account?.accountStatus??"",avatar:name.split(/\s+/).slice(-2).map(part=>part[0]).join("").toUpperCase(),title:account?.adminRole==="system_admin"?"Admin hệ thống":"Nhân sự",department:account?.email??session?.email??""}}/></nav>
  </header><main className="personnel-settings-main">{children}</main></div>
 </div>;
}
