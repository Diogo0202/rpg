import { registerPlugin } from "@capacitor/core";
import type { SheetBackup } from "./sheet-backup";

interface JsonExportPlugin {
  save(options: { filename: string; content: string; pdf?: boolean }): Promise<void>;
}

export async function downloadJson(filename: string, data: unknown): Promise<void> {
  const content = JSON.stringify(data, null, 2);
  if (content === undefined) throw new Error("O arquivo JSON está vazio.");

  if (import.meta.env.VITE_ANDROID_APK) {
    const exporter = registerPlugin<JsonExportPlugin>("JsonExport");
    await exporter.save({ filename, content });
    return;
  }

  downloadBlob(filename, new Blob([content], { type: "application/json" }));
}

export async function downloadPdf(filename: string, backup: SheetBackup): Promise<void> {
  const { createSheetPdf, sheetPdfBase64 } = await import("./sheet-pdf");
  if (import.meta.env.VITE_ANDROID_APK) {
    const exporter = registerPlugin<JsonExportPlugin>("JsonExport");
    await exporter.save({ filename, content: await sheetPdfBase64(backup), pdf: true });
    return;
  }
  const bytes = await createSheetPdf(backup);
  downloadBlob(filename, new Blob([Uint8Array.from(bytes)], { type: "application/pdf" }));
}

function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
