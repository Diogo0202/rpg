export function downloadText(filename:string,content:string,type="application/json") {
  downloadBlob(filename,new Blob([content],{type}));
}

export function downloadGzip(filename:string,content:Uint8Array<ArrayBuffer>) {
  downloadBlob(filename,new Blob([content],{type:"application/gzip"}));
}

function downloadBlob(filename:string,blob:Blob) {
  const url=URL.createObjectURL(blob);
  const anchor=document.createElement("a");anchor.href=url;anchor.download=filename;
  document.body.appendChild(anchor);anchor.click();anchor.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
