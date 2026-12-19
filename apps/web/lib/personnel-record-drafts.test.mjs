import assert from "node:assert/strict";
import { test } from "node:test";
import { bankVersions, makePersonnelRecordDrafts, newRecordRow, personnelRecordPlan, validatePersonnelRecords } from "./personnel-record-drafts.ts";

const masked = { value: null, masked: "•••• 1234" };
const version = { id: "account-1", updatedAt: "2026-12-19T11:00:00.000Z" };
const records = {
  permissions: { canView: true, canManage: true, canViewSensitive: false, canManageSensitive: true },
  identity: { taxCode: masked, socialInsuranceNumber: masked, documents: [
    { id: "id-1", kind: "national_id", number: masked, issuedPlace: "HN" }
  ] },
  bankAccounts: [{ ...version, accountNumber: masked, bankName: "BIDV", accountName: "QA TEST", isPrimary: true }],
  relatives: [{ id: "family-1", fullName: "QA child", identityNumber: masked, taxCode: masked, note: "Ngày cấp CCCD: 2012-02-21; Nơi cấp CCCD: HN; Ghi chú cũ" }],
  qualifications: [
    { id: "degree-1", kind: "education", name: "Cử nhân", note: "Hình thức đào tạo: Từ xa" },
    { id: "cert-1", kind: "certificate", name: "QA", number: "A", note: "Phiên bản: 1; Lần phát hành: 3; Khác" }
  ],
  experiences: []
};
const empty = { writes: [], uploads: [], deletes: [] };
function change(row, data) { row.values = { ...row.values, ...data }; }

test("HR-04 untouched, collapsed, or unauthorized personal records cause no writes", () => {
  const drafts = makePersonnelRecordDrafts(records);
  assert.equal(drafts.education[0].values.mode, "Từ xa");
  assert.equal(drafts.certificate[0].values.issueRound, "3");
  assert.equal(drafts.family[0].values.identityIssuedPlace, "HN");
  assert.equal(drafts.family[0].values.note, "Ghi chú cũ");
  assert.deepEqual(personnelRecordPlan(records, drafts), empty);
  change(drafts.tax[0], { taxCode: "987654" });
  change(drafts.experience[0], { company: "QA" });
  drafts.bank[0].removed = true;
  assert.deepEqual(personnelRecordPlan({ ...records, permissions: { canView: true } }, drafts), empty);
  assert.deepEqual(personnelRecordPlan(null, drafts), empty);
});

test("HR-04 masks are never sent, sensitive numbers and certificate metadata are retained", () => {
  const drafts = makePersonnelRecordDrafts(records);
  change(drafts.national_id[0], { issuedPlace: "HCM" });
  change(drafts.family[0], { identityIssuedPlace: "HCM" });
  change(drafts.bank[0], { bankBranch: "HCM" });
  change(drafts.certificate[0], { issueRound: "4" });
  const { writes } = personnelRecordPlan(records, drafts);
  assert.deepEqual(writes.map(row => row.body), [
    { issuedPlace: "HCM" },
    { expectedVersions: [version], accounts: [{ accountName: "QA TEST", bankBranch: "HCM", bankName: "BIDV", id: "account-1", isPrimary: true }] },
    { note: "Ngày cấp CCCD: 2012-02-21; Nơi cấp CCCD: HCM; Ghi chú cũ" },
    { note: "Phiên bản: 1; Lần phát hành: 4; Khác" }
  ]);
  assert.doesNotMatch(JSON.stringify(writes), /1234/);
});

test("HR-04 independent operations for new and explicitly removed entries only", () => {
  const drafts = makePersonnelRecordDrafts(records);
  drafts.certificate.push(newRecordRow("second"));
  change(drafts.certificate[1], { number: "CC30", version: "3", institution: "QA" });
  drafts.education[0].removed = true;
  drafts.bank[0].removed = true;
  drafts.work_permit[0].removed = true;
  assert.deepEqual(personnelRecordPlan(records, drafts), {
    writes: [
      { resource: "bank-accounts", method: "PUT", body: { accounts: [], expectedVersions: [version] } },
      { resource: "qualifications", method: "POST", itemId: undefined, body: { kind: "certificate", name: "CC30", number: "CC30", note: "Phiên bản: 3", institution: "QA" } }
    ],
    deletes: [{ resource: "qualifications", method: "DELETE", itemId: "degree-1" }], uploads: []
  });
});

test("HR-04 validates dependent dates, bank details, identity numbers and uploads before sending", () => {
  const drafts = makePersonnelRecordDrafts(records);
  change(drafts.family[0], { isDependent: "yes" });
  assert.match(validatePersonnelRecords(records, drafts), /ngày bắt đầu/);
  change(drafts.family[0], { dependentFrom: "2026-01-01", dependentTo: "2025-01-01" });
  assert.match(validatePersonnelRecords(records, drafts), /ngày kết thúc/);
  change(drafts.family[0], { dependentTo: "" });
  drafts.bank.push(newRecordRow("bank-2"));
  change(drafts.bank[1], { bankName: "VCB", accountName: "QA" });
  assert.match(validatePersonnelRecords(records, drafts), /Số tài khoản/);
  change(drafts.bank[1], { accountNumber: "23456789" });
  change(drafts.visa[0], { issuedDate: "2026-12-15" });
  assert.match(validatePersonnelRecords(records, drafts), /số giấy tờ/);
  change(drafts.visa[0], { number: "QA-1234" });
  drafts.passport[0].files.passportImage = new File(["x"], "qa.pdf", { type: "application/pdf" });
  assert.match(validatePersonnelRecords(records, drafts), /JPG/);
  drafts.passport[0].files.passportImage = new File(["x"], "qa.png", { type: "image/png" });
  // The image now belongs to the passport row. Never save it as an unrelated document.
  assert.match(validatePersonnelRecords(records, drafts), /số giấy tờ cho hộ chiếu/);
  change(drafts.passport[0], {number: "QA-PASSPORT"});
  assert.equal(validatePersonnelRecords(records, drafts), null);
  const {uploads,writes} = personnelRecordPlan(records, drafts);
  assert.equal(uploads.length, 1);
  assert.equal(uploads[0].body, writes.find(item=>item.body?.kind==="passport").body);
});

