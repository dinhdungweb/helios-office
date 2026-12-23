import { LeaveAccrualScheduler } from "./leave-accrual.scheduler";

describe("LV-41 compensation close clock", () => {
  const minute = 60_000;
  let scheduler: LeaveAccrualScheduler;
  let autoClose: jest.Mock;

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date("2026-12-31T23:58:17+07:00") });
    autoClose = jest.fn().mockResolvedValue(0);
    scheduler = new LeaveAccrualScheduler(
      {} as never,
      { applyDue: jest.fn() } as never,
      { runDue: async () => ({ busy: true }) } as never,
      { autoClose } as never,
    );
    scheduler.onModuleInit();
  });

  afterEach(() => {
    scheduler.onApplicationShutdown();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("checks on startup and on the first tick of the new local day, then hourly", async () => {
    await jest.advanceTimersByTimeAsync(minute);
    expect(autoClose).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(minute);
    expect(autoClose).toHaveBeenCalledTimes(2);
    expect(autoClose).toHaveBeenLastCalledWith("2027-01-01");
    await jest.advanceTimersByTimeAsync(59 * minute);
    expect(autoClose).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(minute);
    expect(autoClose).toHaveBeenCalledTimes(3);
    scheduler.onApplicationShutdown();
    expect(jest.getTimerCount()).toBe(0);
  });

  it("retries a failed close on the next minute of the same day", async () => {
    jest.spyOn(scheduler["logger"], "warn").mockImplementation(() => undefined);
    autoClose.mockResolvedValueOnce(0).mockRejectedValueOnce(new Error("temporary failure"));
    await jest.advanceTimersByTimeAsync(4 * minute);
    expect(autoClose.mock.calls).toEqual([["2026-12-31"], ["2027-01-01"], ["2027-01-01"]]);
  });

  it("never overlaps a pending close, even after an hour", async () => {
    const warn = jest.spyOn(scheduler["logger"], "warn").mockImplementation(() => undefined);
    let release!: () => void;
    autoClose.mockRejectedValueOnce(new Error("temporarily unavailable"))
      .mockReturnValueOnce(new Promise<void>((resolve) => { release = resolve; }));
    await jest.advanceTimersByTimeAsync(3 * minute);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(autoClose).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(60 * minute);
    expect(autoClose).toHaveBeenCalledTimes(2);
    release();
    await jest.advanceTimersByTimeAsync(minute);
    expect(autoClose).toHaveBeenCalledTimes(3);
  });
});
