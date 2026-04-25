import type { Express, Request, Response, NextFunction } from "express";
import type { Server } from "node:http";
import path from "node:path";
import fs from "node:fs";
import multer from "multer";
import cookieParser from "cookie-parser";
import * as XLSX from "xlsx";
import { db, sqlite, hashPassword, verifyPassword, createSession, getSession, deleteSession } from "./db";
import { simularOCR, listarPlantillas, elegirPlantillaPorAspecto, PLANTILLAS } from "./services/ocr-simulado";
import { procesarOCRMistral } from "./services/mistralOcr";
import { buscarCandidatos, buscarMapeoExistente, normalizar } from "./services/mapeo";
import { simularFactura, PLANTILLAS_FACTURA, listarPlantillasFactura } from "./services/facturaOcr";
import { proponerConciliaciones, calcularDiscrepancias } from "./services/conciliador";
import probe from "probe-image-size";
import crypto from "node:crypto";
import archiver from "archiver";
import * as XLSX2 from "xlsx";

const COOKIE_NAME = "albaranes_session";

const uploadsDir = path.resolve("./uploads");
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname);
      cb(null, Date.now() + "-" + Math.random().toString(36).slice(2, 8) + ext);
    },
  }),
  limits: { fileSize: 20 * 1024 * 1024 },
});

interface AuthedRequest extends Request { userId?: number; userRol?: string; }

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = (req as any).cookies?.[COOKIE_NAME];
  const sess = getSession(token);
  if (!sess) return res.status(401).json({ error: "No autenticado" });
  const user = sqlite.prepare("SELECT id, rol FROM users WHERE id = ?").get(sess.user_id) as { id: number; rol: string } | undefined;
  if (!user) return res.status(401).json({ error: "Sesión inválida" });
  req.userId = user.id; req.userRol = user.rol; next();
}
function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (req.userRol !== "admin") return res.status(403).json({ error: "Solo admin" });
  next();
}

// =====================
// Heurística: tipo de producto a partir del nombre del producto/proveedor
// =====================
const HEURISTICA_TIPO: Array<{ regex: RegExp; tipo: string }> = [
  { regex: /\b(detergent|lej[ií]a|jab[oó]n|limpiad|fregasuelos|desinfect|ambient|bayeta|estropajo|guantes? latex|guantes? nitrilo|bolsa basura|papel higi[eé]n|servilleta|rollo cocina|secamanos|mantel(er[ií]a)? desechable)\b/i, tipo: "suministro" },
  { regex: /\b(qu[ií]mico|higien|limpieza|cleanity|christeyns|ecolab)\b/i, tipo: "suministro" },
  { regex: /\b(bombilla|fluorescente|filtro|junta|grifo|repuesto|reparaci[oó]n|herramienta|tornill[oa]|pintura|fontaner|electric|cinta aislante)\b/i, tipo: "mantenimiento" },
  { regex: /\b(carne|ternera|cerdo|pollo|cordero|jam[oó]n|chuleta|solomillo|pescado|merluza|pulpo|gambas?|atún|atun|salmon|salm[oó]n|queso|huevos|aceite|arroz|pasta|harina|tomate|cebolla|patata|lechuga|fruta|verdura|chorizo|salchich[oó]n|panceta|embutid|conserva)\b/i, tipo: "materia_prima" },
];

export function inferirTipo(nombre: string, nombreProveedor?: string): string {
  const txt = (nombre + " " + (nombreProveedor || "")).toLowerCase();
  for (const h of HEURISTICA_TIPO) if (h.regex.test(txt)) return h.tipo;
  return "reventa";
}

// =====================
// Detección de proveedor (NIF normalizado)
// =====================
function normNif(s: string | null | undefined): string {
  return String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}
