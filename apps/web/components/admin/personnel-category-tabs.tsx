"use client";

import {useEffect,useRef} from "react";
import type {Route} from "next";
import Link from "next/link";
import type {CategoryKind} from "@/lib/personnel-category-types";
import {CATEGORIES,CATEGORY_ORDER} from "./personnel-category-config";
import css from "./minimum-wage-regions.module.css";

// HR-24/HR-40: Trial shows the Cài đặt hồ sơ catalogs as tabs on one page; only built ones are linked.
export function PersonnelCategoryTabs({active}:{active:CategoryKind}){
 const nav=useRef<HTMLElement>(null);
 // On phones the tabs scroll sideways: bring the open one into view without moving the page.
 useEffect(()=>{
  const list=nav.current,current=list?.querySelector<HTMLElement>("[aria-current]");
  if(list&&current)list.scrollLeft=current.offsetLeft-list.offsetLeft-(list.clientWidth-current.offsetWidth)/2;
 },[active]);
 return <nav ref={nav} className={css.tabs} aria-label="Danh mục hồ sơ nhân sự">{CATEGORY_ORDER.map(kind=><Link key={kind} href={CATEGORIES[kind].href as Route} className={kind===active?css.tab:css.tabLink} aria-current={kind===active?"page":undefined}>{CATEGORIES[kind].tab}</Link>)}</nav>;
}
