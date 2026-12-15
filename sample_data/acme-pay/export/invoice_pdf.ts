// SAMPLE: fictional demo code for the WhyGraph demo (acme-pay).
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export const runtime = "edge";

export interface InvoiceLine {
  description: string;
  quantity: number;
  unitCents: number;
}

export interface Invoice {
  number: string;
  customerName: string;
  issuedAt: string;
  currency: string;
  lines: InvoiceLine[];
}

export function money(cents: number, currency: string): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
}

export async function renderInvoicePdf(invoice: Invoice): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  page.drawText(`Invoice ${invoice.number}`, { x: 50, y: 780, size: 20, font: bold });
  page.drawText(`Billed to: ${invoice.customerName}`, { x: 50, y: 750, size: 11, font });
  page.drawText(`Issued: ${invoice.issuedAt}`, { x: 50, y: 734, size: 11, font });

  let y = 690;
  let totalCents = 0;
  for (const line of invoice.lines) {
    const amount = line.quantity * line.unitCents;
    totalCents += amount;
    page.drawText(`${line.quantity} x ${line.description}`, { x: 50, y, size: 11, font });
    page.drawText(money(amount, invoice.currency), { x: 450, y, size: 11, font });
    y -= 18;
  }

  page.drawLine({ start: { x: 50, y: y + 6 }, end: { x: 545, y: y + 6 }, color: rgb(0.8, 0.8, 0.8) });
  page.drawText(`Total ${money(totalCents, invoice.currency)}`, { x: 400, y: y - 14, size: 12, font: bold });
  return doc.save();
}

export async function invoiceResponse(invoice: Invoice): Promise<Response> {
  const bytes = await renderInvoicePdf(invoice);
  return new Response(bytes, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="invoice-${invoice.number}.pdf"`,
    },
  });
}
