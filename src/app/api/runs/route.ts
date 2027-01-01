import { NextResponse } from "next/server";
import { readStore } from "@/lib/store";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const statusFilter = searchParams.get("status");
  const workflowSlug = searchParams.get("workflow");

  const store = readStore();
  let items = store.runs;
  if (statusFilter && statusFilter !== "all") {
    items = items.filter((r) => r.status === statusFilter);
  }
  if (workflowSlug && workflowSlug !== "all") {
    items = items.filter((r) => r.workflow_slug === workflowSlug);
  }
  return NextResponse.json({ items: items.slice(0, 60) });
}
