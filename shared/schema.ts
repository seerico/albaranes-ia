import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Tipos de producto reconocidos por la app (Ágora)
export const TIPOS_PRODUCTO = ["reventa", "materia_prima", "suministro", "mantenimiento", "otros"] as const;
export type TipoProducto = typeof TIPOS_PRODUCTO[number];

// Usuarios
export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  password_hash: text("password_hash").notNull(),
  nombre: text("nombre").notNull(),
  rol: text("rol").notNull().default("operador"),
  creado: integer("creado").notNull().default(0),
});
export const insertUserSchema = createInsertSchema(users).pick({ email: true, password_hash: true, nombre: true, rol: true });
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// Productos del catálogo Ágora
export const productosAgora = sqliteTable("productos_agora", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  id_agora: integer("id_agora").notNull().unique(),
  nombre: text("nombre").notNull(),
  familia: text("familia"),
  unidad: text("unidad").notNull().default("Unidad"),
  stock: real("stock").notNull().default(0),
  precio_coste: real("precio_coste"),
  comprable: integer("comprable").notNull().default(1),
  veces_comprado: integer("veces_comprado").notNull().default(0),
  manual: integer("manual").notNull().default(0),
  tipo: text("tipo").notNull().default("reventa"),
  creado_localmente: integer("creado_localmente").notNull().default(0),
  creado_fecha: integer("creado_fecha"),
  archivado: integer("archivado").notNull().default(0),
  es_tapa_cortesia: integer("es_tapa_cortesia").notNull().default(0),
});
export type ProductoAgora = typeof productosAgora.$inferSelect;

// Albaranes
export const albaranes = sqliteTable("albaranes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  proveedor: text("proveedor"),
  nif_proveedor: text("nif_proveedor"),
  numero: text("numero"),
  fecha: text("fecha"),
  total: real("total"),
  estado: text("estado").notNull().default("procesando"),
  archivo_path: text("archivo_path"),
  archivo_tipo: text("archivo_tipo"),
  plantilla_simulada: text("plantilla_simulada"),
  creado_por: integer("creado_por").notNull(),
  creado: integer("creado").notNull(),
});
export type Albaran = typeof albaranes.$inferSelect;

// Líneas
export const lineasAlbaran = sqliteTable("lineas_albaran", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  albaran_id: integer("albaran_id").notNull(),
  descripcion_proveedor: text("descripcion_proveedor").notNull(),
  codigo_proveedor: text("codigo_proveedor"),
  cantidad: real("cantidad").notNull(),
  unidad: text("unidad"),
  precio_unitario: real("precio_unitario"),
  total: real("total"),
  producto_agora_id: integer("producto_agora_id"),
  estado_mapeo: text("estado_mapeo").notNull().default("pendiente"),
  candidatos_json: text("candidatos_json"),
  score_top: real("score_top"),
  orden: integer("orden").notNull().default(0),
  tapa_cortesia: integer("tapa_cortesia").notNull().default(0),
});
export type LineaAlbaran = typeof lineasAlbaran.$inferSelect;

export const mapeos = sqliteTable("mapeos", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  proveedor_nombre: text("proveedor_nombre").notNull(),
  descripcion_proveedor: text("descripcion_proveedor").notNull(),
  descripcion_normalizada: text("descripcion_normalizada").notNull(),
  codigo_proveedor: text("codigo_proveedor"),
  producto_agora_id: integer("producto_agora_id").notNull(),
  factor_conversion: real("factor_conversion").notNull().default(1),
  veces_usado: integer("veces_usado").notNull().default(0),
  ultimo_precio: real("ultimo_precio"),
  ultima_fecha: text("ultima_fecha"),
  creado_por: integer("creado_por").notNull(),
  creado: integer("creado").notNull(),
});
export type Mapeo = typeof mapeos.$inferSelect;

