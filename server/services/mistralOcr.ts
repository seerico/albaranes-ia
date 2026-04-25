// Mistral OCR integration for processing Spanish "albaranes" (delivery notes).
// Uploads the file to Mistral Files API, gets a signed URL, runs OCR, then
// uses mistral-large-latest to extract structured JSON.

import fs from "node:fs";
import path from "node:path";
import { Mistral } from "@mistralai/mistralai";
import type { OCRResult } from "./ocr-simulado";

// The structured shape we ask Mistral to return
interface MistralAlbaranJSON {
  proveedor: string;
  nif: string;
  numero: string;
  fecha: string; // ISO YYYY-MM-DD
  total: number;
  formato: "ticket_termico" | "matricial" | "a4_estandar";
  lineas: Array<{
    descripcion: string;
    codigo: string;
    cantidad: number;
    unidad: string;
    precio_unitario: number;
    total: number;
    descuento_pct?: number;
  }>;
}

const SYSTEM_PROMPT = `Eres un extractor de albaranes de proveedores españoles para un bar/restaurante.
Tu tarea es extraer los datos del albarán en formato JSON estructurado.
Si no encuentras un campo, déjalo vacío ("") o a 0 según corresponda.
Las cantidades pueden ser decimales (usa punto como separador decimal).
El campo "formato" debe ser:
  - "ticket_termico" para tickets estrechos (rol de papel térmico)
  - "matricial" para impresoras de puntos matriciales
  - "a4_estandar" para hojas A4 normales o similares
Devuelve ÚNICAMENTE el objeto JSON, sin texto adicional.`;

const USER_PROMPT = `Extrae todos los datos del siguiente albarán y devuélvelos en este JSON exacto:
{
  "proveedor": "nombre del proveedor",
  "nif": "NIF o CIF del proveedor",
  "numero": "número de albarán",
  "fecha": "YYYY-MM-DD",
  "total": 0.00,
  "formato": "ticket_termico | matricial | a4_estandar",
  "lineas": [
    {
      "descripcion": "descripción del producto",
      "codigo": "código del producto",
      "cantidad": 0,
      "unidad": "Kg | Caja | Botella | Unidad | Barril | ...",
      "precio_unitario": 0.00,
      "total": 0.00,
      "descuento_pct": 0
    }
  ]
}

Contenido del albarán (OCR en markdown):
`;

/**
 * Processes a delivery note file (image or PDF) using the Mistral OCR API.
 * Returns an OCRResult compatible with the existing simulated OCR shape.
 *
 * @param filePath  Absolute path to the uploaded file on disk
 * @param mimetype  MIME type reported by multer (e.g. "image/jpeg", "application/pdf")
 */
export async function procesarOCRMistral(
  filePath: string,
  mimetype: string
): Promise<OCRResult> {
  const apiKey = process.env.MISTRAL_API_KEY;
  if (!apiKey) {
    throw new Error("MISTRAL_API_KEY no configurada");
  }

  const client = new Mistral({ apiKey });

  // --- Step 1: Upload the file to Mistral Files API ---
  const fileBuffer = fs.readFileSync(filePath);
  const fileName = path.basename(filePath);

  // Mistral SDK expects a Blob/File-like object for the upload
  const blob = new Blob([fileBuffer], { type: mimetype });
  const fileForUpload = new File([blob], fileName, { type: mimetype });

  let uploadedFile: { id: string };
  try {
    uploadedFile = await client.files.upload({
      file: fileForUpload,
      purpose: "ocr" as any,
    });
  } catch (err: any) {
    throw new Error(`Error al subir archivo a Mistral: ${err?.message ?? err}`);
  }

  // --- Step 2: Get a signed URL for the uploaded file ---
  let signedUrl: string;
  try {
    const urlResponse = await client.files.getSignedUrl({
      fileId: uploadedFile.id,
    });
    signedUrl = urlResponse.url;
  } catch (err: any) {
    throw new Error(`Error al obtener URL firmada de Mistral: ${err?.message ?? err}`);
  }

  // --- Step 3: Run Mistral OCR on the signed URL ---
  const isImage = mimetype.startsWith("image/");
  let ocrMarkdown: string;
  try {
    const ocrResponse = await client.ocr.process({
      model: "mistral-ocr-latest",
      document: isImage
        ? { type: "image_url", imageUrl: signedUrl }
        : { type: "document_url", documentUrl: signedUrl },
    } as any);

    // Concatenate all pages' markdown
    const pages: any[] = (ocrResponse as any).pages ?? [];
    if (pages.length > 0) {
      ocrMarkdown = pages.map((p: any) => p.markdown ?? "").join("\n\n");
    } else {
      // Fallback: try top-level text/content
      ocrMarkdown =
        (ocrResponse as any).text ??
        (ocrResponse as any).content ??
        JSON.stringify(ocrResponse);
    }
  } catch (err: any) {
    throw new Error(`Error en Mistral OCR: ${err?.message ?? err}`);
  }

  // --- Step 4: Extract structured JSON via chat completion ---
  let parsed: MistralAlbaranJSON;
  try {
    const chatResponse = await client.chat.complete({
      model: "mistral-large-latest",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: USER_PROMPT + ocrMarkdown },
      ],
      responseFormat: { type: "json_object" },
      temperature: 0,
    });

    const rawContent = chatResponse.choices?.[0]?.message?.content ?? "{}";
    const contentStr =
      typeof rawContent === "string"
        ? rawContent
        : JSON.stringify(rawContent);
    parsed = JSON.parse(contentStr) as MistralAlbaranJSON;
  } catch (err: any) {
    throw new Error(`Error al extraer JSON de Mistral: ${err?.message ?? err}`);
  }

  // --- Step 5: Normalise and return as OCRResult ---
  const lineas = (parsed.lineas ?? []).map((l) => ({
    descripcion: l.descripcion ?? "",
    codigo: l.codigo ?? "",
    cantidad: Number(l.cantidad) || 0,
    unidad: l.unidad ?? "Unidad",
    precio_unitario: Number(l.precio_unitario) || 0,
    total: Number(l.total) || 0,
    ...(l.descuento_pct != null && l.descuento_pct !== 0
      ? { descuento_pct: Number(l.descuento_pct) }
      : {}),
  }));

  const validFormatos = ["ticket_termico", "matricial", "a4_estandar"] as const;
  const formato: OCRResult["formato"] = validFormatos.includes(
    parsed.formato as any
  )
    ? (parsed.formato as OCRResult["formato"])
    : "a4_estandar";

  return {
    proveedor: parsed.proveedor ?? "",
    nif: parsed.nif ?? "",
    numero: parsed.numero ?? "",
    fecha: parsed.fecha ?? new Date().toISOString().slice(0, 10),
    total: Number(parsed.total) || 0,
    plantilla_simulada: "", // empty — this is real OCR
    formato,
    lineas,
  };
}
