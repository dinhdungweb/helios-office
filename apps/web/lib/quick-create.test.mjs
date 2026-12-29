import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getQuickCreateMenuKeys } from './quick-create.ts';

const account = (permissions = [], adminRole = 'none', accountStatus = 'active') => ({ effectivePermissionKeys: permissions, adminRole, accountStatus });
const admin = account([], 'system_admin');

test('CORE-29 requests never inherit personnel shortcuts when navigating between modules', () => {
  assert.deepEqual(getQuickCreateMenuKeys('personnel', admin), ['hcns-employees', 'hcns-contracts', 'hcns-decisions']);
  assert.deepEqual(getQuickCreateMenuKeys('requests', admin), ['requests']);
  assert.deepEqual(getQuickCreateMenuKeys('personnel', admin), ['hcns-employees', 'hcns-contracts', 'hcns-decisions']);
});
test('personal workspace offers requests independently of HR management rights', () => {
  assert.deepEqual(getQuickCreateMenuKeys('personal', admin), ['requests']);
  assert.deepEqual(getQuickCreateMenuKeys('requests', account()), ['requests']);
});
test('viewing profiles or administering accounts does not grant profile creation', () => {
  assert.deepEqual(getQuickCreateMenuKeys('personnel', account(['permission.hrm-contracts.view', 'system.accounts.manage'])), []);
});
test('contract managers only get the contract action', () => {
  assert.deepEqual(getQuickCreateMenuKeys('personnel', account(['permission.hrm-contracts.manage'])), ['hcns-contracts']);
});
test('HR managers retain all three distinct actions in reference order', () => {
  assert.deepEqual(getQuickCreateMenuKeys('personnel', account(['employees.department.manage'])), ['hcns-employees', 'hcns-contracts', 'hcns-decisions']);
});
test('attendance read rights cannot create shifts or machines', () => {
  assert.deepEqual(getQuickCreateMenuKeys('attendance', account(['permission.attendance.view'])), []);
  assert.deepEqual(getQuickCreateMenuKeys('attendance', account(['attendance.device.manage'])), ['attendance-machine']);
  assert.deepEqual(getQuickCreateMenuKeys('attendance', account(['permission.attendance-timesheets.manage'])), ['attendance-template', 'attendance-automatic', 'attendance-shift-assignment']);
});
test('page overrides cannot leak another workspace or grant a missing permission', () => {
  assert.deepEqual(getQuickCreateMenuKeys('requests', admin, ['hcns-contracts', 'hcns-decisions', 'requests']), ['requests']);
  assert.deepEqual(getQuickCreateMenuKeys('personnel', account(), ['hcns-employees']), []);
});
test('page may hide actions or narrow their order without duplicates', () => {
  assert.deepEqual(getQuickCreateMenuKeys('attendance', admin, []), []);
  assert.deepEqual(getQuickCreateMenuKeys('personnel', admin, ['hcns-decisions', 'hcns-employees', 'hcns-decisions']), ['hcns-decisions', 'hcns-employees']);
});
test('payroll creation requires payroll management, not salary view rights', () => {
  assert.deepEqual(getQuickCreateMenuKeys('payroll', account(['permission.payroll.view'])), []);
  assert.deepEqual(getQuickCreateMenuKeys('payroll', account(['permission.payroll.manage'])), ['payroll-template', 'payroll-product']);
});
test('signed-out or inactive accounts get no shortcuts; admin configuration is separate', () => {
  assert.deepEqual(getQuickCreateMenuKeys('requests', null), []);
  assert.deepEqual(getQuickCreateMenuKeys('personnel', account([], 'system_admin', 'locked')), []);
  assert.deepEqual(getQuickCreateMenuKeys('admin', admin), []);
});