export const proveedores = sqliteTable("proveedores", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  nombre: text("nombre").notNull(),
  nif: text("nif"),
  direccion: text("direccion"),
  telefono: text("telefono"),
  email: text("email"),
  notas: text("notas"),
  tipo_principal: text("tipo_principal").notNull().default("reventa"),
});
export type Proveedor = typeof proveedores.$inferSelect;

export const proveedoresAlias = sqliteTable("proveedores_alias", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  proveedor_id: integer("proveedor_id").notNull(),
  alias_nombre: text("alias_nombre"),
  alias_nif: text("alias_nif"),
});

export const config = sqliteTable("config", {
  clave: text("clave").primaryKey(),
  valor: text("valor"),
});

export const historialPrecios = sqliteTable("historial_precios", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  producto_agora_id: integer("producto_agora_id").notNull(),
  proveedor: text("proveedor").notNull(),
  precio: real("precio").notNull(),
  cantidad: real("cantidad").notNull(),
  unidad: text("unidad"),
  fecha: text("fecha").notNull(),
  albaran_id: integer("albaran_id").notNull(),
});
export type HistorialPrecio = typeof historialPrecios.$inferSelect;

// =====================
// FACTURAS DE PROVEEDORES (sección nueva)
// =====================
export const facturas = sqliteTable("facturas", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  proveedor: text("proveedor"),
  nif_proveedor: text("nif_proveedor"),
  numero: text("numero"),
  fecha_emision: text("fecha_emision"),
  fecha_vencimiento: text("fecha_vencimiento"),
  base_imponible: real("base_imponible"),
  iva_porcentaje: real("iva_porcentaje"),
  iva_importe: real("iva_importe"),
  total: real("total"),
  estado: text("estado").notNull().default("procesando"),
  origen: text("origen").notNull().default("manual"),
  archivo_path: text("archivo_path"),
  archivo_tipo: text("archivo_tipo"),
  hash_archivo: text("hash_archivo"),
  proveedor_id: integer("proveedor_id"),
  categoria: text("categoria"),
  notas: text("notas"),
  pagada: integer("pagada").notNull().default(0),
  fecha_pago: text("fecha_pago"),
  creado_por: integer("creado_por").notNull(),
  creado: integer("creado").notNull(),
});
export type Factura = typeof facturas.$inferSelect;

export const lineasFactura = sqliteTable("lineas_factura", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  factura_id: integer("factura_id").notNull(),
  descripcion: text("descripcion").notNull(),
  codigo_proveedor: text("codigo_proveedor"),
  cantidad: real("cantidad"),
  unidad: text("unidad"),
  precio_unitario: real("precio_unitario"),
  base: real("base"),
  iva_porc: real("iva_porc"),
  total: real("total"),
  producto_agora_id: integer("producto_agora_id"),
  orden: integer("orden").notNull().default(0),
});
export type LineaFactura = typeof lineasFactura.$inferSelect;

export const conciliaciones = sqliteTable("conciliaciones", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  factura_id: integer("factura_id").notNull(),
  albaran_id: integer("albaran_id").notNull(),
  estado: text("estado").notNull().default("propuesta"),
  diferencia_total: real("diferencia_total"),
  num_discrepancias: integer("num_discrepancias").notNull().default(0),
  detalle_json: text("detalle_json"),
  creado: integer("creado").notNull(),
  confirmado_por: integer("confirmado_por"),
  confirmado: integer("confirmado"),
});
export type Conciliacion = typeof conciliaciones.$inferSelect;

export const cierresMensuales = sqliteTable("cierres_mensuales", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  anio: integer("anio").notNull(),
  mes: integer("mes").notNull(),
  num_facturas: integer("num_facturas").notNull(),
  total_base: real("total_base"),
  total_iva: real("total_iva"),
  total_facturado: real("total_facturado"),
  estado: text("estado").notNull().default("abierto"),
  fecha_cierre: integer("fecha_cierre"),
  carpeta_dossier: text("carpeta_dossier"),
});
export type CierreMensual = typeof cierresMensuales.$inferSelect;

