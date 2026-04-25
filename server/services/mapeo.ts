// Algoritmo de mapeo difuso entre descripción de proveedor y catálogo Ágora
import { sqlite } from "../db";

export function normalizar(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // quitar acentos
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b\d+(\.\d+)?\b/g, " ") // quitar números
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenizar(s: string): Set<string> {
  const stop = new Set(["de", "el", "la", "los", "las", "y", "para", "con", "del", "al", "cl", "ml", "l", "kg", "g", "cj", "ud", "uds", "und", "pack", "caja"]);
  return new Set(
    normalizar(s)
      .split(" ")
      .filter((t) => t.length > 1 && !stop.has(t))
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  const union = a.size + b.size - inter;
  return inter / union;
}

function subcadenaScore(a: string, b: string): number {
  // % de tokens de a que aparecen como subcadena en b
  const tokensA = Array.from(tokenizar(a));
  if (tokensA.length === 0) return 0;
  const nb = normalizar(b);
  let hits = 0;
  for (const t of tokensA) if (nb.includes(t)) hits++;
  return hits / tokensA.length;
}

export interface Candidato {
  id_agora: number;
  nombre: string;
  unidad: string;
  score: number;
}

export function buscarCandidatos(descripcion: string, limit: number = 5, soloComprables: boolean = true): Candidato[] {
  const tokDesc = tokenizar(descripcion);
  if (tokDesc.size === 0) return [];

  const where = soloComprables ? "WHERE comprable = 1" : "";
  const productos = sqlite.prepare(`SELECT id_agora, nombre, unidad FROM productos_agora ${where}`).all() as Array<{ id_agora: number; nombre: string; unidad: string }>;

  const scored: Candidato[] = productos.map((p) => {
    const tokP = tokenizar(p.nombre);
    const j = jaccard(tokDesc, tokP);
    const sub = subcadenaScore(p.nombre, descripcion); // ¿el nombre del catálogo aparece en la descripción del proveedor?
    const sub2 = subcadenaScore(descripcion, p.nombre);
    // Combinación: Jaccard pesa, pero subcadena también (porque "MAHOU" puede no ser tokenizable bien)
    const score = Math.max(j, sub * 0.85, sub2 * 0.7) * 0.6 + j * 0.4;
    return { id_agora: p.id_agora, nombre: p.nombre, unidad: p.unidad, score: Math.min(1, score) };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.filter((c) => c.score > 0.05).slice(0, limit);
}

export interface MapeoExistente {
  id: number;
  producto_agora_id: number;
  descripcion_proveedor: string;
}

export function buscarMapeoExistente(proveedor: string, descripcion: string, codigo?: string | null): MapeoExistente | undefined {
  const proveedorNorm = proveedor.trim();
  // 1) Por código si existe
  if (codigo) {
    const row = sqlite
      .prepare("SELECT id, producto_agora_id, descripcion_proveedor FROM mapeos WHERE proveedor_nombre = ? AND codigo_proveedor = ?")
      .get(proveedorNorm, codigo) as MapeoExistente | undefined;
    if (row) return row;
  }
  // 2) Por descripción normalizada
  const desc = normalizar(descripcion);
  const row = sqlite
    .prepare("SELECT id, producto_agora_id, descripcion_proveedor FROM mapeos WHERE proveedor_nombre = ? AND descripcion_normalizada = ?")
    .get(proveedorNorm, desc) as MapeoExistente | undefined;
  return row;
}
