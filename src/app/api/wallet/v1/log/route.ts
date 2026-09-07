/**
 * Bitácora de errores que reporta el propio Wallet.
 *
 *   POST /api/wallet/v1/log
 *
 * Apple lo marca como opcional. Implementalo igual: es la única ventana que
 * tenés a lo que el iPhone piensa de tus tarjetas. Acá aparecen los errores de
 * firma, los rechazos de TLS y los códigos HTTP que devolvió tu propio web
 * service, que de otra forma no verías nunca.
 */

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { logs?: string[] };
    for (const line of body.logs ?? []) {
      console.warn("[apple-wallet]", line);
    }
  } catch {
    // Un cuerpo ilegible no amerita romperle el reintento al dispositivo.
  }
  return new Response(null, { status: 200 });
}
