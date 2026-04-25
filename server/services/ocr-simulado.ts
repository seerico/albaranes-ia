// OCR simulado: 8 plantillas REALES basadas en albaranes proporcionados por Borja
// (Al Peso Natahoyo - Gijón, Asturias).

export interface PlantillaLinea {
  descripcion: string;
  codigo: string;
  cantidad: number;
  unidad: string;
  precio_unitario: number;
  total: number;
  descuento_pct?: number;
}

export interface PlantillaAlbaran {
  proveedor: string;
  nif: string;
  numero: string; // Número exacto del albarán (luego se le añade sufijo aleatorio)
  fecha: string; // ISO
  total: number;
  formato: "ticket_termico" | "matricial" | "a4_estandar"; // pista visual
  lineas: PlantillaLinea[];
}

export const PLANTILLAS: PlantillaAlbaran[] = [
  // 1. CAFENTO (ticket térmico, 1 línea de café)
  {
    proveedor: "Cafento S.L.",
    nif: "B-33019688",
    numero: "75817008250",
    fecha: "2026-04-23",
    total: 56.46,
    formato: "ticket_termico",
    lineas: [
      { codigo: "110275", descripcion: "AREC OPT NAT 1K", cantidad: 3, unidad: "Kg", precio_unitario: 27.65, descuento_pct: 10, total: 51.53 },
    ],
  },
  // 2. L'ALACENA DE DIEZ (matricial, embutidos)
  {
    proveedor: "L'Alacena de Diez S.L.",
    nif: "B-74383266",
    numero: "001/198158",
    fecha: "2026-04-24",
    total: 75.80,
    formato: "matricial",
    lineas: [
      { codigo: "BOI", descripcion: "CHORIZO COCIDO", cantidad: 5, unidad: "Caja", precio_unitario: 11.06, total: 76.01 },
    ],
  },
  // 3. EMBUTIDOS J. FERNÁNDEZ (chorizos por kg)
  {
    proveedor: "Embutidos J. Fernández S.L.",
    nif: "B24215238",
    numero: "A26002402",
    fecha: "2026-04-22",
    total: 68.13,
    formato: "a4_estandar",
    lineas: [
      { codigo: "7040", descripcion: "CHORIZO TIPO CASERO H OCAL", cantidad: 4.86, unidad: "Kg", precio_unitario: 6.1697, total: 29.98 },
      { codigo: "7041", descripcion: "CHORIZO TIPO CASERO H PICANTE", cantidad: 5.18, unidad: "Kg", precio_unitario: 6.1697, total: 31.96 },
    ],
  },
  // 4. ASTURQUES (quesos)
  {
    proveedor: "Asturques",
    nif: "B-33080803",
    numero: "A03-034598",
    fecha: "2026-04-21",
    total: 44.26,
    formato: "a4_estandar",
    lineas: [
      { codigo: "700001", descripcion: "TABLA QUESOS ASTURIANOS 250G", cantidad: 8, unidad: "Unidad", precio_unitario: 5.32, total: 42.56 },
    ],
  },
  // 5. VISANLOR (vinos)
  {
    proveedor: "Visanlor S.L.",
    nif: "B33946930",
    numero: "731",
    fecha: "2026-04-19",
    total: 34.12,
    formato: "a4_estandar",
    lineas: [
      { codigo: "RU2126", descripcion: "PERAMOR VERDEJO 2025", cantidad: 12, unidad: "Botella", precio_unitario: 2.35, total: 28.20 },
    ],
  },
  // 6. ALIMENTOS Y BEBIDAS PREMIUM (cava)
  {
    proveedor: "Alimentos y Bebidas Premium S.L.U.",
    nif: "",
    numero: "50.2553600",
    fecha: "2026-04-23",
    total: 54.01,
    formato: "a4_estandar",
    lineas: [
      { codigo: "19833", descripcion: "CAVA COMTE DE SUBIRATS BRUT NATURE BOTELLA 75CL", cantidad: 12, unidad: "Botella", precio_unitario: 4.00, total: 48.00, descuento_pct: 7 },
    ],
  },
  // 7. INDUSTRIAS CIMA (multi-marca, 2 líneas)
  {
    proveedor: "Industrias Cima S.A.",
    nif: "A-33001058",
    numero: "651145",
    fecha: "2026-04-15",
    total: 190.40,
    formato: "a4_estandar",
    lineas: [
      { codigo: "3617", descripcion: "MIUDIÑO 3/4 BCO. 6 U", cantidad: 6, unidad: "Botella", precio_unitario: 23.70, total: 142.20 },
      { codigo: "4835", descripcion: "CHOC. PALADIN 33GX30U", cantidad: 1, unidad: "Caja", precio_unitario: 14.64, total: 14.64 },
    ],
  },
  // 8. DISCEAS / DISGRUNOR (gran albarán, 14+ líneas)
  {
    proveedor: "Disceas S.L. / Disgrunor",
    nif: "",
    numero: "1U20004858",
    fecha: "2026-04-21",
    total: 534.37,
    formato: "a4_estandar",
    lineas: [
      { codigo: "153436", descripcion: "LIPTON ZERO 350 RETORNABLE", cantidad: 1, unidad: "Caja", precio_unitario: 14.80, total: 14.80 },
      { codigo: "110322", descripcion: "SCHW TONICA 200 RET. X 28", cantidad: 1, unidad: "Caja", precio_unitario: 17.56, total: 17.56 },
      { codigo: "105007", descripcion: "KAS LIMON RETORNABLE 200 NUEVA", cantidad: 1, unidad: "Caja", precio_unitario: 11.64, total: 11.64 },
      { codigo: "080728", descripcion: "VIDA PIÑA 200 SR X 24", cantidad: 1, unidad: "Caja", precio_unitario: 11.96, total: 11.96 },
      { codigo: "030232", descripcion: "AGUILA 1900 BARRIL 30L", cantidad: 2, unidad: "Barril", precio_unitario: 82.30, total: 164.60 },
      { codigo: "030260", descripcion: "AMSTEL ORO 30L", cantidad: 1, unidad: "Barril", precio_unitario: 49.42, total: 49.42 },
      { codigo: "030270", descripcion: "18/70 30L", cantidad: 1, unidad: "Barril", precio_unitario: 42.58, total: 42.58 },
      { codigo: "030122", descripcion: "ORO 0,0% 1/3 RET. TOSTADA AMSTEL", cantidad: 2, unidad: "Caja", precio_unitario: 32.18, total: 64.36 },
      { codigo: "030124", descripcion: "RADLER 0,0 LIMON 1/3 RET", cantidad: 1, unidad: "Caja", precio_unitario: 15.65, total: 15.65 },
      { codigo: "154540", descripcion: "AZPILICUETA CRIANZA 3/4 x 6", cantidad: 2, unidad: "Caja", precio_unitario: 37.52, total: 75.04 },
      { codigo: "175965", descripcion: "FUENSANTA MULTIFRUTAS 0,33 CL", cantidad: 1, unidad: "Caja", precio_unitario: 12.60, total: 12.60 },
      { codigo: "100004", descripcion: "COCA COLA 200 RET. ZERO", cantidad: 1, unidad: "Caja", precio_unitario: 16.38, total: 16.38 },
      { codigo: "100005", descripcion: "COCA COLA 200 RET.", cantidad: 2, unidad: "Caja", precio_unitario: 16.38, total: 32.76 },
      { codigo: "175005", descripcion: "AGUA FUENSANTA 1/2 RT GAS", cantidad: 1, unidad: "Caja", precio_unitario: 6.32, total: 6.32 },
      { codigo: "175009", descripcion: "AGUA FUENSANTA 0.5 CAJA 24", cantidad: 3, unidad: "Caja", precio_unitario: 6.73, total: 20.18 },
    ],
  },
];

