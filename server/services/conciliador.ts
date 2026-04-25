// Cotejo factura ↔ albarán
import { sqlite } from "../db";

function normNif(s: any): string { return String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
function diasEntre(a: string, b: string): number {
  const t1 = Date.parse(a); const t2 = Date.parse(b);
  if (isNaN(t1) || isNaN(t2)) return 999;
  return Math.abs(t1 - t2) / (1000 * 60 * 60 * 24);
}
function similNombre(a: string, b: string): boolean {
  const na = (a || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  const nb = (b || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  if (!na || !nb) return false;
  if (na === nb) return true;
  return na.startsWith(nb.slice(0, 8)) || nb.startsWith(na.slice(0, 8)) || na.includes(nb.slice(0, 6)) || nb.includes(na.slice(0, 6));
}

interface Discrepancia {
  tipo: "cantidad_distinta" | "precio_distinto" | "producto_no_albaran" | "producto_no_facturado";
  descripcion: string;
  factura?: { cantidad?: number; precio?: number; total?: number };
  albaran?: { cantidad?: number; precio?: number; total?: number };
  diferencia?: number;
}

export function calcularDiscrepancias(facturaId: number, albaranId: number): Discrepancia[] {
  const lineasF = sqlite.prepare("SELECT * FROM lineas_factura WHERE factura_id = ?").all(facturaId) as any[];
  const lineasA = sqlite.prepare("SELECT * FROM lineas_albaran WHERE albaran_id = ?").all(albaranId) as any[];
  const issues: Discrepancia[] = [];

  function descNorm(s: string) {
    return (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, " ").replace(/\s+/g, " ").trim();
  }

  const usadasA = new Set<number>();
  for (const lf of lineasF) {
    // Buscar línea de albarán que coincida por código o por descripción aproximada
    const candidata = lineasA.find((la) => {
      if (usadasA.has(la.id)) return false;
      if (lf.codigo_proveedor && la.codigo_proveedor && String(lf.codigo_proveedor).trim() === String(la.codigo_proveedor).trim()) return true;
      const df = descNorm(lf.descripcion);
      const da = descNorm(la.descripcion_proveedor);
      if (!df || !da) return false;
      // Coincidencia aproximada: comparten al menos 60% del prefijo
      const minLen = Math.min(df.length, da.length, 12);
      return df.slice(0, minLen) === da.slice(0, minLen) || df.includes(da.slice(0, 8)) || da.includes(df.slice(0, 8));
    });

    if (!candidata) {
      issues.push({
        tipo: "producto_no_albaran",
        descripcion: lf.descripcion,
        factura: { cantidad: lf.cantidad, precio: lf.precio_unitario, total: lf.total },
      });
      continue;
    }
    usadasA.add(candidata.id);
    if (lf.cantidad != null && candidata.cantidad != null && Math.abs(lf.cantidad - candidata.cantidad) > 0.01) {
      issues.push({
        tipo: "cantidad_distinta",
        descripcion: lf.descripcion,
        factura: { cantidad: lf.cantidad },
        albaran: { cantidad: candidata.cantidad },
        diferencia: lf.cantidad - candidata.cantidad,
      });
    }
    if (lf.precio_unitario != null && candidata.precio_unitario != null && Math.abs(lf.precio_unitario - candidata.precio_unitario) > 0.02) {
      issues.push({
        tipo: "precio_distinto",
        descripcion: lf.descripcion,
        factura: { precio: lf.precio_unitario, total: lf.total },
        albaran: { precio: candidata.precio_unitario, total: candidata.total },
        diferencia: (lf.precio_unitario - candidata.precio_unitario),
      });
    }
  }
  // Líneas de albarán no facturadas
  for (const la of lineasA) {
    if (usadasA.has(la.id)) continue;
    issues.push({
      tipo: "producto_no_facturado",
      descripcion: la.descripcion_proveedor,
      albaran: { cantidad: la.cantidad, precio: la.precio_unitario, total: la.total },
    });
  }
  return issues;
}

interface PropuestaResultado {
  creadas: number;
  ya_existian: number;
  facturas_consideradas: number;
}

export function proponerConciliaciones(): PropuestaResultado {
  const facturas = sqlite.prepare("SELECT * FROM facturas WHERE estado NOT IN ('duplicada')").all() as any[];
  const albaranes = sqlite.prepare("SELECT * FROM albaranes").all() as any[];
  let creadas = 0;
  let ya_existian = 0;

  const concExistente = sqlite.prepare("SELECT id FROM conciliaciones WHERE factura_id = ? AND albaran_id = ? AND estado != 'descartada'");
  const insConc = sqlite.prepare("INSERT INTO conciliaciones (factura_id, albaran_id, estado, diferencia_total, num_discrepancias, detalle_json, creado) VALUES (?,?,?,?,?,?,?)");

  for (const f of facturas) {
    if (!f.fecha_emision) continue;
    // Si ya tiene una conciliación confirmada, saltamos
    const yaConfirmada = sqlite.prepare("SELECT id FROM conciliaciones WHERE factura_id = ? AND estado = 'confirmada'").get(f.id);
    if (yaConfirmada) continue;

    // Buscar albaranes candidatos: mismo proveedor (NIF o nombre) y dentro de ±15 días de fecha_emision
    const nifF = normNif(f.nif_proveedor);
    const candidatos = albaranes.filter((a) => {
      if (!a.fecha) return false;
      const matchProveedor = (nifF && normNif(a.nif_proveedor) === nifF) || similNombre(f.proveedor || "", a.proveedor || "");
      if (!matchProveedor) return false;
      return diasEntre(f.fecha_emision, a.fecha) <= 15;
    });
    if (candidatos.length === 0) continue;

    // Ordenar por proximidad de total al de la factura
    candidatos.sort((a, b) => Math.abs((a.total || 0) - (f.total || 0)) - Math.abs((b.total || 0) - (f.total || 0)));
    const top = candidatos[0];
    const dif = (f.total || 0) - (top.total || 0);

    // Proponer si el mejor candidato está dentro de un margen razonable.
    // Tolerante porque una factura puede agrupar varios albaranes; el usuario decide.
    const ratio = f.total ? Math.abs(dif) / f.total : 1;
    if (Math.abs(dif) < 25 || ratio < 0.5) {
      const exist = concExistente.get(f.id, top.id);
      if (exist) { ya_existian++; continue; }
      const issues = calcularDiscrepancias(f.id, top.id);
      insConc.run(f.id, top.id, "propuesta", dif, issues.length, JSON.stringify(issues), Date.now());
      creadas++;
    }
  }
  return { creadas, ya_existian, facturas_consideradas: facturas.length };
}

export { normNif, similNombre, diasEntre };
