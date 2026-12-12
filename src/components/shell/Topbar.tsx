"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { sectionTitle } from "@/lib/nav";
import { logout } from "@/app/login/actions";
import { BotonInstalar } from "./AppInstalable";

export default function Topbar({ nombre, onMenuClick }: { nombre: string; onMenuClick: () => void }) {
  const pathname = usePathname();
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000 * 30);
    return () => clearInterval(id);
  }, []);

  const initial = nombre.charAt(0).toUpperCase();

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-bg/80 px-3.5 py-3 backdrop-blur-md sm:px-5 lg:px-7 lg:py-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          onClick={onMenuClick}
          aria-label="Abrir menú"
          className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full border border-border bg-surface text-ink lg:hidden"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        <h1 className="titulo-display truncate text-[20px] font-semibold text-ink sm:text-[26px]">{sectionTitle(pathname)}</h1>
      </div>
      <div className="flex flex-shrink-0 items-center gap-2 sm:gap-2.5">
        <BotonInstalar />
        {now && (
          <span className="hidden rounded-full border border-border bg-surface/70 px-4 py-2 text-xs font-medium text-ink-soft first-letter:uppercase md:inline-block">
            {now.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })} ·{" "}
            {now.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })}
          </span>
        )}
        <div className="flex items-center gap-2 rounded-full border border-border bg-surface/70 py-1 pl-1 pr-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-[13px] font-bold text-ink">
            {initial}
          </span>
          <span className="hidden text-xs font-semibold text-ink sm:inline">{nombre}</span>
        </div>
        <form action={logout}>
          <button
            type="submit"
            className="rounded-full border border-border bg-surface/70 px-3.5 py-2 text-xs font-medium text-ink-soft transition hover:border-danger hover:text-danger"
          >
            Salir
          </button>
        </form>
      </div>
    </header>
  );
}
