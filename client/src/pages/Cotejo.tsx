import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader, PageBody } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, Factura, Albaran, ConciliacionListado } from "@/lib/api";
import { Link } from "wouter";
import { Link as LinkIcon, Check, X, Sparkles, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

export default function Cotejo() {
  const qc = useQueryClient();
  const { data: propuestas, isLoading: loadingProp } = useQuery<ConciliacionListado[]>({ queryKey: ["/api/conciliaciones?estado=propuesta"] });
  const { data: confirmadas } = useQuery<ConciliacionListado[]>({ queryKey: ["/api/conciliaciones?estado=confirmada"] });
  const { data: facturasSinAlb } = useQuery<Factura[]>({ queryKey: ["/api/facturas/sin-albaran"] });
  const { data: albaranesSinFact } = useQuery<Albaran[]>({ queryKey: ["/api/albaranes/sin-factura"] });

  async function autoConciliar() {
    try {
      const r = await api.post<{ creadas: number; ya_existian: number }>("/api/conciliaciones/auto");
      toast.success(`${r.creadas} propuestas nuevas (${r.ya_existian} ya existían)`);
      qc.invalidateQueries({ queryKey: ["/api/conciliaciones?estado=propuesta"] });
      qc.invalidateQueries({ queryKey: ["/api/facturas/sin-albaran"] });
      qc.invalidateQueries({ queryKey: ["/api/albaranes/sin-factura"] });
      qc.invalidateQueries({ queryKey: ["/api/facturas/dashboard"] });
    } catch (e: any) { toast.error(e.message); }
  }

  async function confirmar(id: number) {
    try {
      await api.post(`/api/conciliaciones/${id}/confirmar`);
      toast.success("Cotejo confirmado");
      qc.invalidateQueries({ queryKey: ["/api/conciliaciones?estado=propuesta"] });
      qc.invalidateQueries({ queryKey: ["/api/conciliaciones?estado=confirmada"] });
      qc.invalidateQueries({ queryKey: ["/api/facturas/dashboard"] });
    } catch (e: any) { toast.error(e.message); }
  }

  async function descartar(id: number) {
    try {
      await api.post(`/api/conciliaciones/${id}/descartar`);
      toast("Propuesta descartada");
      qc.invalidateQueries({ queryKey: ["/api/conciliaciones?estado=propuesta"] });
    } catch (e: any) { toast.error(e.message); }
  }

  return (
    <>
      <PageHeader
        title="Cotejo factura ↔ albarán"
        description="Empareja cada factura con su albarán. Detectamos diferencias de importes, fechas y líneas."
        breadcrumb={[{ label: "Inicio", href: "/" }, { label: "Facturas", href: "/facturas" }, { label: "Cotejo" }]}
        actions={<Button onClick={autoConciliar} data-testid="button-auto-conciliar"><Sparkles className="w-4 h-4 mr-2" />Cotejar automáticamente</Button>}
      />
      <PageBody>
        <Tabs defaultValue="propuestas">
          <TabsList>
            <TabsTrigger value="propuestas" data-testid="tab-propuestas">Propuestas {propuestas && propuestas.length > 0 ? `(${propuestas.length})` : ""}</TabsTrigger>
            <TabsTrigger value="manual" data-testid="tab-manual">Manual</TabsTrigger>
            <TabsTrigger value="confirmadas" data-testid="tab-confirmadas">Confirmadas {confirmadas && confirmadas.length > 0 ? `(${confirmadas.length})` : ""}</TabsTrigger>
          </TabsList>

          <TabsContent value="propuestas" className="mt-4">
            {loadingProp && <Card className="p-6 text-sm text-muted-foreground">Cargando…</Card>}
            {!loadingProp && propuestas && propuestas.length === 0 && (
              <Card className="p-8 text-center text-sm text-muted-foreground">
                Sin propuestas. Pulsa <strong>Cotejar automáticamente</strong> para generar emparejamientos.
              </Card>
            )}
            {propuestas && propuestas.length > 0 && (
              <div className="space-y-3">
                {propuestas.map((p) => <PropuestaCard key={p.id} p={p} onConfirmar={() => confirmar(p.id)} onDescartar={() => descartar(p.id)} />)}
              </div>
            )}
          </TabsContent>

          <TabsContent value="manual" className="mt-4">
            <CotejoManual facturas={facturasSinAlb || []} albaranes={albaranesSinFact || []} onCreated={() => {
              qc.invalidateQueries({ queryKey: ["/api/conciliaciones?estado=propuesta"] });
              qc.invalidateQueries({ queryKey: ["/api/facturas/sin-albaran"] });
              qc.invalidateQueries({ queryKey: ["/api/albaranes/sin-factura"] });
            }} />
          </TabsContent>

          <TabsContent value="confirmadas" className="mt-4">
            {confirmadas && confirmadas.length === 0 && <Card className="p-8 text-center text-sm text-muted-foreground">Aún no hay cotejos confirmados.</Card>}
            {confirmadas && confirmadas.length > 0 && (
              <Card className="overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                    <tr><th className="text-left px-3 py-2.5 font-medium">Factura</th><th className="text-left px-3 py-2.5 font-medium">Albarán</th><th className="text-right px-3 py-2.5 font-medium">Diferencia</th><th></th></tr>
                  </thead>
                  <tbody>
                    {confirmadas.map((c) => (
                      <tr key={c.id} className="border-t border-border" data-testid={`row-confirmada-${c.id}`}>
                        <td className="px-3 py-2.5"><div className="font-medium">{c.factura_proveedor}</div><div className="text-xs text-muted-foreground">{c.factura_numero || "—"} · {c.factura_fecha || "—"}</div></td>
                        <td className="px-3 py-2.5"><div className="font-medium">{c.albaran_proveedor || "—"}</div><div className="text-xs text-muted-foreground">{c.albaran_numero || "—"} · {c.albaran_fecha || "—"}</div></td>
                        <td className="px-3 py-2.5 text-right font-medium">{c.diferencia_total != null ? `${c.diferencia_total.toFixed(2)} €` : "—"}</td>
                        <td className="px-3 py-2.5 text-right text-xs">
                          <Link href={`/facturas/${c.factura_id}`}><a className="text-primary hover:underline">Factura →</a></Link>
                          {" · "}
                          <Link href={`/albaran/${c.albaran_id}`}><a className="text-primary hover:underline">Albarán →</a></Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      </PageBody>
    </>
  );
}

function PropuestaCard({ p, onConfirmar, onDescartar }: { p: ConciliacionListado; onConfirmar: () => void; onDescartar: () => void }) {
  const dif = p.diferencia_total ?? 0;
  const difAlerta = Math.abs(dif) >= 5;
  const issues: any[] = p.detalle_json ? safeParse(p.detalle_json) : [];
  return (
    <Card className="p-4" data-testid={`propuesta-${p.id}`}>
      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <div className="text-xs uppercase text-muted-foreground tracking-wide mb-1">Factura</div>
          <Link href={`/facturas/${p.factura_id}`}><a className="font-semibold hover:underline">{p.factura_proveedor || "—"}</a></Link>
          <div className="text-xs text-muted-foreground">Nº {p.factura_numero || "—"} · {p.factura_fecha || "—"}</div>
          <div className="text-lg font-bold tracking-tight mt-1">{p.factura_total != null ? `${p.factura_total.toFixed(2)} €` : "—"}</div>
        </div>
        <div className="md:border-l md:pl-4">
          <div className="text-xs uppercase text-muted-foreground tracking-wide mb-1">Albarán</div>
          <Link href={`/albaran/${p.albaran_id}`}><a className="font-semibold hover:underline">{p.albaran_proveedor || "—"}</a></Link>
          <div className="text-xs text-muted-foreground">Nº {p.albaran_numero || "—"} · {p.albaran_fecha || "—"}</div>
          <div className="text-lg font-bold tracking-tight mt-1">{p.albaran_total != null ? `${p.albaran_total.toFixed(2)} €` : "—"}</div>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3 flex-wrap">
          <div className={`text-sm font-medium ${difAlerta ? "text-rose-700 dark:text-rose-400" : "text-emerald-700 dark:text-emerald-400"}`}>
            Diferencia: {dif.toFixed(2)} €
          </div>
          {p.num_discrepancias > 0 && (
            <div className="inline-flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 px-2 py-1 rounded-md">
              <AlertTriangle className="w-3 h-3" />{p.num_discrepancias} discrepancias
            </div>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={onDescartar} data-testid={`button-descartar-${p.id}`}><X className="w-4 h-4 mr-1.5" />Descartar</Button>
          <Button size="sm" onClick={onConfirmar} data-testid={`button-confirmar-${p.id}`}><Check className="w-4 h-4 mr-1.5" />Confirmar cotejo</Button>
        </div>
      </div>
      {issues.length > 0 && (
        <details className="mt-3 text-xs">
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Ver discrepancias ({issues.length})</summary>
          <ul className="mt-2 space-y-1 pl-4">
            {issues.slice(0, 8).map((it: any, i: number) => <li key={i} className="text-muted-foreground">· {it.mensaje || JSON.stringify(it)}</li>)}
          </ul>
        </details>
      )}
    </Card>
  );
}

function CotejoManual({ facturas, albaranes, onCreated }: { facturas: Factura[]; albaranes: Albaran[]; onCreated: () => void }) {
  const [facturaId, setFacturaId] = useState<string>("");
  const [albaranId, setAlbaranId] = useState<string>("");

  async function crear() {
    if (!facturaId || !albaranId) { toast.error("Elige factura y albarán"); return; }
    try {
      await api.post("/api/conciliaciones", { factura_id: Number(facturaId), albaran_id: Number(albaranId) });
      toast.success("Propuesta de cotejo creada");
      setFacturaId(""); setAlbaranId("");
      onCreated();
    } catch (e: any) { toast.error(e.message); }
  }

  return (
    <div className="grid md:grid-cols-2 gap-4">
      <Card className="p-4">
        <h3 className="text-sm font-semibold mb-3">Crear cotejo manual</h3>
        <div className="space-y-3">
          <div>
            <label className="text-xs text-muted-foreground">Factura sin albarán</label>
            <Select value={facturaId} onValueChange={setFacturaId}>
              <SelectTrigger data-testid="select-factura"><SelectValue placeholder={`${facturas.length} facturas disponibles`} /></SelectTrigger>
              <SelectContent>
                {facturas.map((f) => <SelectItem key={f.id} value={String(f.id)}>{f.proveedor || "?"} · {f.numero || "?"} · {f.fecha_emision || "?"} · {f.total?.toFixed(2) || "0.00"} €</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Albarán sin factura (&gt;7 días)</label>
            <Select value={albaranId} onValueChange={setAlbaranId}>
              <SelectTrigger data-testid="select-albaran"><SelectValue placeholder={`${albaranes.length} albaranes disponibles`} /></SelectTrigger>
              <SelectContent>
                {albaranes.map((a) => <SelectItem key={a.id} value={String(a.id)}>{a.proveedor || "?"} · {a.numero || "?"} · {a.fecha || "?"} · {a.total?.toFixed(2) || "0.00"} €</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={crear} className="w-full" data-testid="button-crear-cotejo"><LinkIcon className="w-4 h-4 mr-2" />Crear cotejo</Button>
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="text-sm font-semibold mb-3">Pendientes</h3>
        <div className="grid grid-cols-2 gap-3 mb-3">
          <div><div className="text-xs text-muted-foreground">Facturas sin albarán</div><div className="text-2xl font-bold tracking-tight" data-testid="text-facturas-sin-albaran">{facturas.length}</div></div>
          <div><div className="text-xs text-muted-foreground">Albaranes sin factura</div><div className="text-2xl font-bold tracking-tight" data-testid="text-albaranes-sin-factura">{albaranes.length}</div></div>
        </div>
        <div className="text-xs text-muted-foreground border-t pt-3">
          Mostramos albaranes con más de 7 días sin factura. El cotejo automático empareja por NIF/proveedor en una ventana de ±15 días, con tolerancia de 5 € o 5%.
        </div>
      </Card>
    </div>
  );
}

function safeParse(s: string) {
  try { return JSON.parse(s); } catch { return []; }
}
