---
id: cp-9a1c
title: "Add invoice PDF export with pdfkit (switched to pdf-lib)"
kind: checkpoint
dataset: checkpoints_sample
date: "2025-08-21"
provenance: sample
code_refs:
  - {file: export/invoice_pdf.ts, line: 2, symbol: PDFDocument}
  - {file: export/invoice_pdf.ts, line: 24, symbol: renderInvoicePdf}
---
> SAMPLE: fictional data, formatted like `entire checkpoint explain` output.

```text
Checkpoint ID: cp-9a1c
Session:       sess-9c02ab (2025-08-21 13:25 UTC)
Agent:         Claude Code
Commit:        b3e7f10
Intent:        Invoice PDF export

Prompts:
  1. "add PDF export using pdfkit"

Files touched:
  A export/invoice_pdf.ts  @@ -0,0 +1,57 @@ renderInvoicePdf
    - import PDFDocument from "pdfkit"   (first attempt)
    + import { PDFDocument, StandardFonts } from "pdf-lib"
    + export const runtime = "edge"

Outcome:       switched to pdf-lib (ADR-009)

Summary:
  pdfkit@0.14 needs Node's fs module to load font metrics, so the edge
  build failed with "Module not found: Can't resolve 'fs'". The agent
  rewrote renderInvoicePdf with pdf-lib, which runs on the edge runtime
  with standard fonts. The choice was recorded in ADR-009.
```
