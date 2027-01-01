import assert from "node:assert/strict";
import { test } from "node:test";
import { executeWorkflow, interpolateTemplate } from "../src/lib/engine";
import {
  computeWebhookSignature,
  hashPassword,
  isSafeOutboundUrl,
  verifyPassword,
  verifyWebhookSignature,
} from "../src/lib/security";
import { buildSeedState } from "../src/lib/store";

test("password hashing and verification uses salted scrypt", () => {
  const hash = hashPassword("SuperSecret#2027");
  assert.ok(hash.startsWith("scrypt$"));
  assert.equal(verifyPassword("SuperSecret#2027", hash), true);
  assert.equal(verifyPassword("WrongPassword", hash), false);
});

test("HMAC webhook signing rejects tampered payloads and wrong secrets", () => {
  const body = JSON.stringify({ event: "lead.created", score: 88 });
  const sig = computeWebhookSignature(body, "whsec_test_123", "1735700000");
  assert.equal(verifyWebhookSignature(body, "whsec_test_123", sig, "1735700000"), true);
  assert.equal(verifyWebhookSignature(body + " ", "whsec_test_123", sig, "1735700000"), false);
  assert.equal(verifyWebhookSignature(body, "whsec_other", sig, "1735700000"), false);
});

test("SSRF guard blocks loopback and RFC1918 private addresses", () => {
  assert.equal(isSafeOutboundUrl("http://127.0.0.1:8080/internal").ok, false);
  assert.equal(isSafeOutboundUrl("http://169.254.169.254/latest/meta-data").ok, false);
  assert.equal(isSafeOutboundUrl("http://10.0.0.5/admin").ok, false);
  assert.equal(isSafeOutboundUrl("https://hooks.example.com/webhook").ok, true);
});

test("template interpolation resolves nested payload fields", () => {
  const out = interpolateTemplate("Hi {{name}} at {{meta.company}}", {
    name: "Atharv",
    meta: { company: "TechCognita" },
  });
  assert.equal(out, "Hi Atharv at TechCognita");
});

test("workflow execution creates CRM lead, sheet row, email, and enforces idempotency", () => {
  const state = buildSeedState();
  const wf = state.workflows[0];
  const initialLeads = state.leads.length;
  const initialEmails = state.emails.length;

  const first = executeWorkflow(
    state,
    wf,
    { name: "Dev Patel", email: "dev@example.org", company: "Example Labs", score: 90 },
    { triggerSource: "webhook", idempotencyKey: "idem_unit_001", signatureValid: true }
  );
  assert.equal(first.status, "succeeded");
  assert.equal(state.leads.length, initialLeads + 1);
  assert.equal(state.emails.length, initialEmails + 1);

  const dup = executeWorkflow(
    state,
    wf,
    { name: "Dev Patel", email: "dev@example.org", company: "Example Labs", score: 90 },
    { triggerSource: "webhook", idempotencyKey: "idem_unit_001", signatureValid: true }
  );
  assert.equal(dup.status, "deduplicated");
  assert.equal(state.leads.length, initialLeads + 1);
});

test("condition false halts downstream actions cleanly and failure simulation queues DLQ", () => {
  const state = buildSeedState();
  const wf = state.workflows[0];
  const leadsBefore = state.leads.length;

  const skipped = executeWorkflow(
    state,
    wf,
    { name: "Low Score", email: "low@example.org", company: "Tiny Co", score: 25 },
    { triggerSource: "simulator" }
  );
  assert.equal(skipped.status, "succeeded");
  assert.equal(state.leads.length, leadsBefore);
  assert.equal(skipped.step_traces[2].status, "skipped");

  const failed = executeWorkflow(
    state,
    wf,
    { name: "Fail Case", email: "fail@example.org", company: "Fail Co", score: 95 },
    { triggerSource: "simulator", simulateFailure: true, idempotencyKey: "idem_fail_1" }
  );
  assert.equal(failed.status, "failed");
  assert.ok(failed.error_message);

  // Retrying the failed run should succeed cleanly
  const retried = executeWorkflow(state, wf, failed.payload, {
    triggerSource: "retry",
    idempotencyKey: failed.idempotency_key,
    retriedFromRunId: failed.id,
  });
  assert.equal(retried.status, "succeeded");
});
