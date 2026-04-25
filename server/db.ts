import { drizzle } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import * as schema from "@shared/schema";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const DB_PATH = process.env.DB_PATH || "data.db";
const sqlite = new Database(DB_PATH);
sqlite.pragma("journal_mode = WAL");

export const db = drizzle(sqlite, { schema });

// Bootstrap: create tables if not exist
sqlite.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  nombre TEXT NOT NULL,
  rol TEXT NOT NULL DEFAULT 'operador',
  creado INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS productos_agora (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  id_agora INTEGER NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  familia TEXT,
  unidad TEXT NOT NULL DEFAULT 'Unidad',
  stock REAL NOT NULL DEFAULT 0,
  precio_coste REAL,
  comprable INTEGER NOT NULL DEFAULT 1,
  veces_comprado INTEGER NOT NULL DEFAULT 0,
  manual INTEGER NOT NULL DEFAULT 0,
  tipo TEXT NOT NULL DEFAULT 'reventa',
  creado_localmente INTEGER NOT NULL DEFAULT 0,
  creado_fecha INTEGER,
  archivado INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS albaranes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proveedor TEXT,
  nif_proveedor TEXT,
  numero TEXT,
  fecha TEXT,
  total REAL,
  estado TEXT NOT NULL DEFAULT 'procesando',
  archivo_path TEXT,
  archivo_tipo TEXT,
  plantilla_simulada TEXT,
  creado_por INTEGER NOT NULL,
  creado INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS lineas_albaran (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  albaran_id INTEGER NOT NULL,
  descripcion_proveedor TEXT NOT NULL,
  codigo_proveedor TEXT,
  cantidad REAL NOT NULL,
  unidad TEXT,
  precio_unitario REAL,
  total REAL,
  producto_agora_id INTEGER,
  estado_mapeo TEXT NOT NULL DEFAULT 'pendiente',
  candidatos_json TEXT,
  score_top REAL,
  orden INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS mapeos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proveedor_nombre TEXT NOT NULL,
  descripcion_proveedor TEXT NOT NULL,
  descripcion_normalizada TEXT NOT NULL,
  codigo_proveedor TEXT,
  producto_agora_id INTEGER NOT NULL,
  factor_conversion REAL NOT NULL DEFAULT 1,
  veces_usado INTEGER NOT NULL DEFAULT 0,
  ultimo_precio REAL,
  ultima_fecha TEXT,
  creado_por INTEGER NOT NULL,
  creado INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS config (
  clave TEXT PRIMARY KEY,
  valor TEXT
);
CREATE TABLE IF NOT EXISTS historial_precios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  producto_agora_id INTEGER NOT NULL,
  proveedor TEXT NOT NULL,
  precio REAL NOT NULL,
  cantidad REAL NOT NULL,
  unidad TEXT,
  fecha TEXT NOT NULL,
  albaran_id INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS proveedores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  nif TEXT,
  direccion TEXT,
  telefono TEXT,
  email TEXT,
  notas TEXT,
  tipo_principal TEXT NOT NULL DEFAULT 'reventa'
);
CREATE TABLE IF NOT EXISTS proveedores_alias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proveedor_id INTEGER NOT NULL,
  alias_nombre TEXT,
  alias_nif TEXT
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  creado INTEGER NOT NULL,
  expira INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_productos_nombre ON productos_agora(nombre);
CREATE INDEX IF NOT EXISTS idx_productos_tipo ON productos_agora(tipo);
CREATE INDEX IF NOT EXISTS idx_lineas_albaran ON lineas_albaran(albaran_id);
CREATE INDEX IF NOT EXISTS idx_mapeos_prov_desc ON mapeos(proveedor_nombre, descripcion_normalizada);
CREATE INDEX IF NOT EXISTS idx_mapeos_prov_cod ON mapeos(proveedor_nombre, codigo_proveedor);
CREATE TABLE IF NOT EXISTS facturas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proveedor TEXT,
  nif_proveedor TEXT,
  numero TEXT,
  fecha_emision TEXT,
  fecha_vencimiento TEXT,
  base_imponible REAL,
  iva_porcentaje REAL,
  iva_importe REAL,
  total REAL,
  estado TEXT NOT NULL DEFAULT 'procesando',
  origen TEXT NOT NULL DEFAULT 'manual',
  archivo_path TEXT,
  archivo_tipo TEXT,
  hash_archivo TEXT,
  proveedor_id INTEGER,
  categoria TEXT,
  notas TEXT,
  pagada INTEGER NOT NULL DEFAULT 0,
  fecha_pago TEXT,
  creado_por INTEGER NOT NULL,
  creado INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS lineas_factura (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  factura_id INTEGER NOT NULL,
  descripcion TEXT NOT NULL,
  codigo_proveedor TEXT,
  cantidad REAL,
  unidad TEXT,
  precio_unitario REAL,
  base REAL,
  iva_porc REAL,
  total REAL,
  producto_agora_id INTEGER,
  orden INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS conciliaciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  factura_id INTEGER NOT NULL,
  albaran_id INTEGER NOT NULL,
  estado TEXT NOT NULL DEFAULT 'propuesta',
  diferencia_total REAL,
  num_discrepancias INTEGER NOT NULL DEFAULT 0,
  detalle_json TEXT,
  creado INTEGER NOT NULL,
  confirmado_por INTEGER,
  confirmado INTEGER
);
CREATE TABLE IF NOT EXISTS cierres_mensuales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  anio INTEGER NOT NULL,
  mes INTEGER NOT NULL,
  num_facturas INTEGER NOT NULL,
  total_base REAL,
  total_iva REAL,
  total_facturado REAL,
  estado TEXT NOT NULL DEFAULT 'abierto',
  fecha_cierre INTEGER,
  carpeta_dossier TEXT
);
CREATE INDEX IF NOT EXISTS idx_facturas_fecha ON facturas(fecha_emision);
CREATE INDEX IF NOT EXISTS idx_facturas_proveedor ON facturas(proveedor);
CREATE INDEX IF NOT EXISTS idx_facturas_hash ON facturas(hash_archivo);
CREATE INDEX IF NOT EXISTS idx_lineas_factura ON lineas_factura(factura_id);
CREATE INDEX IF NOT EXISTS idx_conc_factura ON conciliaciones(factura_id);
CREATE INDEX IF NOT EXISTS idx_conc_albaran ON conciliaciones(albaran_id);
`);

// Migración suave: añadir columnas a tablas ya existentes (ignora errores duplicados)
function tryAddColumn(table: string, col: string, def: string) {
  try { sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`); } catch { /* ya existe */ }
}
tryAddColumn("productos_agora", "tipo", "TEXT NOT NULL DEFAULT 'reventa'");
tryAddColumn("productos_agora", "creado_localmente", "INTEGER NOT NULL DEFAULT 0");
tryAddColumn("productos_agora", "creado_fecha", "INTEGER");
tryAddColumn("productos_agora", "archivado", "INTEGER NOT NULL DEFAULT 0");
tryAddColumn("productos_agora", "familia", "TEXT");
tryAddColumn("productos_agora", "precio_coste", "REAL");
tryAddColumn("proveedores", "email", "TEXT");
tryAddColumn("proveedores", "tipo_principal", "TEXT NOT NULL DEFAULT 'reventa'");
tryAddColumn("productos_agora", "es_tapa_cortesia", "INTEGER NOT NULL DEFAULT 0");
tryAddColumn("lineas_albaran", "tapa_cortesia", "INTEGER NOT NULL DEFAULT 0");

