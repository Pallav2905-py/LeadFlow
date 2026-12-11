/**
 * CSV helpers shared by server exports and client downloads.
 */

/**
 * Neutralise spreadsheet formula injection: cells starting with = + - @
 * (or tab / carriage return) are prefixed with an apostrophe.
 */
export function csvSafe(value) {
  const text = value === null || value === undefined ? "" : String(value);
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

/** HTTP response that downloads `csv` as a file (UTF-8 BOM so Excel shows Hindi/Marathi). */
export function csvResponse(csv, filename) {
  return new Response(`﻿${csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename.replace(/[^\w.-]/g, "_")}"`,
      "Cache-Control": "no-store",
    },
  });
}

/** Trigger a CSV download in the browser. */
export function downloadCsv(csv, filename) {
  const blob = new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
