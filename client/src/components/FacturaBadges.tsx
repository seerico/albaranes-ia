import { Mail, Cloud, Camera, FileText, Mailbox } from "lucide-react";
import { EstadoFactura, OrigenFactura } from "@/lib/api";

const ESTADOS: Record<EstadoFactura, { label: string; cls: string }> = {
  procesando: { label: "Procesando", cls: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-900/40 dark:text-slate-300 dark:border-slate-800" },
  revisada: { label: "Revisada", cls: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-900" },
  por_revisar: { label: "Por revisar", cls: "bg-amber-100 text-amber-900 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-900" },
  duplicada: { label: "Duplicada", cls: "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-900" },
  conciliada: { label: "Conciliada", cls: "bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-900" },
  pagada: { label: "Pagada", cls: "bg-emerald-700 text-white border-emerald-800" },
  retenida: { label: "Retenida", cls: "bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-900" },
};

export function EstadoFacturaBadge({ estado }: { estado: EstadoFactura | string }) {
  const e = ESTADOS[estado as EstadoFactura] || { label: estado, cls: "bg-slate-100 text-slate-700 border-slate-200" };
  return <span className={`inline-flex items-center text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full border ${e.cls}`} data-testid={`badge-estado-${estado}`}>{e.label}</span>;
}

export function OrigenIcon({ origen }: { origen: OrigenFactura | string }) {
  const map: Record<string, { Icon: any; label: string; color: string }> = {
    hotmail: { Icon: Mail, label: "Hotmail", color: "text-blue-600" },
    dropbox: { Icon: Cloud, label: "Dropbox", color: "text-sky-600" },
    foto_movil: { Icon: Camera, label: "Foto móvil", color: "text-emerald-600" },
    manual: { Icon: FileText, label: "Manual", color: "text-slate-500" },
    reenvio_email: { Icon: Mailbox, label: "Reenvío email", color: "text-violet-600" },
  };
  const m = map[origen] || map.manual;
  const I = m.Icon;
  return <span className="inline-flex items-center gap-1 text-xs text-muted-foreground" title={m.label}><I className={`w-3.5 h-3.5 ${m.color}`} /><span className="hidden sm:inline">{m.label}</span></span>;
}

export const CATEGORIAS = [
  { id: "compras", label: "Compras" },
  { id: "suministros", label: "Suministros" },
  { id: "servicios", label: "Servicios" },
  { id: "mantenimiento", label: "Mantenimiento" },
  { id: "limpieza", label: "Limpieza" },
  { id: "otros", label: "Otros" },
];