test("HR-04 clearing protected numbers requires explicit consent, clearing a new value produces no deletion", () => {
  const existing = { value: "QA123456", masked: "•••• 3456" };
  const visible = { ...records, permissions: { ...records.permissions, canViewSensitive: true },
    identity: { ...records.identity, taxCode: existing } };
  const drafts = makePersonnelRecordDrafts(visible);
  change(drafts.passport[0], { number: "QA123456" });
  change(drafts.passport[0], { number: "" });
  change(drafts.tax[0], { socialInsuranceNumber: "QA123456" });
  change(drafts.tax[0], { socialInsuranceNumber: "" });
  assert.deepEqual(personnelRecordPlan(visible, drafts), empty);
  change(drafts.tax[0], { taxCode: "" });
  assert.match(validatePersonnelRecords(visible, drafts), /xác nhận/);
  drafts.tax[0].cleared = { taxCode: true };
  assert.deepEqual(personnelRecordPlan(visible, drafts).writes, [{ method: "PUT", resource: "tax-insurance", body: { taxCode: null }}]);
});

test("HR-04 bank PUT sends the original snapshot, including removed accounts but excluding new rows", () => {
  const drafts = makePersonnelRecordDrafts(records);
  drafts.bank[0].removed = true;
  drafts.bank.push(newRecordRow("new-bank"));
  change(drafts.bank[1], { bankName: "VCB", accountName: "QA", accountNumber: "88888888" });
  const rerendered = { ...records, bankAccounts: [{ ...records.bankAccounts[0], updatedAt: "2026-12-19T11:00:01.000Z" }] };
  const { writes } = personnelRecordPlan(rerendered, drafts);
  assert.deepEqual(writes[0].body.expectedVersions, [version]);
  assert.equal(writes[0].body.accounts.length, 1);
  assert.equal(writes[0].body.accounts[0].accountNumber, "88888888");
  assert.deepEqual(bankVersions(records.bankAccounts), [version]);
});

test("HR-04 distinguishes first account from a stale or unversioned bank record", () => {
  const first = makePersonnelRecordDrafts({ ...records, bankAccounts: [] });
  change(first.bank[0], { bankName: "VCB", accountName: "QA", accountNumber: "88888888" });
  assert.deepEqual(personnelRecordPlan(records, first).writes[0].body.expectedVersions, []);
  const legacy = makePersonnelRecordDrafts({ ...records, bankAccounts: [{ ...records.bankAccounts[0], updatedAt: undefined }] });
  assert.deepEqual(personnelRecordPlan(records, legacy), empty);
  legacy.bank[0].removed = true;
  assert.match(validatePersonnelRecords(records, legacy), /tải lại hồ sơ/);
  assert.equal(bankVersions([{ id: "account-1" }]), null);
});

test("HR-04 uploads bind to their own POST or PATCH even with identical names, masked fields and removed rows", () => {
  const drafts = makePersonnelRecordDrafts(records);
  const image = () => new File(["qa"], "qa.png", {type:"image/png"});
  drafts.national_id[0].files.identityFrontImage = image();
  drafts.family[0].files.identityFrontImage = image();
  drafts.family[0].files.identityBackImage = image();
  change(drafts.family[0], { permanentAddress: "A", temporaryAddress: "B", currentAddress: "C" });
  const second = newRecordRow("other");
  change(second, {fullName: "QA 02"});
  second.files.identityBackImage = image();
  drafts.family.push(second);
  const removed = newRecordRow("gone");
  removed.removed = true;
  removed.files.identityFrontImage = image();
  drafts.family.push(removed);
  drafts.certificate[0].files.certificateAttachment = image();
  const {uploads,writes} = personnelRecordPlan(records,drafts);
  assert.equal(uploads.length,5);
  uploads.forEach(({body, slot},index)=>{body[slot]="file-"+index;});
  assert.deepEqual(writes.map(row=>row.body), [
    {frontFileId:"file-0"},
    {permanentAddress:"A",temporaryAddress:"B",currentAddress:"C",frontFileId:"file-1",backFileId:"file-2"},
    {fullName:"QA 02",relation:"other",backFileId:"file-3"},
    {attachmentFileId:"file-4"}
  ]);
  assert.deepEqual(writes.map(row=>row.itemId),["id-1","family-1",undefined,"cert-1"]);
});

test("HR-04 only explicit removals detach existing files, leaving saved URLs and other slots intact", () => {
  const model = {...records, relatives:[{...records.relatives[0],frontFileId:"front",backFileId:"back"}],
    qualifications:[{...records.qualifications[1],attachmentFileId:"saved"}]};
  const drafts = makePersonnelRecordDrafts(model);
  assert.deepEqual(personnelRecordPlan(model,drafts),empty);
  change(drafts.family[0],{backFileId:""});
  change(drafts.certificate[0],{attachmentFileId:""});
  assert.deepEqual(personnelRecordPlan(model,drafts).writes.map(row=>row.body),[{backFileId:null},{attachmentFileId:null}]);
  assert.deepEqual(personnelRecordPlan({...model,permissions:{canView:true}},drafts),empty);
});
