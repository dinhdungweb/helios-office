import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getPersonnelEntryPath } from './personnel-access.ts';

test('CORE-29 system admin enters personnel through profiles, not reports', () => {
  assert.equal(getPersonnelEntryPath(true, []), '/apps/personnel-profile-profile');
});
test('HR profile managers enter the employee list', () => {
  assert.equal(getPersonnelEntryPath(false, ['employees.department.manage']), '/apps/personnel-profile-profile');
});
test('account managers with personnel module access can read profiles', () => {
  assert.equal(getPersonnelEntryPath(false, ['system.accounts.manage', 'menu.hrm.employees']), '/apps/personnel-profile-profile');
});
test('reports-only viewers retain their permitted landing page', () => {
  for (const key of ['reports.company.view', 'hr.dashboard.overview', 'menu.hrm.dashboard']) {
    assert.equal(getPersonnelEntryPath(false, [key]), '/apps/personnel/board');
  }
});
test('unrelated permissions do not expose the personnel module', () => {
  assert.equal(getPersonnelEntryPath(false, ['requests.personal.create']), undefined);
  assert.equal(getPersonnelEntryPath(false, []), undefined);
});