function buscarProveedorPorNif(nif: string | null | undefined) {
  const n = normNif(nif);
  if (!n) return null;
  // Match directo
  const all = sqlite.prepare("SELECT * FROM proveedores").all() as any[];
  for (const p of all) if (normNif(p.nif) && normNif(p.nif) === n) return p;
  // Match por alias
  const aliasRow = sqlite.prepare("SELECT proveedor_id FROM proveedores_alias WHERE upper(replace(replace(replace(alias_nif,'-',''),' ',''),'.','')) = ?").get(n) as any;
  if (aliasRow) {
    return sqlite.prepare("SELECT * FROM proveedores WHERE id = ?").get(aliasRow.proveedor_id);
  }
  return null;
}
function buscarProveedorPorNombre(nombre: string | null | undefined) {
  if (!nombre) return null;
  const n = nombre.trim().toLowerCase();
  if (!n) return null;
  const direct = sqlite.prepare("SELECT * FROM proveedores WHERE lower(nombre) = ?").get(n);
  if (direct) return direct;
  const alias = sqlite.prepare("SELECT proveedor_id FROM proveedores_alias WHERE lower(alias_nombre) = ?").get(n) as any;
  if (alias) return sqlite.prepare("SELECT * FROM proveedores WHERE id = ?").get(alias.proveedor_id);
  return null;
}

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {
  app.use(cookieParser());

  // ===== AUTH =====
  app.post("/api/auth/login", async (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: "Faltan credenciales" });
    const user = sqlite.prepare("SELECT * FROM users WHERE email = ?").get(String(email).toLowerCase()) as any;
    if (!user || !verifyPassword(password, user.password_hash)) return res.status(401).json({ error: "Email o contraseña incorrectos" });
    const token = createSession(user.id);
    res.cookie(COOKIE_NAME, token, { httpOnly: true, sameSite: "lax", maxAge: 30 * 24 * 60 * 60 * 1000 });
    res.json({ id: user.id, email: user.email, nombre: user.nombre, rol: user.rol });
  });
  app.post("/api/auth/logout", async (req, res) => {
    const token = (req as any).cookies?.[COOKIE_NAME];
    if (token) deleteSession(token);
    res.clearCookie(COOKIE_NAME);
    res.json({ ok: true });
  });
  app.get("/api/auth/me", (req: AuthedRequest, res) => {
    const token = (req as any).cookies?.[COOKIE_NAME];
    const sess = getSession(token);
    if (!sess) return res.status(401).json({ error: "No autenticado" });
    const user = sqlite.prepare("SELECT id, email, nombre, rol FROM users WHERE id = ?").get(sess.user_id);
    res.json(user);
  });

  // ===== USUARIOS (admin) =====
  app.get("/api/usuarios", requireAuth, requireAdmin, (_req, res) => {
    res.json(sqlite.prepare("SELECT id, email, nombre, rol, creado FROM users ORDER BY creado DESC").all());
  });
  app.post("/api/usuarios", requireAuth, requireAdmin, (req, res) => {
    const { email, password, nombre, rol } = req.body || {};
    if (!email || !password || !nombre) return res.status(400).json({ error: "Faltan campos" });
    const existing = sqlite.prepare("SELECT id FROM users WHERE email = ?").get(String(email).toLowerCase());
    if (existing) return res.status(409).json({ error: "Email ya registrado" });
    const r = sqlite.prepare("INSERT INTO users (email, password_hash, nombre, rol, creado) VALUES (?,?,?,?,?)").run(
      String(email).toLowerCase(), hashPassword(password), nombre, rol === "admin" ? "admin" : "operador", Date.now()
    );
    res.json({ id: r.lastInsertRowid });
  });
  app.delete("/api/usuarios/:id", requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    if (id === req.userId) return res.status(400).json({ error: "No puedes eliminarte a ti mismo" });
    sqlite.prepare("DELETE FROM users WHERE id = ?").run(id);
    res.json({ ok: true });
  });

  // ===== CATÁLOGO =====
  app.get("/api/catalogo", requireAuth, (req, res) => {
    const q = String(req.query.q || "").trim().toLowerCase();
    const soloComprables = req.query.comprables === "1";
    const tipo = String(req.query.tipo || "").trim();
    const incluirArchivados = req.query.archivados === "1";
    const limit = Math.min(Number(req.query.limit) || 100, 1000);
    const offset = Number(req.query.offset) || 0;
    let where = "WHERE 1=1";
    const params: any[] = [];
    if (q) { where += " AND lower(nombre) LIKE ?"; params.push("%" + q + "%"); }
    if (soloComprables) where += " AND comprable = 1";
    if (tipo) { where += " AND tipo = ?"; params.push(tipo); }
    if (!incluirArchivados) where += " AND archivado = 0";
    const items = sqlite.prepare(`SELECT * FROM productos_agora ${where} ORDER BY nombre LIMIT ? OFFSET ?`).all(...params, limit, offset);
    const totalRow = sqlite.prepare(`SELECT COUNT(*) as c FROM productos_agora ${where}`).get(...params) as { c: number };
    res.json({ items, total: totalRow.c });
  });

  // Resumen de tipos
  app.get("/api/catalogo/resumen-tipos", requireAuth, (_req, res) => {
    const rows = sqlite.prepare("SELECT tipo, COUNT(*) as c FROM productos_agora WHERE archivado = 0 GROUP BY tipo").all() as Array<{ tipo: string; c: number }>;
    const byType: Record<string, number> = { reventa: 0, materia_prima: 0, suministro: 0, mantenimiento: 0, otros: 0 };
    for (const r of rows) byType[r.tipo] = r.c;
    res.json(byType);
  });

  app.patch("/api/catalogo/:id", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const { comprable, nombre, unidad, stock, tipo, familia, precio_coste, archivado, id_agora } = req.body || {};
    const updates: string[] = []; const params: any[] = [];
    if (comprable !== undefined) { updates.push("comprable = ?"); params.push(comprable ? 1 : 0); }
    if (nombre !== undefined) { updates.push("nombre = ?"); params.push(nombre); }
    if (unidad !== undefined) { updates.push("unidad = ?"); params.push(unidad); }
    if (stock !== undefined) { updates.push("stock = ?"); params.push(stock); }
    if (tipo !== undefined) { updates.push("tipo = ?"); params.push(tipo); }
    if (familia !== undefined) { updates.push("familia = ?"); params.push(familia); }
    if (precio_coste !== undefined) { updates.push("precio_coste = ?"); params.push(precio_coste); }
    if (archivado !== undefined) { updates.push("archivado = ?"); params.push(archivado ? 1 : 0); }
    if (req.body?.es_tapa_cortesia !== undefined) { updates.push("es_tapa_cortesia = ?"); params.push(req.body.es_tapa_cortesia ? 1 : 0); }
    if (updates.length === 0) return res.json({ ok: true });
    params.push(id);
    sqlite.prepare(`UPDATE productos_agora SET ${updates.join(", ")} WHERE id_agora = ?`).run(...params);
    res.json({ ok: true });
  });

  // Toggle tapa_cortesia en una línea concreta de albarán
  app.patch("/api/lineas/:id/tapa", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const linea = sqlite.prepare("SELECT id, albaran_id FROM lineas_albaran WHERE id = ?").get(id) as any;
    if (!linea) return res.status(404).json({ error: "Línea no encontrada" });
    const v = req.body?.tapa_cortesia ? 1 : 0;
    sqlite.prepare("UPDATE lineas_albaran SET tapa_cortesia = ? WHERE id = ?").run(v, id);
    res.json({ ok: true, tapa_cortesia: v });
  });

  // Crear producto (con flag creado_localmente)
  app.post("/api/catalogo", requireAuth, (req, res) => {
    const { nombre, unidad, tipo, familia, precio_coste, comprable, creado_localmente } = req.body || {};
    if (!nombre) return res.status(400).json({ error: "Falta nombre" });
    const tipoFinal = (tipo && ["reventa","materia_prima","suministro","mantenimiento","otros"].includes(tipo)) ? tipo : "reventa";
    // id_agora autoincremental: si es local empezamos en 900001
    const maxRow = sqlite.prepare("SELECT MAX(id_agora) as m FROM productos_agora").get() as { m: number | null };
    const isLocal = creado_localmente ? 1 : 0;
    const baseStart = isLocal ? Math.max((maxRow.m || 0) + 1, 900001) : (maxRow.m || 100000) + 1;
    const newId = baseStart;
    sqlite.prepare(
      "INSERT INTO productos_agora (id_agora, nombre, unidad, stock, comprable, manual, tipo, familia, precio_coste, creado_localmente, creado_fecha) VALUES (?,?,?,0,?,1,?,?,?,?,?)"
    ).run(newId, nombre, unidad || "Unidad", comprable === false ? 0 : 1, tipoFinal, familia || null, precio_coste || null, isLocal, isLocal ? Date.now() : null);
    res.json({ id_agora: newId, nombre, unidad: unidad || "Unidad", tipo: tipoFinal, comprable: comprable === false ? 0 : 1, manual: 1, creado_localmente: isLocal });
  });

  // ===== PRODUCTOS PENDIENTES =====
  app.get("/api/productos-pendientes", requireAuth, (_req, res) => {
    const items = sqlite.prepare("SELECT * FROM productos_agora WHERE creado_localmente = 1 AND archivado = 0 ORDER BY creado_fecha DESC").all();
    res.json({ items, total: (items as any[]).length });
  });
  app.post("/api/productos/:id/marcar-creado-en-agora", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const { id_agora_real } = req.body || {};
    if (!id_agora_real || isNaN(Number(id_agora_real))) return res.status(400).json({ error: "Falta id_agora_real válido" });
    const realId = Number(id_agora_real);
    const conflict = sqlite.prepare("SELECT id FROM productos_agora WHERE id_agora = ? AND id_agora != ?").get(realId, id);
    if (conflict) return res.status(409).json({ error: "Ese ID ya está en uso por otro producto" });
    // Necesitamos actualizar id_agora del producto local + cualquier referencia
    const tx = sqlite.transaction(() => {
      sqlite.prepare("UPDATE lineas_albaran SET producto_agora_id = ? WHERE producto_agora_id = ?").run(realId, id);
      sqlite.prepare("UPDATE mapeos SET producto_agora_id = ? WHERE producto_agora_id = ?").run(realId, id);
      sqlite.prepare("UPDATE historial_precios SET producto_agora_id = ? WHERE producto_agora_id = ?").run(realId, id);
      sqlite.prepare("UPDATE productos_agora SET id_agora = ?, creado_localmente = 0 WHERE id_agora = ?").run(realId, id);
    });
    tx();
    res.json({ ok: true });
  });

  // ===== ALBARANES =====
  app.get("/api/albaranes", requireAuth, (req, res) => {
    const proveedor = String(req.query.proveedor || "").trim().toLowerCase();
    const estado = String(req.query.estado || "").trim();
    const desde = String(req.query.desde || "").trim();
    const hasta = String(req.query.hasta || "").trim();
    const tipo = String(req.query.tipo || "").trim();
    let sql = "SELECT a.*, (SELECT COUNT(*) FROM lineas_albaran WHERE albaran_id = a.id) as num_lineas FROM albaranes a WHERE 1=1";
    const p: any[] = [];
    if (proveedor) { sql += " AND lower(a.proveedor) LIKE ?"; p.push("%" + proveedor + "%"); }
    if (estado) { sql += " AND a.estado = ?"; p.push(estado); }
    if (desde) { sql += " AND a.fecha >= ?"; p.push(desde); }
    if (hasta) { sql += " AND a.fecha <= ?"; p.push(hasta); }
    if (tipo) {
      sql += ` AND EXISTS (
        SELECT 1 FROM lineas_albaran la JOIN productos_agora pa ON pa.id_agora = la.producto_agora_id
        WHERE la.albaran_id = a.id AND pa.tipo = ?
      )`;
      p.push(tipo);
    }
    sql += " ORDER BY a.creado DESC LIMIT 200";
    res.json(sqlite.prepare(sql).all(...p));
  });

  // GET /api/albaranes/sin-factura — DEBE ir antes de /api/albaranes/:id
  app.get("/api/albaranes/sin-factura", requireAuth, (_req, res) => {
    const items = sqlite.prepare(`SELECT a.* FROM albaranes a WHERE a.fecha IS NOT NULL AND julianday('now') - julianday(a.fecha) > 7 AND NOT EXISTS (SELECT 1 FROM conciliaciones c WHERE c.albaran_id = a.id AND c.estado IN ('propuesta','confirmada')) ORDER BY a.fecha DESC LIMIT 200`).all();
    res.json(items);
  });

  app.get("/api/albaranes/:id", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const albaran = sqlite.prepare("SELECT * FROM albaranes WHERE id = ?").get(id) as any;
    if (!albaran) return res.status(404).json({ error: "No encontrado" });
    const lineas = sqlite.prepare("SELECT * FROM lineas_albaran WHERE albaran_id = ? ORDER BY orden").all(id) as any[];
    const ids = lineas.filter((l) => l.producto_agora_id).map((l) => l.producto_agora_id);
    const productos = ids.length
      ? sqlite.prepare(`SELECT id_agora, nombre, unidad, tipo, creado_localmente, es_tapa_cortesia FROM productos_agora WHERE id_agora IN (${ids.map(() => "?").join(",")})`).all(...ids) as any[]
      : [];
    const map = new Map(productos.map((p) => [p.id_agora, p]));
    for (const l of lineas) {
      if (l.producto_agora_id) l.producto_agora = map.get(l.producto_agora_id) || null;
      if (l.candidatos_json) l.candidatos = JSON.parse(l.candidatos_json);
    }
    // Detectar proveedor reconocido
    const prov = albaran.nif_proveedor ? buscarProveedorPorNif(albaran.nif_proveedor) : null;
    const provNombre = !prov ? buscarProveedorPorNombre(albaran.proveedor) : null;
    const proveedorReconocido = prov || provNombre;
    const proveedor_no_reconocido = !!albaran.proveedor && !proveedorReconocido;
    // Productos locales en el albarán
    const tieneProductosLocales = lineas.some((l) => l.producto_agora?.creado_localmente === 1);
    res.json({ albaran, lineas, proveedor_no_reconocido, proveedor_match_id: (proveedorReconocido as any)?.id || null, tiene_productos_locales: tieneProductosLocales });
  });

  app.post("/api/albaranes/upload", requireAuth, upload.single("archivo"), async (req: AuthedRequest, res) => {
    const file = (req as any).file as Express.Multer.File | undefined;
    if (!file) return res.status(400).json({ error: "Sin archivo" });
    const now = Date.now();
    const r = sqlite.prepare(
      "INSERT INTO albaranes (estado, archivo_path, archivo_tipo, creado_por, creado) VALUES ('procesando', ?, ?, ?, ?)"
    ).run(file.filename, file.mimetype, req.userId!, now);
    const albaranId = Number(r.lastInsertRowid);

    let aspectRatio: number | undefined;
    try {
      if (file.mimetype.startsWith("image/")) {
        const stream = fs.createReadStream(path.join(uploadsDir, file.filename));
        const dim = await probe(stream as any);
        if (dim?.width && dim?.height) aspectRatio = dim.width / dim.height;
      }
    } catch { /* ignore */ }

    const filePath = path.join(uploadsDir, file.filename);
    const fileMimetype = file.mimetype;
    setTimeout(() => {
      procesarOCR(albaranId, aspectRatio, filePath, fileMimetype).catch((err) =>
        console.error("[ocr] error:", err)
      );
    }, 2000 + Math.random() * 800);
    res.json({ id: albaranId, estado: "procesando" });
  });

  app.get("/api/albaranes/:id/status", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const a = sqlite.prepare("SELECT id, estado FROM albaranes WHERE id = ?").get(id);
    if (!a) return res.status(404).json({ error: "No encontrado" });
    res.json(a);
  });

  app.get("/api/albaranes/:id/archivo", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const a = sqlite.prepare("SELECT archivo_path, archivo_tipo FROM albaranes WHERE id = ?").get(id) as any;
    if (!a || !a.archivo_path) return res.status(404).end();
    const fp = path.join(uploadsDir, a.archivo_path);
    if (!fs.existsSync(fp)) return res.status(404).end();
    res.setHeader("Content-Type", a.archivo_tipo || "application/octet-stream");
    fs.createReadStream(fp).pipe(res);
  });

  app.get("/api/albaranes/:id/csv", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const albaran = sqlite.prepare("SELECT * FROM albaranes WHERE id = ?").get(id) as any;
    if (!albaran) return res.status(404).json({ error: "No encontrado" });
    const lineas = sqlite.prepare("SELECT * FROM lineas_albaran WHERE albaran_id = ? ORDER BY orden").all(id) as any[];
    const productos = sqlite.prepare("SELECT id_agora, nombre, unidad, tipo FROM productos_agora").all() as any[];
    const map = new Map(productos.map((p) => [p.id_agora, p]));
    const tipoLabel: Record<string, string> = {
      reventa: "Reventa", materia_prima: "Materia prima", suministro: "Suministro", mantenimiento: "Mantenimiento", otros: "Otros",
    };
    const headers = ["Codigo_Producto", "Descripcion", "Cantidad", "Unidad", "Precio_Unitario", "Total", "Familia"];
    const rows = [headers.join(";")];
    for (const l of lineas) {
      if (!l.producto_agora_id) continue;
      const prod = map.get(l.producto_agora_id);
      const fila = [
        l.producto_agora_id,
        (prod?.nombre || "").replace(/;/g, ","),
        l.cantidad,
        l.unidad || prod?.unidad || "Unidad",
        l.precio_unitario || 0,
        l.total || 0,
        tipoLabel[prod?.tipo || "reventa"] || "Reventa",
      ];
      rows.push(fila.join(";"));
    }
    const fileContent = `# Albarán ${albaran.numero || id} - Proveedor: ${albaran.proveedor || ""} - Fecha: ${albaran.fecha || ""}\n` + rows.join("\n");
    const fname = `albaran_${id}_${(albaran.numero || "").replace(/[^a-zA-Z0-9]/g, "_")}.csv`;
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${fname}"`);
    res.send(fileContent);
  });

  app.post("/api/albaranes/:id/enviar", requireAuth, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const albaran = sqlite.prepare("SELECT * FROM albaranes WHERE id = ?").get(id) as any;
    if (!albaran) return res.status(404).json({ error: "No encontrado" });
    const lineas = sqlite.prepare("SELECT * FROM lineas_albaran WHERE albaran_id = ?").all(id) as any[];
    const pendientes = lineas.filter((l) => !l.producto_agora_id);
    if (pendientes.length > 0) return res.status(400).json({ error: `Hay ${pendientes.length} líneas sin mapear` });

    sqlite.prepare("UPDATE albaranes SET estado = 'enviado' WHERE id = ?").run(id);
    const tx = sqlite.transaction(() => {
      for (const l of lineas) {
        sqlite.prepare("UPDATE productos_agora SET veces_comprado = veces_comprado + 1 WHERE id_agora = ?").run(l.producto_agora_id);
        sqlite.prepare("INSERT INTO historial_precios (producto_agora_id, proveedor, precio, cantidad, unidad, fecha, albaran_id) VALUES (?,?,?,?,?,?,?)").run(
          l.producto_agora_id, albaran.proveedor || "—", l.precio_unitario || 0, l.cantidad, l.unidad || "", albaran.fecha || new Date().toISOString().slice(0, 10), id
        );
        sqlite.prepare("UPDATE mapeos SET ultimo_precio = ?, ultima_fecha = ?, veces_usado = veces_usado + 1 WHERE proveedor_nombre = ? AND producto_agora_id = ? AND descripcion_normalizada = ?")
          .run(l.precio_unitario || 0, albaran.fecha || new Date().toISOString().slice(0, 10), albaran.proveedor || "", l.producto_agora_id, normalizar(l.descripcion_proveedor));
      }
    });
    tx();
    res.json({ ok: true });
  });

  // ===== LÍNEAS / MAPEOS =====
  app.post("/api/lineas/:id/asignar", requireAuth, (req: AuthedRequest, res) => {
    const lineaId = Number(req.params.id);
    const { producto_agora_id, factor_conversion = 1, recordar = true } = req.body || {};
    if (!producto_agora_id) return res.status(400).json({ error: "Falta producto_agora_id" });
    const linea = sqlite.prepare("SELECT * FROM lineas_albaran WHERE id = ?").get(lineaId) as any;
    if (!linea) return res.status(404).json({ error: "Línea no encontrada" });
    const albaran = sqlite.prepare("SELECT * FROM albaranes WHERE id = ?").get(linea.albaran_id) as any;
    // Si el producto vinculado es tapa_cortesia y la línea no estaba marcada, la marcamos por defecto
    const prodTapa = sqlite.prepare("SELECT es_tapa_cortesia FROM productos_agora WHERE id_agora = ?").get(producto_agora_id) as any;
    const autoTapa = prodTapa?.es_tapa_cortesia === 1 ? 1 : (linea.tapa_cortesia || 0);
    sqlite.prepare("UPDATE lineas_albaran SET producto_agora_id = ?, estado_mapeo = 'confirmada', tapa_cortesia = ? WHERE id = ?").run(producto_agora_id, autoTapa, lineaId);
    if (recordar && albaran?.proveedor) {
      const desc = linea.descripcion_proveedor;
      const descN = normalizar(desc);
      const exists = sqlite.prepare("SELECT id FROM mapeos WHERE proveedor_nombre = ? AND descripcion_normalizada = ?").get(albaran.proveedor, descN) as any;
      if (exists) {
        sqlite.prepare("UPDATE mapeos SET producto_agora_id = ?, factor_conversion = ?, codigo_proveedor = ? WHERE id = ?")
          .run(producto_agora_id, factor_conversion, linea.codigo_proveedor || null, exists.id);
      } else {
        sqlite.prepare(`INSERT INTO mapeos (proveedor_nombre, descripcion_proveedor, descripcion_normalizada, codigo_proveedor, producto_agora_id, factor_conversion, veces_usado, creado_por, creado) VALUES (?,?,?,?,?,?,0,?,?)`)
          .run(albaran.proveedor, desc, descN, linea.codigo_proveedor || null, producto_agora_id, factor_conversion, req.userId!, Date.now());
      }
    }
    actualizarEstadoAlbaran(linea.albaran_id);
    res.json({ ok: true });
  });

  app.post("/api/lineas/:id/buscar", requireAuth, (req, res) => {
    const lineaId = Number(req.params.id);
    const linea = sqlite.prepare("SELECT * FROM lineas_albaran WHERE id = ?").get(lineaId) as any;
    if (!linea) return res.status(404).json({ error: "Línea no encontrada" });
    const q = String(req.body?.q || linea.descripcion_proveedor);
    const candidatos = buscarCandidatos(q, 30, true);
    res.json({ candidatos });
  });

  app.get("/api/mapeos", requireAuth, (req, res) => {
    const proveedor = String(req.query.proveedor || "").trim().toLowerCase();
    let sql = `SELECT m.*, p.nombre as producto_nombre, p.unidad as producto_unidad, p.tipo as producto_tipo
               FROM mapeos m LEFT JOIN productos_agora p ON p.id_agora = m.producto_agora_id WHERE 1=1`;
    const params: any[] = [];
    if (proveedor) { sql += " AND lower(m.proveedor_nombre) LIKE ?"; params.push("%" + proveedor + "%"); }
    sql += " ORDER BY m.veces_usado DESC, m.creado DESC LIMIT 500";
    res.json(sqlite.prepare(sql).all(...params));
  });
  app.delete("/api/mapeos/:id", requireAuth, (req, res) => { sqlite.prepare("DELETE FROM mapeos WHERE id = ?").run(Number(req.params.id)); res.json({ ok: true }); });
  app.patch("/api/mapeos/:id", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const { producto_agora_id, factor_conversion } = req.body || {};
    const updates: string[] = []; const params: any[] = [];
    if (producto_agora_id !== undefined) { updates.push("producto_agora_id = ?"); params.push(producto_agora_id); }
    if (factor_conversion !== undefined) { updates.push("factor_conversion = ?"); params.push(factor_conversion); }
    if (!updates.length) return res.json({ ok: true });
    params.push(id);
    sqlite.prepare(`UPDATE mapeos SET ${updates.join(", ")} WHERE id = ?`).run(...params);
    res.json({ ok: true });
  });

  // ===== COMPARATIVA =====
  app.get("/api/comparativa", requireAuth, (req, res) => {
    const tipo = String(req.query.tipo || "").trim();
    let sql = `SELECT p.id_agora, p.nombre, p.unidad, p.tipo, m.proveedor_nombre, m.ultimo_precio, m.ultima_fecha
               FROM mapeos m
               JOIN productos_agora p ON p.id_agora = m.producto_agora_id
               WHERE m.ultimo_precio IS NOT NULL`;
    const params: any[] = [];
    if (tipo) { sql += " AND p.tipo = ?"; params.push(tipo); }
    sql += " ORDER BY p.nombre, m.proveedor_nombre";
    const rows = sqlite.prepare(sql).all(...params) as any[];
    const grupos = new Map<number, any>();
    for (const r of rows) {
      if (!grupos.has(r.id_agora)) grupos.set(r.id_agora, { id_agora: r.id_agora, nombre: r.nombre, unidad: r.unidad, tipo: r.tipo, precios: [] });
      grupos.get(r.id_agora).precios.push({ proveedor: r.proveedor_nombre, precio: r.ultimo_precio, fecha: r.ultima_fecha });
    }
    const out = Array.from(grupos.values()).filter((g) => g.precios.length >= 2);
    for (const g of out) {
      const hist = sqlite.prepare("SELECT proveedor, precio, fecha FROM historial_precios WHERE producto_agora_id = ? ORDER BY fecha DESC, id DESC").all(g.id_agora) as any[];
      g.alertas = [];
      const porProv = new Map<string, any[]>();
      for (const h of hist) { if (!porProv.has(h.proveedor)) porProv.set(h.proveedor, []); porProv.get(h.proveedor)!.push(h); }
      for (const [prov, lista] of porProv) {
        if (lista.length >= 2 && lista[0].precio > lista[1].precio) {
          const subida = ((lista[0].precio - lista[1].precio) / lista[1].precio) * 100;
          if (subida > 1) g.alertas.push({ proveedor: prov, subida_pct: Math.round(subida * 10) / 10, antes: lista[1].precio, ahora: lista[0].precio });
        }
      }
    }
    res.json(out);
  });

  // ===== CONFIG =====
  app.get("/api/config", requireAuth, (_req, res) => {
    const rows = sqlite.prepare("SELECT * FROM config").all() as any[];
    const obj: any = {};
    for (const r of rows) obj[r.clave] = r.valor;
    res.json(obj);
  });
  app.patch("/api/config", requireAuth, requireAdmin, (req, res) => {
    const updates = req.body || {};
    const tx = sqlite.transaction(() => {
      for (const [k, v] of Object.entries(updates)) {
        sqlite.prepare("INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor=excluded.valor").run(k, String(v));
      }
    });
    tx();
    res.json({ ok: true });
  });

  // ===== STATS dashboard =====
  app.get("/api/stats", requireAuth, (_req, res) => {
    const r1 = sqlite.prepare("SELECT COUNT(*) as c FROM productos_agora WHERE archivado = 0").get() as any;
    const r2 = sqlite.prepare("SELECT COUNT(*) as c FROM albaranes").get() as any;
    const r3 = sqlite.prepare("SELECT COUNT(*) as c FROM albaranes WHERE estado IN ('pendiente','procesando','listo')").get() as any;
    const r4 = sqlite.prepare("SELECT COUNT(*) as c FROM mapeos").get() as any;
    const r5 = sqlite.prepare("SELECT COALESCE(SUM(total),0) as s FROM albaranes WHERE estado='enviado'").get() as any;
    const ult = sqlite.prepare("SELECT id, proveedor, fecha, total, estado FROM albaranes ORDER BY creado DESC LIMIT 5").all();

    // Pendientes (productos creados localmente)
    const pendProds = sqlite.prepare("SELECT COUNT(*) as c FROM productos_agora WHERE creado_localmente = 1 AND archivado = 0").get() as any;

    // Gasto por tipo del mes en curso (basado en líneas de albaranes enviados)
    const today = new Date();
    const yyyy = today.getUTCFullYear();
    const mm = String(today.getUTCMonth() + 1).padStart(2, "0");
    const desde = `${yyyy}-${mm}-01`;
    const hasta = `${yyyy}-${mm}-31`;
    const gastoRows = sqlite.prepare(`
      SELECT pa.tipo as tipo, COALESCE(SUM(la.total),0) as total
      FROM lineas_albaran la
      JOIN albaranes a ON a.id = la.albaran_id
      JOIN productos_agora pa ON pa.id_agora = la.producto_agora_id
      WHERE a.estado = 'enviado' AND a.fecha >= ? AND a.fecha <= ?
      GROUP BY pa.tipo
    `).all(desde, hasta) as Array<{ tipo: string; total: number }>;
    const gastoMes: Record<string, number> = { reventa: 0, materia_prima: 0, suministro: 0, mantenimiento: 0, otros: 0 };
    for (const g of gastoRows) gastoMes[g.tipo] = g.total;
    const totalMes = Object.values(gastoMes).reduce((a, b) => a + b, 0);

    // Tapa cortesía: gasto mes actual y mes anterior (para comparativa)
    const prev = new Date(today.getUTCFullYear(), today.getUTCMonth() - 1, 1);
    const desdePrev = `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, "0")}-01`;
    const hastaPrev = `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, "0")}-31`;
    const tapaActual = (sqlite.prepare(`
      SELECT COALESCE(SUM(la.total),0) as s FROM lineas_albaran la
      JOIN albaranes a ON a.id = la.albaran_id
      WHERE a.estado = 'enviado' AND la.tapa_cortesia = 1 AND a.fecha >= ? AND a.fecha <= ?
    `).get(desde, hasta) as any).s;
    const tapaPrev = (sqlite.prepare(`
      SELECT COALESCE(SUM(la.total),0) as s FROM lineas_albaran la
      JOIN albaranes a ON a.id = la.albaran_id
      WHERE a.estado = 'enviado' AND la.tapa_cortesia = 1 AND a.fecha >= ? AND a.fecha <= ?
    `).get(desdePrev, hastaPrev) as any).s;

    res.json({
      productos: r1.c,
      albaranes: r2.c,
      pendientes: r3.c,
      mapeos: r4.c,
      total_facturado: r5.s,
      productos_pendientes: pendProds.c,
      ultimos: ult,
      gasto_mes_por_tipo: gastoMes,
      gasto_mes_total: totalMes,
      tapa_cortesia_mes: tapaActual,
      tapa_cortesia_mes_anterior: tapaPrev,
    });
  });

  // ===== TAPA CORTESÍA =====
  app.get("/api/tapa-cortesia/stats", requireAuth, (_req, res) => {
    const today = new Date();
    const yyyy = today.getUTCFullYear();
    const mm = String(today.getUTCMonth() + 1).padStart(2, "0");
    const desde = `${yyyy}-${mm}-01`;
    const hasta = `${yyyy}-${mm}-31`;
    // Mes anterior
    const prev = new Date(today.getUTCFullYear(), today.getUTCMonth() - 1, 1);
    const desdePrev = `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, "0")}-01`;
    const hastaPrev = `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, "0")}-31`;
    // Comienzo de año
    const desdeAnyo = `${yyyy}-01-01`;
    const hastaAnyo = `${yyyy}-12-31`;

    const sumTapa = (d: string, h: string) => (sqlite.prepare(`
      SELECT COALESCE(SUM(la.total),0) as s FROM lineas_albaran la
      JOIN albaranes a ON a.id = la.albaran_id
      WHERE a.estado = 'enviado' AND la.tapa_cortesia = 1 AND a.fecha >= ? AND a.fecha <= ?
    `).get(d, h) as any).s;

    const gastoMes = sumTapa(desde, hasta);
    const gastoMesAnterior = sumTapa(desdePrev, hastaPrev);
    const gastoAnyo = sumTapa(desdeAnyo, hastaAnyo);

    // Tendencia 12 meses
    const trend: Array<{ mes: string; total: number; label: string }> = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(today.getUTCFullYear(), today.getUTCMonth() - i, 1);
      const y = d.getUTCFullYear(); const m = String(d.getUTCMonth() + 1).padStart(2, "0");
      const dd = `${y}-${m}-01`; const hh = `${y}-${m}-31`;
      const total = sumTapa(dd, hh);
      const labels = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
      trend.push({ mes: `${y}-${m}`, total, label: `${labels[d.getUTCMonth()]} ${String(y).slice(2)}` });
    }

    // Top 20 productos en tapas (mes actual)
    const top = sqlite.prepare(`
      SELECT pa.id_agora, pa.nombre, pa.unidad, pa.tipo,
        SUM(la.cantidad) as cantidad, SUM(la.total) as importe
      FROM lineas_albaran la
      JOIN albaranes a ON a.id = la.albaran_id
      JOIN productos_agora pa ON pa.id_agora = la.producto_agora_id
      WHERE a.estado = 'enviado' AND la.tapa_cortesia = 1 AND a.fecha >= ? AND a.fecha <= ?
      GROUP BY pa.id_agora
      ORDER BY importe DESC
      LIMIT 20
    `).all(desde, hasta) as any[];
    const topConPct = top.map((t) => ({ ...t, pct: gastoMes > 0 ? (t.importe / gastoMes) * 100 : 0 }));

    // Productos marcados como tapa cortesía
    const productosTapa = sqlite.prepare("SELECT id_agora, nombre, unidad, tipo FROM productos_agora WHERE es_tapa_cortesia = 1 AND archivado = 0 ORDER BY nombre").all() as any[];

    // Cubiertos del mes (configurable)
    const cfg = sqlite.prepare("SELECT valor FROM config WHERE clave = 'cubiertos_mes'").get() as any;
    const cubiertosMes = cfg?.valor ? Number(cfg.valor) : null;
    const costeMedioPorCubierto = cubiertosMes && cubiertosMes > 0 ? gastoMes / cubiertosMes : null;

    // Alertas inteligentes: media últimos 6 meses (excluyendo mes actual)
    const ult6 = trend.slice(-7, -1).map((t) => t.total);
    const media6 = ult6.length > 0 ? ult6.reduce((a, b) => a + b, 0) / ult6.length : 0;
    const alertas: Array<{ tipo: string; mensaje: string }> = [];
    if (media6 > 0 && gastoMes > media6 * 1.15) {
      const subida = ((gastoMes - media6) / media6) * 100;
      alertas.push({ tipo: "subida", mensaje: `El gasto en tapas ha subido un ${subida.toFixed(0)}% respecto a la media de los últimos 6 meses (${media6.toFixed(2)} €). Revisa los productos con mayor variación de precio.` });
    }
    // Producto con consumo doblado
    if (gastoMesAnterior > 0) {
      const topPrev = sqlite.prepare(`
        SELECT pa.nombre, SUM(la.cantidad) as cantidad
        FROM lineas_albaran la JOIN albaranes a ON a.id = la.albaran_id JOIN productos_agora pa ON pa.id_agora = la.producto_agora_id
        WHERE a.estado = 'enviado' AND la.tapa_cortesia = 1 AND a.fecha >= ? AND a.fecha <= ?
        GROUP BY pa.id_agora
      `).all(desdePrev, hastaPrev) as any[];
      const prevMap = new Map(topPrev.map((t) => [t.nombre, t.cantidad]));
      for (const t of top) {
        const prevCant = prevMap.get(t.nombre) || 0;
        if (prevCant > 0 && t.cantidad >= prevCant * 2) {
          alertas.push({ tipo: "consumo", mensaje: `Has duplicado el consumo de "${t.nombre}" respecto al mes anterior (${prevCant} → ${t.cantidad.toFixed(0)} ${t.unidad}).` });
          break;
        }
      }
    }

    res.json({
      gasto_mes: gastoMes,
      gasto_mes_anterior: gastoMesAnterior,
      gasto_anyo: gastoAnyo,
      cubiertos_mes: cubiertosMes,
      coste_medio_por_cubierto: costeMedioPorCubierto,
      productos_marcados: productosTapa.length,
      productos_tapa: productosTapa,
      tendencia: trend,
      top: topConPct,
      alertas,
    });
  });

  // Export CSV del informe del mes
  app.get("/api/tapa-cortesia/csv", requireAuth, (_req, res) => {
    const today = new Date();
    const yyyy = today.getUTCFullYear();
    const mm = String(today.getUTCMonth() + 1).padStart(2, "0");
    const desde = `${yyyy}-${mm}-01`;
    const hasta = `${yyyy}-${mm}-31`;
    const rows = sqlite.prepare(`
      SELECT a.fecha, a.proveedor, a.numero as albaran_numero, pa.id_agora, pa.nombre as producto, la.cantidad, la.unidad, la.precio_unitario, la.total
      FROM lineas_albaran la
      JOIN albaranes a ON a.id = la.albaran_id
      JOIN productos_agora pa ON pa.id_agora = la.producto_agora_id
      WHERE a.estado = 'enviado' AND la.tapa_cortesia = 1 AND a.fecha >= ? AND a.fecha <= ?
      ORDER BY a.fecha DESC, a.id, la.orden
    `).all(desde, hasta) as any[];
    const headers = ["Fecha", "Proveedor", "Albaran", "ID_Agora", "Producto", "Cantidad", "Unidad", "Precio_Unitario", "Importe"];
    const out = [headers.join(";")];
    for (const r of rows) {
      out.push([r.fecha, (r.proveedor || "").replace(/;/g, ","), r.albaran_numero || "", r.id_agora, (r.producto || "").replace(/;/g, ","), r.cantidad, r.unidad || "", r.precio_unitario || 0, (r.total || 0).toFixed(2)].join(";"));
    }
    const fname = `tapa_cortesia_${yyyy}_${mm}.csv`;
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${fname}"`);
    res.send(`# Informe Tapa Cortesía - ${yyyy}-${mm}\n` + out.join("\n"));
  });

  app.get("/api/plantillas-ocr", requireAuth, (_req, res) => res.json(listarPlantillas()));

  // ===== PROVEEDORES =====
  app.get("/api/proveedores", requireAuth, (_req, res) => {
    res.json(sqlite.prepare("SELECT * FROM proveedores ORDER BY nombre").all());
  });
  app.post("/api/proveedores", requireAuth, (req, res) => {
    const { nombre, nif, direccion, telefono, email, notas, tipo_principal } = req.body || {};
    if (!nombre) return res.status(400).json({ error: "Falta nombre" });
    const tipoFinal = (tipo_principal && ["reventa","materia_prima","suministro","mantenimiento","otros"].includes(tipo_principal)) ? tipo_principal : "reventa";
    const r = sqlite.prepare("INSERT INTO proveedores (nombre, nif, direccion, telefono, email, notas, tipo_principal) VALUES (?,?,?,?,?,?,?)")
      .run(nombre, nif || null, direccion || null, telefono || null, email || null, notas || null, tipoFinal);
    res.json({ id: r.lastInsertRowid });
  });
  app.patch("/api/proveedores/:id", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const { nombre, nif, direccion, telefono, email, notas, tipo_principal } = req.body || {};
    const updates: string[] = []; const params: any[] = [];
    if (nombre !== undefined) { updates.push("nombre = ?"); params.push(nombre); }
    if (nif !== undefined) { updates.push("nif = ?"); params.push(nif); }
    if (direccion !== undefined) { updates.push("direccion = ?"); params.push(direccion); }
    if (telefono !== undefined) { updates.push("telefono = ?"); params.push(telefono); }
    if (email !== undefined) { updates.push("email = ?"); params.push(email); }
    if (notas !== undefined) { updates.push("notas = ?"); params.push(notas); }
    if (tipo_principal !== undefined) { updates.push("tipo_principal = ?"); params.push(tipo_principal); }
    if (!updates.length) return res.json({ ok: true });
    params.push(id);
    sqlite.prepare(`UPDATE proveedores SET ${updates.join(", ")} WHERE id = ?`).run(...params);
    res.json({ ok: true });
  });
  app.delete("/api/proveedores/:id", requireAuth, (req, res) => {
    sqlite.prepare("DELETE FROM proveedores WHERE id = ?").run(Number(req.params.id));
    sqlite.prepare("DELETE FROM proveedores_alias WHERE proveedor_id = ?").run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Aliases (es el mismo que…)
  app.post("/api/proveedores/:id/alias", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const { alias_nombre, alias_nif } = req.body || {};
    if (!alias_nombre && !alias_nif) return res.status(400).json({ error: "Falta nombre o NIF de alias" });
    sqlite.prepare("INSERT INTO proveedores_alias (proveedor_id, alias_nombre, alias_nif) VALUES (?,?,?)").run(id, alias_nombre || null, alias_nif || null);
    res.json({ ok: true });
  });

  // Alta proveedor desde un albarán: copia los datos del albarán al proveedor (y le asocia el albarán)
  app.post("/api/albaranes/:id/registrar-proveedor", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const albaran = sqlite.prepare("SELECT * FROM albaranes WHERE id = ?").get(id) as any;
    if (!albaran) return res.status(404).json({ error: "Albarán no encontrado" });
    const { nombre, nif, direccion, telefono, email, tipo_principal, notas } = req.body || {};
    const finalNombre = nombre || albaran.proveedor;
    const finalNif = nif || albaran.nif_proveedor;
    if (!finalNombre) return res.status(400).json({ error: "Falta nombre" });

    // Inferir tipo principal a partir de las líneas si no se proporciona
    let tipoFinal = tipo_principal;
    if (!tipoFinal) {
      const lineas = sqlite.prepare(`
        SELECT pa.tipo, COUNT(*) as c FROM lineas_albaran la
        JOIN productos_agora pa ON pa.id_agora = la.producto_agora_id
        WHERE la.albaran_id = ? GROUP BY pa.tipo ORDER BY c DESC LIMIT 1
      `).get(id) as any;
      tipoFinal = lineas?.tipo || "reventa";
    }
    const r = sqlite.prepare("INSERT INTO proveedores (nombre, nif, direccion, telefono, email, notas, tipo_principal) VALUES (?,?,?,?,?,?,?)")
      .run(finalNombre, finalNif || null, direccion || null, telefono || null, email || null, notas || null, tipoFinal);
    res.json({ id: r.lastInsertRowid, tipo_principal: tipoFinal });
  });

  // Marcar "es el mismo que…": añadir alias al proveedor existente con datos del albarán
  app.post("/api/albaranes/:id/asociar-proveedor", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const albaran = sqlite.prepare("SELECT * FROM albaranes WHERE id = ?").get(id) as any;
    if (!albaran) return res.status(404).json({ error: "Albarán no encontrado" });
    const { proveedor_id } = req.body || {};
    if (!proveedor_id) return res.status(400).json({ error: "Falta proveedor_id" });
    const prov = sqlite.prepare("SELECT * FROM proveedores WHERE id = ?").get(Number(proveedor_id)) as any;
    if (!prov) return res.status(404).json({ error: "Proveedor no encontrado" });
    // Crear alias con los datos del albarán
    if (albaran.proveedor && albaran.proveedor.toLowerCase() !== prov.nombre.toLowerCase()) {
      sqlite.prepare("INSERT INTO proveedores_alias (proveedor_id, alias_nombre, alias_nif) VALUES (?,?,?)").run(prov.id, albaran.proveedor, albaran.nif_proveedor || null);
    } else if (albaran.nif_proveedor && normNif(albaran.nif_proveedor) !== normNif(prov.nif)) {
      sqlite.prepare("INSERT INTO proveedores_alias (proveedor_id, alias_nombre, alias_nif) VALUES (?,?,?)").run(prov.id, null, albaran.nif_proveedor);
    }
    res.json({ ok: true });
  });

  // ===== RE-IMPORTAR CATÁLOGO XLSX =====
  app.post("/api/catalogo/import-xlsx", requireAuth, requireAdmin, upload.single("archivo"), (req: AuthedRequest, res) => {
    const file = (req as any).file as Express.Multer.File | undefined;
    if (!file) return res.status(400).json({ error: "Sin archivo" });
    try {
      const wb = XLSX.readFile(path.join(uploadsDir, file.filename));
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<any>(ws, { defval: "" });
      // Heurística columnas: id, nombre, unidad, stock
      function pick(row: any, names: string[]) { for (const n of names) for (const k of Object.keys(row)) if (k.toLowerCase().trim() === n) return row[k]; return null; }
      let added = 0, updated = 0, archived = 0, merged = 0;
      const idsXlsx = new Set<number>();
      const tx = sqlite.transaction(() => {
        for (const row of rows) {
          const id = Number(pick(row, ["id", "id_agora", "código", "codigo", "id producto", "id_producto"]) || 0);
          const nombre = String(pick(row, ["nombre", "descripción", "descripcion", "producto"]) || "").trim();
          const unidad = String(pick(row, ["unidad", "ud"]) || "Unidad").trim();
          const stock = Number(pick(row, ["stock", "existencias"]) || 0);
          if (!nombre) continue;
          if (id) {
            idsXlsx.add(id);
            const existing = sqlite.prepare("SELECT id_agora, nombre, creado_localmente FROM productos_agora WHERE id_agora = ?").get(id) as any;
            if (existing) {
              sqlite.prepare("UPDATE productos_agora SET nombre = ?, unidad = ?, stock = ?, archivado = 0 WHERE id_agora = ?").run(nombre, unidad, stock, id);
              updated++;
            } else {
              sqlite.prepare("INSERT INTO productos_agora (id_agora, nombre, unidad, stock, comprable, manual, tipo) VALUES (?,?,?,?,1,0,'reventa')").run(id, nombre, unidad, stock);
              added++;
              // Si existe un producto local con el mismo nombre, fusionarlo: cambiar referencias y archivar el local
              const local = sqlite.prepare("SELECT id_agora FROM productos_agora WHERE creado_localmente = 1 AND lower(nombre) = ? AND id_agora != ?").get(nombre.toLowerCase(), id) as any;
              if (local) {
                sqlite.prepare("UPDATE lineas_albaran SET producto_agora_id = ? WHERE producto_agora_id = ?").run(id, local.id_agora);
                sqlite.prepare("UPDATE mapeos SET producto_agora_id = ? WHERE producto_agora_id = ?").run(id, local.id_agora);
                sqlite.prepare("UPDATE historial_precios SET producto_agora_id = ? WHERE producto_agora_id = ?").run(id, local.id_agora);
                sqlite.prepare("UPDATE productos_agora SET archivado = 1, creado_localmente = 0 WHERE id_agora = ?").run(local.id_agora);
                merged++;
              }
            }
          }
        }
        // Archivar productos no creados localmente que ya no aparecen en el xlsx
        if (idsXlsx.size > 0) {
          const placeholders = Array.from(idsXlsx).join(",");
          const r = sqlite.prepare(`UPDATE productos_agora SET archivado = 1 WHERE archivado = 0 AND creado_localmente = 0 AND id_agora NOT IN (${placeholders})`).run();
          archived = r.changes;
        }
      });
      tx();
      try { fs.unlinkSync(path.join(uploadsDir, file.filename)); } catch {}
      res.json({ ok: true, added, updated, archived, merged, total_filas: rows.length });
    } catch (e: any) {
      try { fs.unlinkSync(path.join(uploadsDir, file.filename)); } catch {}
      res.status(400).json({ error: "Error procesando XLSX: " + e.message });
    }
  });

  // ============================================================
  // ===== FACTURAS DE PROVEEDORES (sección nueva) =====
  // ============================================================

  function hashFile(filepath: string): string {
    const buf = fs.readFileSync(filepath);
    return crypto.createHash("sha256").update(buf).digest("hex");
  }

  function procesarFacturaSimulada(facturaId: number, origen: string = "manual") {
    const ocr = simularFactura();
    sqlite.prepare(`UPDATE facturas SET proveedor=?, nif_proveedor=?, numero=?, fecha_emision=?, fecha_vencimiento=?, base_imponible=?, iva_porcentaje=?, iva_importe=?, total=?, categoria=?, estado='por_revisar' WHERE id=?`)
      .run(ocr.proveedor, ocr.nif, ocr.numero, ocr.fecha_emision, ocr.fecha_vencimiento, ocr.base_imponible, ocr.iva_porcentaje, ocr.iva_importe, ocr.total, ocr.categoria, facturaId);
    const insL = sqlite.prepare("INSERT INTO lineas_factura (factura_id, descripcion, codigo_proveedor, cantidad, unidad, precio_unitario, base, iva_porc, total, orden) VALUES (?,?,?,?,?,?,?,?,?,?)");
    ocr.lineas.forEach((l, idx) => {
      insL.run(facturaId, l.descripcion, l.codigo || null, l.cantidad, l.unidad, l.precio_unitario, l.base, l.iva_porc, l.total, idx);
    });
    // Detectar duplicado por proveedor+numero
    const dup = sqlite.prepare("SELECT id FROM facturas WHERE proveedor = ? AND numero = ? AND id != ? LIMIT 1").get(ocr.proveedor, ocr.numero, facturaId) as any;
    if (dup) sqlite.prepare("UPDATE facturas SET estado = 'duplicada' WHERE id = ?").run(facturaId);
  }

  // GET /api/facturas
  app.get("/api/facturas", requireAuth, (req, res) => {
    const { estado, proveedor, mes, anio, q, pagada } = req.query as any;
    let where = "WHERE 1=1"; const params: any[] = [];
    if (estado) { where += " AND estado = ?"; params.push(estado); }
    if (proveedor) { where += " AND lower(proveedor) LIKE ?"; params.push("%" + String(proveedor).toLowerCase() + "%"); }
    if (mes && anio) { where += " AND substr(fecha_emision,1,7) = ?"; params.push(`${anio}-${String(mes).padStart(2,"0")}`); }
    else if (anio) { where += " AND substr(fecha_emision,1,4) = ?"; params.push(String(anio)); }
    if (q) { where += " AND (lower(proveedor) LIKE ? OR numero LIKE ? OR lower(notas) LIKE ?)"; const v = "%" + String(q).toLowerCase() + "%"; params.push(v, v, v); }
    if (pagada === "1" || pagada === "0") { where += " AND pagada = ?"; params.push(Number(pagada)); }
    const items = sqlite.prepare(`SELECT * FROM facturas ${where} ORDER BY fecha_emision DESC, id DESC LIMIT 500`).all(...params);
    res.json(items);
  });

  // GET /api/facturas/dashboard
  app.get("/api/facturas/dashboard", requireAuth, (_req, res) => {
    const hoy = new Date();
    const mesActual = hoy.toISOString().slice(0, 7);
    const inicioMes = mesActual + "-01";
    const totalMesRow = sqlite.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS t, COALESCE(SUM(base_imponible),0) AS b, COALESCE(SUM(iva_importe),0) AS i FROM facturas WHERE substr(fecha_emision,1,7) = ?").get(mesActual) as any;
    const porRevisar = (sqlite.prepare("SELECT COUNT(*) AS n FROM facturas WHERE estado IN ('por_revisar','procesando')").get() as any).n;
    const duplicadas = (sqlite.prepare("SELECT COUNT(*) AS n FROM facturas WHERE estado = 'duplicada'").get() as any).n;
    const noPagadas = (sqlite.prepare("SELECT COUNT(*) AS n FROM facturas WHERE pagada = 0 AND estado != 'duplicada'").get() as any).n;
    const sinAlbaran = (sqlite.prepare(`SELECT COUNT(*) AS n FROM facturas f WHERE f.estado != 'duplicada' AND NOT EXISTS (SELECT 1 FROM conciliaciones c WHERE c.factura_id = f.id AND c.estado IN ('propuesta','confirmada'))`).get() as any).n;
    const albaranesSinFactura = (sqlite.prepare(`SELECT COUNT(*) AS n FROM albaranes a WHERE a.fecha IS NOT NULL AND julianday('now') - julianday(a.fecha) > 7 AND NOT EXISTS (SELECT 1 FROM conciliaciones c WHERE c.albaran_id = a.id AND c.estado IN ('propuesta','confirmada'))`).get() as any).n;
    const ultimas = sqlite.prepare("SELECT * FROM facturas ORDER BY creado DESC LIMIT 10").all();
    res.json({
      mes: mesActual,
      total_mes: totalMesRow.t || 0,
      base_mes: totalMesRow.b || 0,
      iva_mes: totalMesRow.i || 0,
      num_mes: totalMesRow.n || 0,
      por_revisar: porRevisar,
      duplicadas,
      no_pagadas: noPagadas,
      sin_albaran: sinAlbaran,
      albaranes_sin_factura: albaranesSinFactura,
      ultimas,
    });
  });

  // GET /api/facturas/duplicadas
  app.get("/api/facturas/duplicadas", requireAuth, (_req, res) => {
    const items = sqlite.prepare("SELECT * FROM facturas WHERE estado = 'duplicada' ORDER BY creado DESC").all();
    // También grupos potenciales: mismo proveedor+numero con más de 1
    const grupos = sqlite.prepare(`SELECT proveedor, numero, COUNT(*) AS n FROM facturas WHERE proveedor IS NOT NULL AND numero IS NOT NULL GROUP BY proveedor, numero HAVING COUNT(*) > 1`).all();
    res.json({ duplicadas: items, grupos });
  });

  // GET /api/facturas/sin-albaran
  app.get("/api/facturas/sin-albaran", requireAuth, (_req, res) => {
    const items = sqlite.prepare(`SELECT f.* FROM facturas f WHERE f.estado != 'duplicada' AND NOT EXISTS (SELECT 1 FROM conciliaciones c WHERE c.factura_id = f.id AND c.estado IN ('propuesta','confirmada')) ORDER BY f.fecha_emision DESC LIMIT 200`).all();
    res.json(items);
  });

  // GET /api/facturas/:id
  app.get("/api/facturas/:id", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const f = sqlite.prepare("SELECT * FROM facturas WHERE id = ?").get(id) as any;
    if (!f) return res.status(404).json({ error: "No encontrada" });
    const lineas = sqlite.prepare("SELECT * FROM lineas_factura WHERE factura_id = ? ORDER BY orden").all(id);
    const conc = sqlite.prepare("SELECT * FROM conciliaciones WHERE factura_id = ? ORDER BY creado DESC").all(id) as any[];
    res.json({ ...f, lineas, conciliaciones: conc });
  });

  // POST /api/facturas/upload
  app.post("/api/facturas/upload", requireAuth, upload.single("archivo"), async (req: AuthedRequest, res) => {
    const file = (req as any).file as Express.Multer.File | undefined;
    if (!file) return res.status(400).json({ error: "Sin archivo" });
    const filepath = path.join(uploadsDir, file.filename);
    const hash = hashFile(filepath);
    // Comprobar duplicado por hash
    const existente = sqlite.prepare("SELECT id FROM facturas WHERE hash_archivo = ? LIMIT 1").get(hash) as any;
    const now = Date.now();
    const r = sqlite.prepare("INSERT INTO facturas (estado, origen, archivo_path, archivo_tipo, hash_archivo, creado_por, creado) VALUES ('procesando', 'manual', ?, ?, ?, ?, ?)")
      .run(file.filename, file.mimetype, hash, req.userId!, now);
    const facturaId = Number(r.lastInsertRowid);
    if (existente) {
      sqlite.prepare("UPDATE facturas SET estado = 'duplicada' WHERE id = ?").run(facturaId);
      return res.json({ id: facturaId, estado: "duplicada", duplicado_de: existente.id });
    }
    setTimeout(() => {
      try { procesarFacturaSimulada(facturaId, "manual"); }
      catch (err) { console.error("[factura-ocr] error:", err); }
    }, 1500 + Math.random() * 600);
    res.json({ id: facturaId, estado: "procesando" });
  });

  app.get("/api/facturas/:id/status", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const f = sqlite.prepare("SELECT id, estado FROM facturas WHERE id = ?").get(id);
    if (!f) return res.status(404).json({ error: "No encontrada" });
    res.json(f);
  });

  app.get("/api/facturas/:id/archivo", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const f = sqlite.prepare("SELECT archivo_path, archivo_tipo FROM facturas WHERE id = ?").get(id) as any;
    if (!f || !f.archivo_path) return res.status(404).end();
    const fp = path.join(uploadsDir, f.archivo_path);
    if (!fs.existsSync(fp)) return res.status(404).end();
    res.setHeader("Content-Type", f.archivo_tipo || "application/octet-stream");
    fs.createReadStream(fp).pipe(res);
  });

  // POST /api/facturas (crear manual)
  app.post("/api/facturas", requireAuth, (req: AuthedRequest, res) => {
    const b = req.body || {};
    const r = sqlite.prepare(`INSERT INTO facturas (proveedor, nif_proveedor, numero, fecha_emision, fecha_vencimiento, base_imponible, iva_porcentaje, iva_importe, total, estado, origen, categoria, notas, pagada, creado_por, creado) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(b.proveedor || null, b.nif_proveedor || null, b.numero || null, b.fecha_emision || null, b.fecha_vencimiento || null,
        b.base_imponible ?? null, b.iva_porcentaje ?? null, b.iva_importe ?? null, b.total ?? null,
        b.estado || "por_revisar", b.origen || "manual", b.categoria || "compras", b.notas || null, b.pagada ? 1 : 0,
        req.userId!, Date.now());
    const facturaId = Number(r.lastInsertRowid);
    if (Array.isArray(b.lineas)) {
      const ins = sqlite.prepare("INSERT INTO lineas_factura (factura_id, descripcion, codigo_proveedor, cantidad, unidad, precio_unitario, base, iva_porc, total, orden) VALUES (?,?,?,?,?,?,?,?,?,?)");
      b.lineas.forEach((l: any, idx: number) => ins.run(facturaId, l.descripcion || "", l.codigo_proveedor || null, l.cantidad ?? null, l.unidad || null, l.precio_unitario ?? null, l.base ?? null, l.iva_porc ?? null, l.total ?? null, idx));
    }
    res.json({ id: facturaId });
  });

  // PATCH /api/facturas/:id
  app.patch("/api/facturas/:id", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const f = sqlite.prepare("SELECT id FROM facturas WHERE id = ?").get(id);
    if (!f) return res.status(404).json({ error: "No encontrada" });
    const b = req.body || {};
    const fields = ["proveedor", "nif_proveedor", "numero", "fecha_emision", "fecha_vencimiento", "base_imponible", "iva_porcentaje", "iva_importe", "total", "estado", "categoria", "notas", "pagada", "fecha_pago"];
    const sets: string[] = []; const params: any[] = [];
    for (const k of fields) {
      if (k in b) { sets.push(`${k} = ?`); params.push(b[k]); }
    }
    if (sets.length === 0) return res.json({ ok: true });
    params.push(id);
    sqlite.prepare(`UPDATE facturas SET ${sets.join(", ")} WHERE id = ?`).run(...params);
    if (Array.isArray(b.lineas)) {
      sqlite.prepare("DELETE FROM lineas_factura WHERE factura_id = ?").run(id);
      const ins = sqlite.prepare("INSERT INTO lineas_factura (factura_id, descripcion, codigo_proveedor, cantidad, unidad, precio_unitario, base, iva_porc, total, orden) VALUES (?,?,?,?,?,?,?,?,?,?)");
      b.lineas.forEach((l: any, idx: number) => ins.run(id, l.descripcion || "", l.codigo_proveedor || null, l.cantidad ?? null, l.unidad || null, l.precio_unitario ?? null, l.base ?? null, l.iva_porc ?? null, l.total ?? null, idx));
    }
    res.json({ ok: true });
  });

  // DELETE /api/facturas/:id
  app.delete("/api/facturas/:id", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    sqlite.prepare("DELETE FROM lineas_factura WHERE factura_id = ?").run(id);
    sqlite.prepare("DELETE FROM conciliaciones WHERE factura_id = ?").run(id);
    sqlite.prepare("DELETE FROM facturas WHERE id = ?").run(id);
    res.json({ ok: true });
  });

  // ===== CONCILIACIONES =====
  app.post("/api/conciliaciones/auto", requireAuth, (_req, res) => {
    const r = proponerConciliaciones();
    res.json(r);
  });

  app.get("/api/conciliaciones", requireAuth, (req, res) => {
    const estado = String(req.query.estado || "propuesta");
    const items = sqlite.prepare(`
      SELECT c.*, f.proveedor AS factura_proveedor, f.numero AS factura_numero, f.fecha_emision AS factura_fecha, f.total AS factura_total,
             a.proveedor AS albaran_proveedor, a.numero AS albaran_numero, a.fecha AS albaran_fecha, a.total AS albaran_total
      FROM conciliaciones c
      JOIN facturas f ON f.id = c.factura_id
      JOIN albaranes a ON a.id = c.albaran_id
      WHERE c.estado = ?
      ORDER BY c.creado DESC LIMIT 500
    `).all(estado);
    res.json(items);
  });

  app.get("/api/conciliaciones/:id", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const c = sqlite.prepare("SELECT * FROM conciliaciones WHERE id = ?").get(id) as any;
    if (!c) return res.status(404).json({ error: "No encontrada" });
    const factura = sqlite.prepare("SELECT * FROM facturas WHERE id = ?").get(c.factura_id);
    const lineasFactura = sqlite.prepare("SELECT * FROM lineas_factura WHERE factura_id = ? ORDER BY orden").all(c.factura_id);
    const albaran = sqlite.prepare("SELECT * FROM albaranes WHERE id = ?").get(c.albaran_id);
    const lineasAlbaran = sqlite.prepare("SELECT * FROM lineas_albaran WHERE albaran_id = ? ORDER BY orden").all(c.albaran_id);
    res.json({ ...c, factura, lineas_factura: lineasFactura, albaran, lineas_albaran: lineasAlbaran });
  });

  app.post("/api/conciliaciones/:id/confirmar", requireAuth, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const c = sqlite.prepare("SELECT * FROM conciliaciones WHERE id = ?").get(id) as any;
    if (!c) return res.status(404).json({ error: "No encontrada" });
    sqlite.prepare("UPDATE conciliaciones SET estado = 'confirmada', confirmado_por = ?, confirmado = ? WHERE id = ?").run(req.userId!, Date.now(), id);
    sqlite.prepare("UPDATE facturas SET estado = 'conciliada' WHERE id = ?").run(c.factura_id);
    res.json({ ok: true });
  });

  app.post("/api/conciliaciones/:id/descartar", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    sqlite.prepare("UPDATE conciliaciones SET estado = 'descartada' WHERE id = ?").run(id);
    res.json({ ok: true });
  });

  // POST /api/conciliaciones (crear manual)
  app.post("/api/conciliaciones", requireAuth, (req, res) => {
    const { factura_id, albaran_id } = req.body || {};
    if (!factura_id || !albaran_id) return res.status(400).json({ error: "Faltan IDs" });
    const factura = sqlite.prepare("SELECT * FROM facturas WHERE id = ?").get(factura_id) as any;
    const albaran = sqlite.prepare("SELECT * FROM albaranes WHERE id = ?").get(albaran_id) as any;
    if (!factura || !albaran) return res.status(404).json({ error: "Factura o albarán no encontrados" });
    const issues = calcularDiscrepancias(factura.id, albaran.id);
    const dif = (factura.total || 0) - (albaran.total || 0);
    const r = sqlite.prepare("INSERT INTO conciliaciones (factura_id, albaran_id, estado, diferencia_total, num_discrepancias, detalle_json, creado) VALUES (?,?,?,?,?,?,?)")
      .run(factura.id, albaran.id, "propuesta", dif, issues.length, JSON.stringify(issues), Date.now());
    res.json({ id: r.lastInsertRowid });
  });

  // ===== INTEGRACIONES SIMULADAS =====
  app.post("/api/integraciones/hotmail/conectar", requireAuth, (_req, res) => {
    sqlite.prepare("UPDATE config SET valor = '1' WHERE clave = 'integracion_hotmail_conectado'").run();
    res.json({ ok: true, conectado: true, simulado: true });
  });
  app.post("/api/integraciones/hotmail/desconectar", requireAuth, (_req, res) => {
    sqlite.prepare("UPDATE config SET valor = '0' WHERE clave = 'integracion_hotmail_conectado'").run();
    res.json({ ok: true });
  });
  app.post("/api/integraciones/hotmail/sync", requireAuth, (req: AuthedRequest, res) => {
    const conectado = (sqlite.prepare("SELECT valor FROM config WHERE clave = 'integracion_hotmail_conectado'").get() as any)?.valor === "1";
    if (!conectado) return res.status(400).json({ error: "Hotmail no conectado" });
    const num = 2 + Math.floor(Math.random() * 2);
    const creadas: number[] = [];
    for (let i = 0; i < num; i++) {
      const ocr = simularFactura();
      const r = sqlite.prepare("INSERT INTO facturas (proveedor, nif_proveedor, numero, fecha_emision, fecha_vencimiento, base_imponible, iva_porcentaje, iva_importe, total, estado, origen, categoria, creado_por, creado) VALUES (?,?,?,?,?,?,?,?,?,'por_revisar','hotmail',?,?,?)")
        .run(ocr.proveedor, ocr.nif, ocr.numero, ocr.fecha_emision, ocr.fecha_vencimiento, ocr.base_imponible, ocr.iva_porcentaje, ocr.iva_importe, ocr.total, ocr.categoria, req.userId!, Date.now());
      const fid = Number(r.lastInsertRowid);
      const insL = sqlite.prepare("INSERT INTO lineas_factura (factura_id, descripcion, codigo_proveedor, cantidad, unidad, precio_unitario, base, iva_porc, total, orden) VALUES (?,?,?,?,?,?,?,?,?,?)");
      ocr.lineas.forEach((l, idx) => insL.run(fid, l.descripcion, l.codigo || null, l.cantidad, l.unidad, l.precio_unitario, l.base, l.iva_porc, l.total, idx));
      creadas.push(fid);
    }
    sqlite.prepare("UPDATE config SET valor = ? WHERE clave = 'integracion_hotmail_ultima_sync'").run(String(Date.now()));
    res.json({ ok: true, creadas, num });
  });
  app.post("/api/integraciones/dropbox/conectar", requireAuth, (_req, res) => {
    sqlite.prepare("UPDATE config SET valor = '1' WHERE clave = 'integracion_dropbox_conectado'").run();
    res.json({ ok: true, conectado: true, simulado: true });
  });
  app.post("/api/integraciones/dropbox/desconectar", requireAuth, (_req, res) => {
    sqlite.prepare("UPDATE config SET valor = '0' WHERE clave = 'integracion_dropbox_conectado'").run();
    res.json({ ok: true });
  });
  app.post("/api/integraciones/dropbox/sync", requireAuth, (req: AuthedRequest, res) => {
    const conectado = (sqlite.prepare("SELECT valor FROM config WHERE clave = 'integracion_dropbox_conectado'").get() as any)?.valor === "1";
    if (!conectado) return res.status(400).json({ error: "Dropbox no conectado" });
    const num = 2 + Math.floor(Math.random() * 2);
    const creadas: number[] = [];
    for (let i = 0; i < num; i++) {
      const ocr = simularFactura();
      const r = sqlite.prepare("INSERT INTO facturas (proveedor, nif_proveedor, numero, fecha_emision, fecha_vencimiento, base_imponible, iva_porcentaje, iva_importe, total, estado, origen, categoria, creado_por, creado) VALUES (?,?,?,?,?,?,?,?,?,'por_revisar','dropbox',?,?,?)")
        .run(ocr.proveedor, ocr.nif, ocr.numero, ocr.fecha_emision, ocr.fecha_vencimiento, ocr.base_imponible, ocr.iva_porcentaje, ocr.iva_importe, ocr.total, ocr.categoria, req.userId!, Date.now());
      const fid = Number(r.lastInsertRowid);
      const insL = sqlite.prepare("INSERT INTO lineas_factura (factura_id, descripcion, codigo_proveedor, cantidad, unidad, precio_unitario, base, iva_porc, total, orden) VALUES (?,?,?,?,?,?,?,?,?,?)");
      ocr.lineas.forEach((l, idx) => insL.run(fid, l.descripcion, l.codigo || null, l.cantidad, l.unidad, l.precio_unitario, l.base, l.iva_porc, l.total, idx));
      creadas.push(fid);
    }
    sqlite.prepare("UPDATE config SET valor = ? WHERE clave = 'integracion_dropbox_ultima_sync'").run(String(Date.now()));
    res.json({ ok: true, creadas, num });
  });

  // ===== CIERRE MENSUAL =====
  app.get("/api/cierres/:anio/:mes/resumen", requireAuth, (req, res) => {
    const anio = Number(req.params.anio);
    const mes = Number(req.params.mes);
    const ym = `${anio}-${String(mes).padStart(2, "0")}`;
    const facturas = sqlite.prepare("SELECT * FROM facturas WHERE substr(fecha_emision,1,7) = ? AND estado != 'duplicada' ORDER BY fecha_emision").all(ym) as any[];
    const totalBase = facturas.reduce((s, f) => s + (f.base_imponible || 0), 0);
    const totalIva = facturas.reduce((s, f) => s + (f.iva_importe || 0), 0);
    const total = facturas.reduce((s, f) => s + (f.total || 0), 0);
    const cierre = sqlite.prepare("SELECT * FROM cierres_mensuales WHERE anio = ? AND mes = ?").get(anio, mes);
    res.json({ anio, mes, num: facturas.length, total_base: totalBase, total_iva: totalIva, total, facturas, cierre });
  });

  app.post("/api/cierres/:anio/:mes/preparar", requireAuth, (req, res) => {
    const anio = Number(req.params.anio);
    const mes = Number(req.params.mes);
    const ym = `${anio}-${String(mes).padStart(2, "0")}`;
    const facturas = sqlite.prepare("SELECT * FROM facturas WHERE substr(fecha_emision,1,7) = ? AND estado != 'duplicada' ORDER BY fecha_emision, id").all(ym) as any[];
    if (facturas.length === 0) return res.status(400).json({ error: "No hay facturas en ese mes" });
    const totalBase = facturas.reduce((s, f) => s + (f.base_imponible || 0), 0);
    const totalIva = facturas.reduce((s, f) => s + (f.iva_importe || 0), 0);
    const total = facturas.reduce((s, f) => s + (f.total || 0), 0);
    const existente = sqlite.prepare("SELECT id FROM cierres_mensuales WHERE anio = ? AND mes = ?").get(anio, mes);
    if (existente) {
      sqlite.prepare("UPDATE cierres_mensuales SET num_facturas = ?, total_base = ?, total_iva = ?, total_facturado = ?, estado = 'cerrado', fecha_cierre = ?, carpeta_dossier = ? WHERE anio = ? AND mes = ?")
        .run(facturas.length, totalBase, totalIva, total, Date.now(), `dossier_${ym}`, anio, mes);
    } else {
      sqlite.prepare("INSERT INTO cierres_mensuales (anio, mes, num_facturas, total_base, total_iva, total_facturado, estado, fecha_cierre, carpeta_dossier) VALUES (?,?,?,?,?,?, 'cerrado', ?, ?)")
        .run(anio, mes, facturas.length, totalBase, totalIva, total, Date.now(), `dossier_${ym}`);
    }
    res.json({ ok: true, num: facturas.length, ym });
  });

  // GET /api/cierres/:anio/:mes/zip - descarga ZIP
  app.get("/api/cierres/:anio/:mes/zip", requireAuth, (req, res) => {
    const anio = Number(req.params.anio);
    const mes = Number(req.params.mes);
    const ym = `${anio}-${String(mes).padStart(2, "0")}`;
    const facturas = sqlite.prepare("SELECT * FROM facturas WHERE substr(fecha_emision,1,7) = ? AND estado != 'duplicada' ORDER BY fecha_emision, id").all(ym) as any[];
    if (facturas.length === 0) return res.status(400).json({ error: "No hay facturas en ese mes" });

    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="Dossier_facturas_${ym}.zip"`);

    const archive = archiver("zip", { zlib: { level: 9 } });
    archive.on("error", (err: any) => { console.error("[zip]", err); res.status(500).end(); });
    archive.pipe(res);

    // Excel resumen con xlsx
    const wb = XLSX2.utils.book_new();
    const headers = ["Fecha", "Proveedor", "NIF", "NumFactura", "Base", "%IVA", "IVA", "Total", "Categoria", "Pagada"];
    const rows = facturas.map((f) => [
      f.fecha_emision || "",
      f.proveedor || "",
      f.nif_proveedor || "",
      f.numero || "",
      Number((f.base_imponible || 0).toFixed(2)),
      Number((f.iva_porcentaje || 0)),
      Number((f.iva_importe || 0).toFixed(2)),
      Number((f.total || 0).toFixed(2)),
      f.categoria || "",
      f.pagada ? "Sí" : "No",
    ]);
    const totalBase = facturas.reduce((s, f) => s + (f.base_imponible || 0), 0);
    const totalIva = facturas.reduce((s, f) => s + (f.iva_importe || 0), 0);
    const totalT = facturas.reduce((s, f) => s + (f.total || 0), 0);
    rows.push([]);
    rows.push(["", "", "", "TOTAL", Number(totalBase.toFixed(2)), "", Number(totalIva.toFixed(2)), Number(totalT.toFixed(2)), "", ""]);
    const ws = XLSX2.utils.aoa_to_sheet([headers, ...rows]);
    XLSX2.utils.book_append_sheet(wb, ws, "Libro facturas");
    const xlsxBuf = XLSX2.write(wb, { type: "buffer", bookType: "xlsx" });
    archive.append(xlsxBuf, { name: `Libro_facturas_${anio}${String(mes).padStart(2, "0")}.xlsx` });

    // README
    const readme = `Dossier mensual de facturas\nMes: ${ym}\nNeg: Mamahuhu (Seerico Food S.L. - B70636279)\n\nContenido:\n- Libro_facturas_${anio}${String(mes).padStart(2, "0")}.xlsx (resumen contable)\n- PDFs/ : facturas escaneadas, renombradas como YYYY-MM-DD_Proveedor_NumFactura.pdf\n\nResumen:\n- Nº facturas: ${facturas.length}\n- Base imponible total: ${totalBase.toFixed(2)} €\n- IVA total: ${totalIva.toFixed(2)} €\n- Total facturado: ${totalT.toFixed(2)} €\n\nGenerado: ${new Date().toISOString()}\n`;
    archive.append(readme, { name: "README.txt" });

    // PDFs
    for (const f of facturas) {
      if (!f.archivo_path) continue;
      const fp = path.join(uploadsDir, f.archivo_path);
      if (!fs.existsSync(fp)) continue;
      const provSafe = (f.proveedor || "Proveedor").replace(/[^a-zA-Z0-9]/g, "_").slice(0, 30);
      const numSafe = (f.numero || String(f.id)).replace(/[^a-zA-Z0-9]/g, "_");
      const ext = path.extname(f.archivo_path) || ".pdf";
      const name = `PDFs/${f.fecha_emision}_${provSafe}_${numSafe}${ext}`;
      archive.file(fp, { name });
    }
    archive.finalize();
  });

  // GET plantillas factura
  app.get("/api/plantillas-factura", requireAuth, (_req, res) => res.json(listarPlantillasFactura()));

  return httpServer;
}

