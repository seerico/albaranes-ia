// OCR simulado para facturas de proveedores.
// 8 plantillas plausibles basadas en proveedores reales de Mamahuhu (Asturias).

export interface PlantillaLineaFactura {
  descripcion: string;
  codigo?: string;
  cantidad: number;
  unidad: string;
  precio_unitario: number;
  iva_porc: number; // 21, 10 o 4
  base: number;
  total: number;
}

export interface PlantillaFactura {
  proveedor: string;
  nif: string;
  serie_numero: string;
  iva_default: number;
  categoria: string; // compras | suministros | servicios | mantenimiento | limpieza | otros
  lineas: PlantillaLineaFactura[];
}

function r2(n: number) { return Math.round(n * 100) / 100; }

function hacerLineas(items: Array<{ d: string; c?: string; cant: number; u: string; p: number; iva?: number }>, ivaDefault: number): PlantillaLineaFactura[] {
  return items.map((it) => {
    const iva = it.iva ?? ivaDefault;
    const base = r2(it.cant * it.p);
    const total = r2(base * (1 + iva / 100));
    return { descripcion: it.d, codigo: it.c, cantidad: it.cant, unidad: it.u, precio_unitario: it.p, iva_porc: iva, base, total };
  });
}

export const PLANTILLAS_FACTURA: PlantillaFactura[] = [
  {
    proveedor: "Cafento S.L.",
    nif: "B-33019688",
    serie_numero: "F2026/",
    iva_default: 10,
    categoria: "compras",
    lineas: hacerLineas([
      { d: "AREC OPT NAT 1KG", c: "110275", cant: 6, u: "Kg", p: 27.65 },
      { d: "PORTACAPSULAS DOSIFICADOR", c: "999110", cant: 1, u: "Ud", p: 18.50, iva: 21 },
      { d: "FILTRO PAPEL CAFETERA 250UD", c: "550020", cant: 2, u: "Caja", p: 9.40 },
    ], 10),
  },
  {
    proveedor: "L'Alacena de Diez S.L.",
    nif: "B-74383266",
    serie_numero: "AD-2026/",
    iva_default: 10,
    categoria: "compras",
    lineas: hacerLineas([
      { d: "CHORIZO COCIDO 1KG", c: "BOI", cant: 5, u: "Bolsa", p: 11.06 },
      { d: "OREJA ADOBADA 1KG", c: "OR-1K", cant: 3, u: "Bolsa", p: 9.40 },
      { d: "PICOS ARTESANOS PACK 2KG", c: "PIC-2K", cant: 6, u: "Pack", p: 4.20 },
      { d: "CACAHUETES FRITOS 5KG", c: "CAC-5K", cant: 2, u: "Saco", p: 11.30 },
    ], 10),
  },
  {
    proveedor: "Embutidos J. Fernández S.L.",
    nif: "B24215238",
    serie_numero: "FE/",
    iva_default: 10,
    categoria: "compras",
    lineas: hacerLineas([
      { d: "CHORIZO ASTURIANO ARTESANO 1KG", cant: 4, u: "Kg", p: 16.80 },
      { d: "MORCILLA DE LEÓN 500G", cant: 6, u: "Pieza", p: 4.10 },
      { d: "SALCHICHÓN IBÉRICO 1KG", cant: 2, u: "Pieza", p: 18.40 },
    ], 10),
  },
  {
    proveedor: "Asturques",
    nif: "B-33080803",
    serie_numero: "AQ-",
    iva_default: 10,
    categoria: "compras",
    lineas: hacerLineas([
      { d: "QUESO CABRALES DOP 1KG", cant: 2, u: "Pieza", p: 22.40 },
      { d: "QUESO AFUEGA'L PITU 500G", cant: 4, u: "Pieza", p: 7.80 },
      { d: "QUESO GAMONÉU 1KG", cant: 1, u: "Pieza", p: 31.20 },
    ], 10),
  },
  {
    proveedor: "Visanlor S.L.",
    nif: "B33946930",
    serie_numero: "VS/",
    iva_default: 21,
    categoria: "compras",
    lineas: hacerLineas([
      { d: "TINTO MENCÍA 75CL CAJA 6", cant: 4, u: "Caja", p: 28.50 },
      { d: "BLANCO ALBARIÑO 75CL CAJA 6", cant: 3, u: "Caja", p: 36.80 },
      { d: "CAVA BRUT NATURE 75CL CAJA 6", cant: 2, u: "Caja", p: 41.20 },
      { d: "VINO ROSADO 75CL CAJA 6", cant: 2, u: "Caja", p: 22.40 },
    ], 21),
  },
  {
    proveedor: "Industrias Cima S.A.",
    nif: "A-33001058",
    serie_numero: "IC-",
    iva_default: 21,
    categoria: "compras",
    lineas: hacerLineas([
      { d: "MIUDIÑO 3/4 BCO. 6U", c: "3617", cant: 6, u: "Botella", p: 23.70 },
      { d: "CHOC. PALADIN 33GX30U", c: "4835", cant: 1, u: "Caja", p: 14.64, iva: 10 },
      { d: "COCA COLA 200ML CAJA 24", c: "COCA-200", cant: 4, u: "Caja", p: 17.20, iva: 10 },
      { d: "AGUA MINERAL 1.5L PACK 6", c: "AGU-15", cant: 8, u: "Pack", p: 4.80, iva: 10 },
    ], 21),
  },
  {
    proveedor: "Disceas S.L. / Disgrunor",
    nif: "B-33458120",
    serie_numero: "DG/",
    iva_default: 21,
    categoria: "compras",
    lineas: hacerLineas([
      { d: "AGUILA 1900 BARRIL 30L", c: "030232", cant: 4, u: "Barril", p: 82.30 },
      { d: "AMSTEL ORO 30L", c: "030260", cant: 2, u: "Barril", p: 49.42 },
      { d: "COCA COLA 200ML RET. CAJA", c: "100005", cant: 6, u: "Caja", p: 16.38, iva: 10 },
      { d: "SCHWEPPES TÓNICA 200ML CAJA 28", c: "110322", cant: 3, u: "Caja", p: 17.56, iva: 10 },
    ], 21),
  },
  {
    proveedor: "Alimerka",
    nif: "A-33543389",
    serie_numero: "AL-",
    iva_default: 10,
    categoria: "compras",
    lineas: hacerLineas([
      { d: "ACEITE OLIVA VIRGEN EXTRA 5L", cant: 4, u: "Garrafa", p: 28.40 },
      { d: "TOMATE TRITURADO 5KG", cant: 6, u: "Lata", p: 6.20 },
      { d: "ARROZ BOMBA 5KG", cant: 3, u: "Saco", p: 14.80 },
      { d: "HARINA TRIGO 5KG", cant: 2, u: "Saco", p: 5.40 },
      { d: "AZÚCAR 5KG", cant: 2, u: "Saco", p: 7.20 },
    ], 10),
  },
];

