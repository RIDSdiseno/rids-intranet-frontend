// src/components/modals-visitas/AvisoVisitaSospechosa.tsx
//
// Aviso «Revisar» para visitas con un registro posiblemente mal hecho:
// 9 h o más, cerrada otro día, cierre en el futuro, sin duración, posible duplicada
// o fuera del horario laboral.
//  - variante "chip": etiqueta pequeña con tooltip (listados).
//  - variante "banner": recuadro con los motivos (detalle de la visita).

import { Tooltip } from "antd";
import { WarningOutlined } from "@ant-design/icons";
import { evaluarVisitaSospechosa } from "./visitaSospechosa";

type Props = {
    inicio?: string | Date | null;
    fin?: string | Date | null;
    /** Estado de la visita (para «sin duración», que solo aplica a COMPLETADA) */
    status?: string | null;
    /** Motivos calculados por el backend (campo `revisar` del listado) */
    motivos?: string[] | null;
    variante?: "chip" | "banner";
    className?: string;
};

export default function AvisoVisitaSospechosa({
    inicio,
    fin,
    status,
    motivos: motivosServidor,
    variante = "chip",
    className = "",
}: Props) {
    const { sospechosa, motivos } = evaluarVisitaSospechosa(inicio, fin, { status, motivosServidor });
    if (!sospechosa) return null;

    if (variante === "banner") {
        return (
            <div
                className={`flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 ${className}`}
            >
                <WarningOutlined className="mt-0.5" />
                <div>
                    <div className="font-semibold">Visita a revisar</div>
                    <ul className="m-0 list-disc pl-4 text-xs">
                        {motivos.map((m) => (
                            <li key={m}>{m}</li>
                        ))}
                    </ul>
                    <div className="mt-1 text-xs text-amber-700">
                        Revisa el registro: puede haber quedado abierto, cerrado sin horario real, creado dos veces o con horas fuera del horario laboral.
                    </div>
                </div>
            </div>
        );
    }

    return (
        <Tooltip
            title={
                <div>
                    <div className="font-semibold">Visita a revisar</div>
                    {motivos.map((m) => (
                        <div key={m}>• {m}</div>
                    ))}
                </div>
            }
        >
            <span
                className={`inline-flex cursor-help items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ${className}`}
            >
                <WarningOutlined /> Revisar
            </span>
        </Tooltip>
    );
}
