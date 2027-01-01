// AT-22 / AT-27. From apps/api, use an empty, migrated local database.
// See docs/test-reports/2026-12-21-at22-27-approval-audit.md for the command.
require("reflect-metadata");
const assert = require("node:assert/strict");
const dbUrl = new URL(process.env.DATABASE_URL);
assert.match(dbUrl.protocol, /^postgres(ql)?:$/);
assert.equal(dbUrl.hostname, "127.0.0.1");
assert.match(dbUrl.pathname, /^\/helios_at22_qa_\d+$/);
assert.ok([...dbUrl.searchParams].every(([k, v]) => k === "schema" && v === "public"));
const base = __dirname + "/../src/modules/";
function make(file, name, ...args) {
  return new (require(base + file)[name])(...args);
}
const p = make("../common/prisma/prisma.service", "PrismaService");
const reg = make("approvals/engine/request-types", "RequestTypeRegistry");
const audit = { contextFields: () => ({}) };
const engine = make(
  "approvals/engine/approval-engine.service",
  "ApprovalEngineService",
  p,
  audit,
  { notify: async () => {} },
  reg,
  make("approvals/engine/approval-org.service", "ApprovalOrgService"),
);
const calc = make("attendance/attendance-calculation.service", "AttendanceCalculationService", p);
let queued = false;
const recalc = make(
  "attendance/attendance-recalc.service",
  "AttendanceRecalcService",
  p,
  {
    add: async () => {
      queued = true;
      throw Error("unexpected queue");
    },
  },
  calc,
);
const balances = make("leave/leave-balances.service", "LeaveBalancesService", p, audit, {});
const comp = make("attendance-requests/overtime-compensation.service", "OvertimeCompensationService", balances);
for (const key of ["CheckinOut", "Absence", "BusinessTrip", "ShiftChange", "Overtime", "WorkRegime"]) {
  const slug = key.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()).slice(1);
  make("attendance-requests/" + slug + "-request.handler", key + "RequestHandler", reg, recalc, comp).onModuleInit();
}
make("attendance-requests/shift-plan-request.handlers", "ShiftExtensionRequestHandler", reg, reg.get("overtime"), recalc).onModuleInit();
make(
  "leave/leave-request.handler",
  "LeaveRequestHandler",
  reg,
  balances,
  make("leave/leave-schedule.service", "LeaveScheduleService"),
  recalc,
).onModuleInit();
const uid = "QA22";
async function run() {
  assert.equal((await p.$queryRaw`SELECT current_database() AS db`)[0].db, dbUrl.pathname.slice(1));
  for (const table of [
    p.employee,
    p.department,
    p.request,
    p.userAccount,
    p.adminSetting,
    p.attendancePeriod,
    p.attendanceRecalcJob,
  ]) {
    assert.equal(await table.count(), 0, "Refusing to modify a non-empty database");
  }
  assert.ok(Date.now() > Date.parse("2026-11-26T00:00:00+07:00"), "Fixture dates must have passed");
  const dep = await p.department.create({ data: { name: uid, code: uid } });
  const employee = (code, managerId) =>
    p.employee.create({
      data: {
        code,
        fullName: code,
        title: "QA",
        startDate: new Date("2026-01-01"),
        department: { connect: { id: dep.id } },
        manager: managerId ? { connect: { id: managerId } } : undefined,
        status: "active",
        userAccount: { create: { displayName: code, keycloakUserId: code, accountStatus: "active", roles: [] } },
      },
    });
  const boss = await employee(uid + "B"),
    e = await employee(uid + "E", boss.id);
  const peer = await employee(uid + "P", boss.id);
  const scope = make("../common/data-scope/data-scope.service", "DataScopeService", p);
  const files = make("requests/request-attachment.policy", "RequestAttachmentPolicy", p, null, scope);
  const requests = make("requests/requests.service", "RequestsService", p, audit, scope, engine, reg, files);
  const personal = person => ({
    sub: person.code, roles: [], claims: {},
    account: { id: person.userAccountId, employeeId: person.id, adminRole: "user", effectivePermissionKeys: ["requests.personal.create"] },
  });
  const owner = personal(e), outsider = personal(peer), manager = personal(boss);
  const act = { employeeId: e.id },
    mgr = { employeeId: boss.id };
  const shift = (code, t) =>
    p.shift.create({
      data: { code, name: code, startMinute: t, endMinute: t + 540, breakStartMinute: 720, breakEndMinute: 780, workUnits: 1 },
    });
  const s = await shift("QA8", 480),
    s9 = await shift("QA9", 540);
  const extension = await p.shift.create({
    data: { code: "QAOT", name: "QAOT", startMinute: 1080, endMinute: 1200, workUnits: 1 },
  });
  await p.attendancePolicy.update({ where: { id: "default" }, data: { defaultShiftId: s.id } });
  await p.leaveType.create({ data: { code: "QAP", name: "QA paid", paid: true, deductsBalance: false } });
  const reasons = await require(base + "attendance-requests/request-catalogs").catalogChoices(p, "checkin", e.id);
  const key = "attendance.work_regime_reasons";
  await p.adminSetting.create({
    data: {
      key,
      tier: "module",
      category: "QA",
      title: "QA",
      summary: "QA",
      owner: "QA",
      controls: [],
      payload: [{ code: "QA", label: "QA", late: 30, early: 30, total: 60 }],
    },
  });
  const regimes = await require(base + "attendance-requests/work-regime-reasons").getWorkRegimeReasons(p);
  assert.ok(reasons[0] && regimes[0]);
  const day = async (date) => {
    const d = await p.attendanceDay.findFirstOrThrow({ where: { ...act, workDate: new Date(date) } });
    return {
      status: d.status,
      minutes: d.workedMinutes,
      late: d.lateMinutes,
      early: d.earlyMinutes,
      ot: d.overtimeMinutes,
      units: +d.workUnits,
      paid: +d.paidLeaveUnits,
      shift: d.shiftId,
      checkIn: d.checkIn,
      checkOut: d.checkOut,
      punches: d.punchCount,
    };
  };
  let n = 0;
  const prepare = async (type, raw) => {
    const { payload, summary } = await reg.get(type).prepare(raw, { tx: p, requesterId: e.id, actor: act });
    await require(base + "attendance-requests/request-rules").assertAttendanceSubmission(p, type, payload);
    if (type === "shift_extension") {
      assert.equal(payload.entries[0].minutes, 120);
      assert.equal(payload.entries[0].rowReason, "Hỗ trợ");
    }
    const r = await p.request.create({
      data: { code: uid + "R" + ++n, type, requesterId: e.id, ...summary, payload, status: "draft" },
    });
    await engine.dispatch(await p.$transaction((tx) => engine.submit(tx, r, act)), act);
    const step = await p.approvalStep.findFirstOrThrow({ where: { requestId: r.id, status: "active" } });
    return { r, step };
  };
  const calcDay = (date) => calc.recalculate({ from: date, to: date, employeeIds: [e.id], source: "recalculation" });
  const lock = async (status) =>
    p.attendancePeriod.upsert({ where: { month: "2026-11" }, create: { month: "2026-11", status }, update: { status } });
  await lock("open");
  const checked = async (fn) => {
    await lock("locked");
    try {
      await assert.rejects(fn, /đã chốt/);
    } finally {
      await lock("open");
    }
  };
  const state = async (id) => (await p.request.findUniqueOrThrow({ where: { id } })).status;
  const list = [
    ["02", "checkin_out", ["08:00"], (date) => ({ date, checkOut: "17:00", reason: reasons[0]?.name })],
    ["03", "overtime", ["08:00", "19:00"], (date) => ({ date, fromTime: "17:00", toTime: "19:00", reason: "QA" })],
    [
      "04",
      "absence",
      ["09:00", "17:00"],
      (date) => ({ kind: "company", ranges: [{ date, fromTime: "08:00", toTime: "09:00" }], reason: "QA" }),
    ],
    ["05", "business_trip", [], (date) => ({ ranges: [{ fromDate: date, toDate: date, fromTime: "08:00", toTime: "17:00" }], destination: "QA", purpose: "QA" })],
    ["06", "shift_change", ["09:00", "18:00"], (date) => ({ date, toShiftId: s9.id, reason: "QA" })],
    [
      "09",
      "work_regime",
      ["08:15", "17:00"],
      (date) => ({ fromDate: date, toDate: date, reasonCode: regimes[0]?.code, late: 15, early: 15, flexible: false, total: 30, reason: "QA" }),
    ],
    ["10", "leave", [], (date) => ({ leaveTypeCode: "QAP", ranges: [{ fromDate: date, toDate: date }], reason: "QA" })],
    ["26", "shift_extension", ["08:00", "20:00"], (date) => ({
      entries: [{ date, shiftId: extension.id, rowReason: "Hỗ trợ" }], reason: "QA", attendanceCloseRequested: true,
    })],
  ];
  for (const [dd, type, punches, raw] of list) {
    const date = "2026-11-" + dd;
    for (const t of punches)
      await p.attendanceRawLog.create({
        data: { ...act, employeeCode: e.code, punchTime: new Date(date + "T" + t + ":00+07:00") },
      });
    await calcDay(date);
    const initial = await day(date);
    const before = await p.attendanceRecalcJob.count();
    const { r, step: first } = await prepare(type, raw(date));
    const file = { ownerType: "Request", ownerId: r.id };
    const original = await requests.detail(owner, r.id);
    const edit = { payload: raw(date), version: original.version };
    assert.equal(original.permissions.canEdit, true, type);
    assert.equal(original.permissions.canAttach, true);
    assert.equal(original.permissions.canSubmit, false);
    assert.equal(original.permissions.canRecall, true);
    assert.equal(original.permissions.myStepId, null);
    assert.equal(await files.canUpload(owner, file), true);
    assert.equal(await files.canUpload(outsider, file), false);
    assert.equal((await requests.detail(manager, r.id)).permissions.canEdit, false);
    await assert.rejects(requests.detail(outsider, r.id), err => err.status === 404);
    await assert.rejects(requests.timeline(outsider, r.id), err => err.status === 404);
    await assert.rejects(requests.update(outsider, r.id, edit), err => err.status === 403);
    await assert.rejects(requests.update(owner, r.id, { payload: edit.payload }), err => err.status === 409);
    await checked(() => requests.update(owner, r.id, edit));
    assert.equal((await requests.detail(owner, r.id)).version, original.version);
    assert.equal((await requests.detail(manager, r.id)).permissions.myStepId, first.id);
    const revised = await requests.update(owner, r.id, edit);
    assert.equal(revised.status, "pending");
    assert.equal(revised.round, original.round + 1);
    assert.equal(revised.code, original.code);
    await assert.rejects(requests.update(owner, r.id, edit), err => err.status === 409);
    await assert.rejects(engine.decide(first.id, mgr, "approve"), err => err.status === 409);
    const active = await p.approvalStep.findMany({ where: { requestId: r.id, status: "active" } });
    assert.equal(active.length, 1);
    const [step] = active;
    assert.notEqual(step.id, first.id);
    assert.equal((await requests.detail(manager, r.id)).permissions.myStepId, step.id);
    assert.deepEqual(await day(date), initial);
    await assert.rejects(engine.decide(step.id, act, "approve"), /không phải người duyệt/);
    await checked(() => engine.decide(step.id, mgr, "approve"));
    assert.equal(await state(r.id), "pending");
    assert.deepEqual(await day(date), initial);
    assert.equal(await p.attendanceRecalcJob.count(), before);
    await engine.decide(step.id, mgr, "approve");
    assert.equal(await state(r.id), "approved");
    const processed = await requests.detail(owner, r.id);
    for (const key of ["canEdit", "canAttach", "canRecall", "canCancel"]) assert.equal(processed.permissions[key], false, type + " " + key);
    assert.equal(await files.canUpload(owner, file), false);
    await assert.rejects(requests.update(owner, r.id, { ...edit, version: processed.version }), err => err.status === 409);
    const approved = await day(date);
    const j1 = await p.attendanceRecalcJob.count();
    await assert.rejects(engine.decide(step.id, mgr, "approve"), (err) => err.status === 409);
    await assert.rejects(engine.cancel(r.id, act, "QA", false), /chỉ HR/);
    await assert.rejects(engine.cancel(r.id, mgr, "", true), /lý do/);
    await checked(() => engine.cancel(r.id, mgr, "QA", true));
    assert.equal(await state(r.id), "approved");
    assert.deepEqual(await day(date), approved);
    assert.equal(await p.attendanceRecalcJob.count(), j1);
    await engine.cancel(r.id, mgr, "QA", true);
    assert.equal(await state(r.id), "cancelled");
    const after = await day(date);
    const j2 = await p.attendanceRecalcJob.count();
    const expected = {
      checkin_out: { status: "on_time", minutes: 480, units: 1 },
      overtime: { minutes: 480, ot: 120 },
      shift_extension: { minutes: 480, ot: 120 },
      absence: { late: 0, minutes: 480 },
      business_trip: { minutes: 480, units: 1 },
      shift_change: { shift: s9.id, late: 0, minutes: 480 },
      work_regime: { late: 0, minutes: 465 },
      leave: { paid: 1, status: "leave" },
    }[type];
    for (const [k, v] of Object.entries(expected)) assert.equal(approved[k], v, type + " " + k);
    assert.deepEqual(initial, after);
    assert.notDeepEqual(initial, approved);
    assert.equal(j1 - before, 1);
    assert.equal(j2 - j1, 1);
    await calcDay(date);
    assert.deepEqual(await day(date), initial);
    const denied = await prepare(type, raw(date));
    await assert.rejects(engine.decide(denied.step.id, act, "reject", "QA"), /không phải người duyệt/);
    await engine.decide(denied.step.id, mgr, "reject", "QA");
    assert.equal(await state(denied.r.id), "rejected");
    assert.deepEqual(await day(date), initial);
    assert.equal(await p.attendanceRecalcJob.count(), j2);
    console.log(type, "approved and restored");
  }
  for (const [dd, decision, expected] of [
    ["11", "recall", "draft"],
    ["12", "return", "returned"],
    ["13", "reject", "rejected"],
    ["16", "cancel", "cancelled"],
  ]) {
    const date = "2026-11-" + dd;
    await calcDay(date);
    const initial = await day(date);
    const before = await p.attendanceRecalcJob.count();
    const { r, step } = await prepare("checkin_out", { date, checkIn: "08:00", checkOut: "17:00", reason: reasons[0].name });
    if (decision === "recall") await engine.recall(r.id, act);
    else if (decision === "cancel") await engine.cancel(r.id, act, "QA", false);
    else await engine.decide(step.id, mgr, decision, "QA");
    assert.equal(await state(r.id), expected);
    assert.deepEqual(await day(date), initial);
    assert.equal(await p.attendanceRecalcJob.count(), before);
    console.log(decision, expected, "ok");
  }
  const policy = (data) => p.attendancePolicy.update({ where: { id: "default" }, data });
  const punch = (date, t) =>
    p.attendanceRawLog.create({ data: { ...act, employeeCode: e.code, punchTime: new Date(date + "T" + t + "+07:00") } });
  const detail = (date) => p.attendanceDay.findFirstOrThrow({ where: { ...act, workDate: new Date(date) } });
  const cycle = async (type, raw, dates, check) => {
    for (const d of dates) await calcDay(d);
    const base = await Promise.all(dates.map(day));
    const { r, step } = await prepare(type, raw);
    await engine.decide(step.id, mgr, "approve");
    const changed = await Promise.all(dates.map(day));
    await engine.cancel(r.id, mgr, "QA", true);
    const end = await Promise.all(dates.map(day));
    console.log(type, dates[0], "approved and cancelled");
    assert.deepEqual(end, base);
    check(changed, base);
  };
  for (const [date, next, attribute] of [
    ["2026-11-17", "2026-11-18", true],
    ["2026-11-19", "2026-11-20", false],
  ]) {
    await policy({ overtimeOvernightToStartDay: attribute });
    await cycle(
      "overtime",
      { date, fromTime: "22:00", toTime: "02:00", reason: "QA", attendanceCloseRequested: false },
      [date, next],
      (rows) =>
        assert.deepEqual(
          rows.map((x) => x.ot),
          attribute ? [240, 0] : [120, 120],
        ),
    );
  }
  await policy({ overtimeOvernightToStartDay: true, lateEarlyUnit: "second" });
  {
    const date = "2026-11-23";
    await punch(date, "08:01:17");
    await punch(date, "17:00:00");
    await cycle("checkin_out", { date, checkIn: "08:00", reason: reasons[0].name }, [date], (rows) =>
      assert.equal(rows[0].late, 0),
    );
    const d = await detail(date);
    console.log("seconds", d.policySnapshot.shiftParts?.[0]?.lateSeconds);
    assert.equal(d.policySnapshot.shiftParts[0].lateSeconds, 77);
  }
  await policy({ lateEarlyUnit: "minute" });
  {
    const date = "2026-11-24";
    await p.automaticAttendanceRule.create({ data: { ...act, startDate: new Date(date), endDate: new Date(date) } });
    await cycle(
      "overtime",
      { date, fromTime: "17:00", toTime: "19:00", reason: "QA", attendanceCloseRequested: false },
      [date],
      (rows, init) => {
        assert.equal(init[0].minutes, 480);
        assert.equal(rows[0].ot, 120);
        assert.equal(rows[0].minutes, 480);
      },
    );
    assert.equal((await detail(date)).punchCount, 0);
  }
  {
    const date = "2026-11-25";
    await punch(date, "08:00:00");
    await calcDay(date);
    const initial = await day(date);
    const fix = await prepare("checkin_out", { date, checkOut: "17:00", reason: reasons[0].name });
    await engine.decide(fix.step.id, mgr, "approve");
    await cycle(
      "overtime",
      { date, fromTime: "17:00", toTime: "19:00", reason: "QA", attendanceCloseRequested: false },
      [date],
      (rows, init) => {
        assert.equal(init[0].minutes, 480);
        assert.equal(rows[0].ot, 120);
      },
    );
    await engine.cancel(fix.r.id, mgr, "QA", true);
    assert.deepEqual(await day(date), initial);
  }
  // AT-22 / LV-17, Trial 553. A paid absence is the only source of time.
  {
    const date = "2026-12-29";
    await cycle(
      "absence",
      { kind: "company", ranges: [{ date, fromTime: "08:00", toTime: "09:00" }], reason: "QA" },
      [date],
      ([approved], [initial]) => {
        assert.equal(initial.status, "absent");
        assert.deepEqual(approved, {
          ...initial, status: "on_time", minutes: 60, units: 0.13, late: 0, early: 0,
          checkIn: null, checkOut: null, punches: 0,
        });
      },
    );
  }
  assert.equal(await p.attendanceAdjustment.count({ where: { ...act, revokedAt: null } }), 0);
  assert.equal(queued, false);
  assert.equal(await p.attendanceRecalcJob.count(), 30);
  assert.equal(await p.attendanceRecalcJob.count({ where: { status: "done" } }), 30);
  assert.equal(await p.request.count(), 27);
  for (const [action, count] of Object.entries({ submit: 27, update: 8, resubmit: 8, approve: 15, cancel: 16, return: 1, reject: 9, recall: 1 })) {
    assert.equal(await p.auditLog.count({ where: { action: "request." + action } }), count, action);
  }
  console.log("27 requests and 30 completed recalculations");

  // AT-11 / AT-13. Persisted web punch labels survive sync, replay and a later real exit.
  {
    const date = "2026-10-29";
    const record = (direction, time) => p.attendanceRawLog.create({
      data: { ...act, employeeCode: e.code, source: "web", direction, punchTime: new Date(date + "T" + time + "+07:00") },
    });
    const entry = await record("in", "14:48:16.743");
    await calc.recalculateForPunches([entry]);
    const before = await detail(date);
    assert.equal(before.status, "missing_checkout");
    assert.deepEqual(before.checkIn, entry.punchTime);
    assert.equal(before.checkOut, null);
    assert.equal(before.policySnapshot.shiftParts[0].checkIn, entry.punchTime.toISOString());
    assert.equal(before.policySnapshot.shiftParts[0].checkOut, null);
    assert.equal((await calcDay(date)).changed, 0);
    const exit = await record("out", "17:00:00");
    await calc.recalculateForPunches([exit]);
    const after = await detail(date);
    assert.deepEqual(after.checkIn, entry.punchTime);
    assert.deepEqual(after.checkOut, exit.punchTime);
    assert.equal(after.status, "late");
    assert.equal(after.punchCount, 2);
    assert.equal(after.earlyMinutes, 0);
    assert.equal((await calcDay(date)).changed, 0);
    console.log("AT-11: afternoon In and subsequent Out survived sync and replay");
  }

  // AT-11, Trial 553. A device can sync the first In after the midday Out.
  {
    const date = "2026-10-28";
    const sync = async (direction, time) => {
      const entry = await p.attendanceRawLog.create({
        data: { ...act, employeeCode: e.code, source: "web", direction, punchTime: new Date(date + "T" + time + ":00+07:00") },
      });
      await calc.recalculateForPunches([entry]);
      return entry.punchTime;
    };
    const midday = await sync("out", "11:30");
    const onlyExit = await detail(date);
    assert.equal(onlyExit.status, "missing_checkin");
    assert.equal(onlyExit.checkIn, null);
    assert.deepEqual(onlyExit.checkOut, midday);
    assert.deepEqual([onlyExit.workedMinutes, onlyExit.lateMinutes, onlyExit.earlyMinutes], [0, 0, 0]);
    const first = await sync("in", "08:09");
    await sync("in", "13:30");
    const partial = await detail(date);
    assert.deepEqual([partial.checkIn, partial.checkOut, partial.punchCount], [first, midday, 3]);
    assert.deepEqual([partial.workedMinutes, partial.lateMinutes, partial.earlyMinutes], [201, 9, 270]);
    assert.equal(partial.policySnapshot.shiftParts[0].checkOut, midday.toISOString());
    assert.equal((await calcDay(date)).changed, 0);
    const last = await sync("out", "16:49");
    const complete = await detail(date);
    assert.deepEqual([complete.checkIn, complete.checkOut, complete.punchCount], [first, last, 4]);
    assert.deepEqual([complete.workedMinutes, complete.lateMinutes, complete.earlyMinutes], [460, 9, 11]);
    assert.equal(complete.policySnapshot.shiftParts[0].checkOut, last.toISOString());
    assert.equal((await calcDay(date)).changed, 0);
    console.log("AT-11: one Out, re-entry and delayed final Out match Trial 553 after replay");
  }

  // AT-22 / LV-20 / AT-27. Replay Trial requests 326 and 327 on an empty database.
  {
    const { loadTemplateExtraSources } = require(base + "attendance/attendance-template-extra-sources");
    const { evaluateTemplateFormulas, compileTemplateFormulas } = require(base + "attendance/attendance-template-formulas");
    const { templateSourceDay } = require(base + "attendance/attendance-template-sources");
    const { clockDetails } = require(base + "attendance/attendance-template-detail");
    const { calculationWorkbook } = require(base + "attendance/calculation-workbook");
    const dates = ["2026-12-21", "2026-12-22"];
    const reason = reasons.find(item => item.code === "NO_FINGER");
    assert.equal(reason.fined, false);
    const zone = "Asia/Ho_Chi_Minh";
    const at = (date, time) => new Date(date + "T" + time + ":00+07:00");
    // Trial 328. One request corrects both directions on an otherwise absent day.
    // Use two steps so a partial approval cannot accidentally credit either time.
    {
      const date = dates[0];
      const flowDefinition = require(base + "approvals/engine/flow").defaultFlow();
      flowDefinition.nodes.splice(2, 0, { ...flowDefinition.nodes[1], id: "second", label: "Duyệt lần hai" });
      flowDefinition.edges[1].target = "second";
      flowDefinition.edges.push({ source: "second", target: "approved", branch: "default" });
      const workflow = await p.approvalWorkflowDefinition.create({ data: {
        name: "QA 328–330", objectType: "checkin_out", subObject: "all", flowDefinition,
        versions: { create: { version: 1, flowDefinition, settings: {} } },
      } });
      await calcDay(date);
      const initial = await day(date);
      assert.equal(initial.status, "absent");
      const fines = compileTemplateFormulas([
        ["CAL_FINE_LEAVE_NOREASON", "=LEAVE_NOREASON*200000"],
        ["CAL_FINE_NO_CHECKINOUT", '=IF(CHECKINOUT_REASON="NO_FINGER",50000,0)'],
        ["CAL_FINE_LATE", "=LATE_MINUTE*2000"],
      ].map(([key, expression]) => ({
        scope: "SHIFTS", kind: "formula", key, label: key, expression, result: "number",
        personal: true, company: true, description: "",
      })));
      const templates = make("attendance/attendance-template.service", "AttendanceTemplateService", p, scope, audit,
        calc, recalc, make("attendance/standard-workdays.service", "StandardWorkdayService", p, audit), null);
      const board = await p.attendanceTemplate.create({ data: {
        name: "QA 553", active: true, fromDay: 21, toDay: 21, effectiveFrom: new Date("2026-01-01"),
        subjectMode: "list", employeeIds: [e.id], createdById: boss.userAccountId,
      } });
      const query = { month: "2026-12", page: 1, limit: 10 };
      const verifyBoth = async (hasIn, hasOut = hasIn) => {
        const approved = hasIn && hasOut;
        const count = Number(hasIn) + Number(hasOut);
        const d = await detail(date);
        if (!count) assert.deepEqual(await day(date), initial);
        if (count === 1) assert.equal(d.status, hasIn ? "missing_checkout" : "missing_checkin");
        assert.deepEqual([d.checkIn, d.checkOut, d.punchCount, d.workedMinutes, d.lateMinutes, d.earlyMinutes],
          [hasIn ? at(date, "08:09") : null, hasOut ? at(date, "16:49") : null, count,
            ...(approved ? [460, 9, 11] : [0, 0, 0])]);
        const byDate = (await loadTemplateExtraSources(p, [e.id], date, date, date, zone,
          new Set(["CORRECTIONS", "CHECKINOUTS"]))).get(e.id);
        const clocks = byDate?.get(date)?.CHECKINOUTS ?? [];
        const expectedClocks = [
          ...(hasIn ? [["in", "08:09", "APP", "NO_FINGER"]] : []),
          ...(hasOut ? [["out", "16:49", "APP", "NO_FINGER"]] : []),
        ];
        assert.deepEqual(clocks.map(c => [c.DIRECTION, c.TIME, c.TYPE, c.REASON]).sort(), expectedClocks);
        const values = clockDetails(clocks, date, []);
        const source = templateSourceDay(d, date, new Map([[s.id, s]]), [], values, zone);
        const inputs = [{ date, source, values }];
        let trace;
        const report = evaluateTemplateFormulas([], inputs, [date], undefined, {}, byDate, t => { trace = t; });
        assert.deepEqual(report.issues, []);
        const view = await templates.report(owner, board.id, query, false, true);
        const [row] = view.items;
        assert.deepEqual(row.formulaIssues, []);
        assert.deepEqual([row.totalUnits, row.aggregates.workUnits, row.aggregates.workedHours, row.aggregates.missingDays],
          approved ? [0.9583, 0.9583, 7.6667, 2] : [0, 0, 0, count]);
        const [cell] = row.cells;
        assert.deepEqual([cell.displayValue, cell.personalDisplayValue], approved ? [0.9583, 7.6667] : [0, 0]);
        if (approved) assert.deepEqual(cell.shiftFigures, { units: 0.9583, hours: 7.6667 });
        assert.equal(trace.read("SHIFTS", 0, "LEAVE_NOREASON"), Number(!count));
        assert.equal(trace.read("SHIFTS", 0, "LEAVE"), Number(!count));
        assert.equal(trace.read("DATES", 0, "LEAVE"), Number(!count));
        assert.equal(trace.read("SHIFTS", 0, "NO_CHECKIN"), Number(!hasIn));
        assert.equal(trace.read("SHIFTS", 0, "NO_CHECKOUT"), Number(!hasOut));
        assert.equal(trace.read("SHIFTS", 0, "CHECKINOUT_REASON") || "", count ? "NO_FINGER" : "");
        assert.equal(trace.read("SHIFTS", 0, "NO_CHECKINOUT_NUMBER"), count);
        assert.equal(trace.read("DATES", 0, "NO_CHECKINOUT"), count);
        assert.deepEqual([report.month.NO_CHECKINOUT, report.figure("CAL_FINE")], [count, 0]);
        const configured = evaluateTemplateFormulas(fines, inputs, [date], undefined, {}, byDate);
        assert.deepEqual(configured.issues, []);
        // The reason-based fine applies once to the shift, even with two missing punches.
        assert.equal(configured.figure("CAL_FINE"), approved ? 68000 : count ? 50000 : 200000);
        const book = new (require("exceljs").Workbook)();
        await book.xlsx.load(await calculationWorkbook(trace)());
        const month = book.getWorksheet("MONTH");
        assert.deepEqual([115, 116, 123, 125, 126, 149].map(i => month.getCell("B" + i).result),
          approved ? [9, 11, 2, 0.9583, 7.6667, 0] : [0, 0, count, 0, 0, 0]);
        const punchSheet = book.getWorksheet("CHECKINOUTS");
        assert.deepEqual(Array.from({ length: count }, (_, i) => punchSheet.getCell("C" + (i + 2)).value.slice(0, 5)),
          expectedClocks.map(c => c[1]));
        assert.equal(punchSheet.getCell("C" + (count + 2)).value, null);
      };
      await verifyBoth(false);
      const both = await prepare("checkin_out", { date, checkIn: "08:09", checkOut: "16:49", reasonId: reason.id });
      assert.equal(both.r.subType, "both");
      await assert.rejects(engine.decide(both.step.id, act, "approve"), /không phải người duyệt/);
      await assert.rejects(requests.detail(outsider, both.r.id), err => err.status === 404);
      await verifyBoth(false);
      await engine.decide(both.step.id, mgr, "approve");
      assert.equal(await state(both.r.id), "pending");
      await verifyBoth(false);
      const second = await p.approvalStep.findFirstOrThrow({ where: { requestId: both.r.id, status: "active" } });
      await engine.decide(second.id, mgr, "approve");
      assert.equal(await state(both.r.id), "approved");
      await verifyBoth(true);
      assert.equal((await calcDay(date)).changed, 0);
      await engine.cancel(both.r.id, mgr, "QA", true);
      await verifyBoth(false);

      // Trial 329 and 330. Only the final decision on each request supplies a
      // punch. Removing one must leave the other intact, in either order.
      const entry = { date, checkIn: "08:09", reasonId: reason.id };
      const exit = { date, checkOut: "16:49", reasonId: reason.id };
      for (const inFirst of [true, false]) {
        const first = await prepare("checkin_out", inFirst ? entry : exit);
        const last = await prepare("checkin_out", inFirst ? exit : entry);
        const approveFinal = async ({ r }) => {
          const active = await p.approvalStep.findFirstOrThrow({ where: { requestId: r.id, status: "active" } });
          await engine.decide(active.id, mgr, "approve");
          assert.equal(await state(r.id), "approved");
        };
        await assert.rejects(prepare("checkin_out", entry), /đã có đơn giải trình/);
        await verifyBoth(false);
        await engine.decide(first.step.id, mgr, "approve");
        await verifyBoth(false);
        await approveFinal(first);
        await verifyBoth(inFirst, !inFirst);
        await engine.decide(last.step.id, mgr, "approve");
        await verifyBoth(inFirst, !inFirst);
        await approveFinal(last);
        await verifyBoth(true);
        assert.equal((await calcDay(date)).changed, 0);
        await engine.cancel(first.r.id, mgr, "QA", true);
        await verifyBoth(!inFirst, inFirst);
        await engine.cancel(last.r.id, mgr, "QA", true);
        await verifyBoth(false);
      }
      assert.equal(await p.attendanceRawLog.count({ where: { ...act, punchTime: {
        gte: at(date, "00:00"), lt: at(dates[1], "00:00"),
      } } }), 0);
      console.log("AT-22: separate check-in and check-out requests in either order, counts, fines and rollback verified");
      // Both drafts predate either submission. Race the real submission
      // transactions, then submit the complementary direction while one is pending.
      const draft = payload => requests.create(owner, { type: "checkin_out", payload, submit: false });
      const a = await draft(entry);
      const b = await draft({ ...entry, checkIn: "08:11" });
      const competing = await Promise.allSettled([requests.submit(owner, a.id), requests.submit(owner, b.id)]);
      const accepted = competing.filter(result => result.status === "fulfilled");
      const rejected = competing.filter(result => result.status === "rejected");
      assert.equal(accepted.length, 1);
      assert.equal(rejected.length, 1);
      assert.match(rejected[0].reason.message, /đã có đơn giải trình/);
      assert.deepEqual((await Promise.all([state(a.id), state(b.id)])).sort(), ["draft", "pending"]);
      const complement = await requests.create(owner, { type: "checkin_out", payload: exit, submit: true });
      assert.equal(complement.status, "pending");
      await requests.recall(owner, accepted[0].value.id);
      await requests.recall(owner, complement.id);
      await verifyBoth(false);
      console.log("AT-22: competing same-direction drafts serialized, opposite direction accepted");
      // Trial 331–332. The employee submits the actual clock date, including
      // a 05:49 exit on an otherwise unassigned day after the second night.
      // Keep this window separate from the later daytime-only fixture (21–22).
      const nights = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"];
      const night = await p.shift.create({ data: {
        code: "QAC", name: "Ca C", startMinute: 1320, endMinute: 360, workUnits: 1,
      } });
      await p.shiftAssignment.createMany({ data: nights.map((date, i) => ({
        ...act, date: new Date(date), shiftId: i % 2 ? null : night.id,
      })) });
      await p.attendanceTemplate.update({ where: { id: board.id }, data: { fromDay: 14, toDay: 17 } });
      const raw = await Promise.all([["out", "05:49"], ["in", "22:09"]].map(([direction, time], i) =>
        p.attendanceRawLog.create({ data: {
          ...act, employeeCode: e.code, source: "web", direction, punchTime: at(nights[i + 1], time),
        } })));
      await calc.recalculateForPunches(raw);
      const calculateNights = () => calc.recalculate({ from: nights[0], to: nights[3], employeeIds: [e.id], source: "recalculation" });
      await calculateNights();
      const originalNights = await Promise.all(nights.map(day));
      const verifyNight = async (first, second) => {
        const count = Number(first) + Number(second);
        const [row] = (await templates.report(owner, board.id, query, false, true)).items;
        assert.deepEqual([row.totalUnits, row.aggregates.workedHours, row.aggregates.missingDays],
          [0.9583 * count, 7.6667 * count, count]);
        const book = new (require("exceljs").Workbook)();
        const admin = { ...manager, account: { ...manager.account, adminRole: "system_admin" } };
        const exportFile = await templates.calculationFile(admin, { templateId: board.id, employeeId: e.id, month: query.month });
        await book.xlsx.load(exportFile.body);
        const shifts = book.getWorksheet("SHIFTS"), days = book.getWorksheet("DATES");
        const evaluated = cell => cell.result ?? cell.value;
        for (const [i, complete] of [first, second].entries()) {
          const d = 2 * i, n = Number(complete);
          assert.deepEqual([row.cells[d].personalDisplayValue, row.cells[d + 1].personalDisplayValue], [n * 7.6667, 0]);
          assert.equal(Boolean(row.cells[d + 1].overnightCheckOut), i === 1 && complete);
          assert.equal(Boolean(row.cells[d].overnightCheckOut), false);
          assert.deepEqual((await Promise.all([nights[d], nights[d + 1]].map(day))).map(v => [v.minutes, v.late, v.early]),
            [[460 * n, 9 * n, 11 * n], [0, 0, 0]]);
          assert.equal(shifts.getCell("AF" + (i + 2)).value, 460 * n);
          assert.equal(shifts.getCell("O" + (i + 2)).value, nights[d] + " 22:00:00");
          assert.equal(shifts.getCell("P" + (i + 2)).value, nights[d + 1] + " 06:00:00");
          assert.equal(evaluated(shifts.getCell("BE" + (i + 2))), n);
          assert.equal(evaluated(days.getCell("CN" + (d + 2))), 1);
          if (complete) {
            assert.equal(shifts.getCell("Z" + (i + 2)).value, 111);
            assert.equal(days.getCell("X" + (d + 2)).value, nights[d + 1] + " 05:49:00");
            assert.equal(days.getCell("AI" + (d + 2)).value, 1.8497);
            assert.equal(days.getCell("AI" + (d + 3)).value, 5.817);
          }
        }
        assert.equal(book.getWorksheet("MONTH").getCell("B149").result, 0);
      };
      const nightRequest = (payload) => requests.create(owner, {
        type: "checkin_out", payload: { ...payload, reasonId: reason.id }, submit: true,
      });
      const stepFor = async (item) => {
        const step = await p.approvalStep.findFirstOrThrow({ where: { requestId: item.id, status: "active" } });
        await engine.decide(step.id, mgr, "approve");
      };
      await verifyNight(false, false);
      const nightIn = await nightRequest({ date: nights[0], checkIn: "22:09" });
      const nightOut = await nightRequest({ date: nights[3], checkOut: "05:49", shiftDate: nights[2] });
      await stepFor(nightIn);
      await verifyNight(false, false);
      await stepFor(nightIn);
      await stepFor(nightOut);
      await verifyNight(true, false);
      await stepFor(nightOut);
      await verifyNight(true, true);
      await calculateNights();
      await verifyNight(true, true);
      await engine.cancel(nightIn.id, mgr, "QA", true);
      await verifyNight(false, true);
      await engine.cancel(nightOut.id, mgr, "QA", true);
      await verifyNight(false, false);
      assert.deepEqual(await Promise.all(nights.map(day)), originalNights);
      console.log("AT-22: overnight corrections, actual punch dates, credited dates and cancellations verified");

      // Trial 333. One request supplies both punches across midnight. Use a
      // separate window with no raw logs and an unassigned following day.
      const start = "2026-12-18", finish = "2026-12-19";
      await p.shiftAssignment.createMany({ data: [start, finish].map(date => ({
        ...act, date: new Date(date), shiftId: date === start ? night.id : null,
      })) });
      await p.attendanceTemplate.update({ where: { id: board.id }, data: { fromDay: 18, toDay: 19 } });
      const recalcPair = () => calc.recalculate({ from: start, to: finish, employeeIds: [e.id], source: "recalculation" });
      const verifyPair = async approved => {
        const n = Number(approved);
        const [d, next] = await Promise.all([start, finish].map(day));
        assert.deepEqual([d.checkIn, d.checkOut, d.punches, d.minutes, d.late, d.early],
          [approved ? at(start, "22:09") : null, approved ? at(finish, "05:49") : null, 2*n, 460*n, 9*n, 11*n]);
        assert.deepEqual([next.minutes, next.punches, next.late, next.early], [0, 0, 0, 0]);
        const [row] = (await templates.report(owner, board.id, query, false, true)).items;
        assert.deepEqual([row.totalUnits, row.aggregates.workedHours, row.aggregates.missingDays],
          [0.9583*n, 7.6667*n, 2*n]);
        assert.deepEqual(row.cells.map(c => [c.personalDisplayValue, Boolean(c.overnightCheckOut)]),
          [[7.6667*n, false], [0, approved]]);
        const admin = { ...manager, account: { ...manager.account, adminRole: "system_admin" } };
        const file = await templates.calculationFile(admin, { templateId: board.id, employeeId: e.id, month: query.month });
        const book = new (require("exceljs").Workbook)();
        await book.xlsx.load(file.body);
        const shifts = book.getWorksheet("SHIFTS"), days = book.getWorksheet("DATES");
        assert.equal(shifts.getCell("AO2").value, 0); // OFF_TIME requires an unpaid absence window.
        assert.equal(shifts.getCell("AW2").value, 1 - n);
        assert.equal(days.getCell("AY2").result, 0);
        assert.equal(days.getCell("AY3").result, 0);
        assert.equal(book.getWorksheet("MONTH").getCell("B149").result, 0);
        if (approved) {
          assert.equal(days.getCell("W2").value, start + " 22:09:00");
          assert.equal(days.getCell("X2").value, finish + " 05:49:00");
        }
      };
      await recalcPair();
      await verifyPair(false);
      const pair = await nightRequest({ date: start, checkIn: "22:09", checkOut: "05:49" });
      await verifyPair(false);
      await stepFor(pair);
      await verifyPair(false);
      await stepFor(pair);
      await verifyPair(true);
      await recalcPair();
      await verifyPair(true);
      await engine.cancel(pair.id, mgr, "QA", true);
      await verifyPair(false);
      console.log("AT-22: overnight pair, two approvals, no unpaid window, no duplicate next-day credit");
      await p.attendanceTemplate.update({ where: { id: board.id }, data: { active: false } });
      await p.approvalWorkflowDefinition.update({ where: { id: workflow.id }, data: { status: "archived" } });
      console.log("AT-22: both punches from one request, two approval steps, Excel, fines and cancellation verified");
    }

    const logs = await Promise.all(dates.map((date, i) => p.attendanceRawLog.create({
      data: { ...act, employeeCode: e.code, source: "web", direction: i ? "in" : "out",
        punchTime: at(date, i ? "08:09" : "16:49") },
    })));
    await calc.recalculateForPunches(logs);
    const before = await Promise.all(dates.map(day));
    assert.deepEqual(before.map(d => d.status), ["missing_checkin", "missing_checkout"]);
    const verify = async (count, file = false) => {
      const scopes = new Set(file ? ["CORRECTIONS", "CHECKINOUTS"] : ["CORRECTIONS"]);
      const byDate = (await loadTemplateExtraSources(p, [e.id], dates[0], dates[1], dates[1], zone, scopes)).get(e.id);
      const inputs = await Promise.all(dates.map(async (date, i) => {
        const d = await detail(date);
        const approved = i < count;
        assert.deepEqual([d.workedMinutes, d.lateMinutes, d.earlyMinutes, d.punchCount],
          approved ? [460, 9, 11, 2] : [0, 0, 0, 1]);
        assert.deepEqual(d.checkIn, approved || i ? at(date, "08:09") : null);
        assert.deepEqual(d.checkOut, approved || !i ? at(date, "16:49") : null);
        const clocks = byDate?.get(date)?.CHECKINOUTS;
        if (file) assert.equal(clocks.length, approved ? 2 : 1);
        else assert.equal(clocks, undefined);
        const values = file ? clockDetails(clocks, date, []) : {};
        const source = templateSourceDay(d, date, new Map([[s.id, s]]), [], values, zone);
        return { date, source, values };
      }));
      let trace;
      const report = evaluateTemplateFormulas([], inputs, dates, undefined, {}, byDate, t => { trace = t; });
      assert.deepEqual(report.issues, []);
      assert.deepEqual([report.month.NO_CHECKINOUT, report.figure("CAL_FINE")], [count, 0]);
      for (const i of [0, 1]) {
        assert.equal(trace.read("SHIFTS", i, "NO_CHECKINOUT"), Number(i >= count));
        assert.equal(trace.read("SHIFTS", i, "NO_CHECKINOUT_NUMBER"), Number(i < count));
        assert.equal(trace.read("DATES", i, "NO_CHECKINOUT"), Number(i < count));
      }
      if (!file) return;
      const book = new (require("exceljs").Workbook)();
      await book.xlsx.load(await calculationWorkbook(trace)());
      if (count === 2) {
        const punches = book.getWorksheet("CHECKINOUTS");
        assert.deepEqual([2, 3, 4, 5].map(i => punches.getCell("C" + i).value.slice(0, 5)),
          ["08:09", "16:49", "08:09", "16:49"]);
        for (const i of [2, 5]) {
          assert.equal(punches.getCell("D" + i).value, "APP");
          assert.match(punches.getCell("D" + i).numFmt, /Đơn từ/);
          assert.equal(punches.getCell("E" + i).value, "NO_FINGER");
        }
      }
      const month = book.getWorksheet("MONTH");
      assert.deepEqual([123, 125, 126, 149].map(i => month.getCell("B" + i).result),
        [count, Number((count * 0.9583).toFixed(4)), Number((count * 7.6667).toFixed(4)), 0]);
      for (const i of [0, 1]) assert.equal(book.getWorksheet("DATES").getCell("AD" + (2 + i)).result, Number(i < count));
      const rows = compileTemplateFormulas([{ key: "CAL_FINE_NO_CHECKINOUT", scope: "SHIFTS", kind: "formula",
        label: "QA", expression: '=IF(CHECKINOUT_REASON="NO_FINGER",50000,0)', result: "number",
        personal: true, company: true, description: "" }]);
      const configured = evaluateTemplateFormulas(rows, inputs, dates, undefined, {}, byDate);
      assert.deepEqual(configured.issues, []);
      assert.equal(configured.figure("CAL_FINE"), 50000 * count);
    };
    await verify(0);
    const arrival = await prepare("checkin_out", { date: dates[0], checkIn: "08:09", reasonId: reason.id });
    const exit = await prepare("checkin_out", { date: dates[1], checkOut: "16:49", reasonId: reason.id });
    await verify(0, true);
    await engine.decide(arrival.step.id, mgr, "approve");
    await verify(1, true);
    await engine.decide(exit.step.id, mgr, "approve");
    await verify(2);
    await verify(2, true);
    for (const date of dates) assert.equal((await calcDay(date)).changed, 0);
    await engine.cancel(exit.r.id, mgr, "QA", true);
    await verify(1);
    await engine.cancel(arrival.r.id, mgr, "QA", true);
    await verify(0, true);
    assert.deepEqual(await Promise.all(dates.map(day)), before);
    assert.equal(await p.attendanceRawLog.count({ where: { ...act, id: { in: logs.map(log => log.id) } } }), 2);
    console.log("AT-22: both missing directions, approvals 0/1/2/1/0, raw punches, Excel and fines verified");
  }

  // LV-39, Trial 549. No assigned shift. Verify the exact source minutes as
  // well as the month view after a raw punch change and a cancellation.
  const { loadCompensation, compensationPeriod } = require(base + "attendance/attendance-template-compensation");
  const { overtimePolicyKey } = require(base + "attendance-requests/overtime-compensation.service");
  const leaveType = await p.leaveType.create({ data: { code: "QANB", name: "QA NB", paid: true, deductsBalance: true } });
  const config = { leaveTypeId: leaveType.id, minutesPerDay: 480 };
  await p.adminSetting.create({ data: {
    key: overtimePolicyKey, tier: "module", category: "QA", title: "QA", summary: "QA", owner: "QA", controls: [], payload: config,
  } });
  await policy({ defaultShiftId: null, punchPairing: "first_last", overtimeOvernightToStartDay: false });
  const date = "2026-11-30", next = "2026-12-01";
  await punch(date, "22:50:00");
  await punch(date, "23:45:00");
  await punch(next, "00:15:00");
  const last = await punch(next, "01:45:00");
  const { r, step } = await prepare("overtime", {
    date, fromTime: "23:00", toTime: "01:30", reason: "QA LV-39", compensationMode: "leave", attendanceCloseRequested: true,
  });
  const reports = make("attendance/attendance-reports.service", "AttendanceReportsService", p, {
    resolve: async () => ({ level: "company" }), employeeWhere: () => ({ id: e.id }),
  }, audit, calc);
  const verifyLeave = async (minutes) => {
    const report = await reports.report({ account: { adminRole: "system_admin" } }, "overtime-actual", { from: date, to: date });
    assert.deepEqual(report.rows.map(({ cells }) => [cells.code, cells.actual, cells.hours]),
      minutes ? [[e.code, minutes === 150 ? "22:50 - 01:45 01/12" : "22:50 - 00:15 01/12", minutes / 60]] : []);

    const credited = minutes === 75 ? 78 : minutes;
    const rows = await loadCompensation(p, [e.id], config, date, next, "Asia/Ho_Chi_Minh");
    const movements = rows.get(e.id) ?? [];
    const november = compensationPeriod(movements, "2026-11-01", date, next);
    const december = compensationPeriod(movements, next, "2026-12-31", next);
    assert.equal(november.COMPENSATORY_ADD ?? 0, credited / 60);
    assert.equal(december.COMPENSATORY_BEGIN ?? 0, credited / 60);
    assert.equal(december.COMPENSATORY_ADD ?? 0, 0);
    if (minutes) {
      const source = await p.requestOvertimeCreditSource.findUniqueOrThrow({ where: { requestId: r.id } });
      assert.deepEqual(source.minutesByDate, { [date]: credited });
      const snapshot = (await detail(date)).policySnapshot;
      assert.equal(snapshot.requestCompensatoryCredits.find(item => item.requestId === r.id).minutes, minutes);
    }
  };
  await engine.decide(step.id, mgr, "approve");
  await verifyLeave(150);
  await p.attendanceRawLog.delete({ where: { id: last.id } });
  await calc.recalculateForPunches([last]);
  await verifyLeave(75);
  await calcDay(date);
  await verifyLeave(75);
  await engine.cancel(r.id, mgr, "QA LV-39", true);
  await verifyLeave(0);
  const retry = await prepare("overtime", {
    date, fromTime: "23:00", toTime: "01:30", reason: "QA LV-39 direct", compensationMode: "leave", attendanceCloseRequested: true,
  });
  await engine.decide(retry.step.id, mgr, "approve");
  const direct = await p.requestOvertimeCreditSource.findUniqueOrThrow({ where: { requestId: retry.r.id } });
  assert.deepEqual(direct.minutesByDate, { [date]: 78 });
  await engine.cancel(retry.r.id, mgr, "QA LV-39", true);
  await verifyLeave(0);
  console.log("LV-39: actual 150 -> 75 -> 75 -> 0 min, credit 2.5 -> 1.3 -> 1.3 -> 0 h and direct approval");
}
run()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => p.$disconnect());
