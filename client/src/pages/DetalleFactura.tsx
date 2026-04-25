import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader, PageBody } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api, Factura, LineaFactura } from "@/lib/api";
import { Link, useLocation } from "wouter";
import { toast } from "sonner";
import { Loader2, Save, Check, ExternalLink, Trash2, FileText, Eye } from "lucide-react";
import { EstadoFacturaBadge, OrigenIcon, CATEGORIAS } from "@/components/FacturaBadges";

interface DetalleResponse extends Factura {
  lineas: LineaFactura[];
  conciliaciones: Array<{ id: number; albaran_id: number; estado: string; diferencia_total: number | null; num_discrepancias: number }>;
}

export default function DetalleFactura({ id }: { id: number }) {
  const qc = useQueryClient();
  const [, navigate] = useLocation();
  const { data, isLoading } = useQuery<DetalleResponse>({
    queryKey: ["/api/facturas", id],
    refetchInterval: (q) => (q.state.data as any)?.estado === "procesando" ? 1500 : false,
  });
  const [form, setForm] = useState<any>({});
  const [lineas, setLineas] = useState<LineaFactura[]>([]);

  useEffect(() => {
    if (data) {
      setForm({
        proveedor: data.proveedor || "",
        nif_proveedor: data.nif_proveedor || "",
        numero: data.numero || "",
        fecha_emision: data.fecha_emision || "",
        fecha_vencimiento: data.fecha_vencimiento || "",
        base_imponible: data.base_imponible ?? "",
        iva_porcentaje: data.iva_porcentaje ?? "",
        iva_importe: data.iva_importe ?? "",
        total: data.total ?? "",
        categoria: data.categoria || "compras",
        notas: data.notas || "",
        pagada: data.pagada ? 1 : 0,
      });
      setLineas(data.lineas || []);
    }
  }, [data]);

  function set(k: string, v: any) { setForm((f: any) => ({ ...f, [k]: v })); }
  function setLinea(idx: number, k: keyof LineaFactura, v: any) {
    setLineas((arr) => arr.map((l, i) => i === idx ? { ...l, [k]: v } : l));
  }

  async function guardar(nuevoEstado?: string) {
    try {
      const body: any = {
        proveedor: form.proveedor || null,
        nif_proveedor: form.nif_proveedor || null,
        numero: form.numero || null,
        fecha_emision: form.fecha_emision || null,
        fecha_vencimiento: form.fecha_vencimiento || null,
        base_imponible: form.base_imponible === "" ? null : Number(form.base_imponible),
        iva_porcentaje: form.iva_porcentaje === "" ? null : Number(form.iva_porcentaje),
        iva_importe: form.iva_importe === "" ? null : Number(form.iva_importe),
        total: form.total === "" ? null : Number(form.total),
        categoria: form.categoria || "compras",
        notas: form.notas || null,
        pagada: form.pagada ? 1 : 0,
        lineas: lineas.map((l) => ({
          descripcion: l.descripcion,
          codigo_proveedor: l.codigo_proveedor,
          cantidad: l.cantidad,
          unidad: l.unidad,
          precio_unitario: l.precio_unitario,
          base: l.base,
          iva_porc: l.iva_porc,
          total: l.total,
        })),
      };
      if (nuevoEstado) body.estado = nuevoEstado;
      await api.patch(`/api/facturas/${id}`, body);
      toast.success(nuevoEstado === "revisada" ? "Factura revisada" : nuevoEstado === "pagada" ? "Factura marcada como pagada" : "Cambios guardados");
      qc.invalidateQueries({ queryKey: ["/api/facturas", id] });
      qc.invalidateQueries({ queryKey: ["/api/facturas/dashboard"] });
    } catch (e: any) { toast.error(e.message || "Error guardando"); }
  }

  async function borrar() {
    if (!confirm("¿Borrar esta factura?")) return;
    try {
      await api.del(`/api/facturas/${id}`);
      toast.success("Factura borrada");
      navigate("/facturas/bandeja");
    } catch (e: any) { toast.error(e.message); }
  }

  if (isLoading || !data) {
    return (
      <>
        <PageHeader title="Cargando…" breadcrumb={[{ label: "Inicio", href: "/" }, { label: "Facturas", href: "/facturas" }, { label: "Factura" }]} />
        <PageBody><Card className="p-8 text-center text-muted-foreground"><Loader2 className="w-5 h-5 inline animate-spin mr-2" />Cargando factura…</Card></PageBody>
      </>
    );
  }

  if (data.estado === "procesando") {
    return (
      <>
        <PageHeader title="Procesando factura" description="Extrayendo datos del documento…" breadcrumb={[{ label: "Inicio", href: "/" }, { label: "Facturas", href: "/facturas" }, { label: `#${data.id}` }]} />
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
        title={data.proveedor || "Factura"}
        description={`Nº ${data.numero || "—"} · ${data.fecha_emision || "—"} · Total ${data.total?.toFixed(2) ?? "—"} €`}
        breadcrumb={[{ label: "Inicio", href: "/" }, { label: "Facturas", href: "/facturas" }, { label: "Bandeja", href: "/facturas/bandeja" }, { label: `#${data.id}` }]}
        actions={
          <div className="flex gap-2 items-center flex-wrap">
            <EstadoFacturaBadge estado={data.estado} />
            <OrigenIcon origen={data.origen} />
            {data.archivo_path && (
              <a href={api.fileUrl(`/api/facturas/${id}/archivo`)} target="_blank" rel="noreferrer">
                <Button variant="outline" size="sm" data-testid="button-ver-archivo"><Eye className="w-4 h-4 mr-1.5" />Ver archivo</Button>
              </a>
            )}
            <Button variant="outline" size="sm" onClick={() => guardar()} data-testid="button-guardar"><Save className="w-4 h-4 mr-1.5" />Guardar</Button>
            <Button size="sm" onClick={() => guardar("revisada")} data-testid="button-marcar-revisada"><Check className="w-4 h-4 mr-1.5" />Marcar revisada</Button>
          </div>
        }
      />
      <PageBody>
        <div className="grid lg:grid-cols-3 gap-4">
          {/* Cabecera editable */}
          <Card className="p-5 lg:col-span-2">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3">Datos de la factura</h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2"><Label>Proveedor</Label><Input value={form.proveedor} onChange={(e) => set("proveedor", e.target.value)} data-testid="input-proveedor" /></div>
              <div><Label>NIF/CIF</Label><Input value={form.nif_proveedor} onChange={(e) => set("nif_proveedor", e.target.value)} data-testid="input-nif" /></div>
              <div><Label>Nº factura</Label><Input value={form.numero} onChange={(e) => set("numero", e.target.value)} data-testid="input-numero" /></div>
              <div><Label>Fecha emisión</Label><Input type="date" value={form.fecha_emision} onChange={(e) => set("fecha_emision", e.target.value)} data-testid="input-fecha-emision" /></div>
              <div><Label>Vencimiento</Label><Input type="date" value={form.fecha_vencimiento} onChange={(e) => set("fecha_vencimiento", e.target.value)} data-testid="input-vencimiento" /></div>
              <div><Label>Base imponible (€)</Label><Input type="number" step="0.01" value={form.base_imponible} onChange={(e) => set("base_imponible", e.target.value)} data-testid="input-base" /></div>
              <div><Label>% IVA</Label><Input type="number" step="0.01" value={form.iva_porcentaje} onChange={(e) => set("iva_porcentaje", e.target.value)} data-testid="input-iva-porc" /></div>
              <div><Label>IVA (€)</Label><Input type="number" step="0.01" value={form.iva_importe} onChange={(e) => set("iva_importe", e.target.value)} data-testid="input-iva-importe" /></div>
              <div><Label>Total (€)</Label><Input type="number" step="0.01" value={form.total} onChange={(e) => set("total", e.target.value)} data-testid="input-total" /></div>
              <div className="sm:col-span-2"><Label>Notas</Label><Textarea rows={2} value={form.notas} onChange={(e) => set("notas", e.target.value)} data-testid="input-notas" /></div>
            </div>
          </Card>

          <div className="space-y-3">
            <Card className="p-5">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3">Clasificación y pago</h3>
              <div className="space-y-3">
                <div>
                  <Label>Categoría</Label>
                  <Select value={form.categoria} onValueChange={(v) => set("categoria", v)}>
                    <SelectTrigger data-testid="select-categoria"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {CATEGORIAS.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center justify-between gap-3 pt-1">
                  <div>
                    <div className="text-sm font-medium">Pagada</div>
                    <div className="text-xs text-muted-foreground">Marca cuando se cobre por el banco</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => set("pagada", form.pagada ? 0 : 1)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${form.pagada ? "bg-emerald-700 text-white border-emerald-800" : "bg-card hover-elevate"}`}
                    data-testid="button-toggle-pagada"
                  >
                    {form.pagada ? "Pagada" : "Pendiente"}
                  </button>
                </div>
                <Button variant="outline" className="w-full" onClick={() => guardar("pagada")} data-testid="button-marcar-pagada">Marcar como pagada</Button>
              </div>
            </Card>

            <Card className="p-5">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3">Cotejo</h3>
              {data.conciliaciones && data.conciliaciones.length > 0 ? (
                <div className="space-y-2">
                  {data.conciliaciones.map((c) => (
                    <div key={c.id} className="text-xs border border-border rounded-md p-2 flex items-center justify-between" data-testid={`conciliacion-${c.id}`}>
                      <div>
                        <div className="font-medium">Albarán #{c.albaran_id}</div>
                        <div className="text-muted-foreground">{c.estado}{c.diferencia_total != null ? ` · dif ${c.diferencia_total.toFixed(2)} €` : ""}{c.num_discrepancias > 0 ? ` · ${c.num_discrepancias} discrepancias` : ""}</div>
                      </div>
                      <Link href={`/albaran/${c.albaran_id}`}><a className="text-primary"><ExternalLink className="w-3.5 h-3.5" /></a></Link>
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground mb-2">Sin albarán vinculado.</p>
                  <Link href="/facturas/cotejo"><Button variant="outline" size="sm" className="w-full" data-testid="button-ir-cotejo">Cotejar manualmente</Button></Link>
                </>
              )}
            </Card>

            <Card className="p-5 border-rose-200 dark:border-rose-900/50">
              <h3 className="text-sm font-semibold text-rose-700 dark:text-rose-400 mb-2">Zona peligrosa</h3>
              <Button variant="outline" size="sm" className="w-full text-rose-700 dark:text-rose-400" onClick={borrar} data-testid="button-borrar-factura">
                <Trash2 className="w-4 h-4 mr-2" />Borrar factura
              </Button>
            </Card>
          </div>
        </div>

        {/* Líneas */}
        <div className="mt-6">
          <h3 className="text-sm font-semibold mb-3 text-muted-foreground uppercase tracking-wider flex items-center gap-2"><FileText className="w-4 h-4" />Líneas ({lineas.length})</h3>
          <Card className="overflow-hidden">
            {lineas.length === 0 && <div className="p-6 text-sm text-muted-foreground text-center">Sin líneas extraídas.</div>}
            {lineas.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="text-left px-3 py-2.5 font-medium">Descripción</th>
                      <th className="text-left px-3 py-2.5 font-medium">Código</th>
                      <th className="text-right px-3 py-2.5 font-medium">Cant.</th>
                      <th className="text-left px-3 py-2.5 font-medium">Ud.</th>
                      <th className="text-right px-3 py-2.5 font-medium">P. unit.</th>
                      <th className="text-right px-3 py-2.5 font-medium">Base</th>
                      <th className="text-right px-3 py-2.5 font-medium">%IVA</th>
                      <th className="text-right px-3 py-2.5 font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lineas.map((l, idx) => (
                      <tr key={l.id ?? idx} className="border-t border-border" data-testid={`row-linea-${idx}`}>
                        <td className="px-2 py-1.5"><Input className="h-8" value={l.descripcion} onChange={(e) => setLinea(idx, "descripcion", e.target.value)} /></td>
                        <td className="px-2 py-1.5"><Input className="h-8 font-mono text-xs" value={l.codigo_proveedor || ""} onChange={(e) => setLinea(idx, "codigo_proveedor", e.target.value)} /></td>
                        <td className="px-2 py-1.5 w-20"><Input className="h-8 text-right" type="number" step="0.01" value={l.cantidad ?? ""} onChange={(e) => setLinea(idx, "cantidad", e.target.value === "" ? null : Number(e.target.value))} /></td>
                        <td className="px-2 py-1.5 w-20"><Input className="h-8" value={l.unidad || ""} onChange={(e) => setLinea(idx, "unidad", e.target.value)} /></td>
                        <td className="px-2 py-1.5 w-24"><Input className="h-8 text-right" type="number" step="0.01" value={l.precio_unitario ?? ""} onChange={(e) => setLinea(idx, "precio_unitario", e.target.value === "" ? null : Number(e.target.value))} /></td>
                        <td className="px-2 py-1.5 w-24"><Input className="h-8 text-right" type="number" step="0.01" value={l.base ?? ""} onChange={(e) => setLinea(idx, "base", e.target.value === "" ? null : Number(e.target.value))} /></td>
                        <td className="px-2 py-1.5 w-16"><Input className="h-8 text-right" type="number" step="0.01" value={l.iva_porc ?? ""} onChange={(e) => setLinea(idx, "iva_porc", e.target.value === "" ? null : Number(e.target.value))} /></td>
                        <td className="px-2 py-1.5 w-24"><Input className="h-8 text-right font-medium" type="number" step="0.01" value={l.total ?? ""} onChange={(e) => setLinea(idx, "total", e.target.value === "" ? null : Number(e.target.value))} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      </PageBody>
    </>
  );
}
