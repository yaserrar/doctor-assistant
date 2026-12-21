import { prisma } from '~/server/config/prisma';
import { pdfResponse } from '../../pdf-response';

/** A prescription PDF (any version). Behind the back-office login (src/proxy.ts covers this path). */
export async function GET(_req: Request, ctx: RouteContext<'/fichiers/ordonnances/[id]'>) {
  const { id } = await ctx.params;
  const file = await prisma.prescription.findUnique({ where: { id }, select: { data: true, fileName: true } });
  if (!file) return new Response('Introuvable', { status: 404 });
  return pdfResponse(file.data, file.fileName, 'application/pdf');
}
