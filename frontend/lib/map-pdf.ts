/**
 * PDF de uma página A4 com o mapa em JPEG. Sem DOM e sem dependências:
 * o arquivo é montado byte a byte para que os deslocamentos do xref fechem.
 */

const A4_SHORT = 595.28;
const A4_LONG = 841.89;
const MARGIN = 24;

/** As partes textuais do PDF são ASCII, então um caractere vale um byte. */
const ascii = (value: string) => Uint8Array.from(value, (char) => char.charCodeAt(0));

/** Texto do PDF em UTF-16BE com BOM, escrito em hexadecimal: acentos, parênteses e barras passam sem escape. */
const textString = (value: string) => `<FEFF${Array.from({ length: value.length }, (_, index) => value.charCodeAt(index).toString(16).padStart(4, "0")).join("").toUpperCase()}>`;

const number = (value: number) => String(Math.round(value * 100) / 100);

function concat(parts: Uint8Array[]): Uint8Array {
  const bytes = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.length;
  }
  return bytes;
}

export function buildMapPdf({ jpeg, imageWidth, imageHeight, title }: { jpeg: Uint8Array; imageWidth: number; imageHeight: number; title: string }): Uint8Array<ArrayBuffer> {
  const landscape = imageWidth > imageHeight;
  const pageWidth = landscape ? A4_LONG : A4_SHORT;
  const pageHeight = landscape ? A4_SHORT : A4_LONG;
  const scale = Math.min((pageWidth - 2 * MARGIN) / imageWidth, (pageHeight - 2 * MARGIN) / imageHeight);
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  const content = ascii(`q ${number(width)} 0 0 ${number(height)} ${number((pageWidth - width) / 2)} ${number((pageHeight - height) / 2)} cm /Map Do Q`);
  const stream = (dictionary: string, data: Uint8Array) => concat([ascii(`<< ${dictionary}/Length ${data.length} >>\nstream\n`), data, ascii("\nendstream")]);

  const objects = [
    ascii("<< /Type /Catalog /Pages 2 0 R >>"),
    ascii("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"),
    ascii(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Map 4 0 R >> >> /Contents 5 0 R >>`),
    stream(`/Type /XObject /Subtype /Image /Width ${imageWidth} /Height ${imageHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode `, jpeg),
    stream("", content),
    ascii(`<< /Title ${textString(title)} >>`),
  ];

  // O comentário com bytes altos avisa aos leitores que o arquivo é binário.
  const parts = [concat([ascii("%PDF-1.4\n%"), new Uint8Array([0xe2, 0xe3, 0xcf, 0xd3]), ascii("\n")])];
  let offset = parts[0].length;
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    const object = concat([ascii(`${index + 1} 0 obj\n`), body, ascii("\nendobj\n")]);
    offsets.push(offset);
    offset += object.length;
    parts.push(object);
  });
  const entries = offsets.map((position) => `${String(position).padStart(10, "0")} 00000 n \n`).join("");
  parts.push(ascii(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${entries}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${objects.length} 0 R >>\nstartxref\n${offset}\n%%EOF\n`));
  return concat(parts) as Uint8Array<ArrayBuffer>;
}