export function hashPassword(password: string): string {
  return crypto.createHash("sha256").update("albaranes-salt:" + password).digest("hex");
}
export function verifyPassword(password: string, hash: string): boolean {
  return hashPassword(password) === hash;
}

export interface SessionRow { token: string; user_id: number; creado: number; expira: number; }
const SESSION_DAYS = 30;

export function createSession(userId: number): string {
  const token = crypto.randomBytes(32).toString("hex");
  const now = Date.now();
  const expira = now + SESSION_DAYS * 24 * 60 * 60 * 1000;
  sqlite.prepare("INSERT INTO sessions (token, user_id, creado, expira) VALUES (?,?,?,?)").run(token, userId, now, expira);
  return token;
}
export function getSession(token: string | undefined): SessionRow | undefined {
  if (!token) return undefined;
  const row = sqlite.prepare("SELECT * FROM sessions WHERE token = ?").get(token) as SessionRow | undefined;
  if (!row) return undefined;
  if (row.expira < Date.now()) { sqlite.prepare("DELETE FROM sessions WHERE token = ?").run(token); return undefined; }
  return row;
}
export function deleteSession(token: string) { sqlite.prepare("DELETE FROM sessions WHERE token = ?").run(token); }

// SEEDING
function seedAdmin() {
  const exists = sqlite.prepare("SELECT id FROM users WHERE email = ?").get("borja@bar.com");
  if (!exists) {
    sqlite.prepare("INSERT INTO users (email, password_hash, nombre, rol, creado) VALUES (?,?,?,?,?)").run(
      "borja@bar.com", hashPassword("albaranes2026"), "Borja", "admin", Date.now()
    );
    console.log("[seed] Usuario admin creado: borja@bar.com");
  }
}

