import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader, PageBody } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, Factura } from "@/lib/api";
import { Link } from "wouter";
import { toast } from "sonner";
import { Download, Check, Calendar, FileText, Lock, AlertTriangle } from "lucide-react";
import { EstadoFacturaBadge } from "@/components/FacturaBadges";

interface ResumenCierre {
  anio: number; mes: number; num: number; total_base: number; total_iva: number; total: number;
  facturas: Factura[];
  cierre: { id: number; estado: string; fecha_cierre: number | null; carpeta_dossier: string | null } | null;
}

export default function CierreMensual() {
  const qc = useQueryClient();
  const hoy = new Date();
  // Por defecto, mes actual
  const [mes, setMes] = useState<string>(hoy.toISOString().slice(0, 7));
  const [y, m] = mes.split("-").map(Number);

  const { data, isLoading, refetch } = useQuery<ResumenCierre>({
    queryKey: [`/api/cierres/${y}/${m}/resumen`],
    enabled: !!y && !!m,
  });

  async function preparar() {
    try {
      await api.post(`/api/cierres/${y}/${m}/preparar`);
      toast.success("Cierre preparado");
      refetch();
      qc.invalidateQueries({ queryKey: ["/api/facturas/dashboard"] });
    } catch (e: any) { toast.error(e.message); }
  }

  async function descargarZip() {
    try {
      const res = await fetch(api.fileUrl(`/api/cierres/${y}/${m}/zip`), { credentials: "include" });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || "Error descargando ZIP");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Dossier_facturas_${mes}.zip`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Dossier descargado");
    } catch (e: any) { toast.error(e.message); }
  }

  // Posibles avisos
  const sinFecha = data?.facturas.filter((f) => !f.fecha_emision).length || 0;
  const porRevisar = data?.facturas.filter((f) => f.estado === "por_revisar" || f.estado === "procesando").length || 0;

  return (
    <>
      <PageHeader
        title="Cierre mensual"
        description="Cierra el mes y descarga el dossier completo para tu gestor"
        breadcrumb={[{ label: "Inicio", href: "/" }, { label: "Facturas", href: "/facturas" }, { label: "Cierre" }]}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={preparar} disabled={!data || data.num === 0} data-testid="button-preparar">
              <Lock className="w-4 h-4 mr-2" />Preparar cierre
            </Button>
            <Button onClick={descargarZip} disabled={!data || data.num === 0} data-testid="button-descargar-zip">
              <Download className="w-4 h-4 mr-2" />Descargar dossier ZIP
            </Button>
          </div>
        }
      />
      <PageBody>
        <Card className="p-4 mb-4 max-w-md">
          <Label className="text-xs uppercase tracking-wide text-muted-foreground flex items-center gap-1.5 mb-1.5"><Calendar className="w-3.5 h-3.5" />Mes a cerrar</Label>
          <Input type="month" value={mes} onChange={(e) => setMes(e.target.value)} data-testid="input-mes-cierre" />
        </Card>

        {isLoading && <Card className="p-6 text-sm text-muted-foreground">Cargando…</Card>}

        {data && (
          <>
            {data.cierre?.estado === "cerrado" && (
              <Card className="p-3 mb-4 bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <div className="text-sm text-emerald-900 dark:text-emerald-200">
                  <strong>Cierre preparado</strong> · {data.cierre.fecha_cierre ? new Date(data.cierre.fecha_cierre).toLocaleString("es-ES") : ""} · Carpeta: <span className="font-mono text-xs">{data.cierre.carpeta_dossier}</span>
                </div>
              </Card>
            )}

            {(sinFecha > 0 || porRevisar > 0) && (
              <Card className="p-3 mb-4 bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 mt-0.5" />
                  <div className="text-sm text-amber-900 dark:text-amber-200">
                    <strong>Avisos antes de cerrar</strong>
                    <ul className="text-xs mt-1 space-y-0.5">
                      {sinFecha > 0 && <li>· {sinFecha} factura(s) sin fecha de emisión</li>}
                      {porRevisar > 0 && <li>· {porRevisar} factura(s) por revisar o procesando</li>}
                    </ul>
                  </div>
                </div>
              </Card>
            )}

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
              <Card className="p-4"><div className="text-xs text-muted-foreground uppercase tracking-wide">Nº facturas</div><div className="text-2xl font-bold tracking-tight" data-testid="stat-num">{data.num}</div></Card>
              <Card className="p-4"><div className="text-xs text-muted-foreground uppercase tracking-wide">Base imponible</div><div className="text-2xl font-bold tracking-tight" data-testid="stat-base">{data.total_base.toFixed(2)} €</div></Card>
              <Card className="p-4"><div className="text-xs text-muted-foreground uppercase tracking-wide">IVA</div><div className="text-2xl font-bold tracking-tight" data-testid="stat-iva">{data.total_iva.toFixed(2)} €</div></Card>
              <Card className="p-4"><div className="text-xs text-muted-foreground uppercase tracking-wide">Total</div><div className="text-2xl font-bold tracking-tight" data-testid="stat-total">{data.total.toFixed(2)} €</div></Card>
            </div>

            <h3 className="text-sm font-semibold mb-3 text-muted-foreground uppercase tracking-wider flex items-center gap-2"><FileText className="w-4 h-4" />Facturas del mes</h3>
            <Card className="overflow-hidden">
              {data.facturas.length === 0 && <div className="p-8 text-center text-sm text-muted-foreground">Sin facturas en {mes}.</div>}
              {data.facturas.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="text-left px-3 py-2.5 font-medium">Fecha</th>
                        <th className="text-left px-3 py-2.5 font-medium">Proveedor</th>
                        <th className="text-left px-3 py-2.5 font-medium">NIF</th>
                        <th className="text-left px-3 py-2.5 font-medium">Nº</th>
                        <th className="text-right px-3 py-2.5 font-medium">Base</th>
                        <th className="text-right px-3 py-2.5 font-medium">IVA</th>
                        <th className="text-right px-3 py-2.5 font-medium">Total</th>
                        <th className="text-left px-3 py-2.5 font-medium">Estado</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.facturas.map((f) => (
                        <tr key={f.id} className="border-t border-border" data-testid={`row-cierre-${f.id}`}>
                          <td className="px-3 py-2.5 text-muted-foreground whitespace-nowrap">{f.fecha_emision || "—"}</td>
                          <td className="px-3 py-2.5 max-w-xs truncate">{f.proveedor || "—"}</td>
                          <td className="px-3 py-2.5 font-mono text-xs text-muted-foreground">{f.nif_proveedor || "—"}</td>
                          <td className="px-3 py-2.5 font-mono text-xs">{f.numero || "—"}</td>
                          <td className="px-3 py-2.5 text-right">{f.base_imponible != null ? `${f.base_imponible.toFixed(2)} €` : "—"}</td>
                          <td className="px-3 py-2.5 text-right text-muted-foreground">{f.iva_importe != null ? `${f.iva_importe.toFixed(2)} €` : "—"}</td>
                          <td className="px-3 py-2.5 text-right font-medium">{f.total != null ? `${f.total.toFixed(2)} €` : "—"}</td>
                          <td className="px-3 py-2.5"><EstadoFacturaBadge estado={f.estado} /></td>
                          <td className="px-3 py-2.5 text-right"><Link href={`/facturas/${f.id}`}><a className="text-primary text-xs hover:underline">Ver →</a></Link></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card className="p-5 mt-6 bg-muted/30">
              <h3 className="text-sm font-semibold mb-2">¿Qué incluye el dossier?</h3>
              <ul className="text-xs text-muted-foreground space-y-1">
                <li>· <strong>Libro de facturas</strong> en Excel con base, IVA y totales</li>
                <li>· <strong>PDFs renombrados</strong> como <span className="font-mono">YYYY-MM-DD_Proveedor_NumFactura.pdf</span></li>
                <li>· <strong>README</strong> con resumen del mes y datos del establecimiento</li>
              </ul>
            </Card>
          </>
        )}
      </PageBody>
    </>
  );
}
