import { useState } from "react";
import { api, Usuario } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { motion } from "framer-motion";
import { Smartphone, Apple, Info } from "lucide-react";
import { toast } from "sonner";

export default function Login({ onLogged }: { onLogged: (u: Usuario) => void }) {
  const [email, setEmail] = useState("borja@bar.com");
  const [password, setPassword] = useState("albaranes2026");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const u = await api.post<Usuario>("/api/auth/login", { email, password });
      toast.success(`Hola, ${u.nombre}`);
      onLogged(u);
    } catch (err: any) {
      toast.error(err.message || "Error de inicio de sesión");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-background">
      {/* Panel izquierdo: branding */}
      <div className="hidden lg:flex flex-col justify-between p-12 bg-gradient-to-br from-primary to-amber-700 text-primary-foreground">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-white/15 backdrop-blur grid place-items-center font-bold text-2xl">A</div>
          <div>
            <div className="font-semibold text-lg">Albaranes IA</div>
            <div className="text-sm opacity-80">Mamahuhu · Gijón</div>
          </div>
        </div>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
          <h1 className="text-4xl font-bold leading-tight tracking-tight max-w-md">
            Captura, mapea y exporta a Ágora en <span className="underline decoration-white/50">segundos</span>.
          </h1>
          <p className="mt-4 text-white/85 max-w-md">
            Saca foto al albarán, confirma los productos sugeridos y descarga el CSV listo para importar.
            Aprende del histórico — cada albarán mapeado lo recuerda para siempre.
          </p>
        </motion.div>
        <div className="text-xs opacity-70">© Seerico Food S.L. · NIF B70636279</div>
      </div>

      {/* Panel derecho: formulario */}
      <div className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-sm">
          <div className="lg:hidden flex items-center gap-2 mb-8">
            <div className="w-10 h-10 rounded-lg bg-primary text-primary-foreground grid place-items-center font-bold text-lg">A</div>
            <div>
              <div className="font-semibold">Albaranes IA</div>
              <div className="text-xs text-muted-foreground">Mamahuhu</div>
            </div>
          </div>

          <h2 className="text-2xl font-bold tracking-tight">Inicia sesión</h2>
          <p className="text-sm text-muted-foreground mt-1">Accede a tu panel para gestionar albaranes.</p>

          <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required data-testid="input-email" />
            </div>
            <div>
              <Label htmlFor="password">Contraseña</Label>
              <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required data-testid="input-password" />
            </div>
            <Button type="submit" className="w-full" disabled={loading} data-testid="button-login">
              {loading ? "Entrando…" : "Entrar"}
            </Button>
          </form>

          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-900 p-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold mb-0.5">Credenciales de prueba</div>
              <div>Email: <span className="font-mono">borja@bar.com</span></div>
              <div>Contraseña: <span className="font-mono">albaranes2026</span></div>
            </div>
          </div>

          <Accordion type="single" collapsible className="mt-6">
            <AccordionItem value="install">
              <AccordionTrigger className="text-sm" data-testid="accordion-install">¿Cómo instalar en mi móvil?</AccordionTrigger>
              <AccordionContent>
                <div className="space-y-3 text-sm text-muted-foreground">
                  <div className="flex gap-2">
                    <Apple className="w-4 h-4 mt-0.5 shrink-0" />
                    <div>
                      <div className="font-medium text-foreground">iPhone (Safari)</div>
                      Pulsa el botón <em>Compartir</em> en la barra inferior y elige <em>Añadir a pantalla de inicio</em>.
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Smartphone className="w-4 h-4 mt-0.5 shrink-0" />
                    <div>
                      <div className="font-medium text-foreground">Android (Chrome)</div>
                      Toca el menú de los tres puntos arriba a la derecha y elige <em>Instalar app</em>.
                    </div>
                  </div>
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </div>
      </div>
    </div>
  );
}
