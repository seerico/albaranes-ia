import { useEffect, useRef, useState } from "react";
import { PageHeader, PageBody } from "@/components/PageHeader";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, Albaran, Linea, Candidato, Proveedor, TipoProducto, TIPOS, tipoEmoji } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch as UISwitch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Loader2, Download, Send, Check, AlertTriangle, Sparkles, Search, Plus, FileText, Image as ImageIcon, UserPlus, Link as LinkIcon, Pencil, Utensils } from "lucide-react";
import { EstadoBadge } from "./Dashboard";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { TipoSelector, TipoBadge } from "@/components/TipoSelector";

interface DetalleResponse {
  albaran: Albaran;
  lineas: Linea[];
  proveedor_no_reconocido: boolean;
  proveedor_match_id: number | null;
  tiene_productos_locales: boolean;
}

export default function DetalleAlbaran({ id }: { id: number }) {
  const qc = useQueryClient();
  const { data, isLoading, refetch } = useQuery<DetalleResponse>({ queryKey: ["/api/albaranes", id], refetchInterval: (q) => (q.state.data as any)?.albaran?.estado === "procesando" ? 1500 : false });
  const [openLinea, setOpenLinea] = useState<Linea | null>(null);
  const [csvWarn, setCsvWarn] = useState(false);

  const albaran = data?.albaran;
  const lineas = data?.lineas || [];
  const pendientes = lineas.filter((l) => !l.producto_agora_id).length;
  const totalLineas = lineas.length;

  async function descargarCSV(force = false) {
    if (data?.tiene_productos_locales && !force) { setCsvWarn(true); return; }
    setCsvWarn(false);
    const res = await fetch(`/api/albaranes/${id}/csv`, { credentials: "include" });
    if (!res.ok) { toast.error("Error generando CSV"); return; }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `albaran_${id}.csv`; a.click();
    URL.revokeObjectURL(url);
    toast.success("CSV descargado");
  }

  async function marcarEnviado() {
    try {
      await api.post(`/api/albaranes/${id}/enviar`);
      toast.success("Albarán marcado como enviado a Ágora");
      qc.invalidateQueries({ queryKey: ["/api/albaranes", id] });
      qc.invalidateQueries({ queryKey: ["/api/stats"] });
    } catch (e: any) { toast.error(e.message || "Error"); }
  }

  if (isLoading || !albaran) {
    return (
      <>
        <PageHeader title="Cargando…" breadcrumb={[{ label: "Inicio", href: "/" }, { label: "Histórico", href: "/historico" }, { label: "Albarán" }]} />
        <PageBody><Card className="p-8 text-center text-muted-foreground"><Loader2 className="w-5 h-5 inline animate-spin mr-2" />Cargando albarán…</Card></PageBody>
      </>
    );
  }

  if (albaran.estado === "procesando") {
    return (
      <>
        <PageHeader title="Procesando albarán" description="Extrayendo datos del documento…" breadcrumb={[{ label: "Inicio", href: "/" }, { label: "Albarán" }]} />
        <PageBody>
          <Card className="p-10 text-center">
            <Loader2 className="w-8 h-8 mx-auto text-primary animate-spin mb-3" />
            <h3 className="font-semibold mb-1">Procesando con OCR</h3>
            <p className="text-sm text-muted-foreground">Esto suele tardar unos segundos. La página se actualizará sola.</p>
          </Card>
        </PageBody>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={albaran.proveedor || "Albarán"}
        description={`Nº ${albaran.numero || "—"} · ${albaran.fecha || "—"} · Total ${albaran.total?.toFixed(2) ?? "—"} €`}
        breadcrumb={[{ label: "Inicio", href: "/" }, { label: "Histórico", href: "/historico" }, { label: `#${albaran.id}` }]}
        actions={
          <div className="flex gap-2 items-center flex-wrap">
            <EstadoBadge estado={albaran.estado} />
            <Button variant="outline" onClick={() => descargarCSV(false)} disabled={pendientes > 0} data-testid="button-csv">
              <Download className="w-4 h-4 mr-2" />CSV Ágora
            </Button>
            <Button onClick={marcarEnviado} disabled={pendientes > 0 || albaran.estado === "enviado"} data-testid="button-marcar-enviado">
              <Send className="w-4 h-4 mr-2" />Marcar como enviado
            </Button>
          </div>
        }
      />
      <PageBody>
        {data?.proveedor_no_reconocido && (
          <BannerProveedor albaran={albaran} lineas={lineas} onChange={() => refetch()} />
        )}

        <div className="grid lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 space-y-3">
            <div className="text-xs text-muted-foreground flex items-center gap-3 flex-wrap mb-1">
              <span><strong>{totalLineas}</strong> líneas</span>
              <span>·</span>
              <span className="text-emerald-700 dark:text-emerald-400">{totalLineas - pendientes} mapeadas</span>
              {pendientes > 0 && <><span>·</span><span className="text-rose-700 dark:text-rose-400 font-medium">{pendientes} pendientes</span></>}
            </div>
            <AnimatePresence initial={false}>
              {lineas.map((l) => (
                <motion.div key={l.id} layout initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
                  <LineaItem linea={l} onClick={() => setOpenLinea(l)} />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          <div className="space-y-3">
            <Card className="p-4">
              <h3 className="text-sm font-semibold mb-3 uppercase tracking-wider text-muted-foreground">Documento</h3>
              {albaran.archivo_path ? (
                albaran.archivo_tipo?.startsWith("image/") ? (
                  <a href={`/api/albaranes/${id}/archivo`} target="_blank" rel="noreferrer" className="block">
                    <img src={`/api/albaranes/${id}/archivo`} alt="Albarán" className="w-full rounded-md border border-border" />
                  </a>
                ) : (
                  <a href={`/api/albaranes/${id}/archivo`} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-sm text-primary hover:underline">
                    <FileText className="w-4 h-4" /> Ver PDF original
                  </a>
                )
              ) : (
                <div className="text-xs text-muted-foreground flex items-center gap-2"><ImageIcon className="w-4 h-4" />Sin archivo adjunto (albarán de ejemplo)</div>
              )}
            </Card>

            <Card className="p-4">
              <h3 className="text-sm font-semibold mb-2 uppercase tracking-wider text-muted-foreground">Detalles</h3>
              <dl className="text-sm space-y-1.5">
                <div className="flex justify-between"><dt className="text-muted-foreground">Proveedor</dt><dd className="font-medium text-right">{albaran.proveedor}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">NIF</dt><dd className="font-mono text-xs">{albaran.nif_proveedor || "—"}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Nº</dt><dd className="font-mono text-xs">{albaran.numero}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Fecha</dt><dd>{albaran.fecha}</dd></div>
                <div className="flex justify-between border-t pt-2 mt-2"><dt className="font-semibold">Total</dt><dd className="font-bold">{albaran.total?.toFixed(2)} €</dd></div>
              </dl>
            </Card>
          </div>
        </div>
      </PageBody>

      {openLinea && (
        <ModalMapeo
          linea={openLinea}
          albaran={albaran}
          onClose={() => setOpenLinea(null)}
          onSaved={() => { setOpenLinea(null); refetch(); qc.invalidateQueries({ queryKey: ["/api/stats"] }); qc.invalidateQueries({ queryKey: ["/api/mapeos"] }); qc.invalidateQueries({ queryKey: ["/api/productos-pendientes"] }); }}
        />
      )}

      <Dialog open={csvWarn} onOpenChange={setCsvWarn}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><AlertTriangle className="w-5 h-5 text-amber-600" />Productos pendientes en Ágora</DialogTitle>
            <DialogDescription>Este albarán contiene productos creados localmente que aún no existen en Ágora. Si los importas tal cual, Ágora no los reconocerá por su ID.</DialogDescription>
          </DialogHeader>
          <div className="text-sm space-y-2">
            <p>Te recomendamos:</p>
            <ol className="list-decimal pl-4 space-y-1 text-muted-foreground">
              <li>Dar de alta los productos locales en Ágora primero.</li>
              <li>Vincularlos en <strong>Productos pendientes</strong> con su ID Ágora real.</li>
              <li>Volver y descargar el CSV.</li>
            </ol>
          </div>
          <div className="flex gap-2 justify-end pt-3">
            <Button variant="outline" onClick={() => setCsvWarn(false)} data-testid="button-cancelar-csv">Cancelar</Button>
            <Button onClick={() => descargarCSV(true)} data-testid="button-descargar-csv-igual">Descargar igualmente</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ============== BANNER PROVEEDOR NO RECONOCIDO ==============
function BannerProveedor({ albaran, lineas, onChange }: { albaran: Albaran; lineas: Linea[]; onChange: () => void }) {
  const [openAlta, setOpenAlta] = useState(false);
  const [openAlias, setOpenAlias] = useState(false);

  return (
    <>
      <Card className="p-4 mb-4 bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-900" data-testid="banner-proveedor-nuevo">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
          <div className="flex-1">
            <div className="flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-200">
              <UserPlus className="w-4 h-4" /> Proveedor no reconocido
            </div>
            <p className="text-sm text-amber-900/80 dark:text-amber-300/80 mt-1">
              <strong>{albaran.proveedor}</strong>{albaran.nif_proveedor && <span className="font-mono text-xs ml-1">({albaran.nif_proveedor})</span>} no existe en tu lista de proveedores. ¿Cómo lo registramos?
            </p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Button size="sm" onClick={() => setOpenAlta(true)} data-testid="button-alta-proveedor">
              <UserPlus className="w-4 h-4 mr-1.5" />Dar de alta
            </Button>
            <Button size="sm" variant="outline" onClick={() => setOpenAlias(true)} data-testid="button-alias-proveedor">
              <LinkIcon className="w-4 h-4 mr-1.5" />Es el mismo que…
            </Button>
          </div>
        </div>
      </Card>

      {openAlta && <ModalAltaProveedor albaran={albaran} lineas={lineas} onClose={() => setOpenAlta(false)} onSaved={() => { setOpenAlta(false); onChange(); }} />}
      {openAlias && <ModalAliasProveedor albaran={albaran} onClose={() => setOpenAlias(false)} onSaved={() => { setOpenAlias(false); onChange(); }} />}
    </>
  );
}

function ModalAltaProveedor({ albaran, lineas, onClose, onSaved }: { albaran: Albaran; lineas: Linea[]; onClose: () => void; onSaved: () => void }) {
  // Inferir tipo principal desde las líneas
  const tipoConteo: Record<string, number> = {};
  for (const l of lineas) {
    const t = (l.producto_agora as any)?.tipo;
    if (t) tipoConteo[t] = (tipoConteo[t] || 0) + 1;
  }
  const tipoInferido = (Object.entries(tipoConteo).sort((a, b) => b[1] - a[1])[0]?.[0] || "reventa") as TipoProducto;

  const [form, setForm] = useState({
    nombre: albaran.proveedor || "",
    nif: albaran.nif_proveedor || "",
    direccion: "",
    telefono: "",
    email: "",
    notas: "",
    tipo_principal: tipoInferido,
  });

  async function guardar() {
    if (!form.nombre.trim()) { toast.error("Falta el nombre"); return; }
    try {
      await api.post(`/api/albaranes/${albaran.id}/registrar-proveedor`, form);
      toast.success("Proveedor dado de alta");
      onSaved();
    } catch (e: any) { toast.error(e.message); }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Dar de alta proveedor</DialogTitle>
          <DialogDescription>Datos extraídos del albarán. Edítalos si hace falta.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">
            <div><Label>Nombre</Label><Input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} data-testid="input-prov-nombre" /></div>
            <div><Label>NIF</Label><Input value={form.nif} onChange={(e) => setForm({ ...form, nif: e.target.value })} data-testid="input-prov-nif" /></div>
          </div>
          <div><Label>Dirección</Label><Input value={form.direccion} onChange={(e) => setForm({ ...form, direccion: e.target.value })} data-testid="input-prov-direccion" /></div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div><Label>Teléfono</Label><Input value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} data-testid="input-prov-telefono" /></div>
            <div><Label>Email</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} data-testid="input-prov-email" /></div>
          </div>
          <TipoSelector value={form.tipo_principal} onChange={(v) => setForm({ ...form, tipo_principal: v })} label="Tipo principal del proveedor" />
          <div><Label>Notas</Label><Input value={form.notas} onChange={(e) => setForm({ ...form, notas: e.target.value })} data-testid="input-prov-notas" /></div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={onClose}>Cancelar</Button>
            <Button onClick={guardar} data-testid="button-confirmar-alta-proveedor">Dar de alta</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ModalAliasProveedor({ albaran, onClose, onSaved }: { albaran: Albaran; onClose: () => void; onSaved: () => void }) {
  const { data: proveedores } = useQuery<Proveedor[]>({ queryKey: ["/api/proveedores"] });
  const [provId, setProvId] = useState<string>("");

  async function asociar() {
    if (!provId) { toast.error("Selecciona un proveedor"); return; }
    try {
      await api.post(`/api/albaranes/${albaran.id}/asociar-proveedor`, { proveedor_id: Number(provId) });
      toast.success("Asociado. La próxima vez se reconocerá automáticamente.");
      onSaved();
    } catch (e: any) { toast.error(e.message); }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Es el mismo que…</DialogTitle>
          <DialogDescription>Selecciona el proveedor existente al que asociar <strong>{albaran.proveedor}</strong>. Se guardará un alias para reconocerlo en el futuro.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Select value={provId} onValueChange={setProvId}>
            <SelectTrigger data-testid="select-prov-existente"><SelectValue placeholder="Elige proveedor…" /></SelectTrigger>
            <SelectContent>
              {(proveedores || []).map((p) => (
                <SelectItem key={p.id} value={String(p.id)}>{p.nombre}{p.nif ? ` · ${p.nif}` : ""}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={onClose}>Cancelar</Button>
            <Button onClick={asociar} data-testid="button-confirmar-alias">Asociar</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ============== LÍNEA ==============
function LineaItem({ linea, onClick }: { linea: Linea; onClick: () => void }) {
  const qc = useQueryClient();
  const estado = linea.estado_mapeo;
  const mapeada = !!linea.producto_agora_id;
  let badgeCls = "badge-pendiente"; let label = "Pendiente"; let Icon = AlertTriangle;
  if (estado === "mapeada_exacta") { badgeCls = "badge-mapeada"; label = "Aprendido"; Icon = Sparkles; }
  else if (estado === "confirmada") { badgeCls = "badge-mapeada"; label = "Confirmado"; Icon = Check; }
  else if (estado === "alta_confianza") { badgeCls = "badge-alta"; label = "Sugerido"; Icon = Sparkles; }

  const candidatos: Candidato[] = linea.candidatos || (linea.candidatos_json ? JSON.parse(linea.candidatos_json) : []);
  const top = candidatos[0];
  const productoNombre = linea.producto_agora?.nombre || (mapeada && top ? top.nombre : null);
  const productoTipo = linea.producto_agora?.tipo;
  const esLocal = linea.producto_agora?.creado_localmente === 1;
  const esTapa = !!linea.tapa_cortesia;

  async function toggleTapa(e: React.MouseEvent) {
    e.preventDefault(); e.stopPropagation();
    try {
      await api.patch(`/api/lineas/${linea.id}/tapa`, { tapa_cortesia: !esTapa });
      qc.invalidateQueries({ queryKey: ["/api/albaranes"] });
      qc.invalidateQueries({ queryKey: ["/api/tapa-cortesia/stats"] });
      qc.invalidateQueries({ queryKey: ["/api/stats"] });
      toast.success(!esTapa ? "L\u00ednea marcada como tapa cortes\u00eda" : "Desmarcada de tapa cortes\u00eda");
    } catch (err: any) { toast.error(err.message || "Error"); }
  }

  return (
    <div
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } }}
      className="w-full text-left cursor-pointer"
      data-testid={`linea-${linea.id}`}
    >
      <Card className="p-3 hover-elevate">
        <div className="flex items-start gap-3">
          <span className={`inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded-full border ${badgeCls} shrink-0 mt-0.5`}>
            <Icon className="w-3 h-3" />{label}
          </span>
          <div className="flex-1 min-w-0">
            <div className="font-medium text-sm flex items-center gap-2">
              <span className="min-w-0 truncate">{linea.descripcion_proveedor}</span>
              <button
                type="button"
                onClick={toggleTapa}
                title={esTapa ? "Marcada como tapa cortes\u00eda — clic para quitar" : "Marcar como destinada a tapa cortes\u00eda"}
                data-testid={`button-tapa-linea-${linea.id}`}
                className={`shrink-0 inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full border transition-colors ${esTapa ? "bg-emerald-50 border-emerald-300 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800" : "bg-muted/40 border-border text-muted-foreground hover:bg-muted"}`}
              >
                <Utensils className="w-3 h-3" />
                <span>Tapa</span>
              </button>
            </div>
            <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-2 flex-wrap">
              {linea.codigo_proveedor && <span className="font-mono">{linea.codigo_proveedor}</span>}
              <span>·</span>
              <span>{linea.cantidad} {linea.unidad}</span>
              <span>·</span>
              <span>{linea.precio_unitario?.toFixed(2)} €/u</span>
              <span className="ml-auto font-medium text-foreground">{linea.total?.toFixed(2)} €</span>
            </div>
            {productoNombre && (
              <div className="mt-2 text-xs flex items-center gap-2 flex-wrap text-emerald-700 dark:text-emerald-400">
                <Check className="w-3 h-3" />
                <span>→ {productoNombre}</span>
                {productoTipo && <TipoBadge tipo={productoTipo} size="xs" />}
                {esLocal && <span className="text-[10px] uppercase font-semibold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">Local</span>}
              </div>
            )}
            {!mapeada && top && (
              <div className="mt-2 text-xs text-muted-foreground">
                Sugerencia: <span className="font-medium text-foreground">{top.nombre}</span> <span className="text-amber-700">({Math.round(top.score * 100)}%)</span>
              </div>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}

// ============== MODAL MAPEO ==============
function ModalMapeo({ linea, albaran, onClose, onSaved }: { linea: Linea; albaran: Albaran; onClose: () => void; onSaved: () => void }) {
  const [q, setQ] = useState("");
  const [candidatos, setCandidatos] = useState<Candidato[]>(linea.candidatos || (linea.candidatos_json ? JSON.parse(linea.candidatos_json) : []));
  const [openCrear, setOpenCrear] = useState(false);
  const debounceRef = useRef<any>(null);

  useEffect(() => {
    if (!q) return;
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await api.post<{ candidatos: Candidato[] }>(`/api/lineas/${linea.id}/buscar`, { q });
        setCandidatos(res.candidatos);
      } catch {}
    }, 250);
  }, [q, linea.id]);

  async function asignar(idAgora: number) {
    try {
      await api.post(`/api/lineas/${linea.id}/asignar`, { producto_agora_id: idAgora, recordar: true });
      toast.success("Producto asignado y memorizado");
      onSaved();
    } catch (e: any) { toast.error(e.message); }
  }

  return (
    <>
      <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Asignar producto</DialogTitle>
            <DialogDescription>Línea del proveedor <strong>{albaran.proveedor}</strong></DialogDescription>
          </DialogHeader>
          <div className="rounded-md bg-muted/40 p-3 text-sm">
            <div className="font-medium">{linea.descripcion_proveedor}</div>
            <div className="text-xs text-muted-foreground mt-0.5 flex gap-2 flex-wrap">
              {linea.codigo_proveedor && <span className="font-mono">{linea.codigo_proveedor}</span>}
              <span>·</span><span>{linea.cantidad} {linea.unidad}</span>
              <span>·</span><span>{linea.precio_unitario?.toFixed(2)} €/u</span>
            </div>
          </div>

          <div className="relative mt-2">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar en el catálogo…" className="pl-9" autoFocus data-testid="input-buscar-producto" />
          </div>

          <div className="flex-1 overflow-y-auto -mx-1 px-1">
            {candidatos.length === 0 && <div className="text-sm text-muted-foreground p-4 text-center">Sin candidatos. Prueba a buscar.</div>}
            <div className="space-y-1.5">
              {candidatos.map((c) => (
                <button key={c.id_agora} onClick={() => asignar(c.id_agora)} className="w-full text-left" data-testid={`candidato-${c.id_agora}`}>
                  <div className="flex items-center justify-between gap-3 p-2.5 rounded-md hover-elevate border border-card-border">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">{c.nombre}</div>
                      <div className="text-xs text-muted-foreground">ID Ágora: {c.id_agora} · {c.unidad}</div>
                    </div>
                    <div className="text-xs">
                      <span className={`px-2 py-0.5 rounded-full font-semibold ${c.score > 0.7 ? "bg-emerald-100 text-emerald-800" : c.score > 0.4 ? "bg-amber-100 text-amber-900" : "bg-muted text-muted-foreground"}`}>
                        {Math.round(c.score * 100)}%
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="border-t pt-3 mt-2">
            <Button onClick={() => setOpenCrear(true)} className="w-full" data-testid="button-crear-producto-cobre">
              <Plus className="w-4 h-4 mr-2" />Crear nuevo producto en el catálogo
            </Button>
            <p className="text-[11px] text-muted-foreground mt-1.5 text-center">Quedará pendiente de crear en Ágora · Aparecerá en la pantalla de Productos pendientes</p>
          </div>
        </DialogContent>
      </Dialog>

      {openCrear && (
        <ModalCrearProductoLocal
          linea={linea}
          albaran={albaran}
          onClose={() => setOpenCrear(false)}
          onCreated={(idAgora) => { setOpenCrear(false); asignar(idAgora); }}
        />
      )}
    </>
  );
}

function ModalCrearProductoLocal({ linea, albaran, onClose, onCreated }: { linea: Linea; albaran: Albaran; onClose: () => void; onCreated: (idAgora: number) => void }) {
  // Heurística: deducir tipo a partir de la descripción y el nombre del proveedor
  function inferirTipo(desc: string, prov?: string | null): TipoProducto {
    const s = (desc + " " + (prov || "")).toLowerCase();
    if (/\b(detergent|lej[ií]a|jab[oó]n|limpiad|fregasuelos|desinfect|ambient|bayeta|estropajo|guantes? latex|bolsa basura|papel higi[eé]n|servilleta|rollo cocina|secamanos|qu[ií]mico|cleanity)\b/.test(s)) return "suministro";
    if (/\b(bombilla|fluorescente|filtro|junta|grifo|repuesto|reparaci[oó]n|herramienta|tornill[oa]|pintura|fontaner|electric|cinta aislante)\b/.test(s)) return "mantenimiento";
    if (/\b(carne|ternera|cerdo|pollo|cordero|jam[oó]n|chuleta|solomillo|pescado|merluza|pulpo|gambas?|atún|atun|salmon|salm[oó]n|queso|huevos|aceite|arroz|pasta|harina|tomate|cebolla|patata|lechuga|fruta|verdura|chorizo|salchich[oó]n|panceta|embutid|conserva)\b/.test(s)) return "materia_prima";
    return "reventa";
  }

  const tipoInferido = inferirTipo(linea.descripcion_proveedor, albaran.proveedor);

  const [form, setForm] = useState({
    nombre: prettyName(linea.descripcion_proveedor),
    unidad: linea.unidad || "Unidad",
    tipo: tipoInferido,
    familia: "",
    precio_coste: linea.precio_unitario?.toFixed(2) || "",
    comprable: true,
    crear_en_agora_aviso: true, // toggle UI; sólo informativo (siempre se crea con flag local)
  });

  async function crear() {
    if (!form.nombre.trim()) { toast.error("Falta el nombre"); return; }
    try {
      const p = await api.post<{ id_agora: number }>("/api/catalogo", {
        nombre: form.nombre,
        unidad: form.unidad,
        tipo: form.tipo,
        familia: form.familia || null,
        precio_coste: form.precio_coste ? Number(form.precio_coste) : null,
        comprable: form.comprable,
        creado_localmente: 1,
      });
      toast.success(`Producto creado (ID temporal ${p.id_agora}). Pendiente de crear en Ágora.`);
      onCreated(p.id_agora);
    } catch (e: any) { toast.error(e.message); }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Crear nuevo producto</DialogTitle>
          <DialogDescription>El producto se creará en Albaranes IA con un ID temporal. Después tendrás que darlo de alta en Ágora desde la pantalla "Productos pendientes".</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div><Label>Nombre del producto</Label><Input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} data-testid="input-nuevo-nombre" autoFocus /></div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label>Unidad</Label>
              <Select value={form.unidad} onValueChange={(v) => setForm({ ...form, unidad: v })}>
                <SelectTrigger data-testid="select-nuevo-unidad"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["Unidad", "Caja", "Botella", "Barril", "Garrafa", "Lata", "Pack", "Kg", "Litro", "Saco", "Bandeja"].map((u) => (
                    <SelectItem key={u} value={u}>{u}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div><Label>Familia (opcional)</Label><Input value={form.familia} onChange={(e) => setForm({ ...form, familia: e.target.value })} placeholder="Ej. Cervezas" data-testid="input-nuevo-familia" /></div>
          </div>
          <div><Label>Precio de coste (€)</Label><Input type="number" step="0.01" value={form.precio_coste} onChange={(e) => setForm({ ...form, precio_coste: e.target.value })} data-testid="input-nuevo-precio" /></div>

          <TipoSelector value={form.tipo} onChange={(v) => setForm({ ...form, tipo: v })} />

          <div className="flex items-center justify-between p-2.5 rounded-md border border-card-border bg-muted/30">
            <div>
              <div className="text-sm font-medium">¿Crear también en Ágora?</div>
              <div className="text-xs text-muted-foreground">Hazlo manualmente en Ágora y vincúlalo después.</div>
            </div>
            <UISwitch checked={form.crear_en_agora_aviso} onCheckedChange={(v) => setForm({ ...form, crear_en_agora_aviso: v })} data-testid="switch-crear-agora" />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={onClose}>Cancelar</Button>
            <Button onClick={crear} data-testid="button-confirmar-crear-producto">Crear y asignar</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function prettyName(raw: string): string {
  // Convierte "AGUILA 1900 BARRIL 30L" -> "Aguila 1900 Barril 30L"
  return raw.toLowerCase().split(/\s+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ").replace(/\bDe\b/g, "de").replace(/\bDel\b/g, "del");
}
