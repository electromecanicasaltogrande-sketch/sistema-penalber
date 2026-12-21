"use client";

import { Simbolo } from "@/components/ui/Logo";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Rol } from "@/lib/auth/types";
import { navForRol } from "@/lib/nav";
import { avisarVentanas } from "@/lib/ventanas";

// Cartelito que sigue al mouse mientras se arrastra una sección del menú
function imagenArrastre(e: React.DragEvent, texto: string) {
  const el = document.createElement("div");
  el.textContent = texto;
  el.style.cssText =
    "position:fixed;top:-100px;left:0;padding:10px 18px;border-radius:999px;background:#e8b931;color:#16160f;font:600 14px sans-serif";
  document.body.appendChild(el);
  e.dataTransfer.setDragImage(el, 20, 18);
  setTimeout(() => el.remove(), 0);
}

export default function Sidebar({ rol, open, onClose }: { rol: Rol; open: boolean; onClose: () => void }) {
  const pathname = usePathname();
  const groups = navForRol(rol);

  return (
    <>
      {open && <div onClick={onClose} className="fixed inset-0 z-40 bg-black/40 lg:hidden" aria-hidden />}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-[236px] flex-shrink-0 flex-col bg-sidebar px-3 py-5 text-sidebar-ink transition-transform duration-200 lg:sticky lg:top-0 lg:z-auto lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="mb-3 flex items-center gap-2.5 px-2 pb-4">
          <span className="flex h-11 w-[68px] shrink-0 items-center justify-center rounded-[14px] bg-white">
            <Simbolo className="h-8" />
          </span>
          <span>
            <span className="titulo-display block text-[19px] font-semibold leading-tight text-white">Peñalber</span>
            <span className="block text-[11px] text-sidebar-ink-dim">Sistema de gestión</span>
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="px-4 pb-1.5 pt-4 text-[10.5px] font-semibold uppercase tracking-wider text-sidebar-ink-dim">
                {group.label}
              </p>
              {group.items.map((item) => {
                const active =
                  item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <div key={item.href} className="group relative mb-0.5">
                    <Link
                      href={item.href}
                      onClick={() => {
                        onClose();
                        avisarVentanas({ t: "ver-principal" });
                      }}
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = "copy";
                        imagenArrastre(e, item.label);
                        // Chrome corta el arrastre si la pantalla cambia en este mismo instante
                        setTimeout(() => avisarVentanas({ t: "arrastrar", pagina: { href: item.href, label: item.label } }), 0);
                      }}
                      onDragEnd={() => avisarVentanas({ t: "arrastrar", pagina: null })}
                      className={`block rounded-full px-4 py-2.5 text-[13.5px] font-medium transition-colors duration-150 ${
                        active ? "bg-accent font-semibold text-ink" : "text-sidebar-ink hover:bg-white/[0.07] hover:text-white"
                      }`}
                    >
                      {item.label}
                    </Link>
                    <button
                      type="button"
                      onClick={() => avisarVentanas({ t: "abrir", href: item.href })}
                      title="Abrir en una ventana aparte (también podés arrastrarla)"
                      aria-label={`Abrir ${item.label} en una ventana aparte`}
                      className={`absolute right-1 top-1/2 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100 lg:flex ${
                        active ? "text-ink hover:bg-black/10" : "text-sidebar-ink hover:bg-white/15"
                      }`}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="h-4 w-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden
                      >
                        <path d="M10 5H5v14h14v-5M14 4h6v6M20 4l-9 9" />
                      </svg>
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
}
