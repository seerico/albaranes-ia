// Cliente API tipado para Albaranes IA

const API_BASE = "__PORT_5000__".startsWith("__") ? "" : "__PORT_5000__";

async function request<T>(method: string, url: string, body?: any, isForm = false): Promise<T> {
  const opts: RequestInit = {
    method,
    credentials: "include",
    headers: isForm ? {} : (body ? { "Content-Type": "application/json" } : {}),
    body: isForm ? body : (body ? JSON.stringify(body) : undefined),
  };
  const res = await fetch(API_BASE + url, opts);
  if (!res.ok) {
    let msg = res.statusText;
    try { const j = await res.json(); msg = j.error || msg; } catch {}
    throw new Error(msg);
  }
  const ct = res.headers.get("content-type") || "";
  return ct.includes("application/json") ? res.json() : (res.text() as any);
}

export const api = {
  get: <T = any>(url: string) => request<T>("GET", url),
  post: <T = any>(url: string, body?: any) => request<T>("POST", url, body),
  patch: <T = any>(url: string, body?: any) => request<T>("PATCH", url, body),
  del: <T = any>(url: string) => request<T>("DELETE", url),
  upload: <T = any>(url: string, form: FormData) => request<T>("POST", url, form, true),
  fileUrl: (url: string) => API_BASE + url,
};

export type TipoProducto = "reventa" | "materia_prima" | "suministro" | "mantenimiento" | "otros";

export const TIPOS: Array<{ id: TipoProducto; emoji: string; label: string; descripcion: string; color: string }> = [
  { id: "reventa",       emoji: "🛒", label: "Reventa",       descripcion: "Producto que vendo a clientes (bebidas, refrescos)", color: "text-blue-700 bg-blue-100 border-blue-200" },
  { id: "materia_prima", emoji: "🥩", label: "Materia prima", descripcion: "Ingrediente que transformo en platos",                color: "text-rose-700 bg-rose-100 border-rose-200" },
  { id: "suministro",    emoji: "🧹", label: "Suministro",    descripcion: "Limpieza, papelería, consumibles",                    color: "text-emerald-700 bg-emerald-100 border-emerald-200" },
  { id: "mantenimiento", emoji: "🔧", label: "Mantenimiento", descripcion: "Piezas, repuestos, reparaciones",                     color: "text-amber-700 bg-amber-100 border-amber-200" },
  { id: "otros",         emoji: "📦", label: "Otros",         descripcion: "Otros gastos operativos",                             color: "text-slate-700 bg-slate-100 border-slate-200" },
];

export function tipoLabel(t: string | null | undefined) {
  return TIPOS.find((x) => x.id === t)?.label || "Reventa";
}
export function tipoEmoji(t: string | null | undefined) {
  return TIPOS.find((x) => x.id === t)?.emoji || "🛒";
}

export interface Usuario { id: number; email: string; nombre: string; rol: "admin" | "operador"; }

export interface ProductoAgora {
  id_agora: number; nombre: string; unidad: string; stock: number;
  comprable: number; veces_comprado: number; manual: number;
  tipo: TipoProducto; familia: string | null; precio_coste: number | null;
  creado_localmente: number; creado_fecha: number | null; archivado: number;
  es_tapa_cortesia?: number;
}

export interface Albaran {
  id: number; proveedor: string | null; nif_proveedor: string | null;
  numero: string | null; fecha: string | null; total: number | null;
  estado: "procesando" | "pendiente" | "listo" | "enviado";
  archivo_path: string | null; archivo_tipo: string | null;
  plantilla_simulada: string | null; creado: number;
  num_lineas?: number;
}

export interface Candidato { id_agora: number; nombre: string; unidad: string; score: number; }

export interface Linea {
  id: number; albaran_id: number; descripcion_proveedor: string;
  codigo_proveedor: string | null; cantidad: number; unidad: string | null;
  precio_unitario: number | null; total: number | null;
  producto_agora_id: number | null;
  estado_mapeo: "pendiente" | "alta_confianza" | "mapeada_exacta" | "confirmada";
  candidatos_json: string | null; score_top: number | null; orden: number;
  candidatos?: Candidato[];
  producto_agora?: { id_agora: number; nombre: string; unidad: string; tipo?: TipoProducto; creado_localmente?: number; es_tapa_cortesia?: number };
  tapa_cortesia?: number;
}

