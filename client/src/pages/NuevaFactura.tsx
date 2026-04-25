import { useRef, useState } from "react";
import { PageHeader, PageBody } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { Camera, Upload, FileText, Loader2, Mail, Cloud } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

export default function NuevaFactura() {
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [, navigate] = useLocation();
  const [drag, setDrag] = useState(false);
  const qc = useQueryClient();
  const { data: cfg } = useQuery<Record<string, string>>({ queryKey: ["/api/config"] });

  async function subir(file: File) {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("archivo", file);
      const res = await api.upload<{ id: number; estado: string; duplicado_de?: number }>("/api/facturas/upload", fd);
      if (res.estado === "duplicada") {
        toast.warning(`Esta factura ya existe (#${res.duplicado_de}). Marcada como duplicada.`);
      } else {
        toast.success("Factura subida. Procesando…");
      }
      qc.invalidateQueries({ queryKey: ["/api/facturas/dashboard"] });
      navigate(`/facturas/${res.id}`);
    } catch (err: any) {
      toast.error(err.message || "Error subiendo el archivo");
    } finally {
      setUploading(false);
    }
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault(); setDrag(false);
    const f = e.dataTransfer.files?.[0];
    if (f) subir(f);
  }

  async function syncHotmail() {
    if (cfg?.integracion_hotmail_conectado !== "1") { toast.error("Hotmail no conectado. Ve a Configuración."); return; }
    try {
      const r = await api.post<{ num: number }>("/api/integraciones/hotmail/sync");
      toast.success(`Hotmail: ${r.num} facturas nuevas`);
      qc.invalidateQueries({ queryKey: ["/api/facturas/dashboard"] });
      navigate("/facturas/bandeja");
    } catch (e: any) { toast.error(e.message); }
  }
  async function syncDropbox() {
    if (cfg?.integracion_dropbox_conectado !== "1") { toast.error("Dropbox no conectado. Ve a Configuración."); return; }
    try {
      const r = await api.post<{ num: number }>("/api/integraciones/dropbox/sync");
      toast.success(`Dropbox: ${r.num} facturas nuevas`);
      qc.invalidateQueries({ queryKey: ["/api/facturas/dashboard"] });
      navigate("/facturas/bandeja");
    } catch (e: any) { toast.error(e.message); }
  }

  return (
    <>
      <PageHeader title="Nueva factura" description="Sube una factura de proveedor (PDF, imagen) o trae las nuevas desde Hotmail / Dropbox" breadcrumb={[{ label: "Inicio", href: "/" }, { label: "Facturas", href: "/facturas" }, { label: "Nueva" }]} />
      <PageBody>
        <div className="grid lg:grid-cols-3 gap-4 max-w-5xl">
          <Card
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={onDrop}
            className={`lg:col-span-2 p-8 text-center border-2 border-dashed transition-colors ${drag ? "border-primary bg-primary/5" : "border-border"}`}
          >
            <div className="w-14 h-14 mx-auto rounded-full bg-primary/10 grid place-items-center mb-4">
              {uploading ? <Loader2 className="w-7 h-7 text-primary animate-spin" /> : <Upload className="w-7 h-7 text-primary" />}
            </div>
            <h3 className="font-semibold mb-1 text-lg">Arrastra la factura aquí</h3>
            <p className="text-sm text-muted-foreground mb-5">o pulsa para elegir un archivo (JPG, PNG, PDF · máx. 20 MB)</p>
            <div className="flex gap-2 justify-center flex-wrap">
              <Button onClick={() => fileInput.current?.click()} disabled={uploading} data-testid="button-elegir-archivo">
                <FileText className="w-4 h-4 mr-2" />Elegir archivo
              </Button>
              <Button variant="secondary" onClick={() => cameraInput.current?.click()} disabled={uploading} data-testid="button-camara">
                <Camera className="w-4 h-4 mr-2" />Hacer foto
              </Button>
            </div>
            <input ref={fileInput} type="file" accept="image/*,application/pdf" hidden onChange={(e) => e.target.files?.[0] && subir(e.target.files[0])} data-testid="input-file" />
            <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files?.[0] && subir(e.target.files[0])} data-testid="input-camera" />
            <p className="text-xs text-muted-foreground mt-5">Detectamos duplicados por hash del archivo. Si ya existe esta factura, se marca como duplicada.</p>
          </Card>

          <div className="space-y-3">
            <Card className="p-5">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-2">Otras vías</h3>
              <div className="space-y-2">
                <Button variant="outline" className="w-full justify-start" onClick={syncHotmail} data-testid="button-sync-hotmail">
                  <Mail className="w-4 h-4 mr-2 text-blue-600" />Sincronizar desde Hotmail
                </Button>
                <Button variant="outline" className="w-full justify-start" onClick={syncDropbox} data-testid="button-sync-dropbox">
                  <Cloud className="w-4 h-4 mr-2 text-sky-600" />Sincronizar desde Dropbox
                </Button>
              </div>
              <div className="text-xs text-muted-foreground mt-3 leading-relaxed">
                Hotmail trae los PDFs adjuntos de <strong>seerico.food@hotmail.com</strong>. Dropbox revisa la carpeta <strong>{cfg?.integracion_dropbox_carpeta || "/Facturas"}</strong>. Si están desconectados, ve a Configuración para activarlos.
              </div>
            </Card>

            <Card className="p-5">
              <h3 className="font-semibold mb-2 text-sm uppercase tracking-wider text-muted-foreground">Cómo funciona</h3>
              <ol className="space-y-2.5 text-sm">
                <li className="flex gap-3"><span className="w-6 h-6 rounded-full bg-amber-100 text-amber-900 grid place-items-center text-xs font-bold shrink-0">1</span><span>Sube la factura (PDF o imagen)</span></li>
                <li className="flex gap-3"><span className="w-6 h-6 rounded-full bg-amber-100 text-amber-900 grid place-items-center text-xs font-bold shrink-0">2</span><span>Extraemos proveedor, NIF, base, IVA y total</span></li>
                <li className="flex gap-3"><span className="w-6 h-6 rounded-full bg-amber-100 text-amber-900 grid place-items-center text-xs font-bold shrink-0">3</span><span>Cotejas con el albarán correspondiente</span></li>
                <li className="flex gap-3"><span className="w-6 h-6 rounded-full bg-amber-100 text-amber-900 grid place-items-center text-xs font-bold shrink-0">4</span><span>Cierras el mes y descargas el dossier ZIP</span></li>
              </ol>
              <div className="mt-3 text-xs text-muted-foreground border-t pt-2.5">
                <strong>OCR simulado</strong>: 8 plantillas reales de tus proveedores. Mistral OCR llegará en la próxima fase.
              </div>
            </Card>
          </div>
        </div>
      </PageBody>
    </>
  );
}
