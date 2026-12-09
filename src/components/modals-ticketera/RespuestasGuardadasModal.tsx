// src/components/modals-ticketera/RespuestasGuardadasModal.tsx
// Respuestas guardadas de la mesa de ayuda: buscar, insertar en la respuesta, crear, editar y eliminar.
// Las usa también la IA al «Sugerir respuesta» (elige la que calce y la adapta al ticket).
// Cualquier usuario interno puede administrarlas.
// Fuente: /helpdesk/tickets/respuestas

import { useEffect, useMemo, useState } from "react";
import { Alert, Button, Empty, Input, Modal, Popconfirm, Spin, Tag } from "antd";
import { ArrowLeftOutlined, DeleteOutlined, EditOutlined, EnterOutlined, PlusOutlined, SaveOutlined, SearchOutlined } from "@ant-design/icons";

import { api } from "../../api/api";

type RespuestaGuardada = {
    id: number;
    titulo: string;
    categoria: string | null;
    texto: string;
    usos: number;
    creadoPorNombre: string | null;
    actualizadoPorNombre: string | null;
    updatedAt: string;
};

type Formulario = { id: number | null; titulo: string; categoria: string; texto: string };

const FORM_VACIO: Formulario = { id: null, titulo: "", categoria: "", texto: "" };

type Props = {
    open: boolean;
    onClose: () => void;
    /** Texto que hay hoy en el cuadro de respuesta (para «Guardar texto actual»). */
    textoActual: string;
    onInsertar: (texto: string) => void;
};