// =====================
// Helper: procesado OCR
// =====================
// Unified OCR processor: uses Mistral OCR when MISTRAL_API_KEY is set and a
// filePath is provided; otherwise falls back to the simulated OCR path.
async function procesarOCR(
  albaranId: number,
  aspectRatio?: number,
  filePath?: string,
  mimetype?: string
) {
  let ocr: import("./services/ocr-simulado").OCRResult;

  const useMistral = !!process.env.MISTRAL_API_KEY && !!filePath;
  if (useMistral) {
    try {
      console.log(`[ocr-mistral] Procesando albarán ${albaranId} con Mistral OCR...`);
      ocr = await procesarOCRMistral(filePath!, mimetype ?? "application/octet-stream");
      console.log(`[ocr-mistral] Albarán ${albaranId} procesado OK — proveedor: ${ocr.proveedor}`);
    } catch (err) {
      console.error(`[ocr-mistral] Error en albarán ${albaranId}, usando OCR simulado como fallback:`, err);
      const plantilla = elegirPlantillaPorAspecto(aspectRatio, undefined);
      ocr = simularOCR(plantilla, aspectRatio);
    }
  } else {
    const plantilla = elegirPlantillaPorAspecto(aspectRatio, undefined);
    ocr = simularOCR(plantilla, aspectRatio);
  }

  sqlite
    .prepare(
      "UPDATE albaranes SET proveedor=?, nif_proveedor=?, numero=?, fecha=?, total=?, plantilla_simulada=?, estado='pendiente' WHERE id = ?"
    )
    .run(ocr.proveedor, ocr.nif, ocr.numero, ocr.fecha, ocr.total, ocr.plantilla_simulada, albaranId);

  const insLinea = sqlite.prepare(
    `INSERT INTO lineas_albaran (albaran_id, descripcion_proveedor, codigo_proveedor, cantidad, unidad, precio_unitario, total, producto_agora_id, estado_mapeo, candidatos_json, score_top, orden) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`
  );

  function esTapa(idAgora: number | null) {
    if (!idAgora) return 0;
    const r = sqlite
      .prepare("SELECT es_tapa_cortesia FROM productos_agora WHERE id_agora = ?")
      .get(idAgora) as any;
    return r?.es_tapa_cortesia === 1 ? 1 : 0;
  }

  const tx = sqlite.transaction(() => {
    ocr.lineas.forEach((l, idx) => {
      const existe = buscarMapeoExistente(ocr.proveedor, l.descripcion, l.codigo);
      if (existe) {
        const r = insLinea.run(
          albaranId, l.descripcion, l.codigo, l.cantidad, l.unidad,
          l.precio_unitario, l.total, existe.producto_agora_id, "mapeada_exacta", null, 1.0, idx
        );
        if (esTapa(existe.producto_agora_id))
          sqlite.prepare("UPDATE lineas_albaran SET tapa_cortesia = 1 WHERE id = ?").run(Number(r.lastInsertRowid));
        return;
      }
      const candidatos = buscarCandidatos(l.descripcion, 5, true);
      const top = candidatos[0]?.score || 0;
      const estado = top >= 0.7 ? "alta_confianza" : "pendiente";
      const productoSugerido = top >= 0.7 ? candidatos[0].id_agora : null;
      const r = insLinea.run(
        albaranId, l.descripcion, l.codigo, l.cantidad, l.unidad,
        l.precio_unitario, l.total, productoSugerido, estado, JSON.stringify(candidatos), top, idx
      );
      if (esTapa(productoSugerido))
        sqlite.prepare("UPDATE lineas_albaran SET tapa_cortesia = 1 WHERE id = ?").run(Number(r.lastInsertRowid));
    });
  });
  tx();
  actualizarEstadoAlbaran(albaranId);
}

function actualizarEstadoAlbaran(albaranId: number) {
  const lineas = sqlite.prepare("SELECT producto_agora_id, estado_mapeo FROM lineas_albaran WHERE albaran_id = ?").all(albaranId) as any[];
  const sinMapear = lineas.filter((l) => !l.producto_agora_id).length;
  const albaran = sqlite.prepare("SELECT estado FROM albaranes WHERE id = ?").get(albaranId) as any;
  if (albaran?.estado === "enviado") return;
  let nuevoEstado = "pendiente";
  if (sinMapear === 0 && lineas.length > 0) nuevoEstado = "listo";
  sqlite.prepare("UPDATE albaranes SET estado = ? WHERE id = ?").run(nuevoEstado, albaranId);
}
