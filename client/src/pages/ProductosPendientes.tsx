import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader, PageBody } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { ProductoAgora, api, tipoEmoji, tipoLabel } from "@/lib/api";
import { Check, AlertCircle, Sparkles } from "lucide-react";
import { toast } from "sonner";

export default function ProductosPendientes() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery<{ items: ProductoAgora[]; total: number }>({ queryKey: ["/api/productos-pendientes"] });
  const [marking, setMarking] = useState<ProductoAgora | null>(null);
  const [idAgoraReal, setIdAgoraReal] = useState("");

  async function marcar() {
    if (!marking) return;
    const idNum = Number(idAgoraReal);
    if (!idNum || idNum < 1) { toast.error("Introduce un ID Ágora válido"); return; }
    try {
      await api.post(`/api/productos/${marking.id_agora}/marcar-creado-en-agora`, { id_agora_real: idNum });
      toast.success(`Vinculado al ID ${idNum} de Ágora`);
      setMarking(null); setIdAgoraReal("");
      qc.invalidateQueries({ queryKey: ["/api/productos-pendientes"] });
      qc.invalidateQueries({ queryKey: ["/api/stats"] });
    } catch (e: any) { toast.error(e.message); }
  }

  const items = data?.items || [];

  return (
    <>
      <PageHeader
        title="Productos pendientes"
        description="Productos que has creado en Albaranes IA pero todavía no existen en Ágora"
        breadcrumb={[{ label: "Inicio", href: "/" }, { label: "Productos pendientes" }]}
      />
      <PageBody>
        {!isLoading && items.length === 0 && (
          <Card className="p-10 text-center">
            <Sparkles className="w-10 h-10 mx-auto text-emerald-600 mb-3" />
            <h3 className="font-semibold mb-1">Todo en orden</h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              No tienes productos pendientes de crear en Ágora. Cuando crees uno nuevo desde un albarán, aparecerá aquí.
            </p>
          </Card>
        )}

        {items.length > 0 && (
          <>
            <Card className="p-4 mb-4 bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900">
              <div className="flex gap-3 items-start">
                <AlertCircle className="w-5 h-5 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
                <div className="text-sm text-amber-900 dark:text-amber-200">
                  <p className="font-semibold mb-1">Pasos sugeridos</p>
                  <ol className="list-decimal pl-4 space-y-0.5 text-amber-800 dark:text-amber-300">
                    <li>Da de alta este producto en Ágora con el nombre indicado.</li>
                    <li>Copia el ID Ágora real que te devuelve.</li>
                    <li>Pulsa <strong>Vincular ID Ágora</strong> y pega el ID real para que las próximas exportaciones usen el ID definitivo.</li>
                  </ol>
                </div>
              </div>
            </Card>

            <Card className="overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="text-left px-3 py-2.5 font-medium">ID temporal</th>
                    <th className="text-left px-3 py-2.5 font-medium">Nombre</th>
                    <th className="text-left px-3 py-2.5 font-medium">Tipo</th>
                    <th className="text-left px-3 py-2.5 font-medium">Unidad</th>
                    <th className="text-right px-3 py-2.5 font-medium">Precio coste</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((p) => (
                    <tr key={p.id_agora} className="border-t border-border" data-testid={`row-pendiente-${p.id_agora}`}>
                      <td className="px-3 py-2.5 font-mono text-xs text-amber-700">{p.id_agora}</td>
                      <td className="px-3 py-2.5 font-medium">{p.nombre}</td>
                      <td className="px-3 py-2.5"><span className="text-xs">{tipoEmoji(p.tipo)} {tipoLabel(p.tipo)}</span></td>
                      <td className="px-3 py-2.5 text-muted-foreground">{p.unidad}</td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs">{p.precio_coste != null ? `${p.precio_coste.toFixed(2)} €` : "—"}</td>
                      <td className="px-3 py-2.5 text-right">
                        <Button size="sm" variant="outline" onClick={() => { setMarking(p); setIdAgoraReal(""); }} data-testid={`button-vincular-${p.id_agora}`}>
                          <Check className="w-3.5 h-3.5 mr-1.5" />Vincular ID Ágora
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </>
        )}
      </PageBody>

      <Dialog open={!!marking} onOpenChange={(o) => { if (!o) setMarking(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Vincular con Ágora</DialogTitle>
            <DialogDescription>Introduce el ID Ágora real del producto <strong>{marking?.nombre}</strong>.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>ID Ágora real</Label>
              <Input type="number" value={idAgoraReal} onChange={(e) => setIdAgoraReal(e.target.value)} placeholder="Ej. 4732" data-testid="input-id-agora-real" autoFocus />
              <p className="text-xs text-muted-foreground mt-1">Reemplazará el ID temporal {marking?.id_agora} y actualizará todas las referencias.</p>
            </div>
            <Button onClick={marcar} className="w-full" data-testid="button-confirmar-vincular">Vincular</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
