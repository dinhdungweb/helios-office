<!-- gitnexus:start -->
# GitNexus — Code Intelligence

This project is indexed by GitNexus as **helios-office** (6300 symbols, 16923 relationships, 300 execution flows). Use the GitNexus MCP tools to understand code, assess impact, and navigate safely.

> Index stale? Run `node .gitnexus/run.cjs analyze` from the project root — it auto-selects an available runner. No `.gitnexus/run.cjs` yet? `npx gitnexus analyze` (npm 11 crash → `npm i -g gitnexus`; #1939).

## Always Do

- **MUST run impact analysis before editing any symbol.** Before modifying a function, class, or method, run `impact({target: "symbolName", direction: "upstream"})` and report the blast radius (direct callers, affected processes, risk level) to the user.
- **MUST run `detect_changes()` before committing** to verify your changes only affect expected symbols and execution flows. For regression review, compare against the default branch: `detect_changes({scope: "compare", base_ref: "main"})`.
- **MUST warn the user** if impact analysis returns HIGH or CRITICAL risk before proceeding with edits.
- When exploring unfamiliar code, use `query({search_query: "concept"})` to find execution flows instead of grepping. It returns process-grouped results ranked by relevance.
- When you need full context on a specific symbol — callers, callees, which execution flows it participates in — use `context({name: "symbolName"})`.
- For security review, `explain({target: "fileOrSymbol"})` lists taint findings (source→sink flows; needs `analyze --pdg`).

## Never Do

- NEVER edit a function, class, or method without first running `impact` on it.
- NEVER ignore HIGH or CRITICAL risk warnings from impact analysis.
- NEVER rename symbols with find-and-replace — use `rename` which understands the call graph.
- NEVER commit changes without running `detect_changes()` to check affected scope.

## Resources

| Resource | Use for |
|----------|---------|
| `gitnexus://repo/helios-office/context` | Codebase overview, check index freshness |
| `gitnexus://repo/helios-office/clusters` | All functional areas |
| `gitnexus://repo/helios-office/processes` | All execution flows |
| `gitnexus://repo/helios-office/process/{name}` | Step-by-step execution trace |

## CLI

| Task | Read this skill file |
|------|---------------------|
| Understand architecture / "How does X work?" | `.claude/skills/gitnexus/gitnexus-exploring/SKILL.md` |
| Blast radius / "What breaks if I change X?" | `.claude/skills/gitnexus/gitnexus-impact-analysis/SKILL.md` |
| Trace bugs / "Why is X failing?" | `.claude/skills/gitnexus/gitnexus-debugging/SKILL.md` |
| Rename / extract / split / refactor | `.claude/skills/gitnexus/gitnexus-refactoring/SKILL.md` |
| Tools, resources, schema reference | `.claude/skills/gitnexus/gitnexus-guide/SKILL.md` |
| Index, status, clean, wiki CLI commands | `.claude/skills/gitnexus/gitnexus-cli/SKILL.md` |

<!-- gitnexus:end -->

# Backlog chức năng

`docs/backlog.yaml` là nguồn sự thật duy nhất cho phạm vi chức năng (mục tiêu tương đương 1Office phần HRM + Workplace). Thứ tự phase, điều kiện bắt đầu/đóng phase: `docs/roadmap.md`.

**Bắt đầu mỗi phiên (máy mới, phiên mới): đọc `docs/handoff.md`** — đang ở đâu, việc tiếp theo, cách dựng môi trường, quy ước đã thống nhất. Cập nhật file đó trước khi dừng giữa chừng.

- Trước khi làm: đọc item liên quan trong `docs/backlog.yaml`; mọi việc phải gắn với một mã item (ví dụ `LV-03`). Chức năng mới chưa có trong backlog thì thêm item trước.
- Nhánh/commit ghi mã item: `feat/LV-03-leave-balance`, `feat(LV-03): ...`.
- Chỉ đặt `status: done` khi đạt Definition of Done ở đầu file backlog (DB, API + DTO, guard/permission, audit log, UI nối API thật, test).
- Sau khi làm: cập nhật `status` và chạy `npm run audit:features` — không được còn lỗi, và mọi route mới phải xuất hiện trong backlog.
- Không xoá item; bỏ thì đặt `status: skipped` kèm `note`.

## Đối chiếu giao diện với 1Office

- Trước khi thêm hoặc sửa UI, mở đúng màn hình 1Office Trial trên Google Chrome với vai trò tương ứng. Kiểm tra cả điểm vào, vị trí nút, thứ tự thao tác, trường nhập, hộp thoại, menu nổi, trạng thái và quyền.
- Với luồng đã có trong Trial, bám theo bố cục và hành vi quan sát được. Dùng component chung của Helios để thực hiện luồng đó. Nếu còn khác biệt cần quyết định hoặc chưa xem được bản mẫu, ghi cụ thể điểm đó trong bàn giao.
- Mở Helios trên Google Chrome trong cùng hồ sơ đã dùng để xem Trial, thao tác cùng luồng và đối chiếu từng điểm vừa sửa. Không cần mở Safari. Ghi rõ phạm vi đã kiểm tra vào `docs/progress-changelog.md`.
