"use client";

import { useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Bell, Check, Clock, EnvelopeSimple, FitToScreen, FlowArrow, Minus, Plus, X } from "@/lib/icons";
import { initials, type RequestDetail, type RequestStep, type TimelineEntry, type WorkflowDiagram } from "@/lib/request-format";

type DiagramNode = WorkflowDiagram["nodes"][number];
type DiagramEdge = WorkflowDiagram["edges"][number];
type Point = { x: number; y: number };

const nodeLabels: Record<DiagramNode["type"], string> = {
  start: "Bắt đầu",
  approval: "Bước duyệt",
  condition: "Điều kiện",
  notification: "Thông báo",
  email: "Email",
  approved: "Đã duyệt",
  rejected: "Không duyệt"
};

const stepLabels: Record<RequestStep["status"], string> = {
  active: "Chờ duyệt",
  approved: "Đã duyệt",
  rejected: "Không duyệt",
  returned: "Trả lại",
  skipped: "Bỏ qua",
  cancelled: "Đã huỷ"
};

const nodeWidth = 172;
const nodeHeight = 94;
const margin = 32;
const viewKey = "helios.request.workflow.compact";

// Phones read the flow from top to bottom; a row of steps would run off the screen.
const narrowScreen = "(max-width: 620px)";
function subscribeNarrow(notify: () => void) {
  const query = window.matchMedia(narrowScreen);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
}

function arrange(nodes: DiagramNode[], edges: DiagramEdge[], vertical: boolean) {
  const positions = new Map<string, Point>();
  if (!vertical && nodes.length && nodes.every((node) => typeof node.x === "number" && typeof node.y === "number"
    && Math.abs(node.x) < 25_000 && Math.abs(node.y) < 25_000)) {
    const minX = Math.min(...nodes.map((node) => node.x!));
    const minY = Math.min(...nodes.map((node) => node.y!));
    for (const node of nodes) positions.set(node.id, { x: node.x! - minX + margin, y: node.y! - minY + margin });
    return positions;
  }

  const incoming = new Map(nodes.map((node) => [node.id, 0]));
  const outgoing = new Map<string, string[]>();
  for (const edge of edges) {
    incoming.set(edge.target, (incoming.get(edge.target) ?? 0) + 1);
    const targets = outgoing.get(edge.source) ?? [];
    targets.push(edge.target);
    outgoing.set(edge.source, targets);
  }
  const columns = new Map<string, number>();
  const queue = nodes.filter((node) => incoming.get(node.id) === 0).map((node) => node.id);
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    for (const target of outgoing.get(id) ?? []) {
      columns.set(target, Math.max(columns.get(target) ?? 0, (columns.get(id) ?? 0) + 1));
      const remaining = (incoming.get(target) ?? 0) - 1;
      incoming.set(target, remaining);
      if (remaining === 0) queue.push(target);
    }
  }

  const lanes = new Map<number, number>();
  for (const node of nodes) {
    const column = columns.get(node.id) ?? 0;
    const lane = lanes.get(column) ?? 0;
    positions.set(node.id, vertical ? { x: 8 + lane * 184, y: 16 + column * 132 } : { x: margin + column * 244, y: 92 + lane * 140 });
    lanes.set(column, lane + 1);
  }
  if (vertical) {
    // Center each row under the widest one.
    const widest = Math.max(2, ...lanes.values());
    for (const node of nodes) {
      const column = columns.get(node.id) ?? 0;
      positions.get(node.id)!.x += (widest - lanes.get(column)!) * 92;
    }
  }
  return positions;
}

function displayDiagram(request: RequestDetail, steps: RequestStep[]): WorkflowDiagram | null {
  if (request.workflowDiagram?.nodes.length) return request.workflowDiagram;
  if (!steps.length) return null;

  // Also support older records whose workflow version is no longer available.
  const nodes: DiagramNode[] = [{ id: "start", type: "start" },
    ...steps.map(({ nodeId, name }): DiagramNode => ({ id: nodeId, type: "approval", label: name }))];
  if (request.status === "approved" || request.status === "rejected") {
    nodes.push({ id: "result", type: request.status });
  }
  return { nodes, edges: nodes.slice(1).map((node, index) => ({ source: nodes[index].id, target: node.id })) };
}

function visibleRoute(nodes: DiagramNode[], edges: DiagramEdge[], reached: Set<string>) {
  const types = new Map(nodes.map(({ id, type }) => [id, type]));
  const relevant = new Set(reached);
  const queue = [...reached];
  for (let i = 0; i < queue.length; i++) {
    for (const edge of edges) {
      if (edge.target === queue[i] && types.get(edge.source) === "condition" && !relevant.has(edge.source)) {
        relevant.add(edge.source);
        queue.push(edge.source);
      }
    }
  }
  return relevant;
}

