import test from "node:test";
import assert from "node:assert/strict";
import {companyViewLabel,DEFAULT_TEMPLATE_MENU,validTemplateMenu} from "./attendance-template-menu.ts";
test("template action preferences accept reordered/hidden groups without granting an action",()=>{
 assert.equal(validTemplateMenu(DEFAULT_TEMPLATE_MENU),true);
 assert.equal(validTemplateMenu([["detail"],[],["keywords","report"]]),true);
 assert.equal(validTemplateMenu([]),true);
 for(const value of [[["edit","edit"]],[["delete"]],[["__proto__"]],Array.from({length:9},()=>[]),null,"edit"])assert.equal(validTemplateMenu(value),false);
});

test("the built-in company view is distinguished from an identically named saved board", () => {
  const name = "Bảng công toàn bộ công ty";
  assert.equal(companyViewLabel([]), name);
  assert.equal(companyViewLabel([{ name: "Bảng công tháng" }]), name);
  const boards = [{ name: "QA" }, { name }];
  assert.equal(companyViewLabel(boards), name + " (mặc định)");
  assert.equal(boards[1].name, name);
  assert.equal(companyViewLabel([{ name: " BẢNG  CÔNG TOÀN BỘ CÔNG TY ".normalize("NFD") }]), name + " (mặc định)");
});
