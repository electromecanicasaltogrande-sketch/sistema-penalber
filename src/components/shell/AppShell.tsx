"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { Rol } from "@/lib/auth/types";
import { ImportJobProvider } from "@/lib/import/ImportJobContext";
import { idVentanaActual, type MensajeVentana } from "@/lib/ventanas";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import Ventanas from "./Ventanas";
import ImportJobIndicator from "./ImportJobIndicator";
import Calculadora from "@/components/ui/Calculadora";
import BackupAutomatico from "@/components/copias/BackupAutomatico";

export default function AppShell({
  rol,
  nombre,
  enVentana = false,
  children,
}: {
  rol: Rol;
  nombre: string;
  enVentana?: boolean; // se está mostrando dentro de una ventana del propio sistema
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  // Solo vale el valor de la primera carga: al refrescar datos el servidor no sabe si es una ventana
  const [ventana, setVentana] = useState(enVentana);
  const pathname = usePathname();

  useEffect(() => setVentana(!!idVentanaActual()), []);
  useEffect(() => {
    if (!idVentanaActual()) return;
    const mandar = (m: MensajeVentana) => window.parent.postMessage(m, window.location.origin);
    mandar({ penalber: "ruta", path: pathname });
    const foco = () => mandar({ penalber: "foco" });
    window.addEventListener("pointerdown", foco, true);
    return () => window.removeEventListener("pointerdown", foco, true);
  }, [pathname]);

  if (ventana) {
    return (
      <ImportJobProvider>
        <main className="px-3 py-3 pb-10 sm:px-4">{children}</main>
        <ImportJobIndicator />
        <Calculadora sinBoton />
      </ImportJobProvider>
    );
  }

  return (
    <ImportJobProvider>
      <div className="flex min-h-dvh">
        <Sidebar rol={rol} open={mobileOpen} onClose={() => setMobileOpen(false)} />
        <div className="min-w-0 flex-1">
          <Topbar nombre={nombre} onMenuClick={() => setMobileOpen(true)} />
          <main className="px-3 py-3 pb-24 sm:px-5 sm:py-4 lg:px-7 lg:pb-24 lg:pt-6">{children}</main>
        </div>
      </div>
      <Ventanas rol={rol} />
      <ImportJobIndicator />
      <Calculadora />
      {rol === "admin" && <BackupAutomatico />}
    </ImportJobProvider>
  );
}