export function RequestWorkflowDiagram({ request, timeline, renderSteps }: {
  request: RequestDetail;
  timeline: TimelineEntry[];
  renderSteps: (steps: RequestStep[], showRounds?: boolean) => ReactNode;
}) {
  const view = useRef<HTMLDivElement>(null);
  const marker = useId();
  const [compact, setCompact] = useState(() => typeof window !== "undefined" && window.localStorage.getItem(viewKey) === "true");
  const [zoom, setZoom] = useState(1);
  const [selectedId, setSelectedId] = useState<string>();
  const steps = request.steps.filter((step) => step.round === request.round);
  const diagram = displayDiagram(request, steps);
  const ranks = new Map(diagram?.nodes.map((node, index) => [node.id, index + 1]));
  const currentSteps = new Map(steps.map((step) => [step.nodeId, step]));
  const previous = request.steps.filter((step) => step.round !== request.round);
  const submittedAt = request.submittedAt;
  const selected = selectedId ? currentSteps.get(selectedId) : undefined;
  const reached = new Set(diagram?.nodes.filter((node) => node.type === "start").map((node) => node.id));
  for (const step of steps) reached.add(step.nodeId);
  for (const entry of timeline) {
    if (entry.kind === "action" && entry.action === "notify" && submittedAt && entry.at >= submittedAt
      && typeof entry.data?.nodeId === "string") reached.add(entry.data.nodeId);
  }
  const terminalNodes = diagram?.nodes.filter((node) => node.type === request.status) ?? [];
  if (terminalNodes.length === 1) reached.add(terminalNodes[0].id);

  const shownIds = compact && diagram ? visibleRoute(diagram.nodes, diagram.edges, reached) : null;
  const nodes = diagram?.nodes.filter((node) => !shownIds || shownIds.has(node.id)) ?? [];
  const nodeTypes = new Map(nodes.map(({ id, type }) => [id, type]));
  const edges = diagram?.edges.filter((edge) => nodeTypes.has(edge.source) && nodeTypes.has(edge.target)) ?? [];
  const vertical = useSyncExternalStore(subscribeNarrow, () => window.matchMedia(narrowScreen).matches, () => false);
  const positions = arrange(nodes, edges, vertical);
  const inset = vertical ? 8 : margin;
  const width = Math.max(320, ...Array.from(positions.values(), (point) => point.x + nodeWidth + inset));
  const height = Math.max(280, ...Array.from(positions.values(), (point) => point.y + nodeHeight + margin));

  function fit() {
    if (!view.current) return;
    setZoom(Math.max(0.2, Math.min(1, (view.current.clientWidth - 4) / width, (view.current.clientHeight - 4) / height)));
    view.current.scrollTo(0, 0);
  }

  return (
    <section className="request-flow" aria-label="Sơ đồ quy trình duyệt">
      <div className="request-flow-toolbar">
        <span>{request.workflow
          ? `${request.workflow.name} · Phiên bản ${request.workflow.version}`
          : request.usedDefaultWorkflow ? "Quản lý trực tiếp duyệt" : ""}</span>
        {nodes.length > 0 && <div aria-label="Điều khiển sơ đồ">
          <button type="button" className="secondary-button" aria-pressed={compact} onClick={() => {
            setCompact(!compact);
            window.localStorage.setItem(viewKey, String(!compact));
          }}>{compact ? "Xem đầy đủ" : "Xem rút gọn"}</button>
          <button type="button" className="icon-button" aria-label="Vừa khung" title="Vừa khung" onClick={fit}><FitToScreen size={17} aria-hidden="true" /></button>
          <button type="button" className="icon-button" aria-label="Phóng to" title="Phóng to" disabled={zoom >= 1.6}
            onClick={() => setZoom(Math.min(1.6, zoom + 0.15))}><Plus size={17} aria-hidden="true" /></button>
          <button type="button" className="icon-button" aria-label="Thu nhỏ" title="Thu nhỏ" disabled={zoom <= 0.2}
            onClick={() => setZoom(Math.max(0.2, zoom - 0.15))}><Minus size={17} aria-hidden="true" /></button>
        </div>}
      </div>

      <div className="request-flow-viewport" ref={view} tabIndex={0} aria-label="Vùng xem sơ đồ">
        {nodes.length > 0 ? (
          <div className="request-flow-stage" style={{ width, height, zoom }}>
            <svg className="request-flow-edges" width={width} height={height} aria-hidden="true">
              <defs>
                {[false, true].map((active) => (
                  <marker key={String(active)} id={`${marker}-${active}`} className={active ? "is-reached" : undefined}
                    viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
                    <path d="M 0 0 L 8 4 L 0 8 z" />
                  </marker>
                ))}
              </defs>
              {edges.map((edge, index) => {
                const start = positions.get(edge.source)!;
                const end = positions.get(edge.target)!;
                const branch = edge.branch && (edge.branch === "success" ? "Thành công" : "Thất bại");
                const active = reached.has(edge.target) && reached.has(edge.source);
                if (vertical) {
                  const ends = nodeTypes.get(edge.target);
                  const x1 = start.x + nodeWidth / 2;
                  const x2 = end.x + nodeWidth / 2;
                  // The start pill and the result circle do not fill their boxes.
                  const y1 = start.y + (nodeTypes.get(edge.source) === "start" ? 73 : nodeHeight);
                  const y2 = end.y + (ends === "approved" || ends === "rejected" ? 19 : 0);
                  const bend = Math.max(18, Math.abs(y2 - y1) / 2);
                  return (
                    <g key={index} className={active ? "is-reached" : undefined}>
                      <path d={`M ${x1},${y1} C ${x1},${y1 + bend} ${x2},${y2 - bend} ${x2},${y2}`} markerEnd={`url(#${marker}-${active})`} />
                      {branch && <text x={(x1 + x2) / 2} y={(y1 + y2) / 2}>{branch}</text>}
                    </g>
                  );
                }
                const x1 = start.x + nodeWidth;
                const targetType = nodeTypes.get(edge.target);
                const x2 = end.x + (targetType === "approved" || targetType === "rejected" ? (nodeWidth - 52) / 2 : 0);
                const y1 = start.y + nodeHeight / 2;
                const y2 = end.y + nodeHeight / 2;
                const bend = Math.max(28, Math.abs(x2 - x1) / 2);
                return (
                  <g key={index} className={active ? "is-reached" : undefined}>
                    <path d={`M ${x1},${y1} C ${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}`} markerEnd={`url(#${marker}-${active})`} />
                    {branch && <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 9}>{branch}</text>}
                  </g>
                );
              })}
            </svg>
            {nodes.map((node) => {
              const point = positions.get(node.id)!;
              const step = currentSteps.get(node.id);
              const title = step?.name || node.label || nodeLabels[node.type];
              const status = step ? stepLabels[step.status] : node.type === "approval" ? "Chưa tới bước này" : null;
              const Icon = node.type === "approved" ? Check : node.type === "rejected" ? X
                : node.type === "notification" ? Bell : node.type === "email" ? EnvelopeSimple : FlowArrow;
              const content = (
                <>
                  {node.type !== "approval" && <span className="request-flow-node-icon"><Icon size={node.type === "approved" || node.type === "rejected" ? 22 : 17} aria-hidden="true" /></span>}
                  <strong>{node.type === "approval" ? `#${ranks.get(node.id)} ` : ""}{title}</strong>
                  {status && <span className="request-flow-node-status">
                    {step?.assignees.slice(0, 3).map((person) => <span className="request-flow-avatar" key={person.id} title={person.fullName}>{initials(person.fullName)}</span>)}
                    <Clock size={13} aria-hidden="true" />
                    {status}
                  </span>}
                </>
              );
              const className = `request-flow-node is-${node.type}${reached.has(node.id) ? " is-reached" : ""}${step?.status === "active" ? " is-current" : ""}`;
              const style = { left: point.x, top: point.y, width: nodeWidth, height: nodeHeight };
              return step ? (
                <button key={node.id} type="button" className={className} style={style}
                  aria-pressed={selectedId === node.id} onClick={() => setSelectedId(selectedId === node.id ? undefined : node.id)}>{content}</button>
              ) : <div className={className} style={style} key={node.id}>{content}</div>;
            })}
          </div>
        ) : <p className="request-flow-empty">{request.status === "draft" ? "Đơn chưa được gửi duyệt." : "Chưa có dữ liệu sơ đồ cho đơn này."}</p>}
      </div>
      {selected && <aside className="request-flow-inspector" aria-label="Chi tiết bước duyệt">
        <header><h2>Chi tiết bước duyệt</h2><button type="button" className="icon-button" aria-label="Đóng chi tiết bước duyệt" onClick={() => setSelectedId(undefined)}><X size={16} aria-hidden="true" /></button></header>
        {renderSteps([selected])}
      </aside>}
      {previous.length > 0 && <details className="request-flow-history">
        <summary>Các lần gửi trước</summary>
        {renderSteps(previous, true)}
      </details>}
    </section>
  );
}
