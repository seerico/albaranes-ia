import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader, PageBody } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Sparkles, Utensils, Mail, Cloud, CheckCircle2, RefreshCw, Plug } from "lucide-react";

interface Proveedor { id: number; nombre: string; nif: string | null; direccion: string | null; notas: string | null; }

export default function Configuracion() {
  const qc = useQueryClient();
  const { data: cfg } = useQuery<Record<string, string>>({ queryKey: ["/api/config"] });
  const { data: provs } = useQuery<Proveedor[]>({ queryKey: ["/api/proveedores"] });
  const [form, setForm] = useState<Record<string, string>>({});

  useEffect(() => { if (cfg) setForm(cfg); }, [cfg]);

  function set(k: string, v: string) { setForm((f) => ({ ...f, [k]: v })); }

  async function guardar() {
    try { await api.patch("/api/config", form); toast.success("Configuración guardada"); qc.invalidateQueries({ queryKey: ["/api/config"] }); }
    catch (e: any) { toast.error(e.message); }
  }

  return (
    <>
      <PageHeader title="Configuración" description="Datos del establecimiento, proveedores e integraciones" breadcrumb={[{ label: "Inicio", href: "/" }, { label: "Configuración" }]}
        actions={<Button onClick={guardar} data-testid="button-guardar-config">Guardar</Button>} />
      <PageBody>
        <div className="grid lg:grid-cols-2 gap-4 max-w-5xl">
          <Card className="p-5">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3">Establecimiento</h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2"><Label>Nombre comercial</Label><Input value={form.nombre_bar || ""} onChange={(e) => set("nombre_bar", e.target.value)} data-testid="input-nombre-bar" /></div>
              <div><Label>Razón social</Label><Input value={form.razon_social || ""} onChange={(e) => set("razon_social", e.target.value)} data-testid="input-razon-social" /></div>
              <div><Label>NIF</Label><Input value={form.nif_negocio || ""} onChange={(e) => set("nif_negocio", e.target.value)} data-testid="input-nif" /></div>
              <div className="sm:col-span-2"><Label>Dirección</Label><Input value={form.direccion || ""} onChange={(e) => set("direccion", e.target.value)} data-testid="input-direccion" /></div>
              <div><Label>Teléfono</Label><Input value={form.telefono || ""} onChange={(e) => set("telefono", e.target.value)} data-testid="input-telefono" /></div>
              <div><Label>Almacén por defecto</Label><Input value={form.almacen_default || ""} onChange={(e) => set("almacen_default", e.target.value)} data-testid="input-almacen" /></div>
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2"><Utensils className="w-4 h-4" />Datos operativos del establecimiento</h3>
            <div className="space-y-3">
              <div>
                <Label>Cubiertos servidos al mes</Label>
                <Input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={form.cubiertos_mes || ""}
                  onChange={(e) => set("cubiertos_mes", e.target.value.replace(/[^0-9]/g, ""))}
                  placeholder="Ej. 2400"
                  data-testid="input-cubiertos-mes"
                />
                <p className="text-xs text-muted-foreground mt-1.5">Lo usamos para calcular el coste medio en tapas por cubierto.</p>
              </div>
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3">Modo de trabajo</h3>
            <label className="flex items-center justify-between gap-3 py-2">
              <div>
                <div className="font-medium text-sm">Modo estricto</div>
                <div className="text-xs text-muted-foreground">Revisar siempre todas las líneas antes de exportar el CSV.</div>
              </div>
              <Switch checked={form.modo_estricto === "1"} onCheckedChange={(v) => set("modo_estricto", v ? "1" : "0")} data-testid="switch-modo-estricto" />
            </label>
          </Card>

          <Card className="p-5">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3">Integración OCR (Mistral)</h3>
            <div className="space-y-3">
              <div><Label>API Key de Mistral</Label><Input type="password" value={form.mistral_api_key || ""} onChange={(e) => set("mistral_api_key", e.target.value)} placeholder="sk-…" data-testid="input-mistral" /></div>
              <div className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 rounded-md border border-amber-200 dark:border-amber-900">
                <Sparkles className="w-3.5 h-3.5" /> Próximamente: integración OCR real con Mistral. Por ahora se usa OCR simulado con plantillas reales.
              </div>
            </div>
          </Card>

          <Card className="p-5 lg:col-span-2">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2"><Plug className="w-4 h-4" />Integraciones de facturas</h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <IntegracionCard
                tipo="hotmail"
                titulo="Hotmail / Outlook"
                icon={<Mail className="w-4 h-4 text-blue-600" />}
                conectado={cfg?.integracion_hotmail_conectado === "1"}
                ultimaSync={cfg?.integracion_hotmail_ultima_sync}
                detalle={<>Email: <span className="font-mono">{cfg?.integracion_hotmail_email || "seerico.food@hotmail.com"}</span></>}
                onChange={() => qc.invalidateQueries({ queryKey: ["/api/config"] })}
              />
              <IntegracionCard
                tipo="dropbox"
                titulo="Dropbox"
                icon={<Cloud className="w-4 h-4 text-sky-600" />}
                conectado={cfg?.integracion_dropbox_conectado === "1"}
                ultimaSync={cfg?.integracion_dropbox_ultima_sync}
                detalle={<>Carpeta: <span className="font-mono">{cfg?.integracion_dropbox_carpeta || "/Facturas"}</span></>}
                onChange={() => qc.invalidateQueries({ queryKey: ["/api/config"] })}
              />
            </div>
            <div className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 rounded-md border border-amber-200 dark:border-amber-900 mt-3">
              <Sparkles className="w-3.5 h-3.5" /> Próximamente: integración real con Microsoft Graph y Dropbox API. Por ahora se simulan ambas con plantillas de proveedores reales.
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3">Integración Ágora</h3>
            <div className="space-y-3">
              <div><Label>URL API Ágora</Label><Input value={form.agora_api_url || ""} onChange={(e) => set("agora_api_url", e.target.value)} placeholder="https://…" data-testid="input-agora-url" /></div>
              <div><Label>Token de acceso</Label><Input type="password" value={form.agora_token || ""} onChange={(e) => set("agora_token", e.target.value)} data-testid="input-agora-token" /></div>
              <div className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 rounded-md border border-amber-200 dark:border-amber-900">
                <Sparkles className="w-3.5 h-3.5" /> Próximamente: envío directo de albaranes a Ágora. Por ahora se exporta CSV.
              </div>
            </div>
          </Card>

          <Card className="p-5 lg:col-span-2">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3">Proveedores precargados ({provs?.length ?? 0})</h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {provs?.map((p) => (
                <div key={p.id} className="p-3 rounded-md border border-card-border" data-testid={`proveedor-${p.id}`}>
                  <div className="font-medium text-sm">{p.nombre}</div>
                  {p.nif && <div className="text-xs text-muted-foreground font-mono">{p.nif}</div>}
                  {p.direccion && <div className="text-xs text-muted-foreground mt-0.5">{p.direccion}</div>}
                  {p.notas && <div className="text-xs text-amber-700 dark:text-amber-400 mt-1">{p.notas}</div>}
                </div>
              ))}
            </div>
          </Card>
        </div>
      </PageBody>
    </>
  );
}

