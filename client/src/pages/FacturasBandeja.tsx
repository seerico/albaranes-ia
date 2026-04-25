import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PageHeader, PageBody } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Factura } from "@/lib/api";
import { Link } from "wouter";
import { EstadoFacturaBadge, OrigenIcon, CATEGORIAS } from "@/components/FacturaBadges";
import { FileUp, Search } from "lucide-react";

export default function FacturasBandeja() {
  const [estado, setEstado] = useState("");
  const [proveedor, setProveedor] = useState("");
  const [pagada, setPagada] = useState("");
  const [mes, setMes] = useState("");

  const params = new URLSearchParams();
  if (estado) params.set("estado", estado);
  if (proveedor) params.set("proveedor", proveedor);
  if (pagada) params.set("pagada", pagada);
  if (mes) {
    const [y, m] = mes.split("-");
    if (y && m) { params.set("anio", y); params.set("mes", m); }
  }
  const url = "/api/facturas" + (params.toString() ? `?${params}` : "");
  const { data, isLoading } = useQuery<Factura[]>({ queryKey: [url] });

  const totales = (data || []).reduce(
    (acc, f) => {
      acc.base += f.base_imponible || 0;
      acc.iva += f.iva_importe || 0;
      acc.total += f.total || 0;
      return acc;
    },
    { base: 0, iva: 0, total: 0 }
  );

  return (
    <>
      <PageHeader
        title="Bandeja de facturas"
        description="Filtra y revisa todas las facturas de proveedor"
        breadcrumb={[{ label: "Inicio", href: "/" }, { label: "Facturas", href: "/facturas" }, { label: "Bandeja" }]}
        actions={
          <Link href="/facturas/nueva">
            <Button data-testid="button-nueva-factura"><FileUp className="w-4 h-4 mr-2" />Subir factura</Button>
          </Link>
        }
      />
      <PageBody>
        <Card className="p-3 mb-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <Input className="pl-8" placeholder="Proveedor…" value={proveedor} onChange={(e) => setProveedor(e.target.value)} data-testid="input-filtro-proveedor" />
            </div>
            <Select value={estado || "todos"} onValueChange={(v) => setEstado(v === "todos" ? "" : v)}>
              <SelectTrigger data-testid="select-estado-factura"><SelectValue placeholder="Estado" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos los estados</SelectItem>
                <SelectItem value="procesando">Procesando</SelectItem>
                <SelectItem value="por_revisar">Por revisar</SelectItem>
                <SelectItem value="revisada">Revisada</SelectItem>
                <SelectItem value="conciliada">Conciliada</SelectItem>
                <SelectItem value="pagada">Pagada</SelectItem>
                <SelectItem value="duplicada">Duplicada</SelectItem>
                <SelectItem value="retenida">Retenida</SelectItem>
              </SelectContent>
            </Select>
            <Select value={pagada || "ambas"} onValueChange={(v) => setPagada(v === "ambas" ? "" : v)}>
              <SelectTrigger data-testid="select-pagada"><SelectValue placeholder="Pagada/no pagada" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ambas">Ambas</SelectItem>
                <SelectItem value="1">Pagadas</SelectItem>
                <SelectItem value="0">No pagadas</SelectItem>
              </SelectContent>
            </Select>
            <Input type="month" value={mes} onChange={(e) => setMes(e.target.value)} data-testid="input-mes" />
          </div>
        </Card>

        {data && data.length > 0 && (
          <div className="grid grid-cols-3 gap-3 mb-4">
            <Card className="p-3"><div className="text-xs text-muted-foreground">Base</div><div className="text-lg font-bold tracking-tight" data-testid="text-total-base">{totales.base.toFixed(2)} €</div></Card>
            <Card className="p-3"><div className="text-xs text-muted-foreground">IVA</div><div className="text-lg font-bold tracking-tight" data-testid="text-total-iva">{totales.iva.toFixed(2)} €</div></Card>
            <Card className="p-3"><div className="text-xs text-muted-foreground">Total · {data.length} fact.</div><div className="text-lg font-bold tracking-tight" data-testid="text-total-importe">{totales.total.toFixed(2)} €</div></Card>
          </div>
        )}

        <Card className="overflow-hidden">
          {isLoading && <div className="p-6 text-sm text-muted-foreground">Cargando…</div>}
          {!isLoading && data && data.length === 0 && <div className="p-8 text-center text-sm text-muted-foreground">Sin facturas con esos filtros.</div>}
          {data && data.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="text-left px-3 py-2.5 font-medium">Fecha</th>
                    <th className="text-left px-3 py-2.5 font-medium">Proveedor</th>
                    <th className="text-left px-3 py-2.5 font-medium">Nº</th>
                    <th className="text-right px-3 py-2.5 font-medium">Base</th>
                    <th className="text-right px-3 py-2.5 font-medium">IVA</th>
                    <th className="text-right px-3 py-2.5 font-medium">Total</th>
                    <th className="text-left px-3 py-2.5 font-medium">Estado</th>
                    <th className="text-left px-3 py-2.5 font-medium">Origen</th>
                    <th className="text-left px-3 py-2.5 font-medium">Categoría</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((f) => (
                    <tr key={f.id} className="border-t border-border hover-elevate" data-testid={`row-factura-${f.id}`}>
                      <td className="px-3 py-2.5 text-muted-foreground whitespace-nowrap">{f.fecha_emision || "—"}</td>
                      <td className="px-3 py-2.5 max-w-xs truncate">{f.proveedor || "—"}</td>
                      <td className="px-3 py-2.5 font-mono text-xs">{f.numero || "—"}</td>
                      <td className="px-3 py-2.5 text-right">{f.base_imponible != null ? `${f.base_imponible.toFixed(2)} €` : "—"}</td>
                      <td className="px-3 py-2.5 text-right text-muted-foreground">{f.iva_importe != null ? `${f.iva_importe.toFixed(2)} €` : "—"}</td>
                      <td className="px-3 py-2.5 text-right font-medium">{f.total != null ? `${f.total.toFixed(2)} €` : "—"}</td>
                      <td className="px-3 py-2.5"><EstadoFacturaBadge estado={f.estado} /></td>
                      <td className="px-3 py-2.5"><OrigenIcon origen={f.origen} /></td>
                      <td className="px-3 py-2.5 text-xs text-muted-foreground">{CATEGORIAS.find((c) => c.id === f.categoria)?.label || "—"}</td>
                      <td className="px-3 py-2.5 text-right">
                        <Link href={`/facturas/${f.id}`}>
                          <a className="text-primary text-xs hover:underline" data-testid={`link-ver-${f.id}`}>Ver →</a>
                        </Link>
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
