import { NextResponse } from "next/server";
import { readStore } from "@/lib/store";

export async function GET() {
  const store = readStore();
  return NextResponse.json({
    leads: store.leads,
    sheet_rows: store.sheet_rows,
    emails: store.emails,
    audit_logs: store.audit_logs,
  });
}
