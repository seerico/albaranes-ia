import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader, PageBody } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Mapeo, api } from "@/lib/api";
import { Trash2, Sparkles } from "lucide-react";
import { toast } from "sonner";

export default function MapeosPage() {
  const qc = useQueryClient();
  const [filtro, setFiltro] = useState("");
  const url = "/api/mapeos" + (filtro ? `?proveedor=${encodeURIComponent(filtro)}` : "");
  const { data, isLoading } = useQuery<Mapeo[]>({ queryKey: [url] });

  async function eliminar(id: number) {
    if (!confirm("¿Eliminar este mapeo? El sistema no recordará esta línea para próximos albaranes.")) return;
    try { await api.del(`/api/mapeos/${id}`); toast.success("Mapeo eliminado"); qc.invalidateQueries({ queryKey: [url] }); }
    catch (e: any) { toast.error(e.message); }
  }

  return (
    <>
      <PageHeader title="Mapeos guardados" description="Las equivalencias proveedor → catálogo Ágora que el sistema ha aprendido" breadcrumb={[{ label: "Inicio", href: "/" }, { label: "Mapeos" }]} />
      <PageBody>
        <Card className="p-3 mb-4">
          <Input placeholder="Filtrar por proveedor…" value={filtro} onChange={(e) => setFiltro(e.target.value)} data-testid="input-filtro" />
        </Card>
        <Card className="overflow-hidden">
          {isLoading && <div className="p-6 text-sm text-muted-foreground">Cargando…</div>}
          {data && data.length === 0 && (
            <div className="p-10 text-center">
              <Sparkles className="w-8 h-8 mx-auto text-muted-foreground mb-2" />
              <p className="text-sm text-muted-foreground">Aún no hay mapeos. Confirma productos en tus albaranes y aparecerán aquí.</p>
            </div>
          )}
          {data && data.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="text-left px-3 py-2.5 font-medium">Proveedor</th>
                    <th className="text-left px-3 py-2.5 font-medium">Descripción proveedor</th>
                    <th className="text-left px-3 py-2.5 font-medium">→ Producto Ágora</th>
                    <th className="text-center px-3 py-2.5 font-medium">Usos</th>
                    <th className="text-right px-3 py-2.5 font-medium">Último €</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((m) => (
                    <tr key={m.id} className="border-t border-border hover-elevate" data-testid={`row-mapeo-${m.id}`}>
                      <td className="px-3 py-2.5 max-w-[200px] truncate">{m.proveedor_nombre}</td>
                      <td className="px-3 py-2.5 max-w-xs">
                        <div className="font-medium truncate">{m.descripcion_proveedor}</div>
                        {m.codigo_proveedor && <div className="text-xs text-muted-foreground font-mono">{m.codigo_proveedor}</div>}
                      </td>
                      <td className="px-3 py-2.5 max-w-xs">
                        <div className="truncate">{m.producto_nombre}</div>
                        <div className="text-xs text-muted-foreground">ID Ágora {m.producto_agora_id}</div>
                      </td>
                      <td className="px-3 py-2.5 text-center">{m.veces_usado}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs">{m.ultimo_precio != null ? `${m.ultimo_precio.toFixed(2)} €` : "—"}</td>
                      <td className="px-3 py-2.5 text-right">
                        <Button variant="ghost" size="icon" onClick={() => eliminar(m.id)} data-testid={`button-eliminar-${m.id}`}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </PageBody>
    </>
  );
}
