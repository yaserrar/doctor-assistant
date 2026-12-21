import { prisma } from '~/server/config/prisma';
import { pdfResponse } from '../../pdf-response';

/** A bilan as the patient sent it. Behind the back-office login (src/proxy.ts covers this path). */
export async function GET(_req: Request, ctx: RouteContext<'/fichiers/bilans/[id]'>) {
  const { id } = await ctx.params;
  const file = await prisma.attachment.findUnique({
    where: { id },
    select: { data: true, fileName: true, mimeType: true },
  });
  if (!file) return new Response('Introuvable', { status: 404 });
  return pdfResponse(file.data, file.fileName ?? 'bilan.pdf', file.mimeType);
}
