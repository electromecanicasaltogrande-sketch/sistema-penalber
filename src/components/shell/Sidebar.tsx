"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Rol } from "@/lib/auth/types";
import { navForRol } from "@/lib/nav";

export default function Sidebar({
  rol,
  open,
  onClose,
}: {
  rol: Rol;
  open: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const groups = navForRol(rol);

  return (
    <>
      {open && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          aria-hidden
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-screen w-[236px] flex-shrink-0 flex-col bg-sidebar px-3 py-5 text-sidebar-ink transition-transform duration-200 lg:sticky lg:top-0 lg:z-auto lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="mb-3 flex items-center gap-2.5 px-2 pb-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-accent text-ink">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M13 2L4 14h7l-1 8 9-12h-7z" />
            </svg>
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
                  item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    className={`mb-0.5 block rounded-full px-4 py-2.5 text-[13.5px] font-medium transition-colors duration-150 ${
                      active
                        ? "bg-accent font-semibold text-ink"
                        : "text-sidebar-ink hover:bg-white/[0.07] hover:text-white"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
}
