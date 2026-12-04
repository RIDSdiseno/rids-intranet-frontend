// src/components/modals-mailer/ProgramarEnvioModal.tsx
// Elegir fecha y hora (hora de Chile del navegador) para un correo masivo programado.

import { useEffect, useState } from "react";

import { DatePicker, Modal } from "antd";
import dayjs, { type Dayjs } from "dayjs";

/** Igual que el backend: al menos 2 minutos en el futuro (se deja 1 más de margen). */
const MINUTOS_MINIMOS = 3;

type Props = {
    open: boolean;
    /** ISO de la fecha actual al editar un envío programado. */
    valorInicial: string | null;
    editando: boolean;
    guardando: boolean;
    destinatarios: number;
    empresas: number;
    onCancel: () => void;
    onConfirm: (fechaIso: string) => void;
};

function sugerida(): Dayjs {
    /* Próxima hora en punto con al menos 30 minutos de margen */
    return dayjs().add(30, "minute").add(1, "hour").startOf("hour");
}

function textoFaltante(fecha: Dayjs): string {
    const minutos = fecha.diff(dayjs(), "minute");

    if (minutos < 0) return "ya pasó";
    if (minutos < 60) return `en ${minutos} min`;

    const horas = Math.floor(minutos / 60);

    if (horas < 48) return `en ${horas} h ${minutos % 60} min`;

    return `en ${Math.floor(horas / 24)} días`;
}

export default function ProgramarEnvioModal({
    open,
    valorInicial,
    editando,
    guardando,
    destinatarios,
    empresas,
    onCancel,
    onConfirm,
}: Props) {
    const [fecha, setFecha] = useState<Dayjs | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (open) {
            setFecha(valorInicial ? dayjs(valorInicial) : sugerida());
            setError(null);
        }
    }, [open, valorInicial]);

    function confirmar() {
        if (!fecha) {
            setError("Elige la fecha y la hora.");
            return;
        }

        if (fecha.isBefore(dayjs().add(MINUTOS_MINIMOS, "minute"))) {
            setError(`La fecha debe ser al menos ${MINUTOS_MINIMOS} minutos en el futuro.`);
            return;
        }

        setError(null);
        onConfirm(fecha.second(0).millisecond(0).toISOString());
    }

    return (
        <Modal
            open={open}
            title={editando ? "Guardar cambios del envío programado" : "Programar envío"}
            okText={editando ? "Guardar cambios" : "Programar"}
            cancelText="Volver"
            confirmLoading={guardando}
            onOk={confirmar}
            onCancel={onCancel}
            destroyOnHidden
            zIndex={1300}
        >
            <div className="flex flex-col gap-3">
                <p className="text-sm text-slate-600">
                    El correo saldrá automáticamente en la fecha y hora indicadas (hora de Chile).
                </p>

                <DatePicker
                    showTime={{ format: "HH:mm", minuteStep: 5 }}
                    format="DD-MM-YYYY HH:mm"
                    value={fecha}
                    onChange={(valor) => setFecha(valor)}
                    disabledDate={(dia) => dia.isBefore(dayjs().startOf("day"))}
                    allowClear={false}
                    className="w-full"
                    getPopupContainer={(nodo) => nodo.parentElement ?? document.body}
                />

                {fecha && (
                    <p className="text-xs text-slate-500">
                        {fecha.format("DD-MM-YYYY [a las] HH:mm")} · {textoFaltante(fecha)}
                    </p>
                )}

                <div className="rounded-xl border border-cyan-100 bg-cyan-50 p-3 text-xs text-cyan-800">
                    {empresas > 0 ? (
                        <>
                            Hoy serían <b>{destinatarios}</b> destinatarios. Los de las <b>{empresas}</b> empresa(s) elegidas se
                            calculan <b>al momento de enviar</b>: entran los solicitantes activos nuevos y salen los que se
                            desactiven. Las personas que desmarcaste se mantienen fuera.
                        </>
                    ) : (
                        <>
                            Se enviará a las <b>{destinatarios}</b> personas marcadas (las que sigan activas al momento de enviar).
                        </>
                    )}{" "}
                    Si usas una plantilla, se envía la versión que tenga en ese momento.
                </div>

                {error && <p className="text-sm text-red-600">{error}</p>}
            </div>
        </Modal>
    );
}