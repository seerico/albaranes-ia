import { useRef, useState } from "react";
import { PageHeader, PageBody } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { Camera, Upload, FileText, Loader2 } from "lucide-react";

export default function NuevoAlbaran() {
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [, navigate] = useLocation();
  const [drag, setDrag] = useState(false);

  async function subir(file: File) {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("archivo", file);
      const res = await api.upload<{ id: number; estado: string }>("/api/albaranes/upload", fd);
      toast.success("Albarán subido. Procesando…");
      navigate(`/albaran/${res.id}`);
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

  return (
    <>
      <PageHeader title="Nuevo albarán" description="Sube una foto, PDF o imagen del albarán para extraer sus datos" breadcrumb={[{ label: "Inicio", href: "/" }, { label: "Nuevo albarán" }]} />
      <PageBody>
        <div className="grid lg:grid-cols-3 gap-4 max-w-4xl">
          <Card
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={onDrop}
            className={`lg:col-span-2 p-8 text-center border-2 border-dashed transition-colors ${drag ? "border-primary bg-primary/5" : "border-border"}`}
          >
            <div className="w-14 h-14 mx-auto rounded-full bg-primary/10 grid place-items-center mb-4">
              {uploading ? <Loader2 className="w-7 h-7 text-primary animate-spin" /> : <Upload className="w-7 h-7 text-primary" />}
            </div>
            <h3 className="font-semibold mb-1 text-lg">Arrastra el albarán aquí</h3>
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
          </Card>

          <Card className="p-5">
            <h3 className="font-semibold mb-2 text-sm uppercase tracking-wider text-muted-foreground">Cómo funciona</h3>
            <ol className="space-y-3 text-sm">
              <li className="flex gap-3"><span className="w-6 h-6 rounded-full bg-amber-100 text-amber-900 grid place-items-center text-xs font-bold shrink-0">1</span><span>Sube la imagen o PDF del albarán</span></li>
              <li className="flex gap-3"><span className="w-6 h-6 rounded-full bg-amber-100 text-amber-900 grid place-items-center text-xs font-bold shrink-0">2</span><span>El sistema extrae proveedor, líneas y precios</span></li>
              <li className="flex gap-3"><span className="w-6 h-6 rounded-full bg-amber-100 text-amber-900 grid place-items-center text-xs font-bold shrink-0">3</span><span>Confirma cada producto en tu catálogo</span></li>
              <li className="flex gap-3"><span className="w-6 h-6 rounded-full bg-amber-100 text-amber-900 grid place-items-center text-xs font-bold shrink-0">4</span><span>Descarga el CSV para importar en Ágora</span></li>
            </ol>
            <div className="mt-4 text-xs text-muted-foreground border-t pt-3">
              <strong>OCR simulado</strong>: en esta versión se asigna una de 8 plantillas reales de tus proveedores habituales. La integración con Mistral OCR está prevista para la próxima fase.
            </div>
          </Card>
        </div>
      </PageBody>
    </>
  );
}
