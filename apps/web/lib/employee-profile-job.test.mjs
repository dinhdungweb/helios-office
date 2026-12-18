import assert from 'node:assert/strict';
import { test } from 'node:test';
import { employeeJobError, readEmployeeJob } from './employee-profile-job.ts';

function form(fields) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

for (const job of [
  { positionId: 'p1' },
  { jobTitleId: 't1' },
  { positionId: 'p1', jobTitleId: 't1' },
  { title: 'Kỹ thuật viên' }
]) {
  test(`HR-03 accepts ${Object.keys(job).join(' and ')} and omits unselected fields from POST`, () => {
    const data = form({ departmentId: ' d1 ', positionId: 'none', jobTitleId: ' ', ...job });
    const result = readEmployeeJob(data);
    assert.equal(result.ok, true);
    assert.deepEqual(JSON.parse(JSON.stringify(result.job)), { departmentId: 'd1', ...job });
  });
}

test('HR-03 rejects an empty job without exposing internal field names', () => {
  for (const fields of [{}, { positionId: 'none', jobTitleId: ' ' }, { title: ' ' }, { title: 'X' }]) {
    const result = readEmployeeJob(form({ departmentId: 'd1', ...fields }));
    assert.equal(result.ok, false);
    assert.match(result.error, /vị trí|[Tt]ên công việc/);
    assert.doesNotMatch(result.error, /Missing|positionId|jobTitleId/);
  }
});

test('HR-03 never substitutes a department when none was selected', () => {
  const result = readEmployeeJob(form({ departmentId: 'none', positionId: 'p1' }));
  assert.equal(result.ok, false);
  assert.match(result.error, /phòng ban/);
});

test('HR-03 translates removed and archived options without masking unrelated errors', () => {
  for (const [name, plural, label] of [
    ['Job position', 'positions', 'Vị trí'],
    ['Job title', 'job titles', 'Chức danh'],
    ['Department', 'departments', 'Phòng ban']
  ]) {
    for (const message of [`${name} id-123 was not found`, `Archived ${plural} cannot be assigned to employees`]) {
      const error = employeeJobError(message);
      assert.ok(error.startsWith(label));
      assert.doesNotMatch(error, /id-123/);
    }
  }
  assert.equal(employeeJobError('Mã nhân sự đã tồn tại'), undefined);
});
