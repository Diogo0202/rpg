import { PDFDocument, StandardFonts } from "pdf-lib";
import { parseBackupText, validateBackup, type SheetBackup } from "./sheet-backup.ts";

const PDF_MARKER = "RPG Atlas | Ficha v1\n";
const MAX_PDF_BYTES = 10 * 1_048_576;

export async function readSheetPdf(file: File): Promise<SheetBackup[]> {
  if (file.size > MAX_PDF_BYTES) throw new Error("O PDF ultrapassa o limite de 10 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") {
    throw new Error("Selecione um arquivo PDF válido.");
  }

  let subject: string | undefined;
  try {
    const doc = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: true });
    subject = doc.getSubject();
  } catch {
    throw new Error("Não foi possível ler o PDF. Confira se o arquivo abre sem senha.");
  }
  if (!subject?.startsWith(PDF_MARKER)) {
    throw new Error("Este PDF não contém dados de ficha. Selecione um PDF gerado em Exportar PDF no RPG Atlas.");
  }
  return parseBackupText(subject.slice(PDF_MARKER.length));
}

export async function createSheetPdf(input: SheetBackup): Promise<Uint8Array> {
  return (await makeSheetPdf(input)).save();
}

export async function sheetPdfBase64(input: SheetBackup): Promise<string> {
  return (await makeSheetPdf(input)).saveAsBase64();
}

async function makeSheetPdf(input: SheetBackup): Promise<PDFDocument> {
  const backup = validateBackup(input);
  const doc = await PDFDocument.create();
  doc.setTitle(backup.name);
  doc.setSubject(PDF_MARKER + JSON.stringify(backup));

  const font = await doc.embedFont(StandardFonts.Helvetica);
  const supported = new Set(font.getCharacterSet());
  const pageSize: [number, number] = [595, 842];
  const margin = 44;
  let page = doc.addPage(pageSize);
  let y = pageSize[1] - margin;
  function draw(text: string, size = 11) {
    // The printable page uses WinAnsi. The editable backup preserves the original text.
    for (const paragraph of text.split(/\r?\n/)) {
      const clean = Array.from(paragraph, (char) => supported.has(char.codePointAt(0)!) ? char : "?").join("");
      let rest = clean.replace(/\s+/g, " ").trim();
      while (rest) {
        let end = rest.length;
        const maxWidth = pageSize[0] - margin * 2;
        if (font.widthOfTextAtSize(rest, size) > maxWidth) {
          let low = 1;
          while (low < end) {
            const mid = Math.ceil((low + end) / 2);
            if (font.widthOfTextAtSize(rest.slice(0, mid), size) <= maxWidth) low = mid;
            else end = mid - 1;
          }
          end = rest.lastIndexOf(" ", low);
          if (end <= 0) end = low;
        }
        if (y < margin + size) {
          page = doc.addPage(pageSize);
          y = pageSize[1] - margin;
        }
        page.drawText(rest.slice(0, end), { x: margin, y, size, font });
        rest = rest.slice(end).trimStart();
        y -= size + 5;
      }
    }
  }

  draw(backup.name, 21);
  draw(`${backup.template.name} · versão ${backup.template.version}`);
  y -= 14;
  for (const field of backup.template.fields) {
    const value = backup.values[field.id];
    if (value === undefined || value === "" || (Array.isArray(value) && value.length === 0)) continue;
    draw(`${field.label}: ${Array.isArray(value) ? value.join(", ") : String(value)}`);
  }
  if (backup.inventory?.length) {
    y -= 14;
    draw("Equipamento", 15);
    for (const item of backup.inventory) draw(`${item.name} × ${item.quantity}${item.notes ? ` · ${item.notes}` : ""}`);
  }
  if (backup.effects.length) {
    y -= 14;
    draw("Efeitos", 15);
    for (const effect of backup.effects) draw(`${effect.label} (${effect.delta >= 0 ? "+" : ""}${effect.delta})${effect.enabled ? "" : " · inativo"}`);
  }
  return doc;
}
