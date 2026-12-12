// Versión publicada actualmente (cambia con cada deploy). La app la compara con la suya
// para mostrar el aviso de actualización obligatoria.
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(
    { version: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.VERCEL_DEPLOYMENT_ID ?? "dev" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
