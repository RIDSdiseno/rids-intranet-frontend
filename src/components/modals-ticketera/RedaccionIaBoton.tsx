// src/components/modals-ticketera/RedaccionIaBoton.tsx
// Botón «IA» del cuadro de respuesta del ticket (solo usuarios internos):
//   Sugerir respuesta · Mejorar mi texto · Escribir con indicaciones…
// El resultado reemplaza el texto del cuadro; «Deshacer» recupera lo anterior.
// Fuente: POST /helpdesk/tickets/:id/ia/redactar

import { useEffect, useState } from "react";
import { Alert, Button, Dropdown, Input, Modal, Tooltip, message } from "antd";
import { BulbOutlined, EditOutlined, FormOutlined, LoadingOutlined, RobotOutlined, UndoOutlined, SnippetsOutlined } from "@ant-design/icons";

import RespuestasGuardadasModal from "./RespuestasGuardadasModal";

import { api } from "../../api/api";

type Modo = "SUGERIR" | "MEJORAR" | "INDICACIONES";

type Props = {
    ticketId: number;
    texto: string;
    onTexto: (nuevo: string) => void;
};

export default function RedaccionIaBoton({ ticketId, texto, onTexto }: Props) {
    const [cargando, setCargando] = useState<Modo | null>(null);
    const [anterior, setAnterior] = useState<{ texto: string; generado: string } | null>(null);
    const [indicacionesAbierto, setIndicacionesAbierto] = useState(false);
    const [instruccion, setInstruccion] = useState("");
    const [menuAbierto, setMenuAbierto] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [respuestasAbierto, setRespuestasAbierto] = useState(false);
    /** Título de la respuesta guardada en que se basó la última sugerencia de la IA. */
    const [basadaEn, setBasadaEn] = useState<string | null>(null);

    /* Al cambiar de ticket se olvida el «Deshacer» */
    useEffect(() => {
        setAnterior(null);
        setBasadaEn(null);
    }, [ticketId]);

    /* Si el técnico edita el texto generado, «Deshacer» sigue disponible hasta que lo use o vuelva a generar */
    const puedeDeshacer = anterior !== null;

    const redactar = async (modo: Modo, extra?: { instruccion?: string }) => {
        if (modo === "MEJORAR" && !texto.trim()) {
            message.info("Escribe primero el texto que quieres mejorar.");
            return;
        }

        setCargando(modo);
        setError(null);
        try {
            const resp = await api.post<{
                ok: boolean;
                data: { texto: string; basadaEn?: { id: number; titulo: string } | null; restantes?: number | null };
            }>(`/helpdesk/tickets/${ticketId}/ia/redactar`, {
                modo,
                texto,
                instruccion: extra?.instruccion,
            });

            const generado = resp.data?.data?.texto ?? "";
            if (!generado.trim()) {
                message.warning("La IA no devolvió texto. Intenta de nuevo.");
                return;
            }

            setAnterior({ texto, generado });
            setBasadaEn(resp.data?.data?.basadaEn?.titulo ?? null);
            onTexto(generado);

            const restantes = resp.data?.data?.restantes;
            if (typeof restantes === "number" && restantes <= 10) {
                message.info(
                    restantes === 0
                        ? "Usaste tu última redacción con IA disponible en estas 24 horas."
                        : `Te quedan ${restantes} redacciones con IA en estas 24 horas.`
                );
            }
            setIndicacionesAbierto(false);
            setInstruccion("");
        } catch (err: any) {
            const texto = err?.response?.data?.message ?? "No se pudo generar el texto.";
            setError(texto);
            message.error(texto);
        } finally {
            setCargando(null);
        }
    };

    const deshacer = () => {
        if (!anterior) return;
        onTexto(anterior.texto);
        setAnterior(null);
        setBasadaEn(null);
    };

    /* Inserta una respuesta guardada (reemplaza el texto; «Deshacer» la quita) */
    const insertarGuardada = (nuevo: string) => {
        setAnterior({ texto, generado: nuevo });
        setBasadaEn(null);
        onTexto(nuevo);
    };

    return (
        <div className="mb-2 flex items-center gap-2">
            <Dropdown
                trigger={["click"]}
                open={menuAbierto}
                onOpenChange={setMenuAbierto}
                disabled={cargando !== null}
                menu={{
                    items: [
                        { key: "SUGERIR", icon: <BulbOutlined />, label: "Sugerir respuesta" },
                        { key: "MEJORAR", icon: <EditOutlined />, label: "Mejorar mi texto" },
                        { key: "INDICACIONES", icon: <FormOutlined />, label: "Escribir con indicaciones…" },
                        { type: "divider" },
                        { key: "RESPUESTAS", icon: <SnippetsOutlined />, label: "Respuestas guardadas…" },
                    ],
                    onClick: ({ key }) => {
                        setMenuAbierto(false);
                        if (key === "INDICACIONES") setIndicacionesAbierto(true);
                        else if (key === "RESPUESTAS") setRespuestasAbierto(true);
                        else void redactar(key as Modo);
                    },
                }}
            >
                <Button size="small" icon={cargando ? <LoadingOutlined /> : <RobotOutlined />} className="!border-blue-200 !text-blue-700">
                    {cargando === "SUGERIR"
                        ? "Redactando…"
                        : cargando === "MEJORAR"
                            ? "Mejorando…"
                            : cargando === "INDICACIONES"
                                ? "Redactando…"
                                : "IA"}
                </Button>
            </Dropdown>

            {puedeDeshacer && (
                <Tooltip title="Volver al texto que había antes de usar la IA">
                    <Button size="small" type="text" icon={<UndoOutlined />} onClick={deshacer}>
                        Deshacer
                    </Button>
                </Tooltip>
            )}

            {basadaEn && (
                <span className="whitespace-nowrap text-[11px] text-slate-500" title="La IA usó esta respuesta guardada como base">
                    <SnippetsOutlined className="mr-1 text-blue-500" />
                    Basada en «{basadaEn}»
                </span>
            )}

            <button
                type="button"
                disabled={cargando !== null}
                onClick={() => setMenuAbierto(true)}
                className="text-left text-[11px] text-blue-600 hover:text-blue-800 hover:underline disabled:cursor-default disabled:text-gray-400 disabled:no-underline"
            >
                Haz clic aquí para ver sugerencias de respuesta, usar respuestas guardadas, mejorar tu texto o redactar a partir de tus indicaciones.
                <span className="ml-1 text-gray-400">Revisa siempre el texto antes de enviarlo.</span>
            </button>

            {error && !indicacionesAbierto && (
                <Alert
                    type="error"
                    showIcon
                    closable
                    onClose={() => setError(null)}
                    message={error}
                    className="!py-1 !text-xs"
                />
            )}

            <Modal
                title="Escribir con indicaciones"
                open={indicacionesAbierto}
                onCancel={() => setIndicacionesAbierto(false)}
                okText="Redactar"
                cancelText="Cancelar"
                confirmLoading={cargando === "INDICACIONES"}
                okButtonProps={{ disabled: !instruccion.trim() }}
                onOk={() => void redactar("INDICACIONES", { instruccion: instruccion.trim() })}
                destroyOnClose
            >
                <p className="mb-2 text-xs text-gray-500">
                    Qué quieres decirle al cliente, en pocas palabras. Ej.: «pedir acceso remoto para mañana en la mañana» o
                    «avisar que el equipo quedó reparado y se puede retirar».
                </p>
                {error && (
                    <Alert type="error" showIcon message={error} className="!mb-3 !text-xs" />
                )}

                <Input.TextArea
                    autoFocus
                    value={instruccion}
                    onChange={(e) => setInstruccion(e.target.value)}
                    maxLength={500}
                    showCount
                    autoSize={{ minRows: 3, maxRows: 6 }}
                    style={{ marginBottom: 24 }}
                    onPressEnter={(e) => {
                        if (!e.shiftKey && instruccion.trim()) {
                            e.preventDefault();
                            void redactar("INDICACIONES", { instruccion: instruccion.trim() });
                        }
                    }}
                />
            </Modal>

            <RespuestasGuardadasModal
                open={respuestasAbierto}
                onClose={() => setRespuestasAbierto(false)}
                textoActual={texto}
                onInsertar={insertarGuardada}
            />
        </div>
    );
}