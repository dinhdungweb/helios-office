import type {ReactNode} from "react";
import {UserFrame} from "@/components/user/user-frame";
import {CaretLeft,GearSix} from "@/lib/icons";
import css from "./employee-fields.module.css";

export function EmployeeFieldWorkspace({children,title,quickCreateAction,search}:{children:ReactNode;title:ReactNode;quickCreateAction?:ReactNode;search?:ReactNode}){
 const navigation=<aside className={css.sidebar} data-mobile-nav><a className={css.back} href="/admin/settings"><CaretLeft size={17}/>Quay lại cài đặt</a><nav className={css.nav} aria-label="Tùy biến"><strong><GearSix size={18}/>Tùy biến</strong><a href="/admin/settings/customizer" aria-current="page"><GearSix size={18}/>Trường tùy chỉnh</a></nav></aside>;
 return <UserFrame activeModule="admin" title={title} moduleNavigation={navigation} quickCreateAction={quickCreateAction} search={search}>{children}</UserFrame>;
}
