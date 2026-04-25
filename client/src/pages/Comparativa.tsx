import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PageHeader, PageBody } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { TIPOS, TipoProducto } from "@/lib/api";
import { TrendingUp, AlertTriangle, BarChart3 } from "lucide-react";

interface ComparativaItem {
  id_agora: number; nombre: string; unidad: string;
  precios: Array<{ proveedor: string; precio: number; fecha: string }>;
  alertas?: Array<{ proveedor: string; subida_pct: number; antes: number; ahora: number }>;
}

export default function Comparativa() {
  const [tipos, setTipos] = useState<TipoProducto[]>([]);
  const params = new URLSearchParams();
  if (tipos.length > 0) params.set("tipo", tipos.join(","));
  const url = "/api/comparativa" + (params.toString() ? `?${params}` : "");
  const { data, isLoading } = useQuery<ComparativaItem[]>({ queryKey: [url] });

  function toggleTipo(t: TipoProducto) { setTipos((arr) => arr.includes(t) ? arr.filter(x => x !== t) : [...arr, t]); }

  return (
    <>
      <PageHeader title="Comparativa de precios" description="Productos comprados a varios proveedores" breadcrumb={[{ label: "Inicio", href: "/" }, { label: "Comparativa" }]} />
      <PageBody>
        <div className="flex flex-wrap gap-1.5 mb-4 items-center">
          <span className="text-xs text-muted-foreground mr-1">Tipo:</span>
          {TIPOS.map((t) => (
            <button key={t.id} onClick={() => toggleTipo(t.id)} className={`text-[11px] font-medium px-2.5 py-1 rounded-full border transition-colors flex items-center gap-1 ${tipos.includes(t.id) ? "bg-primary text-primary-foreground border-primary" : "bg-card hover-elevate"}`} data-testid={`comp-tipo-${t.id}`}>
              <span>{t.emoji}</span>{t.label}
            </button>
          ))}
          {tipos.length > 0 && <button onClick={() => setTipos([])} className="text-[11px] px-2.5 py-1 rounded-full text-muted-foreground hover-elevate">Limpiar</button>}
        </div>
        {isLoading && <Card className="p-6 text-sm text-muted-foreground">Cargando…</Card>}
        {data && data.length === 0 && (
          <Card className="p-10 text-center">
            <BarChart3 className="w-10 h-10 mx-auto text-muted-foreground mb-3" />
            <h3 className="font-semibold mb-1">Aún no hay datos suficientes</h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">Procesa varios albaranes del mismo producto desde proveedores distintos para ver la comparativa de precios.</p>
          </Card>
        )}
        {data && data.length > 0 && (
          <div className="space-y-4">
            {data.map((item) => {
              const precios = item.precios.filter((p) => p.precio > 0);
              const min = Math.min(...precios.map((p) => p.precio));
              const max = Math.max(...precios.map((p) => p.precio));
              return (
                <Card key={item.id_agora} className="p-4" data-testid={`comparativa-${item.id_agora}`}>
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h3 className="font-semibold">{item.nombre}</h3>
                      <div className="text-xs text-muted-foreground">{item.unidad} · ID Ágora {item.id_agora}</div>
                    </div>
                    <TrendingUp className="w-5 h-5 text-muted-foreground" />
                  </div>

                  {item.alertas && item.alertas.length > 0 && (
                    <div className="mb-3 space-y-1.5">
                      {item.alertas.map((a, i) => (
                        <div key={i} className="flex items-center gap-2 text-xs px-3 py-2 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-300">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span><strong>{a.proveedor}</strong> subió el precio un <strong>{a.subida_pct}%</strong> ({a.antes.toFixed(2)} € → {a.ahora.toFixed(2)} €)</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {item.precios.map((p, i) => {
                      const isMin = p.precio === min && p.precio > 0 && precios.length > 1;
                      const isMax = p.precio === max && p.precio > 0 && precios.length > 1 && min !== max;
                      return (
                        <div key={i} className={`p-3 rounded-md border ${isMin ? "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-900" : isMax ? "bg-rose-50 border-rose-200 dark:bg-rose-950/30 dark:border-rose-900" : "border-card-border"}`}>
                          <div className="text-xs font-medium truncate">{p.proveedor}</div>
                          <div className="text-lg font-bold mt-1">{p.precio.toFixed(2)} €</div>
                          <div className="text-[10px] text-muted-foreground">{p.fecha}{isMin && " · más barato"}{isMax && " · más caro"}</div>
                        </div>
                      );
                    })}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </PageBody>
    </>
  );
}