function seedCatalogo() {
  const count = sqlite.prepare("SELECT COUNT(*) as c FROM productos_agora").get() as { c: number };
  if (count.c > 0) return;
  const candidatePaths = [
    path.resolve("./catalogo_agora.json"),
    path.resolve("../catalogo_agora.json"),
    "/home/user/workspace/catalogo_agora.json",
  ];
  let jsonPath: string | undefined;
  for (const p of candidatePaths) if (fs.existsSync(p)) { jsonPath = p; break; }
  if (!jsonPath) { console.warn("[seed] catalogo_agora.json no encontrado"); return; }
  const arr = JSON.parse(fs.readFileSync(jsonPath, "utf-8")) as Array<{ id: number; nombre: string; unidad: string; stock: number }>;
  const insert = sqlite.prepare("INSERT INTO productos_agora (id_agora, nombre, unidad, stock, comprable, veces_comprado, manual, tipo) VALUES (?,?,?,?,1,0,0,'reventa')");
  const tx = sqlite.transaction((items: typeof arr) => {
    for (const p of items) insert.run(p.id, p.nombre, p.unidad || "Unidad", p.stock || 0);
  });
  tx(arr);
  console.log(`[seed] Catálogo cargado: ${arr.length} productos (tipo=reventa)`);
}

function seedConfig() {
  const defaults: Record<string, string> = {
    nombre_bar: "Mamahuhu",
    razon_social: "Seerico Food S.L.",
    nif_negocio: "B70636279",
    direccion: "Avda. de Galicia, 70 — 33212 Gijón (Asturias)",
    telefono: "985 358 892",
    almacen_default: "Almacén principal",
    mistral_api_key: "",
    agora_api_url: "",
    agora_token: "",
    modo_estricto: "1",
    cubiertos_mes: "",
    integracion_hotmail_email: "seerico.food@hotmail.com",
    integracion_hotmail_conectado: "0",
    integracion_hotmail_ultima_sync: "",
    integracion_dropbox_carpeta: "/Facturas",
    integracion_dropbox_conectado: "0",
    integracion_dropbox_ultima_sync: "",
  };
  const ins = sqlite.prepare("INSERT OR IGNORE INTO config (clave, valor) VALUES (?,?)");
  for (const [k, v] of Object.entries(defaults)) ins.run(k, v);
}

function seedProveedores() {
  const count = sqlite.prepare("SELECT COUNT(*) as c FROM proveedores").get() as { c: number };
  if (count.c > 0) return;
  const lista = [
    { nombre: "Cafento S.L.", nif: "B-33019688", direccion: "Pol. La Curiscada, Tineo (Asturias)", notas: "Café y tueste", tipo: "reventa" },
    { nombre: "L'Alacena de Diez S.L.", nif: "B-74383266", direccion: "Lin de Cubel 1, 4ºF, 33120 Pravia (Asturias)", notas: "Embutidos y conservas", tipo: "materia_prima" },
    { nombre: "Embutidos J. Fernández S.L.", nif: "B24215238", direccion: "Plaza San Juan 1, 24220 Valderas (León)", notas: "Chorizos artesanos", tipo: "materia_prima" },
    { nombre: "Asturques", nif: "B-33080803", direccion: "Pol. Olloniego, 33660 Olloniego (Asturias)", notas: "Quesos asturianos", tipo: "materia_prima" },
    { nombre: "Visanlor S.L.", nif: "B33946930", direccion: "El Llagarón, 33430 Carreño (Asturias)", notas: "Vinos Santos Lorenzo", tipo: "reventa" },
    { nombre: "Alimentos y Bebidas Premium S.L.U.", nif: "", direccion: "C/ Travesía del Cristal 8, 33401 Avilés (Asturias)", notas: "Cavas y vinos", tipo: "reventa" },
    { nombre: "Industrias Cima S.A.", nif: "A-33001058", direccion: "Pol. Silvota, 33192 Llanera (Asturias)", notas: "Sidras, vinos y multi-marca", tipo: "reventa" },
    { nombre: "Disceas S.L. / Disgrunor", nif: "", direccion: "Pol. Industrial de Viella, 33429 Viella-Siero (Asturias)", notas: "Distribuidor de bebidas", tipo: "reventa" },
    { nombre: "Cleanity Asturias S.L.", nif: "B33887299", direccion: "Pol. Espíritu Santo, 33010 Oviedo (Asturias)", notas: "Productos de limpieza profesionales para hostelería", tipo: "suministro" },
  ];
  const ins = sqlite.prepare("INSERT INTO proveedores (nombre, nif, direccion, notas, tipo_principal) VALUES (?,?,?,?,?)");
  const tx = sqlite.transaction((items: typeof lista) => { for (const p of items) ins.run(p.nombre, p.nif, p.direccion, p.notas, p.tipo); });
  tx(lista);
  console.log(`[seed] Proveedores precargados: ${lista.length}`);
}

