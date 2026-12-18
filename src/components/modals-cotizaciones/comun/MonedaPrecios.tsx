// src/components/modals-cotizaciones/comun/MonedaPrecios.tsx
// Ingreso de precios de producto en CLP o en USD con tasa de cambio.
// Al pasar a USD, la tasa se llena con el dólar observado del día (si no se escribió otra).
// Todo se guarda en CLP: en USD el usuario escribe dólares y se guarda usd × tasa.
// Lo usan NewProducto y EditProducto (la conversión vive solo aquí).
import { useRef, useState } from "react";
import InputDecimal from "./InputDecimal";
import { useDolarDelDia, AvisoDolarDelDia } from "./DolarDelDia";

export type MonedaPrecios = "CLP" | "USD";

// Última tasa USD → CLP usada en un producto (se sugiere en el siguiente).
export const CLAVE_ULTIMA_TASA_USD = "producto-ultima-tasa-usd";

const redondear2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const leerTasaGuardada = (): number | null => {
    try {
        const v = Number(localStorage.getItem(CLAVE_ULTIMA_TASA_USD));
        return Number.isFinite(v) && v >= 1 ? v : null;
    } catch {
        return null;
    }
};

// Montos en CLP para mostrar: sin decimales (lo guardado conserva sus 2 decimales).
export const formatearCLP = (n: number | null | undefined) =>
    Math.round(Number(n) || 0).toLocaleString("es-CL");

// Punto de partida para reescalar al cambiar la tasa. Se calcula desde aquí y no
// paso a paso, para no acumular redondeos mientras se escribe la tasa («9», «98», «980»).
type BaseReescalado = {
    tasa: number;
    precio: number;
    precioTotal: number;
    // Lo último que se escribió al reescalar: si los precios cambian por otro lado, la base se renueva.
    ultimoPrecio: number;
    ultimoPrecioTotal: number;
};

export function useMonedaPrecios() {
    const [moneda, setMoneda] = useState<MonedaPrecios>("CLP");
    const [tasa, setTasa] = useState<number | null>(leerTasaGuardada);
    const base = useRef<BaseReescalado | null>(null);
    // Dólar observado del día (Banco Central); se usa al pasar a USD si no se escribió otra tasa.
    const dolar = useDolarDelDia();
    const tasaEditada = useRef(false);
    // Última tasa válida: si se borra el campo para escribir otra, se reescala desde esta.
    const ultimaTasaValida = useRef<number | null>(tasa !== null && tasa >= 1 ? tasa : null);

    const tasaValida = tasa !== null && tasa >= 1 ? tasa : null;

    /** true si los montos se escriben en dólares (USD con tasa válida). */
    const enUSD = moneda === "USD" && tasaValida !== null;

    /** CLP guardado → USD para mostrar (sin redondear; el input muestra 2 decimales). */
    const aUSD = (clp: number | null | undefined): number | null =>
        tasaValida && Number(clp) > 0 ? Number(clp) / tasaValida : null;

    /** USD escrito → CLP a guardar (2 decimales). */
    const aCLP = (usd: number | null | undefined): number =>
        tasaValida && usd && usd > 0 ? redondear2(usd * tasaValida) : 0;

    /**
     * Cambia la tasa. En USD, si había una tasa válida antes, devuelve los nuevos
     * costo y venta en CLP (se mantienen los dólares; el margen no cambia).
     * Devuelve null si no hay que tocar los precios.
     */
    const cambiarTasa = (
        nueva: number | null,
        precio: number,
        precioTotal: number
    ): { precio: number; precioTotal: number } | null => {
        const anterior = ultimaTasaValida.current;
        setTasa(nueva);
        tasaEditada.current = true;

        if (nueva === null || nueva < 1) return null;
        ultimaTasaValida.current = nueva;

        if (moneda !== "USD" || anterior === null || anterior === nueva) return null;

        let b = base.current;
        if (!b || b.ultimoPrecio !== precio || b.ultimoPrecioTotal !== precioTotal) {
            b = { tasa: anterior, precio, precioTotal, ultimoPrecio: precio, ultimoPrecioTotal: precioTotal };
        }

        const factor = nueva / b.tasa;
        const res = {
            precio: redondear2(b.precio * factor),
            precioTotal: redondear2(b.precioTotal * factor),
        };

        base.current = { ...b, ultimoPrecio: res.precio, ultimoPrecioTotal: res.precioTotal };
        return res;
    };

    const cambiarMoneda = (m: MonedaPrecios) => {
        setMoneda(m);
        base.current = null;

        // Al pasar a USD sin haber escrito una tasa, se propone el dólar del día.
        // Los precios siguen en CLP, así que solo cambia el equivalente en USD que se muestra.
        if (m === "USD" && !tasaEditada.current && dolar) {
            setTasa(dolar.valor);
            ultimaTasaValida.current = dolar.valor;
            return;
        }
        ultimaTasaValida.current = tasaValida;
    };

    /** Guarda la tasa usada como sugerencia para el próximo producto (llamar al guardar). */
    const recordarTasa = () => {
        if (moneda !== "USD" || tasaValida === null) return;
        try {
            localStorage.setItem(CLAVE_ULTIMA_TASA_USD, String(tasaValida));
        } catch {
            // sin almacenamiento: no pasa nada
        }
    };

    return { moneda, tasa, tasaValida, enUSD, aUSD, aCLP, cambiarTasa, cambiarMoneda, recordarTasa };
}

