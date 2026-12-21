/**
 * Serves a stored document inline (opens in the browser's PDF viewer). Medical documents: never cached by a
 * shared cache, never sniffed into another type.
 */
export function pdfResponse(data: Uint8Array, fileName: string, mimeType: string) {
  const isPdf = mimeType === 'application/pdf';
  const safeName = fileName.replace(/[^\w.\- ]+/g, '_');
  return new Response(new Uint8Array(data), {
    headers: {
      'content-type': isPdf ? 'application/pdf' : 'application/octet-stream',
      'content-disposition': `${isPdf ? 'inline' : 'attachment'}; filename="${safeName}"`,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}