export interface Mapeo {
  id: number; proveedor_nombre: string; descripcion_proveedor: string;
  codigo_proveedor: string | null; producto_agora_id: number;
  factor_conversion: number; veces_usado: number;
  ultimo_precio: number | null; ultima_fecha: string | null;
  producto_nombre: string; producto_unidad: string; producto_tipo: TipoProducto;
}

export interface Proveedor {
  id: number; nombre: string; nif: string | null; direccion: string | null;
  telefono: string | null; email: string | null; notas: string | null;
  tipo_principal: TipoProducto;
}

export interface Stats {
  productos: number; albaranes: number; pendientes: number; mapeos: number;
  productos_pendientes: number;
  total_facturado: number;
  ultimos: Array<{ id: number; proveedor: string; fecha: string; total: number; estado: string }>;
  gasto_mes_por_tipo: Record<TipoProducto, number>;
  gasto_mes_total: number;
  tapa_cortesia_mes: number;
  tapa_cortesia_mes_anterior: number;
}

export interface TapaCortesiaStats {
  gasto_mes: number;
  gasto_mes_anterior: number;
  gasto_anyo: number;
  cubiertos_mes: number | null;
  coste_medio_por_cubierto: number | null;
  productos_marcados: number;
  productos_tapa: Array<{ id_agora: number; nombre: string; unidad: string; tipo: TipoProducto }>;
  tendencia: Array<{ mes: string; total: number; label: string }>;
  top: Array<{ id_agora: number; nombre: string; unidad: string; tipo: TipoProducto; cantidad: number; importe: number; pct: number }>;
  alertas: Array<{ tipo: string; mensaje: string }>;
}

// =====================
// FACTURAS
// =====================
export type EstadoFactura = "procesando" | "revisada" | "por_revisar" | "duplicada" | "conciliada" | "pagada" | "retenida";
export type OrigenFactura = "hotmail" | "dropbox" | "foto_movil" | "manual" | "reenvio_email";

export interface Factura {
  id: number;
  proveedor: string | null;
  nif_proveedor: string | null;
  numero: string | null;
  fecha_emision: string | null;
  fecha_vencimiento: string | null;
  base_imponible: number | null;
  iva_porcentaje: number | null;
  iva_importe: number | null;
  total: number | null;
  estado: EstadoFactura;
  origen: OrigenFactura;
  archivo_path: string | null;
  archivo_tipo: string | null;
  hash_archivo: string | null;
  proveedor_id: number | null;
  categoria: string | null;
  notas: string | null;
  pagada: number;
  fecha_pago: string | null;
  creado_por: number;
  creado: number;
}

export interface LineaFactura {
  id: number;
  factura_id: number;
  descripcion: string;
  codigo_proveedor: string | null;
  cantidad: number | null;
  unidad: string | null;
  precio_unitario: number | null;
  base: number | null;
  iva_porc: number | null;
  total: number | null;
  producto_agora_id: number | null;
  orden: number;
}

export interface FacturaDashboard {
  mes: string;
  total_mes: number;
  base_mes: number;
  iva_mes: number;
  num_mes: number;
  por_revisar: number;
  duplicadas: number;
  no_pagadas: number;
  sin_albaran: number;
  albaranes_sin_factura: number;
  ultimas: Factura[];
}

export interface ConciliacionListado {
  id: number;
  factura_id: number;
  albaran_id: number;
  estado: "propuesta" | "confirmada" | "descartada";
  diferencia_total: number | null;
  num_discrepancias: number;
  detalle_json: string | null;
  creado: number;
  factura_proveedor: string;
  factura_numero: string | null;
  factura_fecha: string | null;
  factura_total: number | null;
  albaran_proveedor: string | null;
  albaran_numero: string | null;
  albaran_fecha: string | null;
  albaran_total: number | null;
}
