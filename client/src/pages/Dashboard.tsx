import { useQuery } from "@tanstack/react-query";
import { Stats, TIPOS, TipoProducto } from "@/lib/api";
import { PageHeader, PageBody } from "@/components/PageHeader";
import { Link } from "wouter";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { motion } from "framer-motion";
import { FileUp, Package, BarChart3, FileClock, X, Camera, Check, Download, Utensils, TrendingUp, TrendingDown, Minus, Receipt, AlertCircle } from "lucide-react";

// Banner de bienvenida en memoria (no persistente entre recargas en iframe)
let welcomeDismissedInMemory = false;

export default function Dashboard() {
  const { data, isLoading } = useQuery<Stats>({ queryKey: ["/api/stats"] });
  const { data: cfg } = useQuery<Record<string, string>>({ queryKey: ["/api/config"] });
  const [showWelcome, setShowWelcome] = useState(!welcomeDismissedInMemory);

  function dismiss() {
    setShowWelcome(false);
    welcomeDismissedInMemory = true;
  }

  const cards = [
    { label: "Productos en catálogo", value: data?.productos ?? "—", icon: Package, href: "/catalogo", color: "text-blue-600" },
    { label: "Albaranes totales", value: data?.albaranes ?? "—", icon: FileClock, href: "/historico", color: "text-emerald-600" },
    { label: "Pendientes de revisar", value: data?.pendientes ?? "—", icon: FileUp, href: "/historico?estado=pendiente", color: "text-amber-600" },
    { label: "Mapeos aprendidos", value: data?.mapeos ?? "—", icon: BarChart3, href: "/mapeos", color: "text-rose-600" },
  ];

  return (
    <>
      <PageHeader
        title={`Hola${cfg?.nombre_bar ? ", " + cfg.nombre_bar : ""}`}
        description="Resumen de tu actividad"
        breadcrumb={[{ label: "Inicio" }]}
        actions={<Link href="/nuevo"><Button data-testid="button-nuevo-cta"><FileUp className="w-4 h-4 mr-2" />Nuevo albarán</Button></Link>}
      />
      <PageBody>
        {showWelcome && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
            className="mb-6 rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/30 dark:border-amber-900 p-5 relative">
            <button onClick={dismiss} className="absolute top-3 right-3 p-1.5 rounded-md hover-elevate" aria-label="Cerrar" data-testid="button-cerrar-bienvenida">
              <X className="w-4 h-4" />
            </button>
            <div className="font-semibold text-amber-900 dark:text-amber-200 mb-1">Bienvenido a Albaranes IA</div>
            <p className="text-sm text-amber-900/80 dark:text-amber-300/80 mb-3">Tres pasos para procesar un albarán:</p>
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="flex gap-3 items-start"><div className="w-8 h-8 rounded-md bg-amber-200 dark:bg-amber-900 grid place-items-center text-amber-900 dark:text-amber-200"><Camera className="w-4 h-4" /></div><div><div className="font-medium text-sm">1. Sube una foto</div><div className="text-xs text-muted-foreground">Desde el móvil o un PDF.</div></div></div>
              <div className="flex gap-3 items-start"><div className="w-8 h-8 rounded-md bg-amber-200 dark:bg-amber-900 grid place-items-center text-amber-900 dark:text-amber-200"><Check className="w-4 h-4" /></div><div><div className="font-medium text-sm">2. Confirma productos</div><div className="text-xs text-muted-foreground">Cada confirmación se aprende.</div></div></div>
              <div className="flex gap-3 items-start"><div className="w-8 h-8 rounded-md bg-amber-200 dark:bg-amber-900 grid place-items-center text-amber-900 dark:text-amber-200"><Download className="w-4 h-4" /></div><div><div className="font-medium text-sm">3. Genera CSV para Ágora</div><div className="text-xs text-muted-foreground">Listo para importar.</div></div></div>
            </div>
          </motion.div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {cards.map((c, i) => {
            const Icon = c.icon;
            return (
              <motion.div key={c.label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
                <Link href={c.href}>
                  <a className="block">
                    <Card className="p-4 hover-elevate cursor-pointer">
                      <div className="flex items-start justify-between mb-2"><Icon className={`w-5 h-5 ${c.color}`} /></div>
                      <div className="text-2xl font-bold tracking-tight" data-testid={`stat-${c.label.toLowerCase().replace(/[^a-z]/g, "-")}`}>{isLoading ? <span className="inline-block w-12 h-6 shimmer rounded" /> : c.value}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">{c.label}</div>
                    </Card>
                  </a>
                </Link>
              </motion.div>
            );
          })}
        </div>

        <div className="mt-6 grid sm:grid-cols-2 gap-3">
          <TapaCortesiaWidget tapaMes={data?.tapa_cortesia_mes ?? 0} tapaAnterior={data?.tapa_cortesia_mes_anterior ?? 0} loading={isLoading} />
          <FacturasMesWidget />
        </div>

        <div className="mt-8">
          <h3 className="text-sm font-semibold mb-3 text-muted-foreground uppercase tracking-wider">Gasto del mes por tipo</h3>
          <Card className="p-5">
            {(!data || data.gasto_mes_total === 0) ? (
              <div className="text-sm text-muted-foreground text-center py-6">Procesa más albaranes para ver el desglose</div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-baseline justify-between mb-2">
                  <div className="text-xs text-muted-foreground uppercase tracking-wide">Total mes</div>
                  <div className="text-2xl font-bold tracking-tight" data-testid="text-gasto-mes-total">{data.gasto_mes_total.toFixed(2)} €</div>
                </div>
                {TIPOS.map((t) => {
                  const v = data.gasto_mes_por_tipo[t.id as TipoProducto] || 0;
                  if (v === 0) return null;
                  const pct = data.gasto_mes_total > 0 ? (v / data.gasto_mes_total) * 100 : 0;
                  const barClass = t.id === "reventa" ? "bg-blue-400" : t.id === "materia_prima" ? "bg-rose-400" : t.id === "suministro" ? "bg-emerald-400" : t.id === "mantenimiento" ? "bg-amber-400" : "bg-slate-400";
                  return (
                    <div key={t.id} data-testid={`gasto-tipo-${t.id}`}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <div className="flex items-center gap-1.5"><span>{t.emoji}</span><span className="font-medium">{t.label}</span></div>
                        <div className="font-mono text-muted-foreground">{v.toFixed(2)} € · {pct.toFixed(0)}%</div>
                      </div>
                      <div className="h-2 rounded-full bg-muted overflow-hidden"><div className={`h-full ${barClass} transition-all`} style={{ width: `${pct}%` }} /></div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        <div className="mt-8">
          <h3 className="text-sm font-semibold mb-3 text-muted-foreground uppercase tracking-wider">Últimos albaranes</h3>
          <Card className="overflow-hidden">
            {(!data || data.ultimos.length === 0) && <div className="p-6 text-sm text-muted-foreground text-center">Sin albaranes aún. <Link href="/nuevo"><a className="text-primary underline">Sube el primero</a></Link>.</div>}
            {data && data.ultimos.length > 0 && (
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr><th className="text-left px-4 py-2.5 font-medium">Proveedor</th><th className="text-left px-4 py-2.5 font-medium">Fecha</th><th className="text-right px-4 py-2.5 font-medium">Total</th><th className="text-left px-4 py-2.5 font-medium">Estado</th><th></th></tr>
                </thead>
                <tbody>
                  {data.ultimos.map((u) => (
                    <tr key={u.id} className="border-t border-border">
                      <td className="px-4 py-2.5">{u.proveedor || "—"}</td>
                      <td className="px-4 py-2.5 text-muted-foreground">{u.fecha || "—"}</td>
                      <td className="px-4 py-2.5 text-right font-medium">{u.total != null ? `${u.total.toFixed(2)} €` : "—"}</td>
                      <td className="px-4 py-2.5"><EstadoBadge estado={u.estado} /></td>
                      <td className="px-4 py-2.5 text-right"><Link href={`/albaran/${u.id}`}><a className="text-primary text-xs hover:underline" data-testid={`link-ver-albaran-${u.id}`}>Ver →</a></Link></td>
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

function FacturasMesWidget() {
  const { data } = useQuery<{ total_mes: number; num_mes: number; por_revisar: number; mes: string }>({ queryKey: ["/api/facturas/dashboard"] });
  const porRevisar = data?.por_revisar ?? 0;
  return (
    <Link href="/facturas">
      <a className="block">
        <Card className="p-4 hover-elevate cursor-pointer" data-testid="card-facturas-widget">
          <div className="flex items-center gap-4">
            <div className="w-11 h-11 rounded-lg bg-blue-50 dark:bg-blue-950/40 grid place-items-center text-blue-700 dark:text-blue-300 shrink-0">
              <Receipt className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs text-muted-foreground uppercase tracking-wide font-medium">Facturas del mes</div>
              <div className="text-2xl font-bold tracking-tight" data-testid="text-facturas-mes">
                {data ? `${data.total_mes.toFixed(2)} €` : <span className="inline-block w-20 h-7 shimmer rounded" />}
              </div>
            </div>
            <div className="text-xs text-muted-foreground shrink-0">
              <div>{data?.num_mes ?? 0} fact.</div>
              {porRevisar > 0 && (
                <div className="flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium mt-0.5"><AlertCircle className="w-3 h-3" />{porRevisar} por revisar</div>
              )}
            </div>
          </div>
        </Card>
      </a>
    </Link>
  );
}

function TapaCortesiaWidget({ tapaMes, tapaAnterior, loading }: { tapaMes: number; tapaAnterior: number; loading: boolean }) {
  const diff = tapaMes - tapaAnterior;
  const pct = tapaAnterior > 0 ? (diff / tapaAnterior) * 100 : (tapaMes > 0 ? 100 : 0);
  const subiendo = diff > 0.01;
  const bajando = diff < -0.01;
  const Icon = subiendo ? TrendingUp : bajando ? TrendingDown : Minus;
  const color = subiendo ? "text-rose-600" : bajando ? "text-emerald-600" : "text-muted-foreground";
  return (
    <Link href="/tapa-cortesia">
      <a className="block">
        <Card className="p-4 hover-elevate cursor-pointer" data-testid="card-tapa-cortesia-widget">
          <div className="flex items-center gap-4">
            <div className="w-11 h-11 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 grid place-items-center text-emerald-700 dark:text-emerald-300 shrink-0">
              <Utensils className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs text-muted-foreground uppercase tracking-wide font-medium">Tapa cortesía este mes</div>
              <div className="text-2xl font-bold tracking-tight" data-testid="text-tapa-cortesia-mes">
                {loading ? <span className="inline-block w-20 h-7 shimmer rounded" /> : `${tapaMes.toFixed(2)} €`}
              </div>
            </div>
            <div className={`flex items-center gap-1 text-xs font-medium ${color} shrink-0`}>
              <Icon className="w-4 h-4" />
              <span>{Math.abs(pct).toFixed(0)}% vs mes anterior</span>
            </div>
          </div>
        </Card>
      </a>
    </Link>
  );
}

export function EstadoBadge({ estado }: { estado: string }) {
  const map: Record<string, { c: string; l: string }> = {
    procesando: { c: "badge-procesando", l: "Procesando" },
    pendiente: { c: "badge-pendiente", l: "Pendiente" },
    listo: { c: "badge-listo", l: "Listo" },
    enviado: { c: "badge-enviado", l: "Enviado" },
  };
  const m = map[estado] || { c: "badge-pendiente", l: estado };
  return <span className={`inline-flex items-center text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full border ${m.c}`}>{m.l}</span>;
}
