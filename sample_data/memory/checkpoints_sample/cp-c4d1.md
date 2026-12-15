---
id: cp-c4d1
title: "Debug invoice download 500 for a customer"
kind: checkpoint
dataset: checkpoints_sample
date: "2026-01-27"
provenance: sample
code_refs:
  - {file: export/invoice_pdf.ts, line: 20, symbol: money}
---
> SAMPLE: fictional data, formatted like `entire checkpoint explain` output.

```text
Checkpoint ID: cp-c4d1
Session:       sess-0c4d1f (2026-01-27 15:48 UTC)
Agent:         Claude Code
Commit:        none (investigation only)
Intent:        Debug invoice download returning 500

Prompts:
  1. "invoice download returns 500 for this customer, ticket pasted
     below: 'Dana Okafor (dana.okafor@northwind.example) cannot download
     invoice INV-20931 for order ord_55102, gets a server error'"

Files touched:
  (none; read export/invoice_pdf.ts)

Outcome:       no code change; data fix

Summary:
  The agent reproduced the 500 with the customer's invoice and traced it
  to money(): the invoice had an empty currency code, so
  Intl.NumberFormat threw a RangeError. Support corrected the invoice
  record.
```
