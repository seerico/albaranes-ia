import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader, PageBody } from "@/components/PageHeader";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Plus, Trash2, Shield, User as UserIcon } from "lucide-react";

interface UserRow { id: number; email: string; nombre: string; rol: "admin" | "operador"; creado: number; }

export default function Usuarios() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery<UserRow[]>({ queryKey: ["/api/usuarios"] });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ email: "", password: "", nombre: "", rol: "operador" as "admin" | "operador" });

  async function crear() {
    if (!form.email || !form.password || !form.nombre) { toast.error("Faltan campos"); return; }
    try {
      await api.post("/api/usuarios", form);
      toast.success("Usuario creado");
      setOpen(false); setForm({ email: "", password: "", nombre: "", rol: "operador" });
      qc.invalidateQueries({ queryKey: ["/api/usuarios"] });
    } catch (e: any) { toast.error(e.message); }
  }
  async function eliminar(u: UserRow) {
    if (!confirm(`¿Eliminar usuario ${u.email}?`)) return;
    try { await api.del(`/api/usuarios/${u.id}`); toast.success("Eliminado"); qc.invalidateQueries({ queryKey: ["/api/usuarios"] }); }
    catch (e: any) { toast.error(e.message); }
  }

  return (
    <>
      <PageHeader
        title="Usuarios"
        description="Gestiona quién puede acceder a la app"
        breadcrumb={[{ label: "Inicio", href: "/" }, { label: "Usuarios" }]}
        actions={<Button onClick={() => setOpen(true)} data-testid="button-nuevo-usuario"><Plus className="w-4 h-4 mr-2" />Nuevo usuario</Button>}
      />
      <PageBody>
        <Card className="overflow-hidden">
          {isLoading && <div className="p-6 text-sm text-muted-foreground">Cargando…</div>}
          {data && data.length === 0 && <div className="p-8 text-center text-sm text-muted-foreground">Sin usuarios.</div>}
          {data && data.length > 0 && (
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="text-left px-4 py-2.5 font-medium">Nombre</th>
                  <th className="text-left px-4 py-2.5 font-medium">Email</th>
                  <th className="text-left px-4 py-2.5 font-medium">Rol</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {data.map((u) => (
                  <tr key={u.id} className="border-t border-border" data-testid={`row-usuario-${u.id}`}>
                    <td className="px-4 py-2.5 font-medium flex items-center gap-2">
                      {u.rol === "admin" ? <Shield className="w-4 h-4 text-primary" /> : <UserIcon className="w-4 h-4 text-muted-foreground" />}
                      {u.nombre}
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">{u.email}</td>
                    <td className="px-4 py-2.5">
                      <span className={`text-[10px] uppercase tracking-wide px-2 py-0.5 rounded-full font-semibold ${u.rol === "admin" ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"}`}>{u.rol}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button onClick={() => eliminar(u)} className="p-2 rounded-md hover-elevate text-rose-700" data-testid={`button-eliminar-${u.id}`}><Trash2 className="w-4 h-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </PageBody>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Crear usuario</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Nombre</Label><Input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} data-testid="input-nombre" /></div>
            <div><Label>Email</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} data-testid="input-email" /></div>
            <div><Label>Contraseña</Label><Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} data-testid="input-password" /></div>
            <div>
              <Label>Rol</Label>
              <Select value={form.rol} onValueChange={(v) => setForm({ ...form, rol: v as any })}>
                <SelectTrigger data-testid="select-rol"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="operador">Operador (sólo gestiona albaranes)</SelectItem>
                  <SelectItem value="admin">Administrador (todo)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button onClick={crear} className="w-full" data-testid="button-crear-usuario">Crear</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