type FilaProps = {
    moneda: MonedaPrecios;
    onMoneda: (m: MonedaPrecios) => void;
    tasa: number | null;
    onTasa: (t: number | null) => void;
};

/** Fila de ancho completo: «Ingresar precios en: [CLP | USD]» y, con USD, «1 USD = [tasa] CLP». */
export function FilaMonedaPrecios({ moneda, onMoneda, tasa, onTasa }: FilaProps) {
    const tasaInvalida = moneda === "USD" && (tasa === null || tasa < 1);
    const dolar = useDolarDelDia();

    return (
        <div className="my-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-cyan-200 bg-white px-3 py-2 text-sm text-slate-700">
            <div className="flex items-center gap-2">
                <span className="font-medium">Ingresar precios en:</span>
                <div className="inline-flex overflow-hidden rounded-lg border border-slate-300">
                    {(["CLP", "USD"] as const).map((m) => (
                        <button
                            key={m}
                            type="button"
                            onClick={() => onMoneda(m)}
                            className={`px-3 py-1 text-sm transition ${moneda === m
                                ? "bg-cyan-600 text-white"
                                : "bg-white text-slate-600 hover:bg-slate-50"
                                }`}
                        >
                            {m}
                        </button>
                    ))}
                </div>
            </div>

            {moneda === "USD" && (
                <div className="flex items-center gap-2">
                    <span className="shrink-0">1 USD =</span>
                    <InputDecimal
                        value={tasa}
                        miles={false}
                        onChange={onTasa}
                        placeholder="Ej: 950,25"
                        className={`w-28 rounded-lg border px-3 py-1 ${tasaInvalida ? "border-rose-400" : "border-slate-300"}`}
                    />
                    <span>CLP</span>
                </div>
            )}

            {tasaInvalida && (
                <span className="text-xs text-rose-600">
                    Ingresa la tasa del dólar para escribir los precios en USD.
                </span>
            )}
            {moneda === "USD" && !tasaInvalida && (
                <span className="text-xs text-slate-500">Se guarda en pesos (CLP).</span>
            )}

            {/* «Usar» pasa por onTasa: se mantienen los USD y se recalculan los CLP */}
            {moneda === "USD" && (
                <AvisoDolarDelDia dolar={dolar} tasaActual={tasa} onUsar={onTasa} className="w-full" />
            )}
        </div>
    );
}