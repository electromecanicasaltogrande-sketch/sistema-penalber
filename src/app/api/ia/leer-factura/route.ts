import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;

const FacturaLeida = z.object({
  tipo_comprobante: z.enum(["Factura A", "Factura B", "Factura C", "Nota de Crédito", "Remito", "Otro"]),
  proveedor_razon_social: z.string(),
  proveedor_cuit: z.string(),
  receptor_cuit: z.string(),
  punto_venta: z.string(),
  numero: z.string(),
  fecha: z.string(),
  neto: z.number(),
  iva: z.number(),
  otros_impuestos: z.number(),
  total: z.number(),
  items: z.array(
    z.object({
      codigo: z.string(),
      descripcion: z.string(),
      marca: z.string(),
      cantidad: z.number(),
      precio_unitario: z.number(),
    }),
  ),
  observaciones: z.string(),
});

export type FacturaLeidaIA = z.infer<typeof FacturaLeida>;

const INSTRUCCIONES = `Leés comprobantes de compra (facturas, notas de crédito, remitos) que reciben dos empresas de repuestos eléctricos del automotor en Concordia, Entre Ríos, Argentina:
- PEÑALBER RAFAEL MARTIN, CUIT 20245944064
- ELECTROTECNICA PEÑALBER, CUIT 20080390174
Esas dos son siempre el receptor (el cliente); el proveedor es quien emite el comprobante.

Extraé los datos tal como aparecen. Reglas:
- CUITs: solo los 11 dígitos, sin guiones. Si no se ve, cadena vacía.
- punto_venta: los 4 o 5 dígitos del punto de venta (ej. "0003"); numero: el número del comprobante sin el punto de venta (ej. "00012345").
- fecha: formato AAAA-MM-DD (en Argentina los comprobantes usan DD/MM/AAAA).
- Importes como números (sin $, sin separador de miles; la coma decimal argentina es el punto decimal). Si un importe no figura, 0.
- neto: importe neto gravado (más no gravado y exento si los hubiera); iva: suma de todas las alícuotas de IVA; otros_impuestos: percepciones, ingresos brutos, impuestos internos y otros tributos.
- items: un renglón por artículo con su código del proveedor tal cual (respetá letras, guiones y ceros), descripción, marca si figura (si no, cadena vacía), cantidad y precio unitario sin IVA. Si un dato no se lee con certeza, dejalo vacío o en 0 en lugar de inventarlo.
- observaciones: avisá en una oración corta si algo no se pudo leer bien, si la imagen está cortada o si los totales no cierran. Si todo está bien, cadena vacía.`;

const LIMITE_BYTES = 4 * 1024 * 1024;
const TIPOS_IMAGEN = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "No autorizado." }, { status: 401 });

  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      { error: "Falta configurar la clave ANTHROPIC_API_KEY en Vercel para usar la lectura con IA." },
      { status: 503 },
    );
  }

  const form = await request.formData();
  const archivo = form.get("archivo");
  if (!(archivo instanceof File)) return NextResponse.json({ error: "No llegó ningún archivo." }, { status: 400 });
  if (archivo.size > LIMITE_BYTES) {
    return NextResponse.json({ error: "El archivo es muy grande (máximo 4 MB)." }, { status: 400 });
  }

  const datos = Buffer.from(await archivo.arrayBuffer()).toString("base64");
  const esPdf = archivo.type === "application/pdf";
  const tipoImagen = TIPOS_IMAGEN.find((t) => t === archivo.type);
  if (!esPdf && !tipoImagen) {
    return NextResponse.json({ error: "Formato no soportado. Usá una foto (JPG/PNG) o un PDF." }, { status: 400 });
  }

  const adjunto: Anthropic.Beta.BetaContentBlockParam = esPdf
    ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: datos } }
    : { type: "image", source: { type: "base64", media_type: tipoImagen!, data: datos } };

  const client = new Anthropic();
  try {
    const respuesta = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(FacturaLeida) },
      system: INSTRUCCIONES,
      messages: [
        {
          role: "user",
          content: [adjunto, { type: "text", text: "Extraé los datos de este comprobante." }],
        },
      ],
    });

    if (respuesta.stop_reason === "refusal") {
      return NextResponse.json({ error: "La IA no pudo procesar este archivo." }, { status: 422 });
    }
    if (respuesta.stop_reason === "max_tokens" || !respuesta.parsed_output) {
      return NextResponse.json(
        { error: "No se pudo leer el comprobante completo. Probá con una foto más nítida o cargalo a mano." },
        { status: 422 },
      );
    }
    return NextResponse.json({ factura: respuesta.parsed_output });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) {
      return NextResponse.json({ error: "Demasiadas lecturas seguidas, esperá unos segundos." }, { status: 429 });
    }
    if (error instanceof Anthropic.AuthenticationError) {
      return NextResponse.json({ error: "La clave ANTHROPIC_API_KEY no es válida." }, { status: 500 });
    }
    if (error instanceof Anthropic.APIError) {
      return NextResponse.json({ error: `Error de la IA (${error.status}). Probá de nuevo.` }, { status: 502 });
    }
    throw error;
  }
}