export interface OCRResult {
  proveedor: string;
  nif: string;
  numero: string;
  fecha: string;
  total: number;
  plantilla_simulada: string;
  formato: string;
  lineas: PlantillaLinea[];
}

// Selección "inteligente" según tamaño/aspecto de la imagen.
// - Imágenes muy estrechas y altas → ticket térmico (Cafento, L'Alacena)
// - Imágenes con orientación landscape → albarán A4 estándar
// - Por defecto, aleatorio entre los A4
export function elegirPlantillaPorAspecto(aspectRatio: number | undefined, fileSize: number | undefined): PlantillaAlbaran {
  if (aspectRatio !== undefined && aspectRatio < 0.55) {
    // Ticket muy estrecho — alterna entre Cafento (1) y L'Alacena (2)
    const ticketIdx = Math.random() < 0.5 ? 0 : 1;
    return PLANTILLAS[ticketIdx];
  }
  // A4: aleatorio entre las 6 restantes
  const a4 = [2, 3, 4, 5, 6, 7]; // índices J.Fernández, Asturques, Visanlor, Premium, Cima, Disceas
  return PLANTILLAS[a4[Math.floor(Math.random() * a4.length)]];
}

export function simularOCR(plantilla?: PlantillaAlbaran, aspectRatio?: number): OCRResult {
  const p = plantilla || elegirPlantillaPorAspecto(aspectRatio, undefined);
  // Suffix aleatorio en el número para no chocar
  const numero = p.numero + "-" + Math.floor(Math.random() * 999).toString().padStart(3, "0");
  return {
    proveedor: p.proveedor,
    nif: p.nif,
    numero,
    fecha: p.fecha,
    total: p.total,
    plantilla_simulada: p.proveedor.split(" ")[0].replace(/[^A-Za-z]/g, ""),
    formato: p.formato,
    lineas: p.lineas.map((l) => ({ ...l })),
  };
}

export function listarPlantillas() {
  return PLANTILLAS.map((p) => ({ proveedor: p.proveedor, nif: p.nif, numero: p.numero, formato: p.formato, lineas: p.lineas.length, total: p.total }));
}
