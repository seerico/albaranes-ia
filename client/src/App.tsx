import { Switch, Route, Router, useLocation, Link, Redirect } from "wouter";
import { useHashLocation } from "wouter/use-hash-location";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useEffect, useState } from "react";
import { api, Usuario, Stats } from "@/lib/api";
import {
  Home, FileUp, FileClock, Link2, Package, BarChart3, Settings as SettingsIcon, LogOut, Users, AlertTriangle, Utensils, Receipt,
} from "lucide-react";

import Login from "@/pages/Login";
import Dashboard from "@/pages/Dashboard";
import NuevoAlbaran from "@/pages/NuevoAlbaran";
import DetalleAlbaran from "@/pages/DetalleAlbaran";
import Historico from "@/pages/Historico";
import Mapeos from "@/pages/Mapeos";
import Catalogo from "@/pages/Catalogo";
import Comparativa from "@/pages/Comparativa";
import TapaCortesia from "@/pages/TapaCortesia";
import Configuracion from "@/pages/Configuracion";
import Usuarios from "@/pages/Usuarios";
import ProductosPendientes from "@/pages/ProductosPendientes";
import FacturasDashboard from "@/pages/FacturasDashboard";
import FacturasBandeja from "@/pages/FacturasBandeja";
import NuevaFactura from "@/pages/NuevaFactura";
import DetalleFactura from "@/pages/DetalleFactura";
import Cotejo from "@/pages/Cotejo";
import CierreMensual from "@/pages/CierreMensual";
import NotFound from "@/pages/not-found";

const NAV = [
  { href: "/", label: "Inicio", icon: Home },
  { href: "/nuevo", label: "Nuevo albarán", icon: FileUp },
  { href: "/historico", label: "Histórico", icon: FileClock },
  { href: "/mapeos", label: "Mapeos", icon: Link2 },
  { href: "/catalogo", label: "Catálogo", icon: Package },
  { href: "/comparativa", label: "Comparativa", icon: BarChart3 },
  { href: "/facturas", label: "Facturas", icon: Receipt },
  { href: "/tapa-cortesia", label: "Tapa Cortesía", icon: Utensils },
  { href: "/pendientes", label: "Pendientes", icon: AlertTriangle, badge: true },
  { href: "/configuracion", label: "Configuración", icon: SettingsIcon },
];

function Sidebar({ user, onLogout, nombreBar, badgePendientes }: { user: Usuario; onLogout: () => void; nombreBar: string; badgePendientes: number }) {
  const [loc] = useLocation();
  return (
    <aside className="hidden md:flex md:flex-col w-60 shrink-0 bg-sidebar border-r border-sidebar-border h-screen sticky top-0">
      <div className="px-5 py-5 border-b border-sidebar-border">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-lg bg-primary text-primary-foreground grid place-items-center font-bold text-lg">A</div>
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-sm tracking-tight">Albaranes IA</div>
            <div className="text-xs text-muted-foreground truncate" data-testid="text-bar-name">{nombreBar}</div>
          </div>
        </div>
      </div>
      <nav className="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto">
        {NAV.map((item) => {
          const active = loc === item.href || (item.href !== "/" && loc.startsWith(item.href));
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href} data-testid={`link-nav-${item.label.toLowerCase().replace(/[^a-z]/g, "-")}`}>
              <a className={`flex items-center gap-2.5 px-3 py-2 rounded-md text-sm transition-colors ${active ? "bg-primary text-primary-foreground" : "text-sidebar-foreground hover-elevate"}`}>
                <Icon className="w-4 h-4" />
                <span className="flex-1">{item.label}</span>
                {item.badge && badgePendientes > 0 && (
                  <span className={`text-[10px] font-semibold rounded-full min-w-[18px] h-[18px] grid place-items-center px-1.5 ${active ? "bg-primary-foreground text-primary" : "bg-amber-500 text-white"}`} data-testid="badge-pendientes">{badgePendientes}</span>
                )}
              </a>
            </Link>
          );
        })}
        {user.rol === "admin" && (
          <Link href="/usuarios" data-testid="link-nav-usuarios">
            <a className={`flex items-center gap-2.5 px-3 py-2 rounded-md text-sm transition-colors ${loc.startsWith("/usuarios") ? "bg-primary text-primary-foreground" : "text-sidebar-foreground hover-elevate"}`}>
              <Users className="w-4 h-4" />
              <span>Usuarios</span>
            </a>
          </Link>
        )}
      </nav>
      <div className="px-3 py-3 border-t border-sidebar-border">
        <div className="flex items-center gap-2.5 px-2 py-1.5">
          <div className="w-8 h-8 rounded-full bg-accent text-accent-foreground grid place-items-center font-semibold text-sm">
            {user.nombre.charAt(0).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium truncate" data-testid="text-user-name">{user.nombre}</div>
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{user.rol}</div>
          </div>
          <button onClick={onLogout} className="p-2 rounded-md hover-elevate" title="Cerrar sesión" data-testid="button-logout">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}

