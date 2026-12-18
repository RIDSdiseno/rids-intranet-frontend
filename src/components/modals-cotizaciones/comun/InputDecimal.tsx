// src/components/modals-cotizaciones/comun/InputDecimal.tsx
// Campo numérico que acepta decimales en formato chileno:
//   coma decimal y punto de miles  →  «18.500,50» = 18500.5   «950,25» = 950.25
//   también punto decimal si hay 1–2 decimales  →  «950.25» = 950.25   (pero «1.500» = 1500)
// Mientras se escribe se respeta el texto tal cual; al salir del campo se muestra formateado.
import { useState } from "react";

/** Convierte el texto escrito a número (null si está vacío o no es válido). */
export function parsearDecimalCL(texto: string, decimales = 2): number | null {
    let t = texto.trim().replace(/\s/g, "").replace(/[^\d.,]/g, "");

    if (!t) return null;

    if (t.includes(",")) {
        // Coma decimal: los puntos son separadores de miles.
        t = t.replace(/\./g, "");
        const [entero = "", ...resto] = t.split(",");
        t = `${entero}.${resto.join("")}`;
    } else if (!/^\d+\.\d{1,2}$/.test(t)) {
        // Sin coma: los puntos son de miles, salvo «12.5» o «12.50» (punto decimal).
        t = t.replace(/\./g, "");
    }

    if (t === "." || t === "") return null;

    const n = Number(t);
    if (!Number.isFinite(n)) return null;

    const factor = 10 ** decimales;
    return Math.round((n + Number.EPSILON) * factor) / factor;
}

/** Formato chileno con hasta `decimales` decimales. Vacío si es 0, null o inválido. */
export function formatearDecimalCL(valor: number | null | undefined, decimales = 2, miles = true): string {
    const n = Number(valor);
    if (!Number.isFinite(n) || n <= 0) return "";
    return n.toLocaleString("es-CL", {
        minimumFractionDigits: 0,
        maximumFractionDigits: decimales,
        useGrouping: miles,
    });
}

type Props = {
    value: number | null | undefined;
    onChange: (valor: number | null) => void;
    decimales?: number;
    /** Separador de miles al mostrar (por defecto sí). */
    miles?: boolean;
    placeholder?: string;
    className?: string;
    disabled?: boolean;
};

export default function InputDecimal({
    value,
    onChange,
    decimales = 2,
    miles = true,
    placeholder,
    className,
    disabled,
}: Props) {
    // Texto mientras el campo tiene el foco; null = mostrar el valor formateado.
    const [texto, setTexto] = useState<string | null>(null);

    return (
        <input
            type="text"
            inputMode="decimal"
            value={texto ?? formatearDecimalCL(value, decimales, miles)}
            onFocus={() => setTexto(formatearDecimalCL(value, decimales, miles))}
            onChange={(e) => {
                const crudo = e.target.value.replace(/[^\d.,]/g, "");
                setTexto(crudo);
                onChange(parsearDecimalCL(crudo, decimales));
            }}
            onBlur={() => setTexto(null)}
            placeholder={placeholder}
            className={className}
            disabled={disabled}
        />
    );
}