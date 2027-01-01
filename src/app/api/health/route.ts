import { NextResponse } from "next/server";
import { readStore } from "@/lib/store";

export async function GET() {
  const store = readStore();
  return NextResponse.json({
    status: "ok",
    service: "FlowForge Ops API",
    version: "1.0.0",
    storage_mode: process.env.DATABASE_URL ? "postgresql" : "json-demo-store",
    counts: {
      workflows: store.workflows.length,
      active_workflows: store.workflows.filter((w) => w.is_active).length,
      runs: store.runs.length,
      leads: store.leads.length,
      sheet_rows: store.sheet_rows.length,
      emails: store.emails.length,
    },
  });
}
