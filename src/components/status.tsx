import { Badge, type Tone } from "@/components/ui";
import { PRIORITY_LABEL, STATUS_LABEL, type TaskPriority, type TaskStatus, type WebsiteStatus } from "@/lib/types";

export const STATUS_TONE: Record<TaskStatus, Tone> = {
  todo: "zinc",
  in_progress: "blue",
  review: "violet",
  blocked: "red",
  done: "green",
};

const PRIORITY_TONE: Record<TaskPriority, Tone> = {
  low: "zinc",
  medium: "blue",
  high: "amber",
  urgent: "red",
};

const WEBSITE_TONE: Record<WebsiteStatus, Tone> = {
  active: "green",
  maintenance: "amber",
  archived: "zinc",
};

export function StatusBadge({ status }: { status: TaskStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>;
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  return <Badge tone={PRIORITY_TONE[priority]}>{PRIORITY_LABEL[priority]}</Badge>;
}

export function WebsiteStatusBadge({ status }: { status: WebsiteStatus }) {
  return <Badge tone={WEBSITE_TONE[status]}>{status[0].toUpperCase() + status.slice(1)}</Badge>;
}