export interface FacturaSimulada {
  proveedor: string;
  nif: string;
  numero: string;
  fecha_emision: string;
  fecha_vencimiento: string;
  base_imponible: number;
  iva_porcentaje: number;
  iva_importe: number;
  total: number;
  categoria: string;
  plantilla: string;
  lineas: PlantillaLineaFactura[];
}

function rndInt(min: number, max: number) { return Math.floor(min + Math.random() * (max - min + 1)); }
function pad(n: number, w = 4) { return String(n).padStart(w, "0"); }

export function simularFactura(plantilla?: PlantillaFactura, fechaBase?: Date): FacturaSimulada {
  const p = plantilla || PLANTILLAS_FACTURA[Math.floor(Math.random() * PLANTILLAS_FACTURA.length)];
  const hoy = fechaBase || new Date();
  // Restamos 0-30 días para parecer factura reciente
  const diasAtras = rndInt(0, 30);
  const f = new Date(hoy.getTime() - diasAtras * 24 * 60 * 60 * 1000);
  const fechaIso = f.toISOString().slice(0, 10);
  const venc = new Date(f.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const numero = p.serie_numero + pad(rndInt(100, 9999));

  // Pequeña variación aleatoria de cantidades (±20%) y eliminar/añadir líneas
  const lineas = p.lineas.map((l) => {
    const factor = 0.8 + Math.random() * 0.4;
    const cant = Math.max(1, Math.round(l.cantidad * factor));
    const base = r2(cant * l.precio_unitario);
    const total = r2(base * (1 + l.iva_porc / 100));
    return { ...l, cantidad: cant, base, total };
  });

  // Agrupar IVA por porcentaje y sumar
  const grupos: Record<number, { base: number; iva: number }> = {};
  for (const l of lineas) {
    const g = grupos[l.iva_porc] || { base: 0, iva: 0 };
    g.base += l.base;
    g.iva += l.base * (l.iva_porc / 100);
    grupos[l.iva_porc] = g;
  }
  const totalBase = Object.values(grupos).reduce((s, g) => s + g.base, 0);
  const totalIva = Object.values(grupos).reduce((s, g) => s + g.iva, 0);
  // Si solo hay un IVA usamos ese; si hay varios, ponemos el dominante
  const ivaDominante = Object.entries(grupos).sort((a, b) => b[1].base - a[1].base)[0]?.[0];
  const ivaPorc = Number(ivaDominante || p.iva_default);

  return {
    proveedor: p.proveedor,
    nif: p.nif,
    numero,
    fecha_emision: fechaIso,
    fecha_vencimiento: venc,
    base_imponible: r2(totalBase),
    iva_porcentaje: ivaPorc,
    iva_importe: r2(totalIva),
    total: r2(totalBase + totalIva),
    categoria: p.categoria,
    plantilla: p.proveedor,
    lineas,
  };
}

export function listarPlantillasFactura() {
  return PLANTILLAS_FACTURA.map((p) => ({ proveedor: p.proveedor, nif: p.nif, categoria: p.categoria, num_lineas: p.lineas.length }));
}
