import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PageHeader, PageBody } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Albaran, TIPOS, TipoProducto } from "@/lib/api";
import { Link } from "wouter";
import { EstadoBadge } from "./Dashboard";

export default function Historico() {
  const [proveedor, setProveedor] = useState("");
  const [estado, setEstado] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [tipos, setTipos] = useState<TipoProducto[]>([]);
  const params = new URLSearchParams();
  if (proveedor) params.set("proveedor", proveedor);
  if (estado) params.set("estado", estado);
  if (desde) params.set("desde", desde);
  if (hasta) params.set("hasta", hasta);
  if (tipos.length > 0) params.set("tipo", tipos.join(","));

  function toggleTipo(t: TipoProducto) { setTipos((arr) => arr.includes(t) ? arr.filter(x => x !== t) : [...arr, t]); }
  const url = "/api/albaranes" + (params.toString() ? `?${params}` : "");
  const { data, isLoading } = useQuery<Albaran[]>({ queryKey: [url] });

  return (
    <>
      <PageHeader title="Histórico" description="Todos tus albaranes" breadcrumb={[{ label: "Inicio", href: "/" }, { label: "Histórico" }]} />
      <PageBody>
        <Card className="p-3 mb-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <Input placeholder="Proveedor…" value={proveedor} onChange={(e) => setProveedor(e.target.value)} data-testid="input-filtro-proveedor" />
            <Select value={estado || "todos"} onValueChange={(v) => setEstado(v === "todos" ? "" : v)}>
              <SelectTrigger data-testid="select-estado"><SelectValue placeholder="Estado" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="procesando">Procesando</SelectItem>
                <SelectItem value="pendiente">Pendiente</SelectItem>
                <SelectItem value="listo">Listo</SelectItem>
                <SelectItem value="enviado">Enviado</SelectItem>
              </SelectContent>
            </Select>
            <Input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} placeholder="Desde" data-testid="input-desde" />
            <Input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} placeholder="Hasta" data-testid="input-hasta" />
          </div>
          <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-border">
            <span className="text-xs text-muted-foreground self-center mr-1">Tipo:</span>
            {TIPOS.map((t) => (
              <button key={t.id} onClick={() => toggleTipo(t.id)} className={`text-[11px] font-medium px-2.5 py-1 rounded-full border transition-colors flex items-center gap-1 ${tipos.includes(t.id) ? "bg-primary text-primary-foreground border-primary" : "bg-card hover-elevate"}`} data-testid={`filtro-tipo-${t.id}`}>
                <span>{t.emoji}</span>{t.label}
              </button>
            ))}
            {tipos.length > 0 && <button onClick={() => setTipos([])} className="text-[11px] px-2.5 py-1 rounded-full text-muted-foreground hover-elevate">Limpiar</button>}
          </div>
        </Card>

        <Card className="overflow-hidden">
          {isLoading && <div className="p-6 text-sm text-muted-foreground">Cargando…</div>}
          {!isLoading && data && data.length === 0 && <div className="p-8 text-center text-sm text-muted-foreground">Sin albaranes con esos filtros.</div>}
          {data && data.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="text-left px-3 py-2.5 font-medium">Fecha</th>
                    <th className="text-left px-3 py-2.5 font-medium">Proveedor</th>
                    <th className="text-left px-3 py-2.5 font-medium">Nº</th>
                    <th className="text-right px-3 py-2.5 font-medium">Total</th>
                    <th className="text-center px-3 py-2.5 font-medium">Líneas</th>
                    <th className="text-left px-3 py-2.5 font-medium">Estado</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((a) => (
                    <tr key={a.id} className="border-t border-border hover-elevate" data-testid={`row-albaran-${a.id}`}>
                      <td className="px-3 py-2.5 text-muted-foreground whitespace-nowrap">{a.fecha || "—"}</td>
                      <td className="px-3 py-2.5 max-w-xs truncate">{a.proveedor || "—"}</td>
                      <td className="px-3 py-2.5 font-mono text-xs">{a.numero || "—"}</td>
                      <td className="px-3 py-2.5 text-right font-medium">{a.total != null ? `${a.total.toFixed(2)} €` : "—"}</td>
                      <td className="px-3 py-2.5 text-center">{a.num_lineas ?? 0}</td>
                      <td className="px-3 py-2.5"><EstadoBadge estado={a.estado} /></td>
                      <td className="px-3 py-2.5 text-right"><Link href={`/albaran/${a.id}`}><a className="text-primary text-xs hover:underline">Ver →</a></Link></td>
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