function IntegracionCard({ tipo, titulo, icon, conectado, ultimaSync, detalle, onChange }: { tipo: "hotmail" | "dropbox"; titulo: string; icon: React.ReactNode; conectado: boolean; ultimaSync?: string; detalle: React.ReactNode; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  async function conectar() {
    setBusy(true);
    try {
      await api.post(`/api/integraciones/${tipo}/conectar`);
      toast.success(`${titulo} conectado (modo simulado)`);
      onChange();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  }
  async function desconectar() {
    setBusy(true);
    try {
      await api.post(`/api/integraciones/${tipo}/desconectar`);
      toast(`${titulo} desconectado`);
      onChange();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  }
  async function sincronizar() {
    setBusy(true);
    try {
      const r = await api.post<{ num: number }>(`/api/integraciones/${tipo}/sync`);
      toast.success(`${titulo}: ${r.num} facturas nuevas`);
      onChange();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  }
  const sincFmt = ultimaSync && /^\d+$/.test(ultimaSync) ? new Date(Number(ultimaSync)).toLocaleString("es-ES") : null;
  return (
    <div className="border border-card-border rounded-md p-3" data-testid={`integracion-${tipo}`}>
      <div className="flex items-center justify-between gap-2 mb-1">
        <div className="flex items-center gap-2 min-w-0">
          {icon}
          <div className="font-medium text-sm">{titulo}</div>
        </div>
        {conectado ? (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-900"><CheckCircle2 className="w-3 h-3" />Conectado</span>
        ) : (
          <span className="inline-flex items-center text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-800">Desconectado</span>
        )}
      </div>
      <div className="text-xs text-muted-foreground mb-2">{detalle}</div>
      {sincFmt && <div className="text-[11px] text-muted-foreground mb-2">Última sync: {sincFmt}</div>}
      <div className="flex flex-wrap gap-2">
        {!conectado && <Button size="sm" onClick={conectar} disabled={busy} data-testid={`button-conectar-${tipo}`}>Conectar</Button>}
        {conectado && <Button size="sm" variant="outline" onClick={sincronizar} disabled={busy} data-testid={`button-sincronizar-${tipo}`}><RefreshCw className="w-3.5 h-3.5 mr-1.5" />Sincronizar</Button>}
        {conectado && <Button size="sm" variant="outline" onClick={desconectar} disabled={busy} data-testid={`button-desconectar-${tipo}`}>Desconectar</Button>}
      </div>
    </div>
  );
}
