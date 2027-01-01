export type Role = "owner" | "operator" | "viewer";

export type StepType =
  | "webhook.received"
  | "schedule.cron"
  | "form.submitted"
  | "condition.branch"
  | "transform.map"
  | "lead.upsert"
  | "sheet.append"
  | "email.notify"
  | "http.webhook";

export interface WorkflowStep {
  id: string;
  type: StepType;
  label: string;
  config: Record<string, string | number | boolean>;
}

export interface Workflow {
  id: string;
  workspace_id: string;
  name: string;
  slug: string;
  description: string;
  category: "sales" | "billing" | "support" | "devops" | "operations";
  is_active: boolean;
  signing_secret: string;
  steps: WorkflowStep[];
  sample_payload: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface StepTrace {
  step_id: string;
  step_type: StepType;
  label: string;
  status: "succeeded" | "skipped" | "failed";
  duration_ms: number;
  input: Record<string, unknown>;
  output: Record<string, unknown>;
  error?: string;
}

export interface WorkflowRun {
  id: string;
  workflow_id: string;
  workflow_name: string;
  workflow_slug: string;
  status: "succeeded" | "failed" | "deduplicated";
  trigger_source: "webhook" | "manual" | "retry" | "simulator" | "cron";
  idempotency_key: string | null;
  signature_valid: boolean;
  duration_ms: number;
  payload: Record<string, unknown>;
  step_traces: StepTrace[];
  error_message: string | null;
  retried_from_run_id: string | null;
  created_at: string;
}

export interface CrmLead {
  id: string;
  name: string;
  email: string;
  company: string;
  score: number;
  status: "qualified" | "new" | "urgent" | "contacted";
  source_workflow: string;
  notes: string;
  created_at: string;
}

export interface SheetRow {
  id: string;
  sheet_name: string;
  values: Record<string, string | number | boolean>;
  workflow_slug: string;
  run_id: string;
  created_at: string;
}

export interface EmailMessage {
  id: string;
  recipient: string;
  subject: string;
  body: string;
  status: "sent-simulated" | "queued";
  workflow_slug: string;
  run_id: string;
  created_at: string;
}

export interface ApiKeyRecord {
  id: string;
  label: string;
  prefix: string;
  key_hash: string;
  scope: "webhooks:write" | "workflows:read" | "admin:full";
  created_by: string;
  created_at: string;
  last_used_at: string | null;
}

export interface AuditLogEntry {
  id: string;
  actor_name: string;
  actor_role: string;
  action: string;
  resource: string;
  details: string;
  created_at: string;
}

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  role: Role;
  password_hash: string;
  created_at: string;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  created_at: string;
}

export interface StoreState {
  workspace_name: string;
  users: UserRecord[];
  workflows: Workflow[];
  runs: WorkflowRun[];
  leads: CrmLead[];
  sheet_rows: SheetRow[];
  emails: EmailMessage[];
  api_keys: ApiKeyRecord[];
  audit_logs: AuditLogEntry[];
}
