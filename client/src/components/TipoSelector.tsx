import { TIPOS, TipoProducto } from "@/lib/api";
import { Check } from "lucide-react";

export function TipoSelector({ value, onChange, label = "Tipo de producto" }: { value: TipoProducto; onChange: (v: TipoProducto) => void; label?: string }) {
  return (
    <div>
      <div className="text-sm font-medium mb-1.5">{label}</div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        {TIPOS.map((t) => {
          const active = value === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onChange(t.id)}
              className={`relative flex items-start gap-2 p-2.5 rounded-md border text-left transition-colors ${active ? "border-primary bg-primary/10" : "border-card-border hover-elevate"}`}
              data-testid={`tipo-${t.id}`}
            >
              <span className="text-xl leading-none mt-0.5">{t.emoji}</span>
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm flex items-center gap-1">
                  {t.label}
                  {active && <Check className="w-3.5 h-3.5 text-primary" />}
                </div>
                <div className="text-[11px] text-muted-foreground leading-tight">{t.descripcion}</div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function TipoBadge({ tipo, size = "xs" }: { tipo: string | null | undefined; size?: "xs" | "sm" }) {
  const t = TIPOS.find((x) => x.id === tipo) || TIPOS[0];
  const cls = size === "xs" ? "text-[10px] px-1.5 py-0.5" : "text-xs px-2 py-1";
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border font-medium ${t.color} ${cls}`}>
      <span>{t.emoji}</span>{t.label}
    </span>
  );
}
