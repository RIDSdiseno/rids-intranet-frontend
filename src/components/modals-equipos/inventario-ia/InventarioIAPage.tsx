// src/components/modals-equipos/inventario-ia/InventarioIAPage.tsx
// Página «Análisis IA» del submenú Inventario (ruta /inventario-ia).
// Antes era la pestaña «Inventario IA» de la página Empresas.
// Diseño del grupo Inventario (fondo y tarjeta como Adicionales).
import AnalisisInventarioIA from "./AnalisisInventarioIA";

export default function InventarioIAPage() {
    return (
        <div className="relative min-h-[calc(100vh/var(--app-content-zoom,1))] min-w-0 overflow-x-hidden bg-gradient-to-b from-white via-white to-cyan-50 pb-8 sm:pb-12">
            {/* Fondo */}
            <div className="pointer-events-none absolute inset-0 -z-10">
                <div className="absolute inset-0 [background:radial-gradient(circle_at_1px_1px,rgba(14,165,233,0.08)_1px,transparent_0)_0_0/22px_22px]" />
                <div className="absolute -left-32 -top-32 aspect-square w-[60vw] max-w-[520px] rounded-full bg-gradient-to-br from-cyan-200 to-indigo-200 opacity-40 blur-3xl" />
            </div>

            <div className="mx-auto mt-3 w-full max-w-[1800px] px-3 sm:mt-5 sm:px-6 lg:mt-6 lg:px-8">
                <div className="min-w-0 rounded-2xl border border-cyan-200 bg-white/90 p-4 shadow-sm backdrop-blur-xl sm:rounded-3xl sm:p-6 lg:p-8">
                    <AnalisisInventarioIA  />
                </div>
            </div>
        </div>
    );
}