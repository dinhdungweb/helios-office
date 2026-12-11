import test from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_TEMPLATE_MENU,validTemplateMenu} from "./attendance-template-menu.ts";
test("template action preferences accept reordered/hidden groups without granting an action",()=>{
 assert.equal(validTemplateMenu(DEFAULT_TEMPLATE_MENU),true);
 assert.equal(validTemplateMenu([["detail"],[],["keywords","report"]]),true);
 assert.equal(validTemplateMenu([]),true);
 for(const value of [[["edit","edit"]],[["delete"]],[["__proto__"]],Array.from({length:9},()=>[]),null,"edit"])assert.equal(validTemplateMenu(value),false);
});