function BottomBar({ badgePendientes }: { badgePendientes: number }) {
  const [loc] = useLocation();
  // Móvil: 5 items principales (incluye pendientes para que el badge se vea)
  // NAV order: 0 Inicio, 1 Nuevo, 2 Histórico, 3 Mapeos, 4 Catálogo, 5 Comparativa, 6 Facturas, 7 Tapa, 8 Pendientes, 9 Config
  const items = [NAV[0], NAV[1], NAV[6], NAV[2], NAV[8]]; // Inicio, Nuevo, Facturas, Histórico, Pendientes
  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-sidebar border-t border-sidebar-border z-40 safe-bottom">
      <div className="grid grid-cols-5">
        {items.map((item) => {
          const Icon = item.icon;
          const active = loc === item.href || (item.href !== "/" && loc.startsWith(item.href));
          return (
            <Link key={item.href} href={item.href} data-testid={`link-bottom-${item.label.toLowerCase().replace(/[^a-z]/g, "-")}`}>
              <a className={`flex flex-col items-center justify-center py-2 gap-0.5 relative ${active ? "text-primary" : "text-muted-foreground"}`}>
                <Icon className="w-5 h-5" />
                <span className="text-[10px]">{item.label.split(" ")[0]}</span>
                {item.badge && badgePendientes > 0 && (
                  <span className="absolute top-1 right-[20%] text-[9px] font-semibold rounded-full min-w-[16px] h-[16px] grid place-items-center px-1 bg-amber-500 text-white">{badgePendientes}</span>
                )}
              </a>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

function ProtectedShell({ user, onLogout }: { user: Usuario; onLogout: () => void }) {
  const { data: cfg } = useQuery<Record<string, string>>({ queryKey: ["/api/config"] });
  const { data: stats } = useQuery<Stats>({ queryKey: ["/api/stats"] });
  const nombreBar = cfg?.nombre_bar || "Mamahuhu";
  const badgePendientes = stats?.productos_pendientes || 0;
  return (
    <div className="min-h-screen flex bg-background">
      <Sidebar user={user} onLogout={onLogout} nombreBar={nombreBar} badgePendientes={badgePendientes} />
      <main className="flex-1 min-w-0 pb-16 md:pb-0">
        <Switch>
          <Route path="/" component={Dashboard} />
          <Route path="/nuevo" component={NuevoAlbaran} />
          <Route path="/historico" component={Historico} />
          <Route path="/albaran/:id">{(p: any) => <DetalleAlbaran id={Number(p.id)} />}</Route>
          <Route path="/mapeos" component={Mapeos} />
          <Route path="/catalogo" component={Catalogo} />
          <Route path="/comparativa" component={Comparativa} />
          <Route path="/tapa-cortesia" component={TapaCortesia} />
          <Route path="/facturas" component={FacturasDashboard} />
          <Route path="/facturas/bandeja" component={FacturasBandeja} />
          <Route path="/facturas/nueva" component={NuevaFactura} />
          <Route path="/facturas/cotejo" component={Cotejo} />
          <Route path="/facturas/cierre" component={CierreMensual} />
          <Route path="/facturas/:id">{(p: any) => <DetalleFactura id={Number(p.id)} />}</Route>
          <Route path="/pendientes" component={ProductosPendientes} />
          <Route path="/configuracion" component={Configuracion} />
          {user.rol === "admin" && <Route path="/usuarios" component={Usuarios} />}
          <Route component={NotFound} />
        </Switch>
      </main>
      <BottomBar badgePendientes={badgePendientes} />
    </div>
  );
}

function AppRouter() {
  const [user, setUser] = useState<Usuario | null | undefined>(undefined);
  const [, navigate] = useLocation();

  async function loadMe() {
    try { const me = await api.get<Usuario>("/api/auth/me"); setUser(me); }
    catch { setUser(null); }
  }
  useEffect(() => { loadMe(); }, []);

  if (user === undefined) {
    return <div className="min-h-screen grid place-items-center bg-background"><div className="text-muted-foreground text-sm">Cargando…</div></div>;
  }

  if (!user) {
    return (
      <Switch>
        <Route path="/login"><Login onLogged={(u) => { setUser(u); navigate("/"); }} /></Route>
        <Route><Redirect to="/login" /></Route>
      </Switch>
    );
  }

  async function handleLogout() {
    try { await api.post("/api/auth/logout"); } catch {}
    setUser(null);
    navigate("/login");
  }

  return (
    <Switch>
      <Route path="/login"><Redirect to="/" /></Route>
      <Route><ProtectedShell user={user} onLogout={handleLogout} /></Route>
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster richColors position="top-right" />
        <Router hook={useHashLocation}>
          <AppRouter />
        </Router>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
