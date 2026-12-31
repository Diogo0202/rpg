import qrcode from "qrcode-generator";

/** QR em SVG, com fundo claro e margem de 4 módulos para a câmera ler no tema escuro. */
export function QrCode({ text, label }: { text: string; label: string }) {
  const code = qrcode(0, "M");
  code.addData(text);
  code.make();
  const size = code.getModuleCount();
  const margin = 4;
  let path = "";
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      if (code.isDark(row, column)) path += `M${column + margin} ${row + margin}h1v1h-1z`;
    }
  }
  const view = size + margin * 2;
  return <svg role="img" aria-label={label} viewBox={`0 0 ${view} ${view}`} shapeRendering="crispEdges">
    <rect width={view} height={view} fill="#fff" />
    <path d={path} fill="#000" />
  </svg>;
}
