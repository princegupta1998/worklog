export const TASK_STATUSES = ["todo", "in_progress", "review", "blocked", "done"] as const;
export const TASK_PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export const WEBSITE_STATUSES = ["active", "maintenance", "archived"] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];
export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export type WebsiteStatus = (typeof WEBSITE_STATUSES)[number];

export const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "To do",
  in_progress: "In progress",
  review: "In review",
  blocked: "Blocked",
  done: "Done",
};

export const PRIORITY_LABEL: Record<TaskPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  urgent: "Urgent",
};

export const CATEGORY_SUGGESTIONS = [
  "New feature",
  "Bug fix",
  "Design / UI",
  "Content update",
  "Performance",
  "SEO",
  "Security",
  "Audit / QA",
  "Plugin / Integration",
  "Maintenance",
  "Migration",
  "Meeting / Call",
];

export const SOURCE_SUGGESTIONS = ["Job", "Freelance", "Personal"];

export const CREDENTIAL_KINDS = [
  "WP Admin",
  "Shopify Admin",
  "Hosting panel",
  "cPanel",
  "FTP / SFTP",
  "SSH",
  "Database",
  "Email",
  "Domain registrar",
  "Cloudflare",
  "Google / Analytics",
  "API key",
  "Other",
];

export const SHARE_CHANNELS = ["Slack", "WhatsApp", "Email", "Google Chat", "Teams", "In person", "Phone", "Other"];

export interface Website {
  id: string;
  name: string;
  url: string | null;
  client: string | null;
  platform: string | null;
  hosting: string | null;
  status: WebsiteStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  website_id: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  category: string | null;
  source: string | null;
  tags: string[];
  started_at: string | null;
  due_date: string | null;
  completed_at: string | null;
  estimated_minutes: number | null;
  created_at: string;
  updated_at: string;
}

export interface TaskWithRelations extends Task {
  website: Pick<Website, "id" | "name" | "url"> | null;
  time_entries: { minutes: number }[];
}

export interface TimeEntry {
  id: string;
  task_id: string;
  work_date: string;
  minutes: number;
  note: string | null;
  created_at: string;
}

export interface Credential {
  id: string;
  website_id: string;
  label: string;
  kind: string;
  login_url: string | null;
  username: string | null;
  notes: string | null;
  last_rotated_at: string;
  created_at: string;
  updated_at: string;
}

export interface CredentialShare {
  id: string;
  credential_id: string;
  shared_with: string;
  contact: string | null;
  channel: string | null;
  purpose: string | null;
  shared_at: string;
  revoked_at: string | null;
  created_at: string;
}

export interface ActivityEntry {
  id: number;
  entity_type: string;
  entity_id: string | null;
  action: string;
  summary: string;
  meta: Record<string, unknown>;
  created_at: string;
}

export type ActionResult<T = undefined> = { ok: true; data?: T; message?: string } | { ok: false; error: string };
