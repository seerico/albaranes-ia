import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { PageHeader, PageBody } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { api, FacturaDashboard } from "@/lib/api";
import { Receipt, FileUp, Mail, Cloud, AlertCircle, Link as LinkIcon, FileText, CheckCircle2 } from "lucide-react";
import { EstadoFacturaBadge, OrigenIcon } from "@/components/FacturaBadges";
import { toast } from "sonner";
import { motion } from "framer-motion";

export default function FacturasDashboard() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery<FacturaDashboard>({ queryKey: ["/api/facturas/dashboard"] });
  const { data: cfg } = useQuery<Record<string, string>>({ queryKey: ["/api/config"] });

  async function syncHotmail() {
    if (cfg?.integracion_hotmail_conectado !== "1") { toast.error("Hotmail no conectado. Ve a Configuración."); return; }
    try {
      const r = await api.post<{ creadas: number[]; num: number }>("/api/integraciones/hotmail/sync");
      toast.success(`Hotmail: ${r.num} facturas nuevas`);
      qc.invalidateQueries({ queryKey: ["/api/facturas/dashboard"] });
      qc.invalidateQueries({ queryKey: ["/api/facturas"] });
    } catch (e: any) { toast.error(e.message); }
  }
  async function syncDropbox() {
    if (cfg?.integracion_dropbox_conectado !== "1") { toast.error("Dropbox no conectado. Ve a Configuración."); return; }
    try {
      const r = await api.post<{ creadas: number[]; num: number }>("/api/integraciones/dropbox/sync");
      toast.success(`Dropbox: ${r.num} facturas nuevas`);
      qc.invalidateQueries({ queryKey: ["/api/facturas/dashboard"] });
      qc.invalidateQueries({ queryKey: ["/api/facturas"] });
    } catch (e: any) { toast.error(e.message); }
  }
  async function autoConciliar() {
    try {
      const r = await api.post<{ creadas: number; ya_existian: number }>("/api/conciliaciones/auto");
      toast.success(`Cotejo: ${r.creadas} propuestas nuevas`);
      qc.invalidateQueries({ queryKey: ["/api/facturas/dashboard"] });
    } catch (e: any) { toast.error(e.message); }
  }

  const cards = [
    { label: "Total facturado mes", value: data ? `${data.total_mes.toFixed(2)} €` : "—", icon: Receipt, color: "text-emerald-600", href: "/facturas/bandeja" },
    { label: "Nº facturas mes", value: data?.num_mes ?? "—", icon: FileText, color: "text-blue-600", href: "/facturas/bandeja" },
    { label: "Por revisar", value: data?.por_revisar ?? "—", icon: AlertCircle, color: "text-amber-600", href: "/facturas/bandeja?estado=por_revisar", badge: (data?.por_revisar || 0) > 0 },
    { label: "Sin albarán", value: data?.sin_albaran ?? "—", icon: LinkIcon, color: "text-rose-600", href: "/facturas/cotejo" },
    { label: "Albaranes sin factura", value: data?.albaranes_sin_factura ?? "—", icon: AlertCircle, color: "text-violet-600", href: "/facturas/cotejo" },
  ];

  return (
    <>
      <PageHeader title="Facturas" description="Compras, IVA soportado y cotejo con albaranes" breadcrumb={[{ label: "Inicio", href: "/" }, { label: "Facturas" }]}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Link href="/facturas/nueva"><Button data-testid="button-subir-factura"><FileUp className="w-4 h-4 mr-2" />Subir factura</Button></Link>
            <Link href="/facturas/bandeja"><Button variant="outline" data-testid="button-ver-bandeja">Ver bandeja</Button></Link>
          </div>
        } />
      <PageBody>
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
          {cards.map((c, i) => {
            const Icon = c.icon;
            return (
              <motion.div key={c.label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
                <Link href={c.href}>
                  <a className="block">
                    <Card className="p-4 hover-elevate cursor-pointer relative">
                      <div className="flex items-start justify-between mb-2"><Icon className={`w-5 h-5 ${c.color}`} />{c.badge && <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-rose-500" />}</div>
                      <div className="text-2xl font-bold tracking-tight" data-testid={`stat-${c.label.toLowerCase().replace(/[^a-z]/g, "-")}`}>{isLoading ? <span className="inline-block w-12 h-6 shimmer rounded" /> : c.value}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">{c.label}</div>
                    </Card>
                  </a>
                </Link>
              </motion.div>
            );
          })}
        </div>

        <div className="mt-6 grid lg:grid-cols-3 gap-4">
          <Card className="p-5 lg:col-span-2">
            <div className="flex items-baseline justify-between mb-3">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Resumen del mes</h3>
              <Link href="/facturas/cierre"><a className="text-xs text-primary hover:underline">Preparar cierre →</a></Link>
            </div>
            {data ? (
              <div className="grid grid-cols-3 gap-4">
                <div><div className="text-xs text-muted-foreground">Base imponible</div><div className="text-xl font-bold tracking-tight">{data.base_mes.toFixed(2)} €</div></div>
                <div><div className="text-xs text-muted-foreground">IVA</div><div className="text-xl font-bold tracking-tight">{data.iva_mes.toFixed(2)} €</div></div>
                <div><div className="text-xs text-muted-foreground">Total</div><div className="text-xl font-bold tracking-tight">{data.total_mes.toFixed(2)} €</div></div>
              </div>
            ) : <div className="text-sm text-muted-foreground">Cargando…</div>}
            <div className="text-xs text-muted-foreground mt-3">Mes en curso: {data?.mes || ""}</div>
          </Card>
          <Card className="p-5">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3">Sincronización</h3>
            <div className="space-y-2">
              <Button variant="outline" className="w-full justify-start" onClick={syncHotmail} data-testid="button-sync-hotmail"><Mail className="w-4 h-4 mr-2" />Sincronizar Hotmail</Button>
              <Button variant="outline" className="w-full justify-start" onClick={syncDropbox} data-testid="button-sync-dropbox"><Cloud className="w-4 h-4 mr-2" />Sincronizar Dropbox</Button>
              <Button variant="outline" className="w-full justify-start" onClick={autoConciliar} data-testid="button-auto-conciliar"><LinkIcon className="w-4 h-4 mr-2" />Cotejar automáticamente</Button>
            </div>
            <div className="text-xs text-muted-foreground mt-3">
              {cfg?.integracion_hotmail_conectado === "1" ? <span className="inline-flex items-center gap-1 text-emerald-600"><CheckCircle2 className="w-3 h-3" />Hotmail conectado</span> : <span>Hotmail no conectado</span>}
              {" · "}
              {cfg?.integracion_dropbox_conectado === "1" ? <span className="inline-flex items-center gap-1 text-emerald-600"><CheckCircle2 className="w-3 h-3" />Dropbox conectado</span> : <span>Dropbox no conectado</span>}
            </div>
          </Card>
        </div>

        <div className="mt-8">
          <h3 className="text-sm font-semibold mb-3 text-muted-foreground uppercase tracking-wider">Últimas facturas</h3>
          <Card className="overflow-hidden">
            {(!data || data.ultimas.length === 0) && <div className="p-6 text-sm text-muted-foreground text-center">Aún no hay facturas. <Link href="/facturas/nueva"><a className="text-primary underline">Sube la primera</a></Link>.</div>}
            {data && data.ultimas.length > 0 && (
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr><th className="text-left px-4 py-2.5 font-medium">Fecha</th><th className="text-left px-4 py-2.5 font-medium">Proveedor</th><th className="text-left px-4 py-2.5 font-medium">Nº</th><th className="text-right px-4 py-2.5 font-medium">Total</th><th className="text-left px-4 py-2.5 font-medium">Estado</th><th className="text-left px-4 py-2.5 font-medium">Origen</th><th></th></tr>
                </thead>
                <tbody>
                  {data.ultimas.map((f) => (
                    <tr key={f.id} className="border-t border-border" data-testid={`row-factura-${f.id}`}>
                      <td className="px-4 py-2.5 text-muted-foreground">{f.fecha_emision || "—"}</td>
                      <td className="px-4 py-2.5">{f.proveedor || "—"}</td>
                      <td className="px-4 py-2.5 font-mono text-xs">{f.numero || "—"}</td>
                      <td className="px-4 py-2.5 text-right font-medium">{f.total != null ? `${f.total.toFixed(2)} €` : "—"}</td>
                      <td className="px-4 py-2.5"><EstadoFacturaBadge estado={f.estado} /></td>
                      <td className="px-4 py-2.5"><OrigenIcon origen={f.origen} /></td>
                      <td className="px-4 py-2.5 text-right"><Link href={`/facturas/${f.id}`}><a className="text-primary text-xs hover:underline" data-testid={`link-ver-factura-${f.id}`}>Ver →</a></Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
      </PageBody>
    </>
  );
}
