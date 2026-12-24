import assert from 'node:assert/strict';
import { test } from 'node:test';
import { educationLevelNames, employeeEditorTypeOptions, employeeGenderLabel, employeeJobTitleLabel, employeeLoginLabel, employeePositionLabel, employeeRankLabel, employeeTypeLabel, employeeTypeOptions, isProbationEmployee } from './employee-profile-display.ts';

test('HR-24 active levels are available with both employee and administrator responses', () => {
  const options = [
    { name: 'Đại học', sortOrder: 11 },
    { name: 'Cao đẳng', sortOrder: 9 }
  ];
  const expected = ['Cao đẳng', 'Đại học'];
  assert.deepEqual(educationLevelNames(options), expected);
  assert.deepEqual(educationLevelNames([
    ...options.map(item => ({ ...item, active: true })),
    { name: 'Đã ngừng', sortOrder: 1, active: false }
  ]), expected);
  assert.deepEqual(educationLevelNames([]), []);
  assert.equal(options[0].name, 'Đại học');
});

test('HR-01/02/03 keep position and title separate with partial job catalogs', () => {
  for (const [employee, expected] of [
    [{ jobTitleName: 'Chuyên viên', title: 'Chuyên viên' }, ['--', 'Chuyên viên']],
    [{ positionName: 'Nhân sự', title: 'Nhân sự' }, ['Nhân sự', '--']],
    [{ positionName: 'Nhân sự', jobTitleName: 'Chuyên viên', title: 'Nhân sự - Chuyên viên' }, ['Nhân sự', 'Chuyên viên']],
    [{ title: 'Công việc tự nhập' }, ['--', 'Công việc tự nhập']],
    [{ positionId: 'pos', title: 'Tên vị trí đã lưu' }, ['--', '--']],
    [{}, ['--', '--']]
  ]) {
    assert.deepEqual([employeePositionLabel(employee), employeeJobTitleLabel(employee)], expected);
  }
});

test('HR-02 displays the selected rank separately from the job title', () => {
  const employee = {
    profileData: { contractRankId: 'level-two' },
    jobTitleId: 'title-one', jobTitleName: 'Nhân viên'
  };
  assert.equal(employeeRankLabel(employee, [{ id: 'level-two', name: 'Trưởng nhóm' }]), 'Trưởng nhóm');
  assert.equal(employeeRankLabel(employee, []), '--');
  assert.equal(employeeRankLabel({ ...employee, jobTitleId: 'level-two' }, []), 'Nhân viên');
  assert.equal(employeeRankLabel({ jobTitleName: 'Nhân viên' }, []), '--');
  const legacy = [{ id: 'level-two', name: 'Chức danh cũ' }];
  assert.equal(employeeRankLabel(employee, [], legacy), 'Chức danh cũ');
  assert.equal(employeeRankLabel(employee, [{ id: 'level-two', name: 'Bậc 2' }], legacy), 'Bậc 2');
});

test('HR-04 editing another field preserves an imported type without changing the create options', () => {
  assert.deepEqual(employeeEditorTypeOptions('Học việc')[0], { value: 'Học việc', label: 'Học việc' });
  assert.equal(employeeEditorTypeOptions('probation'), employeeTypeOptions);
  assert.equal(employeeEditorTypeOptions(null), employeeTypeOptions);
  assert.equal(employeeTypeOptions.some(({ value }) => value === 'Học việc'), false);
});

test('HR-03 and AP-24 recognize codes and legacy labels in probation reminders', () => {
  assert.equal(isProbationEmployee({ status: 'active', employeeType: 'probation' }), true);
  assert.equal(isProbationEmployee({ employeeType: 'Thử việc' }), true);
  assert.equal(isProbationEmployee({ status: 'onboarding' }), true);
  assert.equal(isProbationEmployee({ status: 'active', employeeType: 'official' }), false);
  assert.equal(isProbationEmployee({}), false);
});

test('HR-03 every selectable labor type has the same label on the profile', () => {
  assert.equal(employeeTypeLabel({ employeeType: 'official' }), 'Nhân viên chính thức');
  assert.equal(employeeTypeLabel({ employeeType: 'probation' }), 'Thử việc');
  for (const option of employeeTypeOptions) {
    assert.equal(employeeTypeLabel({ employeeType: option.value }), option.label);
  }
});

test('HR-02 a later edit takes precedence over the legacy profile value', () => {
  const profileData = { laborType: 'parttime' };
  assert.equal(employeeTypeLabel({ profileData }), 'Parttime');
  assert.equal(employeeTypeLabel({ profileData, employeeType: 'official' }), 'Nhân viên chính thức');
  assert.equal(employeeTypeLabel({ employeeType: 'Học việc' }), 'Học việc');
  assert.equal(employeeTypeLabel(), '--');
});

test('HR-01 gender labels agree with the profile and do not invent an unset value', () => {
  assert.equal(employeeGenderLabel('female'), 'Nữ');
  assert.equal(employeeGenderLabel('male'), 'Nam');
  assert.equal(employeeGenderLabel('other'), 'Khác');
  assert.equal(employeeGenderLabel(undefined), '--');
});

test('HR-02 shows the login rather than a display name or a guessed email prefix', () => {
  const profile = { accountDisplayName: 'Hồ sơ QA', accountEmail: 'other@example.test' };
  assert.equal(employeeLoginLabel({ ...profile, accountUsername: ' qa.login ' }), 'qa.login');
  assert.equal(employeeLoginLabel({ ...profile, accountUsername: '  ' }), 'other@example.test');
  assert.equal(employeeLoginLabel({ accountUsername: 'login@example.test' }), 'login@example.test');
  assert.equal(employeeLoginLabel({ ...profile, accountEmail: null }), '--');
  assert.equal(employeeLoginLabel({}), '--');
});
