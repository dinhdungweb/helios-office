"use client";
import { Fragment } from "react";
import { CaretLeft as ArrowLeft, CaretRight as ArrowRight, CheckCircle, Circle as Play, ClipboardText, FlowArrow, Plus, Trash, X } from "@/lib/icons";
import { TASK_STATUS_LABEL, formatShortDateTime, type WorkflowRunTask, type WorkflowTaskNode } from "@/lib/workflows";
import css from "./workflow.module.css";

const durationLabel = (node: WorkflowTaskNode) => `${node.duration}${node.unit === "hour" ? "h" : "d"}`;

// WF-04: Trial's sequential diagram — Bắt đầu, trigger #1, the process node, each Công việc
// joined by "Thành công", then Hoàn thành quy trình; any step can end in Hủy bỏ quy trình.
export function WorkflowDiagram({ processName, nodes, tasks, editable = false, onOpenProcess, onOpenNode, onAddNode, onRemoveNode, onMoveNode }: {
  processName: string;
  nodes: WorkflowTaskNode[];
  tasks?: WorkflowRunTask[];
  editable?: boolean;
  onOpenProcess?: () => void;
  onOpenNode?: (index: number) => void;
  onAddNode?: () => void;
  onRemoveNode?: (index: number) => void;
  onMoveNode?: (index: number, offset: -1 | 1) => void;
}) {
  const byNode = new Map(tasks?.map((task) => [task.nodeId, task]));
  const runEnded = tasks?.length ? tasks.every((task) => task.status === "done") : false;
  const runCancelled = tasks?.some((task) => task.status === "cancelled") ?? false;
  const ProcessTag = onOpenProcess ? "button" : "div";
  return <div className={css.canvas} aria-label="Sơ đồ quy trình">
    <div className={css.flow}>
      <div className={css.node} data-kind="trigger"><span className={css.nodeIcon}><FlowArrow size={15} /></span><span><strong>Tạo công việc quy trình</strong><small>#1</small></span></div>
      <Arrow />
      <div className={css.node} data-kind="start"><span className={css.nodeIcon}><Play size={14} /></span><strong>Bắt đầu</strong></div>
      <Arrow />
      <ProcessTag className={css.node} data-kind="process" {...(onOpenProcess ? { type: "button" as const, onClick: onOpenProcess, "aria-label": `Cài đặt công việc quy trình ${processName}` } : {})}>
        <span className={css.nodeIcon}><ClipboardText size={15} /></span><span><strong>{processName || "Công việc quy trình"}</strong><small>#4</small></span>
      </ProcessTag>
      {nodes.map((node, index) => {
        const task = byNode.get(node.id);
        const Tag = onOpenNode ? "button" : "div";
        return <Fragment key={node.id}>
          <Arrow label={index ? "Thành công" : undefined} />
          <div className={css.flowColumn}>
            <div className={css.nodeWrap}>
              <Tag className={css.node} data-kind="task" data-status={task?.status} {...(onOpenNode ? { type: "button" as const, onClick: () => onOpenNode(index), "aria-label": `Cài đặt công việc ${node.name}` } : {})}>
                <span className={css.nodeIcon}>#{index + 5}</span>
                <span>
                  <strong>{node.name}</strong>
                  <small>{task ? `${TASK_STATUS_LABEL[task.status]}${task.status === "done" || task.status === "cancelled" ? ` · ${formatShortDateTime(task.finishedAt)}` : task.dueAt ? ` · hạn ${formatShortDateTime(task.dueAt)}` : ` · ${durationLabel(node)}`}` : `Công việc · ${durationLabel(node)}`}</small>
                </span>
              </Tag>
              {editable && <span className={css.nodeTools}>
                {index > 0 && <button type="button" aria-label={`Chuyển ${node.name} lên trước`} onClick={() => onMoveNode?.(index, -1)}><ArrowLeft size={12} /></button>}
                {index < nodes.length - 1 && <button type="button" aria-label={`Chuyển ${node.name} ra sau`} onClick={() => onMoveNode?.(index, 1)}><ArrowRight size={12} /></button>}
                <button type="button" aria-label={`Xóa ${node.name}`} onClick={() => onRemoveNode?.(index)}><Trash size={12} /></button>
              </span>}
            </div>
            <div className={css.branch}><Arrow label="Huỷ bỏ" /><div className={css.node} data-kind="cancel" data-status={task?.status === "cancelled" ? "cancelled" : undefined}><span className={css.nodeIcon}><X size={14} /></span><strong>Hủy bỏ quy trình</strong></div></div>
          </div>
        </Fragment>;
      })}
      {editable && <><Arrow /><button className={css.addNode} type="button" aria-label="Thêm công việc" onClick={onAddNode}><Plus size={18} /></button></>}
      <Arrow label={nodes.length ? "Thành công" : undefined} />
      <div className={css.node} data-kind="end" data-status={runEnded ? "done" : tasks && !runCancelled ? "waiting" : undefined}><span className={css.nodeIcon}><CheckCircle size={15} /></span><strong>Hoàn thành quy trình</strong></div>
    </div>
  </div>;
}

function Arrow({ label }: { label?: string }) {
  return <span className={css.arrow} aria-hidden="true">{label && <span>{label}</span>}</span>;
}