function seedSuministros() {
  // 3 productos de tipo suministro de ejemplo
  const checkSql = sqlite.prepare("SELECT id FROM productos_agora WHERE nombre = ?");
  const productos = [
    { nombre: "Detergente lavavajillas industrial 5L", unidad: "Garrafa", tipo: "suministro" },
    { nombre: "Bolsa basura 100L pack 25", unidad: "Pack", tipo: "suministro" },
    { nombre: "Papel higiénico industrial pack 12", unidad: "Pack", tipo: "suministro" },
  ];
  for (const p of productos) {
    if (checkSql.get(p.nombre)) continue;
    const maxRow = sqlite.prepare("SELECT MAX(id_agora) as m FROM productos_agora").get() as { m: number | null };
    const newId = (maxRow.m || 100000) + 1;
    sqlite.prepare("INSERT INTO productos_agora (id_agora, nombre, unidad, tipo, comprable, manual) VALUES (?,?,?,?,1,0)")
      .run(newId, p.nombre, p.unidad, p.tipo);
  }
}

seedAdmin();
seedCatalogo();
seedConfig();
seedProveedores();
seedSuministros();

// Seed: albaranes de ejemplo
function seedAlbaranEjemplo() {
  const exists = sqlite.prepare("SELECT id FROM albaranes LIMIT 1").get();
  if (exists) return;

  const adminId = (sqlite.prepare("SELECT id FROM users WHERE email = ?").get("borja@bar.com") as any)?.id;
  if (!adminId) return;

  const plantillaDisceas = {
    proveedor: "Disceas S.L. / Disgrunor", nif: "", numero: "1U20004858", fecha: "2026-04-21", total: 534.37,
    lineas: [
      { codigo: "153436", descripcion: "LIPTON ZERO 350 RETORNABLE", cantidad: 1, unidad: "Caja", precio: 14.80, total: 14.80 },
      { codigo: "110322", descripcion: "SCHW TONICA 200 RET. X 28", cantidad: 1, unidad: "Caja", precio: 17.56, total: 17.56 },
      { codigo: "105007", descripcion: "KAS LIMON RETORNABLE 200 NUEVA", cantidad: 1, unidad: "Caja", precio: 11.64, total: 11.64 },
      { codigo: "080728", descripcion: "VIDA PIÑA 200 SR X 24", cantidad: 1, unidad: "Caja", precio: 11.96, total: 11.96 },
      { codigo: "030232", descripcion: "AGUILA 1900 BARRIL 30L", cantidad: 2, unidad: "Barril", precio: 82.30, total: 164.60 },
      { codigo: "030260", descripcion: "AMSTEL ORO 30L", cantidad: 1, unidad: "Barril", precio: 49.42, total: 49.42 },
      { codigo: "030270", descripcion: "18/70 30L", cantidad: 1, unidad: "Barril", precio: 42.58, total: 42.58 },
      { codigo: "100004", descripcion: "COCA COLA 200 RET. ZERO", cantidad: 1, unidad: "Caja", precio: 16.38, total: 16.38 },
      { codigo: "100005", descripcion: "COCA COLA 200 RET.", cantidad: 2, unidad: "Caja", precio: 16.38, total: 32.76 },
      { codigo: "175005", descripcion: "AGUA FUENSANTA 1/2 RT GAS", cantidad: 1, unidad: "Caja", precio: 6.32, total: 6.32 },
      { codigo: "175009", descripcion: "AGUA FUENSANTA 0.5 CAJA 24", cantidad: 3, unidad: "Caja", precio: 6.73, total: 20.18 },
    ],
  };

  const r = sqlite.prepare("INSERT INTO albaranes (proveedor, nif_proveedor, numero, fecha, total, estado, archivo_path, archivo_tipo, plantilla_simulada, creado_por, creado) VALUES (?,?,?,?,?, 'enviado', NULL, NULL, ?, ?, ?)")
    .run(plantillaDisceas.proveedor, plantillaDisceas.nif, plantillaDisceas.numero, plantillaDisceas.fecha, plantillaDisceas.total, "Disceas", adminId, Date.parse("2026-04-21"));
  const albaranId = Number(r.lastInsertRowid);

  function find(like: string): number | null {
    const row = sqlite.prepare("SELECT id_agora FROM productos_agora WHERE lower(nombre) LIKE ? LIMIT 1").get("%" + like.toLowerCase() + "%") as any;
    return row?.id_agora ?? null;
  }
  function ensure(nombre: string, unidad: string, tipo: string = "reventa"): number {
    const found = find(nombre);
    if (found) return found;
    const maxRow = sqlite.prepare("SELECT MAX(id_agora) as m FROM productos_agora").get() as { m: number | null };
    const newId = (maxRow.m || 100000) + 1;
    sqlite.prepare("INSERT INTO productos_agora (id_agora, nombre, unidad, stock, comprable, manual, tipo) VALUES (?,?,?,0,1,1,?)").run(newId, nombre, unidad, tipo);
    return newId;
  }

  const mapeosLineas = [
    { l: plantillaDisceas.lineas[0], pid: ensure("Lipton Zero", "Caja") },
    { l: plantillaDisceas.lineas[1], pid: ensure("Schweppes Tónica 200ml", "Caja") },
    { l: plantillaDisceas.lineas[2], pid: ensure("KAS Limón 200ml", "Caja") },
    { l: plantillaDisceas.lineas[3], pid: ensure("Vida Piña 200ml", "Caja") },
    { l: plantillaDisceas.lineas[4], pid: ensure("Aguila 1900 Barril 30L", "Barril") },
    { l: plantillaDisceas.lineas[5], pid: ensure("Amstel Oro 30L", "Barril") },
    { l: plantillaDisceas.lineas[6], pid: ensure("18/70 30L", "Barril") },
    { l: plantillaDisceas.lineas[7], pid: find("coca cola zero") || ensure("Coca Cola Zero 200ml", "Caja") },
    { l: plantillaDisceas.lineas[8], pid: find("coca cola") || ensure("Coca Cola 200ml", "Caja") },
    { l: plantillaDisceas.lineas[9], pid: ensure("Agua Fuensanta con gas 0,5L", "Caja") },
    { l: plantillaDisceas.lineas[10], pid: ensure("Agua Fuensanta 0,5L Caja 24", "Caja") },
  ];

  const insLinea = sqlite.prepare("INSERT INTO lineas_albaran (albaran_id, descripcion_proveedor, codigo_proveedor, cantidad, unidad, precio_unitario, total, producto_agora_id, estado_mapeo, score_top, orden) VALUES (?,?,?,?,?,?,?,?, 'confirmada', 1.0, ?)");
  const insMapeo = sqlite.prepare("INSERT OR IGNORE INTO mapeos (proveedor_nombre, descripcion_proveedor, descripcion_normalizada, codigo_proveedor, producto_agora_id, factor_conversion, veces_usado, ultimo_precio, ultima_fecha, creado_por, creado) VALUES (?,?,?,?,?,1,1,?,?,?,?)");
  const insHist = sqlite.prepare("INSERT INTO historial_precios (producto_agora_id, proveedor, precio, cantidad, unidad, fecha, albaran_id) VALUES (?,?,?,?,?,?,?)");
  function normalizarLocal(s: string) { return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\b\d+(\.\d+)?\b/g, " ").replace(/\s+/g, " ").trim(); }

  const tx = sqlite.transaction(() => {
    mapeosLineas.forEach((m, idx) => {
      insLinea.run(albaranId, m.l.descripcion, m.l.codigo, m.l.cantidad, m.l.unidad, m.l.precio, m.l.total, m.pid, idx);
      insMapeo.run(plantillaDisceas.proveedor, m.l.descripcion, normalizarLocal(m.l.descripcion), m.l.codigo, m.pid, m.l.precio, plantillaDisceas.fecha, adminId, Date.now());
      insHist.run(m.pid, plantillaDisceas.proveedor, m.l.precio, m.l.cantidad, m.l.unidad, plantillaDisceas.fecha, albaranId);
      sqlite.prepare("UPDATE productos_agora SET veces_comprado = veces_comprado + 1 WHERE id_agora = ?").run(m.pid);
    });
  });
  tx();

  // Industrias Cima
  const r2 = sqlite.prepare("INSERT INTO albaranes (proveedor, nif_proveedor, numero, fecha, total, estado, archivo_path, plantilla_simulada, creado_por, creado) VALUES (?,?,?,?,?, 'enviado', NULL, ?, ?, ?)")
    .run("Industrias Cima S.A.", "A-33001058", "651145", "2026-04-15", 190.40, "Industrias", adminId, Date.parse("2026-04-15"));
  const albaranId2 = Number(r2.lastInsertRowid);
  const cocaColaId = find("coca cola") || ensure("Coca Cola", "Caja");
  const miudIdNew = ensure("Miudiño Blanco 3/4", "Botella");
  const choclatId = ensure("Chocolate Paladin 33g x30", "Caja", "materia_prima");

  const lineasCima = [
    { desc: "MIUDIÑO 3/4 BCO. 6 U", cod: "3617", cant: 6, uni: "Botella", pr: 23.70, tot: 142.20, pid: miudIdNew },
    { desc: "CHOC. PALADIN 33GX30U", cod: "4835", cant: 1, uni: "Caja", pr: 14.64, tot: 14.64, pid: choclatId },
    { desc: "COCA COLA 200ML CAJA 24", cod: "COCA-200", cant: 2, uni: "Caja", pr: 17.20, tot: 34.40, pid: cocaColaId },
  ];
  const tx2 = sqlite.transaction(() => {
    lineasCima.forEach((m, idx) => {
      insLinea.run(albaranId2, m.desc, m.cod, m.cant, m.uni, m.pr, m.tot, m.pid, idx);
      insMapeo.run("Industrias Cima S.A.", m.desc, normalizarLocal(m.desc), m.cod, m.pid, m.pr, "2026-04-15", adminId, Date.now());
      insHist.run(m.pid, "Industrias Cima S.A.", m.pr, m.cant, m.uni, "2026-04-15", albaranId2);
      sqlite.prepare("UPDATE productos_agora SET veces_comprado = veces_comprado + 1 WHERE id_agora = ?").run(m.pid);
    });
  });
  tx2();

  // Tercer albarán (Cleanity Asturias) — productos de suministro para que el dashboard tenga la categoría
  const r3 = sqlite.prepare("INSERT INTO albaranes (proveedor, nif_proveedor, numero, fecha, total, estado, plantilla_simulada, creado_por, creado) VALUES (?,?,?,?,?, 'enviado', ?, ?, ?)")
    .run("Cleanity Asturias S.L.", "B33887299", "CL-2026-0421", "2026-04-18", 124.60, "Cleanity", adminId, Date.parse("2026-04-18"));
  const albaranId3 = Number(r3.lastInsertRowid);
  const detergId = ensure("Detergente lavavajillas industrial 5L", "Garrafa", "suministro");
  const bolsaId  = ensure("Bolsa basura 100L pack 25", "Pack", "suministro");
  const papelId  = ensure("Papel higiénico industrial pack 12", "Pack", "suministro");
  const lineasCl = [
    { desc: "DETERGENTE LAVAVAJILLAS INDUSTRIAL 5L", cod: "DET-5L", cant: 4, uni: "Garrafa", pr: 18.40, tot: 73.60, pid: detergId },
    { desc: "BOLSA BASURA 100L PACK 25", cod: "BB-100", cant: 2, uni: "Pack", pr: 12.50, tot: 25.00, pid: bolsaId },
    { desc: "PAPEL HIGIENICO INDUSTRIAL PACK 12", cod: "PH-12", cant: 2, uni: "Pack", pr: 13.00, tot: 26.00, pid: papelId },
  ];
  const tx3 = sqlite.transaction(() => {
    lineasCl.forEach((m, idx) => {
      insLinea.run(albaranId3, m.desc, m.cod, m.cant, m.uni, m.pr, m.tot, m.pid, idx);
      insMapeo.run("Cleanity Asturias S.L.", m.desc, normalizarLocal(m.desc), m.cod, m.pid, m.pr, "2026-04-18", adminId, Date.now());
      insHist.run(m.pid, "Cleanity Asturias S.L.", m.pr, m.cant, m.uni, "2026-04-18", albaranId3);
      sqlite.prepare("UPDATE productos_agora SET veces_comprado = veces_comprado + 1 WHERE id_agora = ?").run(m.pid);
    });
  });
  tx3();

  console.log(`[seed] Albaranes de ejemplo creados (Disceas + Cima + Cleanity)`);
}
seedAlbaranEjemplo();

