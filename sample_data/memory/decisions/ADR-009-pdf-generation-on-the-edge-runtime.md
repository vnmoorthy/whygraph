---
id: ADR-009
title: "PDF generation on the edge runtime"
kind: decision
dataset: decisions
date: "2025-08-25"
provenance: sample
code_refs:
  - {file: export/invoice_pdf.ts, line: 2, symbol: PDFDocument}
  - {file: export/invoice_pdf.ts, line: 4, symbol: runtime}
---
> SAMPLE: fictional architecture decision record.

# ADR-009: PDF generation on the edge runtime

**Status:** Accepted · **Date:** 2025-08-25 · **Owner:** Dev (staff eng)

## Context
Invoice export runs on the edge runtime, which has no Node `fs` module. The first attempt with pdfkit failed there (checkpoint cp-9a1c).

## Decision
Generate invoice PDFs with pdf-lib and its built-in standard fonts. `export/invoice_pdf.ts` declares the edge runtime.

## Rejected alternatives
- pdfkit@0.14: depends on `fs` for font metrics and breaks the edge build.
- Headless Chrome rendering: too heavy and slow for the edge.
