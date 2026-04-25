import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader, PageBody } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { ProductoAgora, api, TIPOS, TipoProducto, tipoEmoji } from "@/lib/api";
import { TipoSelector, TipoBadge } from "@/components/TipoSelector";
import { Search, Plus, Eye, EyeOff, Upload, FileSpreadsheet, Utensils } from "lucide-react";
import { toast } from "sonner";

const PAGE_SIZE = 50;

function inferirTipo(nombre: string): TipoProducto {
  const n = nombre.toLowerCase();
  if (/detergent|lej[ií]a|jab[oó]n|limpiad|amoniaco|fregasuelos|desinfect|papel|servillet|bayeta|estropajo|guante|bolsa|saco/.test(n)) return "suministro";
  if (/bombilla|filtro|repuesto|junta|tornillo|herramient|pintura|silicona|gas freon|recambio/.test(n)) return "mantenimiento";
  if (/carne|queso|aceite|harina|huevo|pescado|jam[oó]n|chorizo|tomate|cebolla|patata|verdura|fruta|leche|nata|mantequilla|sal|az[uú]car|arroz|pasta|pollo|cordero|ternera|cerdo|atun|bacalao/.test(n)) return "materia_prima";
  return "reventa";
}

export default function Catalogo() {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [comprables, setComprables] = useState(false);
  const [tipoFiltro, setTipoFiltro] = useState<TipoProducto | "todos">("todos");

  const [openNuevo, setOpenNuevo] = useState(false);
  const [nombreNuevo, setNombreNuevo] = useState("");
  const [unidadNuevo, setUnidadNuevo] = useState("Unidad");
  const [tipoNuevo, setTipoNuevo] = useState<TipoProducto>("reventa");
  const [familiaNuevo, setFamiliaNuevo] = useState("");
  const [precioNuevo, setPrecioNuevo] = useState("");

  const [importando, setImportando] = useState(false);
  const [resumenImport, setResumenImport] = useState<any>(null);

  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (comprables) params.set("comprables", "1");
  if (tipoFiltro !== "todos") params.set("tipo", tipoFiltro);
  params.set("limit", String(PAGE_SIZE));
  params.set("offset", String(page * PAGE_SIZE));
  const url = `/api/catalogo?${params}`;
  const { data, isLoading } = useQuery<{ items: ProductoAgora[]; total: number }>({ queryKey: [url] });
  const { data: resumen } = useQuery<Record<string, number>>({ queryKey: ["/api/catalogo/resumen-tipos"] });

  function setTipo(t: TipoProducto | "todos") { setTipoFiltro(t); setPage(0); }

  async function toggleComprable(p: ProductoAgora) {
    try { await api.patch(`/api/catalogo/${p.id_agora}`, { comprable: !p.comprable }); qc.invalidateQueries({ queryKey: [url] }); }
    catch (e: any) { toast.error(e.message); }
  }
  async function toggleTapa(p: ProductoAgora) {
    const nuevo = p.es_tapa_cortesia ? 0 : 1;
    try {
      await api.patch(`/api/catalogo/${p.id_agora}`, { es_tapa_cortesia: !!nuevo });
      qc.invalidateQueries({ queryKey: [url] });
      qc.invalidateQueries({ queryKey: ["/api/tapa-cortesia/stats"] });
      toast.success(nuevo ? "Marcado como tapa cortes\u00eda" : "Desmarcado de tapa cortes\u00eda");
    } catch (e: any) { toast.error(e.message); }
  }
  async function crearNuevo() {
    if (!nombreNuevo.trim()) return;
    try {
      await api.post("/api/catalogo", {
        nombre: nombreNuevo, unidad: unidadNuevo, tipo: tipoNuevo,
        familia: familiaNuevo || null,
        precio_coste: precioNuevo ? parseFloat(precioNuevo.replace(",", ".")) : null,
      });
      toast.success("Producto añadido");
      setOpenNuevo(false); setNombreNuevo(""); setFamiliaNuevo(""); setPrecioNuevo(""); setTipoNuevo("reventa");
      qc.invalidateQueries({ queryKey: [url] });
      qc.invalidateQueries({ queryKey: ["/api/catalogo/resumen-tipos"] });
      qc.invalidateQueries({ queryKey: ["/api/stats"] });
    } catch (e: any) { toast.error(e.message); }
  }

  async function importarXlsx(file: File) {
    setImportando(true); setResumenImport(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await api.upload<any>("/api/catalogo/import-xlsx", fd);
      setResumenImport(r);
      qc.invalidateQueries({ queryKey: [url] });
      qc.invalidateQueries({ queryKey: ["/api/catalogo/resumen-tipos"] });
      qc.invalidateQueries({ queryKey: ["/api/stats"] });
      toast.success("Catálogo re-importado");
    } catch (e: any) { toast.error(e.message); }
    finally { setImportando(false); }
  }

  const total = data?.total || 0;
  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <>
      <PageHeader
        title="Catálogo Ágora"
        description={`${total} productos${tipoFiltro !== "todos" ? " · " + TIPOS.find(t => t.id === tipoFiltro)?.label : ""}`}
        breadcrumb={[{ label: "Inicio", href: "/" }, { label: "Catálogo" }]}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={importando} data-testid="button-reimportar-xlsx">
              <Upload className="w-4 h-4 mr-2" />{importando ? "Importando…" : "Re-importar Excel"}
            </Button>
            <Button onClick={() => setOpenNuevo(true)} data-testid="button-nuevo-producto"><Plus className="w-4 h-4 mr-2" />Añadir producto</Button>
            <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) importarXlsx(f); e.target.value = ""; }} />
          </div>
        }
      />
      <PageBody>
        <Card className="p-3 mb-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Buscar producto…" className="pl-9" data-testid="input-buscar-catalogo" />
          </div>
          <label className="flex items-center gap-2 text-sm shrink-0">
            <Switch checked={comprables} onCheckedChange={(v) => { setComprables(v); setPage(0); }} data-testid="switch-comprables" />
            Solo comprables
          </label>
        </Card>

        <div className="flex flex-wrap gap-1.5 mb-4">
          <button onClick={() => setTipo("todos")} className={`text-xs font-medium px-3 py-1.5 rounded-full border transition-colors ${tipoFiltro === "todos" ? "bg-primary text-primary-foreground border-primary" : "bg-card hover-elevate"}`} data-testid="chip-tipo-todos">
            Todos {resumen ? <span className="opacity-70 ml-1">({Object.values(resumen).reduce((a, b) => a + b, 0)})</span> : null}
          </button>
          {TIPOS.map((t) => (
            <button key={t.id} onClick={() => setTipo(t.id)} className={`text-xs font-medium px-3 py-1.5 rounded-full border transition-colors flex items-center gap-1 ${tipoFiltro === t.id ? "bg-primary text-primary-foreground border-primary" : "bg-card hover-elevate"}`} data-testid={`chip-tipo-${t.id}`}>
              <span>{t.emoji}</span>{t.label} {resumen ? <span className="opacity-70 ml-1">({resumen[t.id] || 0})</span> : null}
            </button>
          ))}
        </div>

        <Card className="overflow-hidden">
          {isLoading && <div className="p-6 text-sm text-muted-foreground">Cargando…</div>}
          {data && data.items.length === 0 && <div className="p-8 text-center text-muted-foreground text-sm">Sin resultados.</div>}
          {data && data.items.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="text-left px-3 py-2.5 font-medium">ID Ágora</th>
                    <th className="text-left px-3 py-2.5 font-medium">Nombre</th>
                    <th className="text-left px-3 py-2.5 font-medium">Tipo</th>
                    <th className="text-left px-3 py-2.5 font-medium">Unidad</th>
                    <th className="text-right px-3 py-2.5 font-medium">Stock</th>
                    <th className="text-center px-3 py-2.5 font-medium">Veces</th>
                    <th className="text-center px-3 py-2.5 font-medium">Comprable</th>
                    <th className="text-center px-3 py-2.5 font-medium">Tapa</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((p) => (
                    <tr key={p.id_agora} className="border-t border-border" data-testid={`row-producto-${p.id_agora}`}>
                      <td className="px-3 py-2 font-mono text-xs text-muted-foreground">
                        {p.id_agora}
                        {p.creado_localmente ? <span className="ml-1 text-[10px] text-amber-700">(local)</span> : p.manual ? <span className="ml-1 text-[10px] text-amber-700">(manual)</span> : null}
                      </td>
                      <td className="px-3 py-2 font-medium">{p.nombre}</td>
                      <td className="px-3 py-2"><TipoBadge tipo={p.tipo} /></td>
                      <td className="px-3 py-2 text-muted-foreground">{p.unidad}</td>
                      <td className="px-3 py-2 text-right font-mono">{p.stock}</td>
                      <td className="px-3 py-2 text-center">{p.veces_comprado}</td>
                      <td className="px-3 py-2 text-center">
                        <button onClick={() => toggleComprable(p)} className="p-1 rounded hover-elevate" data-testid={`button-comprable-${p.id_agora}`}>
                          {p.comprable ? <Eye className="w-4 h-4 text-emerald-600" /> : <EyeOff className="w-4 h-4 text-muted-foreground" />}
                        </button>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <button onClick={() => toggleTapa(p)} className="p-1 rounded hover-elevate" data-testid={`button-tapa-${p.id_agora}`} title={p.es_tapa_cortesia ? "Marcado como tapa cortes\u00eda" : "Marcar como tapa cortes\u00eda"}>
                          <Utensils className={`w-4 h-4 ${p.es_tapa_cortesia ? "text-emerald-600" : "text-muted-foreground"}`} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {totalPages > 1 && (
          <div className="flex items-center justify-between mt-3">
            <span className="text-xs text-muted-foreground">Página {page + 1} de {totalPages}</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</Button>
              <Button variant="outline" size="sm" disabled={page >= totalPages - 1} onClick={() => setPage(page + 1)}>Siguiente</Button>
            </div>
          </div>
        )}
      </PageBody>

      <Dialog open={openNuevo} onOpenChange={setOpenNuevo}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Añadir producto al catálogo</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Nombre</Label>
              <Input value={nombreNuevo} onChange={(e) => { setNombreNuevo(e.target.value); setTipoNuevo(inferirTipo(e.target.value)); }} data-testid="input-nombre-nuevo" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Unidad</Label>
                <Input value={unidadNuevo} onChange={(e) => setUnidadNuevo(e.target.value)} data-testid="input-unidad-nuevo" />
              </div>
              <div>
                <Label>Familia <span className="text-muted-foreground text-xs">(opcional)</span></Label>
                <Input value={familiaNuevo} onChange={(e) => setFamiliaNuevo(e.target.value)} placeholder="Bebidas…" />
              </div>
            </div>
            <div>
              <Label>Precio coste <span className="text-muted-foreground text-xs">(opcional)</span></Label>
              <Input value={precioNuevo} onChange={(e) => setPrecioNuevo(e.target.value)} placeholder="0,00" inputMode="decimal" />
            </div>
            <TipoSelector value={tipoNuevo} onChange={setTipoNuevo} />
            <Button onClick={crearNuevo} className="w-full" data-testid="button-confirmar-nuevo">Crear</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!resumenImport} onOpenChange={(o) => { if (!o) setResumenImport(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><FileSpreadsheet className="w-5 h-5" />Resumen de re-importación</DialogTitle></DialogHeader>
          {resumenImport && (
            <div className="space-y-2 text-sm">
              <Resumen label="Filas leídas" value={resumenImport.rows} />
              <Resumen label="Productos añadidos" value={resumenImport.added} valueClass="text-emerald-700" />
              <Resumen label="Productos actualizados" value={resumenImport.updated} valueClass="text-blue-700" />
              <Resumen label="Productos archivados" value={resumenImport.archived} valueClass="text-slate-700" />
              <Resumen label="Locales fusionados" value={resumenImport.merged} valueClass="text-amber-700" />
              {resumenImport.errors?.length > 0 && (
                <div className="mt-2 p-2 bg-rose-50 dark:bg-rose-950/30 rounded text-rose-800 dark:text-rose-300 text-xs">{resumenImport.errors.length} errores</div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setResumenImport(null)} className="w-full">Aceptar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Resumen({ label, value, valueClass = "" }: { label: string; value: number; valueClass?: string }) {
  return (
    <div className="flex items-center justify-between py-1.5 border-b border-border last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className={`font-mono font-medium ${valueClass}`}>{value ?? 0}</span>
    </div>
  );
}