// SEED: Marcar productos típicos del bar como tapa cortesía y crear albarán de tapas
function seedTapaCortesia() {
  // 1. Marcar productos del catálogo que coincidan con palabras clave de tapas
  const patrones = [
    "%aceituna%", "%oliva%", "%pico%", "%regañ%", "%callos%", "%cazuel%",
    "%oreja%", "%chorizillo%", "%picadillo%", "%pincho%", "%cacahuet%", "%fruto%",
  ];
  let marcados = 0;
  for (const p of patrones) {
    const r = sqlite.prepare("UPDATE productos_agora SET es_tapa_cortesia = 1 WHERE LOWER(nombre) LIKE ? AND es_tapa_cortesia = 0").run(p);
    marcados += (r.changes || 0);
  }
  console.log(`[seed] Productos marcados como tapa cortesía: ${marcados}`);

  // 2. Crear albarán de tapas del mes actual (L'Alacena de Diez) si no existe ya
  const yaExiste = sqlite.prepare("SELECT id FROM albaranes WHERE proveedor LIKE '%Alacena%' LIMIT 1").get();
  if (yaExiste) return;

  const adminId = (sqlite.prepare("SELECT id FROM users WHERE email = ?").get("borja@bar.com") as any)?.id;
  if (!adminId) return;

  // Fechas: mes actual y dos meses anteriores para tendencia
  const hoy = new Date();
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const fechaMesActual = fmt(new Date(hoy.getFullYear(), hoy.getMonth(), Math.min(10, hoy.getDate())));
  const fechaMesAnt = fmt(new Date(hoy.getFullYear(), hoy.getMonth() - 1, 12));
  const fechaMes2Ant = fmt(new Date(hoy.getFullYear(), hoy.getMonth() - 2, 8));

  function find(like: string): number | null {
    const row = sqlite.prepare("SELECT id_agora FROM productos_agora WHERE lower(nombre) LIKE ? LIMIT 1").get("%" + like.toLowerCase() + "%") as any;
    return row?.id_agora ?? null;
  }
  function ensure(nombre: string, unidad: string, tipo: string, esTapa: boolean = false): number {
    const found = find(nombre);
    if (found) {
      if (esTapa) sqlite.prepare("UPDATE productos_agora SET es_tapa_cortesia = 1 WHERE id_agora = ?").run(found);
      return found;
    }
    const maxRow = sqlite.prepare("SELECT MAX(id_agora) as m FROM productos_agora").get() as { m: number | null };
    const newId = (maxRow.m || 100000) + 1;
    sqlite.prepare("INSERT INTO productos_agora (id_agora, nombre, unidad, stock, comprable, manual, tipo, es_tapa_cortesia) VALUES (?,?,?,0,1,1,?,?)").run(newId, nombre, unidad, tipo, esTapa ? 1 : 0);
    return newId;
  }

  const insLinea = sqlite.prepare("INSERT INTO lineas_albaran (albaran_id, descripcion_proveedor, codigo_proveedor, cantidad, unidad, precio_unitario, total, producto_agora_id, estado_mapeo, score_top, orden, tapa_cortesia) VALUES (?,?,?,?,?,?,?,?, 'confirmada', 1.0, ?, ?)");
  const insMapeo = sqlite.prepare("INSERT OR IGNORE INTO mapeos (proveedor_nombre, descripcion_proveedor, descripcion_normalizada, codigo_proveedor, producto_agora_id, factor_conversion, veces_usado, ultimo_precio, ultima_fecha, creado_por, creado) VALUES (?,?,?,?,?,1,1,?,?,?,?)");
  const insHist = sqlite.prepare("INSERT INTO historial_precios (producto_agora_id, proveedor, precio, cantidad, unidad, fecha, albaran_id) VALUES (?,?,?,?,?,?,?)");
  function normalizar(s: string) { return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\b\d+(\.\d+)?\b/g, " ").replace(/\s+/g, " ").trim(); }

  // IDs para los productos de tapa (asegurando o creando)
  const aceitunasId = ensure("Aceitunas gordal manzanilla 5kg", "Cubo", "materia_prima", true);
  const picosId     = ensure("Picos artesanos pack 2kg", "Pack", "materia_prima", true);
  const cacahuetesId= ensure("Cacahuetes fritos saco 5kg", "Saco", "materia_prima", true);
  const callosId    = ensure("Callos en cazuelita 200g", "Caja", "materia_prima", true);
  const orejaId     = ensure("Oreja adobada 1kg", "Bolsa", "materia_prima", true);
  const picadilloId = ensure("Cazuela picadillo 200g", "Caja", "materia_prima", true);

  function crearAlbaran(proveedor: string, nif: string, numero: string, fecha: string, lineas: Array<{ desc: string; cod: string; cant: number; uni: string; pr: number; pid: number; tapa: boolean }>) {
    const total = lineas.reduce((s, l) => s + l.pr * l.cant, 0);
    const r = sqlite.prepare("INSERT INTO albaranes (proveedor, nif_proveedor, numero, fecha, total, estado, plantilla_simulada, creado_por, creado) VALUES (?,?,?,?,?, 'enviado', 'Tapas', ?, ?)")
      .run(proveedor, nif, numero, fecha, total, adminId, Date.parse(fecha));
    const aid = Number(r.lastInsertRowid);
    const tx = sqlite.transaction(() => {
      lineas.forEach((m, idx) => {
        const tot = m.pr * m.cant;
        insLinea.run(aid, m.desc, m.cod, m.cant, m.uni, m.pr, tot, m.pid, idx, m.tapa ? 1 : 0);
        insMapeo.run(proveedor, m.desc, normalizar(m.desc), m.cod, m.pid, m.pr, fecha, adminId, Date.now());
        insHist.run(m.pid, proveedor, m.pr, m.cant, m.uni, fecha, aid);
        sqlite.prepare("UPDATE productos_agora SET veces_comprado = veces_comprado + 1 WHERE id_agora = ?").run(m.pid);
      });
    });
    tx();
    return aid;
  }

  // Albarán actual (mes en curso)
  crearAlbaran("L'Alacena de Diez S.L.", "B-74383266", "AD-2026-0418", fechaMesActual, [
    { desc: "ACEITUNAS GORDAL MANZANILLA 5KG", cod: "ACE-5K", cant: 4, uni: "Cubo", pr: 18.50, pid: aceitunasId, tapa: true },
    { desc: "PICOS ARTESANOS PACK 2KG", cod: "PIC-2K", cant: 6, uni: "Pack", pr: 4.20, pid: picosId, tapa: true },
    { desc: "CACAHUETES FRITOS SACO 5KG", cod: "CAC-5K", cant: 2, uni: "Saco", pr: 11.30, pid: cacahuetesId, tapa: true },
    { desc: "CALLOS EN CAZUELITA 200G", cod: "CAL-200", cant: 12, uni: "Caja", pr: 2.85, pid: callosId, tapa: true },
    { desc: "OREJA ADOBADA 1KG", cod: "OR-1K", cant: 3, uni: "Bolsa", pr: 9.40, pid: orejaId, tapa: true },
    { desc: "CAZUELA PICADILLO 200G", cod: "PIC-200", cant: 8, uni: "Caja", pr: 3.10, pid: picadilloId, tapa: true },
  ]);

  // Mes anterior (para tendencia)
  crearAlbaran("L'Alacena de Diez S.L.", "B-74383266", "AD-2026-0316", fechaMesAnt, [
    { desc: "ACEITUNAS GORDAL MANZANILLA 5KG", cod: "ACE-5K", cant: 3, uni: "Cubo", pr: 17.80, pid: aceitunasId, tapa: true },
    { desc: "PICOS ARTESANOS PACK 2KG", cod: "PIC-2K", cant: 5, uni: "Pack", pr: 4.10, pid: picosId, tapa: true },
    { desc: "CACAHUETES FRITOS SACO 5KG", cod: "CAC-5K", cant: 2, uni: "Saco", pr: 11.00, pid: cacahuetesId, tapa: true },
    { desc: "CALLOS EN CAZUELITA 200G", cod: "CAL-200", cant: 10, uni: "Caja", pr: 2.80, pid: callosId, tapa: true },
  ]);

  // Hace 2 meses (tendencia)
  crearAlbaran("L'Alacena de Diez S.L.", "B-74383266", "AD-2026-0214", fechaMes2Ant, [
    { desc: "ACEITUNAS GORDAL MANZANILLA 5KG", cod: "ACE-5K", cant: 3, uni: "Cubo", pr: 17.50, pid: aceitunasId, tapa: true },
    { desc: "PICOS ARTESANOS PACK 2KG", cod: "PIC-2K", cant: 4, uni: "Pack", pr: 4.00, pid: picosId, tapa: true },
    { desc: "OREJA ADOBADA 1KG", cod: "OR-1K", cant: 2, uni: "Bolsa", pr: 9.20, pid: orejaId, tapa: true },
  ]);

  // También marcamos las primeras 2 líneas del Disceas (frutos / aguila beer simulando degustación)
  // como tapa cortesía (el usuario pidió marcar las aceitunas/frutos secos del seed Disceas si los hubiera).
  // El Disceas es de bebidas, así que no marcamos allí.

  // Configurar número de cubiertos por defecto razonable
  sqlite.prepare("UPDATE config SET valor = ? WHERE clave = 'cubiertos_mes' AND (valor IS NULL OR valor = '')").run("2400");

  console.log(`[seed] Tapa cortesía: 3 albaranes de L'Alacena creados (mes actual + 2 anteriores)`);
}
seedTapaCortesia();

// Asegurar carpeta uploads
const uploadsDir = path.resolve("./uploads");
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

export { sqlite };
