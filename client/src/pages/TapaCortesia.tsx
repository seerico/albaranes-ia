import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { TapaCortesiaStats, api } from "@/lib/api";
import { PageHeader, PageBody } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { TipoBadge } from "@/components/TipoSelector";
import { TrendingUp, TrendingDown, AlertTriangle, Download, Settings, Utensils, CheckCircle2, Sparkles } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";

function formatPct(actual: number, anterior: number): { dir: "up" | "down" | "flat"; pct: number } {
  if (anterior === 0 && actual === 0) return { dir: "flat", pct: 0 };
  if (anterior === 0) return { dir: "up", pct: 100 };
  const pct = ((actual - anterior) / anterior) * 100;
  return { dir: pct > 0.1 ? "up" : pct < -0.1 ? "down" : "flat", pct: Math.abs(pct) };
}

function downloadCsv() {
  // Direct download via anchor (uses cookies, no fetch needed)
  const a = document.createElement("a");
  a.href = api.fileUrl("/api/tapa-cortesia/csv");
  a.click();
}

export default function TapaCortesia() {
  const { data, isLoading } = useQuery<TapaCortesiaStats>({ queryKey: ["/api/tapa-cortesia/stats"] });

  const cmp = data ? formatPct(data.gasto_mes, data.gasto_mes_anterior) : null;
  const cubiertos = data?.cubiertos_mes;
  const costeMedio = data?.coste_medio_por_cubierto;

  return (
    <>
      <PageHeader
        title="Tapa Cortesía"
        description="Control del gasto en tapas que regalas a tus clientes"
        breadcrumb={[{ label: "Inicio", href: "/" }, { label: "Tapa Cortesía" }]}
        actions={
          <Button onClick={downloadCsv} data-testid="button-export-tapa-csv">
            <Download className="w-4 h-4 mr-2" />Exportar informe del mes
          </Button>
        }
      />
      <PageBody>
        {isLoading && <Card className="p-6 text-sm text-muted-foreground">Cargando…</Card>}

        {data && (
          <>
            {/* KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
              <Card className="p-4" data-testid="kpi-gasto-mes">
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1 flex items-center gap-1"><Utensils className="w-3 h-3" />Gasto este mes</div>
                <div className="text-2xl font-bold tracking-tight">{data.gasto_mes.toFixed(2)} €</div>
                {cmp && cmp.dir !== "flat" && (
                  <div className={`mt-1 text-xs font-medium flex items-center gap-1 ${cmp.dir === "up" ? "text-rose-700" : "text-emerald-700"}`}>
                    {cmp.dir === "up" ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                    {cmp.pct.toFixed(0)}% vs mes anterior
                  </div>
                )}
                {cmp && cmp.dir === "flat" && <div className="mt-1 text-xs text-muted-foreground">Sin cambio vs mes anterior</div>}
              </Card>

              <Card className="p-4" data-testid="kpi-gasto-anyo">
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Gasto acumulado año</div>
                <div className="text-2xl font-bold tracking-tight">{data.gasto_anyo.toFixed(2)} €</div>
                <div className="mt-1 text-xs text-muted-foreground">Desde 1 enero</div>
              </Card>

              <Card className="p-4" data-testid="kpi-coste-cubierto">
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Coste medio por cubierto</div>
                {costeMedio != null ? (
                  <>
                    <div className="text-2xl font-bold tracking-tight">{costeMedio.toFixed(2)} €</div>
                    <div className="mt-1 text-xs text-muted-foreground">{cubiertos} cubiertos / mes</div>
                  </>
                ) : (
                  <>
                    <div className="text-2xl font-bold tracking-tight text-muted-foreground">—</div>
                    <Link href="/configuracion"><a className="mt-1 text-xs text-primary hover:underline inline-flex items-center gap-1"><Settings className="w-3 h-3" />Configura nº cubiertos</a></Link>
                  </>
                )}
              </Card>

              <Card className="p-4" data-testid="kpi-productos-marcados">
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Productos en cortesía</div>
                <div className="text-2xl font-bold tracking-tight">{data.productos_marcados}</div>
                <div className="mt-1 text-xs text-muted-foreground">marcados como tapa</div>
              </Card>
            </div>

            {/* Alertas */}
            {data.alertas.length > 0 ? (
              <div className="mb-6 space-y-2">
                {data.alertas.map((a, i) => (
                  <div key={i} className="flex items-start gap-3 p-4 rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-900" data-testid={`alerta-${a.tipo}`}>
                    <AlertTriangle className="w-5 h-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                    <div className="text-sm text-amber-900 dark:text-amber-200">{a.mensaje}</div>
                  </div>
                ))}
              </div>
            ) : data.gasto_mes > 0 && (
              <Card className="mb-6 p-4 flex items-center gap-3 border-emerald-200 bg-emerald-50/50 dark:bg-emerald-950/20" data-testid="alerta-ok">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <div className="text-sm text-emerald-800 dark:text-emerald-300 font-medium">Gasto bajo control. Sin alertas este mes.</div>
              </Card>
            )}

            {/* Tendencia mensual */}
            <h3 className="text-sm font-semibold mb-3 text-muted-foreground uppercase tracking-wider">Tendencia 12 meses</h3>
            <Card className="p-4 mb-6">
              {data.tendencia.every((t) => t.total === 0) ? (
                <div className="text-sm text-muted-foreground text-center py-8">Aún no hay datos suficientes para la tendencia.</div>
              ) : (
                <div className="h-64 -mx-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.tendencia} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                      <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickFormatter={(v) => `${v}€`} />
                      <Tooltip
                        contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 6, fontSize: 12 }}
                        formatter={(v: number) => [`${v.toFixed(2)} €`, "Tapas"]}
                      />
                      <Bar dataKey="total" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            {/* Top productos */}
            <h3 className="text-sm font-semibold mb-3 text-muted-foreground uppercase tracking-wider">Top productos en tapas (este mes)</h3>
            <Card className="overflow-hidden mb-6">
              {data.top.length === 0 && <div className="p-8 text-center text-sm text-muted-foreground">Sin productos en tapas este mes.</div>}
              {data.top.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="text-left px-3 py-2.5 font-medium">Producto</th>
                        <th className="text-left px-3 py-2.5 font-medium">Unidad</th>
                        <th className="text-right px-3 py-2.5 font-medium">Cantidad</th>
                        <th className="text-right px-3 py-2.5 font-medium">Importe</th>
                        <th className="text-left px-3 py-2.5 font-medium w-32">% sobre total</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.top.map((t) => (
                        <tr key={t.id_agora} className="border-t border-border" data-testid={`top-tapa-${t.id_agora}`}>
                          <td className="px-3 py-2.5 font-medium">{t.nombre}</td>
                          <td className="px-3 py-2.5 text-muted-foreground">{t.unidad}</td>
                          <td className="px-3 py-2.5 text-right font-mono">{t.cantidad.toFixed(0)}</td>
                          <td className="px-3 py-2.5 text-right font-medium">{t.importe.toFixed(2)} €</td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden"><div className="h-full bg-primary" style={{ width: `${Math.min(100, t.pct)}%` }} /></div>
                              <span className="text-[11px] text-muted-foreground font-mono w-10 text-right">{t.pct.toFixed(0)}%</span>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <Link href={`/historico?tipo=${t.tipo}`}><a className="text-primary text-xs hover:underline">Ver albaranes →</a></Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            {/* Productos marcados */}
            <h3 className="text-sm font-semibold mb-3 text-muted-foreground uppercase tracking-wider flex items-center justify-between">
              <span>Productos marcados como tapa cortesía</span>
              <Link href="/catalogo"><Button variant="outline" size="sm" data-testid="button-editar-lista-tapas"><Sparkles className="w-3 h-3 mr-1.5" />Editar lista</Button></Link>
            </h3>
            <Card className="p-4">
              {data.productos_tapa.length === 0 ? (
                <div className="text-sm text-muted-foreground text-center py-6">
                  No hay productos marcados como tapa cortesía.
                  Activa el toggle <span className="text-primary">🍴</span> en el Catálogo para los productos que regalas.
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {data.productos_tapa.map((p) => (
                    <div key={p.id_agora} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-card-border bg-muted/30 text-xs" data-testid={`producto-tapa-${p.id_agora}`}>
                      <span className="text-amber-600">🍴</span>
                      <span className="font-medium">{p.nombre}</span>
                      <TipoBadge tipo={p.tipo} />
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </>
        )}
      </PageBody>
    </>
  );
}