export default function RespuestasGuardadasModal({ open, onClose, textoActual, onInsertar }: Props) {
    const [lista, setLista] = useState<RespuestaGuardada[]>([]);
    const [cargando, setCargando] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [busqueda, setBusqueda] = useState("");
    const [form, setForm] = useState<Formulario | null>(null);
    const [guardando, setGuardando] = useState(false);

    const cargar = async () => {
        setCargando(true);
        setError(null);
        try {
            const resp = await api.get<{ ok: boolean; data: RespuestaGuardada[] }>("/helpdesk/tickets/respuestas");
            setLista(resp.data?.data ?? []);
        } catch (err: any) {
            setError(err?.response?.data?.message ?? "No se pudieron cargar las respuestas guardadas.");
        } finally {
            setCargando(false);
        }
    };

    useEffect(() => {
        if (!open) return;
        setForm(null);
        setBusqueda("");
        void cargar();
    }, [open]);

    const filtradas = useMemo(() => {
        const q = busqueda.trim().toLowerCase();
        if (!q) return lista;
        return lista.filter((r) =>
            [r.titulo, r.categoria ?? "", r.texto].some((campo) => campo.toLowerCase().includes(q))
        );
    }, [lista, busqueda]);

    const insertar = (r: RespuestaGuardada) => {
        onInsertar(r.texto);
        void api.post(`/helpdesk/tickets/respuestas/${r.id}/uso`).catch(() => undefined);
        onClose();
    };

    const guardar = async () => {
        if (!form) return;
        setGuardando(true);
        setError(null);
        try {
            const cuerpo = { titulo: form.titulo, categoria: form.categoria, texto: form.texto };
            if (form.id) await api.patch(`/helpdesk/tickets/respuestas/${form.id}`, cuerpo);
            else await api.post("/helpdesk/tickets/respuestas", cuerpo);
            setForm(null);
            await cargar();
        } catch (err: any) {
            setError(err?.response?.data?.message ?? "No se pudo guardar la respuesta.");
        } finally {
            setGuardando(false);
        }
    };

    const eliminar = async (id: number) => {
        setError(null);
        try {
            await api.delete(`/helpdesk/tickets/respuestas/${id}`);
            setLista((prev) => prev.filter((r) => r.id !== id));
        } catch (err: any) {
            setError(err?.response?.data?.message ?? "No se pudo eliminar la respuesta.");
        }
    };

    const titulo = form ? (form.id ? "Editar respuesta guardada" : "Nueva respuesta guardada") : "Respuestas guardadas";

    return (
        <Modal
            title={titulo}
            open={open}
            onCancel={onClose}
            width={760}
            destroyOnClose
            footer={
                form ? (
                    <div className="flex justify-between">
                        <Button icon={<ArrowLeftOutlined />} onClick={() => setForm(null)} disabled={guardando}>
                            Volver
                        </Button>
                        <Button
                            type="primary"
                            icon={<SaveOutlined />}
                            loading={guardando}
                            disabled={!form.titulo.trim() || !form.texto.trim()}
                            onClick={() => void guardar()}
                        >
                            Guardar
                        </Button>
                    </div>
                ) : (
                    <div className="flex justify-between">
                        <Button
                            disabled={!textoActual.trim()}
                            onClick={() => setForm({ ...FORM_VACIO, texto: textoActual.trim() })}
                            title="Crea una respuesta guardada con lo que hay escrito en el cuadro de respuesta"
                        >
                            Guardar texto actual
                        </Button>
                        <Button type="primary" icon={<PlusOutlined />} onClick={() => setForm({ ...FORM_VACIO })}>
                            Nueva respuesta
                        </Button>
                    </div>
                )
            }
        >
            {error && <Alert type="error" showIcon message={error} className="!mb-3" closable onClose={() => setError(null)} />}

            {form ? (
                <div className="space-y-3">
                    <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
                        <div>
                            <div className="mb-1 text-xs font-semibold text-slate-600">Título *</div>
                            <Input
                                value={form.titulo}
                                maxLength={120}
                                placeholder="Ej.: Solicitar acceso remoto"
                                onChange={(e) => setForm({ ...form, titulo: e.target.value })}
                            />
                        </div>
                        <div>
                            <div className="mb-1 text-xs font-semibold text-slate-600">Categoría</div>
                            <Input
                                value={form.categoria}
                                maxLength={60}
                                placeholder="Ej.: Correo, Impresoras"
                                onChange={(e) => setForm({ ...form, categoria: e.target.value })}
                            />
                        </div>
                    </div>
                    <div>
                        <div className="mb-1 text-xs font-semibold text-slate-600">Texto *</div>
                        <Input.TextArea
                            value={form.texto}
                            maxLength={4000}
                            showCount
                            autoSize={{ minRows: 8, maxRows: 16 }}
                            style={{ marginBottom: 24 }}
                            placeholder={"Estimado(a),\n\n...\n\nSaludos cordiales,\nSoporte Técnico"}
                            onChange={(e) => setForm({ ...form, texto: e.target.value })}
                        />
                    </div>
                    <p className="text-xs text-slate-500">
                        Escríbela genérica (sin datos de un cliente en particular). Al insertarla se pega tal cual; al usar
                        «Sugerir respuesta», la IA la adapta al ticket.
                    </p>
                </div>
            ) : (
                <>
                    <Input
                        allowClear
                        prefix={<SearchOutlined />}
                        placeholder="Buscar por título, categoría o texto"
                        value={busqueda}
                        onChange={(e) => setBusqueda(e.target.value)}
                        className="!mb-3"
                    />

                    {cargando ? (
                        <div className="flex justify-center py-10">
                            <Spin />
                        </div>
                    ) : filtradas.length === 0 ? (
                        <Empty
                            description={lista.length ? "Ninguna respuesta coincide con la búsqueda." : "Aún no hay respuestas guardadas."}
                        />
                    ) : (
                        <div className="max-h-[55vh] space-y-2 overflow-y-auto pr-1">
                            {filtradas.map((r) => (
                                <div key={r.id} className="rounded-lg border border-slate-200 px-3 py-2 hover:border-blue-300">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-semibold text-slate-800">{r.titulo}</span>
                                                {r.categoria && <Tag className="m-0">{r.categoria}</Tag>}
                                                <span className="text-[11px] text-slate-400">
                                                    {r.usos} uso{r.usos === 1 ? "" : "s"}
                                                    {r.actualizadoPorNombre || r.creadoPorNombre
                                                        ? ` · ${r.actualizadoPorNombre ?? r.creadoPorNombre}`
                                                        : ""}
                                                </span>
                                            </div>
                                            <p className="mt-1 line-clamp-2 whitespace-pre-line text-xs text-slate-500" title={r.texto}>
                                                {r.texto}
                                            </p>
                                        </div>
                                        <div className="flex shrink-0 items-center gap-1">
                                            <Button size="small" type="primary" ghost icon={<EnterOutlined />} onClick={() => insertar(r)}>
                                                Insertar
                                            </Button>
                                            <Button
                                                size="small"
                                                type="text"
                                                icon={<EditOutlined />}
                                                title="Editar"
                                                onClick={() =>
                                                    setForm({ id: r.id, titulo: r.titulo, categoria: r.categoria ?? "", texto: r.texto })
                                                }
                                            />
                                            <Popconfirm
                                                title="Eliminar respuesta"
                                                description="Dejará de aparecer para todo el equipo."
                                                okText="Eliminar"
                                                cancelText="Cancelar"
                                                okButtonProps={{ danger: true }}
                                                onConfirm={() => void eliminar(r.id)}
                                            >
                                                <Button size="small" type="text" danger icon={<DeleteOutlined />} title="Eliminar" />
                                            </Popconfirm>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </>
            )}
        </Modal>
    );
}