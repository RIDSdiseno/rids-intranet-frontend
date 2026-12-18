// src/components/modals-cotizaciones/comun/DolarDelDia.tsx
// Dólar observado del día desde el backend (GET /tipo-cambio/usd; Banco Central o mindicador).
// Se pide una sola vez por carga de página y lo comparten productos y cotizaciones.
import { useEffect, useState } from "react";
import { useApi } from "./useApi";

export interface DolarDelDia {
    valor: number;
    fecha: string; // YYYY-MM-DD
    fuente: "BCCH" | "MINDICADOR";
}

// Caché del módulo: una petición por página; si falla, se reintenta en la próxima apertura.
let pedido: Promise<DolarDelDia | null> | null = null;

/** Trae el dólar del día. `activo` = false no hace la petición (ej. modal cerrado). */
export function useDolarDelDia(activo = true): DolarDelDia | null {
    const { fetchApi } = useApi();
    const [dolar, setDolar] = useState<DolarDelDia | null>(null);

    useEffect(() => {
        if (!activo) return;
        let vigente = true;

        if (!pedido) {
            pedido = fetchApi("/tipo-cambio/usd")
                .then((d: any) =>
                    d && Number(d.valor) > 0
                        ? { valor: Number(d.valor), fecha: String(d.fecha), fuente: d.fuente }
                        : null
                )
                .catch(() => null)
                .then((d: DolarDelDia | null) => {
                    if (!d) pedido = null; // permite reintentar más tarde
                    return d;
                });
        }

        pedido.then((d) => {
            if (vigente) setDolar(d);
        });

        return () => {
            vigente = false;
        };
        // fetchApi cambia en cada render; la petición depende solo de `activo`.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activo]);

    return dolar;
}

const formatearFecha = (iso: string) => {
    const [y, m, d] = iso.split("-");
    return y && m && d ? `${d}-${m}-${y}` : iso;
};

type AvisoProps = {
    dolar: DolarDelDia | null;
    tasaActual: number | null | undefined;
    onUsar: (valor: number) => void;
    className?: string;
};

/** «Dólar observado 15-12-2026: 1.027,24 (Banco Central)» + botón «Usar» si la tasa actual es distinta. */
export function AvisoDolarDelDia({ dolar, tasaActual, onUsar, className }: AvisoProps) {
    if (!dolar) return null;

    const igual = Math.abs(Number(tasaActual || 0) - dolar.valor) < 0.005;
    const fuente = dolar.fuente === "BCCH" ? "Banco Central" : "mindicador.cl";

    return (
        <div className={`flex flex-wrap items-center gap-2 text-xs text-slate-500 ${className ?? ""}`}>
            <span>
                Dólar observado {formatearFecha(dolar.fecha)}:{" "}
                <strong className="text-slate-700">
                    {dolar.valor.toLocaleString("es-CL", { maximumFractionDigits: 2 })}
                </strong>{" "}
                ({fuente})
            </span>
            {!igual && (
                <button
                    type="button"
                    onClick={() => onUsar(dolar.valor)}
                    className="rounded-md border border-cyan-300 bg-white px-2 py-0.5 font-medium text-cyan-700 hover:bg-cyan-50"
                >
                    Usar
                </button>
            )}
        </div>
    );
}