import { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Link } from "wouter";

export function PageHeader({ title, breadcrumb, actions, description }: { title: string; breadcrumb?: Array<{ label: string; href?: string }>; actions?: ReactNode; description?: string }) {
  return (
    <div className="px-5 sm:px-8 pt-6 pb-5 border-b border-border bg-background sticky top-0 z-20 backdrop-blur supports-[backdrop-filter]:bg-background/85">
      {breadcrumb && breadcrumb.length > 0 && (
        <nav className="text-xs text-muted-foreground mb-1 flex items-center gap-1 flex-wrap">
          {breadcrumb.map((b, i) => (
            <span key={i} className="flex items-center gap-1">
              {i > 0 && <ChevronRight className="w-3 h-3" />}
              {b.href ? <Link href={b.href}><a className="hover:text-foreground">{b.label}</a></Link> : <span>{b.label}</span>}
            </span>
          ))}
        </nav>
      )}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight" data-testid="text-page-title">{title}</h1>
          {description && <p className="text-sm text-muted-foreground mt-0.5">{description}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function PageBody({ children }: { children: ReactNode }) {
  return <div className="px-5 sm:px-8 py-6 max-w-[1400px] mx-auto">{children}</div>;
}
