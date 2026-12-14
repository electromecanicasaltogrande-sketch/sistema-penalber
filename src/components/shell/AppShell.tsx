"use client";

import { useState } from "react";
import type { Rol } from "@/lib/auth/types";
import { ImportJobProvider } from "@/lib/import/ImportJobContext";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import ImportJobIndicator from "./ImportJobIndicator";
import Calculadora from "@/components/ui/Calculadora";
import BackupAutomatico from "@/components/copias/BackupAutomatico";

export default function AppShell({
  rol,
  nombre,
  children,
}: {
  rol: Rol;
  nombre: string;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <ImportJobProvider>
      <div className="flex min-h-dvh">
        <Sidebar rol={rol} open={mobileOpen} onClose={() => setMobileOpen(false)} />
        <div className="min-w-0 flex-1">
          <Topbar nombre={nombre} onMenuClick={() => setMobileOpen(true)} />
          <main className="px-3 py-3 pb-24 sm:px-5 sm:py-4 lg:px-7 lg:py-6">{children}</main>
        </div>
      </div>
      <ImportJobIndicator />
      <Calculadora />
      {rol === "admin" && <BackupAutomatico />}
    </ImportJobProvider>
  );
}
