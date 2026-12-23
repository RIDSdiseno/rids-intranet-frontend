// src/host/ClientesExt.tsx
import React, { useEffect, useMemo, useState } from "react";
import {
    Button,
    Form,
    Input,
    Modal,
    Select,
    Space,
    Switch,
    Table,
    Tag,
    message,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import {
    PlusOutlined,
    ReloadOutlined,
    EditOutlined,
    StopOutlined,
    UserOutlined,
    TeamOutlined,
    SafetyCertificateOutlined,
    BankOutlined,
    HistoryOutlined,
} from "@ant-design/icons";
import axios from "axios";
import { api } from "../api/api";

type EmpresaOption = {
    id_empresa: number;
    nombre: string;
    grupo?: { id: number; nombre: string } | null;
    detalleEmpresa?: {
        rut?: string | null;
    } | null;
};

type ClienteRow = {
    id_tecnico: number;
    nombre: string;
    email: string;
    rol: string;
    status: boolean;
    empresaId?: number | null;
    verTodoGrupo?: boolean;
    ultimoAcceso?: string | null;
    ultimoAccesoMetodo?: string | null;
    empresa?: {
        id_empresa: number;
        nombre: string;
        grupo?: { id: number; nombre: string } | null;
        detalleEmpresa?: {
            rut?: string | null;
        } | null;
    } | null;
};

type ClienteFormValues = {
    nombre: string;
    email: string;
    password?: string;
    empresaId: number;
    status: boolean;
    verTodoGrupo?: boolean;
};

type AccesoRow = {
    id: number;
    fecha: string;
    metodo: string;
    exito: boolean;
    motivo: string | null;
    ip: string | null;
    userAgent: string | null;
};

const ETIQUETA_METODO: Record<string, string> = {
    PASSWORD: "Clave",
    MICROSOFT: "Microsoft",
    IMPORTADO: "Sesión anterior",
};

function formatFechaHora(iso: string) {
    return new Date(iso).toLocaleString("es-CL", { hour12: false });
}

/* «hace 5 min», «hace 3 h», «hace 2 días»… */
function haceCuanto(iso: string) {
    const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (min < 1) return "recién";
    if (min < 60) return `hace ${min} min`;
    const h = Math.round(min / 60);
    if (h < 24) return `hace ${h} h`;
    const d = Math.round(h / 24);
    if (d < 30) return `hace ${d} día${d !== 1 ? "s" : ""}`;
    const m = Math.round(d / 30);
    if (m < 12) return `hace ${m} mes${m !== 1 ? "es" : ""}`;
    const a = Math.round(d / 365);
    return `hace ${a} año${a !== 1 ? "s" : ""}`;
}

/* Navegador y sistema legibles a partir del user-agent */
function describirNavegador(ua: string | null) {
    if (!ua || ua === "unknown") return "—";
    const navegador = /Edg\//.test(ua)
        ? "Edge"
        : /OPR\//.test(ua)
            ? "Opera"
            : /Chrome\//.test(ua)
                ? "Chrome"
                : /Firefox\//.test(ua)
                    ? "Firefox"
                    : /Safari\//.test(ua)
                        ? "Safari"
                        : "Otro";
    const sistema = /Windows/.test(ua)
        ? "Windows"
        : /Android/.test(ua)
            ? "Android"
            : /iPhone|iPad/.test(ua)
                ? "iOS"
                : /Mac OS X/.test(ua)
                    ? "macOS"
                    : /Linux/.test(ua)
                        ? "Linux"
                        : "";
    return sistema ? `${navegador} · ${sistema}` : navegador;
}

function getErrorMessage(error: unknown) {
    console.error("❌ Error capturado en ClientesExt:", error);

    if (axios.isAxiosError(error)) {
        const status = error.response?.status;

        const backendMessage =
            error.response?.data?.error ||
            error.response?.data?.message ||
            error.response?.data?.details;

        if (backendMessage) return backendMessage;

        if (status === 400) return "Solicitud inválida";
        if (status === 401) return "No tienes sesión activa";
        if (status === 403) return "No tienes permisos para realizar esta acción";
        if (status === 404) return "Registro no encontrado";
        if (status === 409) return "Conflicto con los datos enviados";

        return error.message || "Error inesperado";
    }

    if (error instanceof Error) {
        return error.message;
    }

    return "Error inesperado";
}

const Clientes: React.FC = () => {
    const [clientes, setClientes] = useState<ClienteRow[]>([]);
    const [empresas, setEmpresas] = useState<EmpresaOption[]>([]);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);

    const [search, setSearch] = useState("");
    /* Filtros: empresa (null = todas) y estado */
    const [filtroEmpresa, setFiltroEmpresa] = useState<number | null>(null);
    const [filtroEstado, setFiltroEstado] = useState<"todos" | "activos" | "inactivos">("todos");
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<ClienteRow | null>(null);

    /* Historial de accesos */
    const [accesosCliente, setAccesosCliente] = useState<ClienteRow | null>(null);
    const [accesos, setAccesos] = useState<AccesoRow[]>([]);
    const [accesosTotales, setAccesosTotales] = useState<{ total: number; fallidos: number }>({ total: 0, fallidos: 0 });
    const [loadingAccesos, setLoadingAccesos] = useState(false);

    const abrirAccesos = async (row: ClienteRow) => {
        setAccesosCliente(row);
        setAccesos([]);
        setLoadingAccesos(true);
        try {
            const { data } = await api.get(`/clientes-ext/${row.id_tecnico}/accesos`, {
                params: { limit: 200 },
            });
            setAccesos(data?.data ?? []);
            setAccesosTotales({ total: data?.total ?? 0, fallidos: data?.fallidos ?? 0 });
        } catch (error) {
            message.error(getErrorMessage(error));
        } finally {
            setLoadingAccesos(false);
        }
    };

    const [disableModalOpen, setDisableModalOpen] = useState(false);
    const [clienteToDisable, setClienteToDisable] = useState<ClienteRow | null>(null);
    const [disabling, setDisabling] = useState(false);

    const [form] = Form.useForm<ClienteFormValues>();

    /* G2a: el switch «Ver todo el grupo» solo aplica si la empresa elegida tiene grupo */
    const empresaIdForm = Form.useWatch("empresaId", form);
    const grupoEmpresaForm =
        empresas.find((e) => e.id_empresa === empresaIdForm)?.grupo ?? null;

    const [pagination, setPagination] = useState({
        current: 1,
        pageSize: 10,
    });

    const totalClientes = clientes.length;

    const clientesActivos = useMemo(() => {
        return clientes.filter((c) => c.status).length;
    }, [clientes]);

    const totalEmpresasVinculadas = useMemo(() => {
        const ids = new Set<number>();

        clientes.forEach((cliente) => {
            if (cliente.empresaId) {
                ids.add(cliente.empresaId);
            }
        });

        return ids.size;
    }, [clientes]);

    /* Empresas que tienen clientes externos (opciones del filtro) */
    const opcionesEmpresa = useMemo(() => {
        const mapa = new Map<number, string>();
        clientes.forEach((c) => {
            if (c.empresaId) mapa.set(c.empresaId, c.empresa?.nombre ?? `Empresa #${c.empresaId}`);
        });
        return Array.from(mapa, ([value, label]) => ({ value, label })).sort((a, b) =>
            a.label.localeCompare(b.label, "es")
        );
    }, [clientes]);

    const filteredClientes = useMemo(() => {
        const q = search.trim().toLowerCase();

        return clientes.filter((c) => {
            if (filtroEmpresa !== null && c.empresaId !== filtroEmpresa) return false;
            if (filtroEstado === "activos" && !c.status) return false;
            if (filtroEstado === "inactivos" && c.status) return false;
            if (!q) return true;
            return (
                c.nombre.toLowerCase().includes(q) ||
                c.email.toLowerCase().includes(q) ||
                !!c.empresa?.nombre?.toLowerCase().includes(q)
            );
        });
    }, [clientes, search, filtroEmpresa, filtroEstado]);

    const hayFiltros = !!search.trim() || filtroEmpresa !== null || filtroEstado !== "todos";

    const limpiarFiltros = () => {
        setSearch("");
        setFiltroEmpresa(null);
        setFiltroEstado("todos");
        setPagination((prev) => ({ ...prev, current: 1 }));
    };

    const fetchClientes = async () => {
        try {
            setLoading(true);

            const { data } = await api.get("/clientes-ext");

            setClientes(data?.data ?? []);
        } catch (error) {
            message.error(getErrorMessage(error));
        } finally {
            setLoading(false);
        }
    };

    const fetchEmpresas = async () => {
        try {
            const { data } = await api.get("/empresas", {
                params: {
                    page: 1,
                    pageSize: 1000,
                },
            });

            const rows = Array.isArray(data?.data)
                ? data.data
                : Array.isArray(data?.items)
                    ? data.items
                    : Array.isArray(data?.empresas)
                        ? data.empresas
                        : [];

            setEmpresas(rows);
        } catch (error) {
            message.error("Error al cargar empresas");
        }
    };

    useEffect(() => {
        fetchClientes();
        fetchEmpresas();
    }, []);

    const openCreate = () => {
        setEditing(null);
        form.resetFields();

        form.setFieldsValue({
            status: true,
            verTodoGrupo: false,
        });

        setModalOpen(true);
    };

    const openEdit = (row: ClienteRow) => {
        setEditing(row);

        form.setFieldsValue({
            nombre: row.nombre,
            email: row.email,
            empresaId: row.empresaId ?? undefined,
            status: row.status,
            verTodoGrupo: Boolean(row.verTodoGrupo),
            password: "",
        });

        setModalOpen(true);
    };

    const closeModal = () => {
        setModalOpen(false);
        setEditing(null);
        form.resetFields();
    };

    const handleSubmit = async () => {
        try {
            const values = await form.validateFields();

            setSaving(true);

            if (editing) {
                await api.put(`/clientes-ext/${editing.id_tecnico}`, {
                    nombre: values.nombre,
                    email: values.email,
                    empresaId: values.empresaId,
                    status: values.status,
                    verTodoGrupo: Boolean(values.verTodoGrupo),
                    ...(values.password ? { password: values.password } : {}),
                });

                message.success("Cliente actualizado correctamente");
            } else {
                await api.post("/clientes-ext", {
                    nombre: values.nombre,
                    email: values.email,
                    password: values.password,
                    empresaId: values.empresaId,
                    verTodoGrupo: Boolean(values.verTodoGrupo),
                });

                message.success("Cliente creado correctamente");
            }

            closeModal();
            fetchClientes();
        } catch (error) {
            if (error instanceof Error && error.message.includes("validation")) {
                return;
            }

            message.error(getErrorMessage(error));
        } finally {
            setSaving(false);
        }
    };

    const handleDisable = (row: ClienteRow) => {

        setClienteToDisable(row);
        setDisableModalOpen(true);
    };

    const confirmDisableCliente = async () => {
        if (!clienteToDisable) return;

        try {
            setDisabling(true);

            const { data } = await api.delete(
                `/clientes-ext/${clienteToDisable.id_tecnico}`
            );

            message.success(data?.message || "Cliente desactivado correctamente");

            setDisableModalOpen(false);
            setClienteToDisable(null);

            await fetchClientes();
        } catch (error) {
            console.error("❌ Error al desactivar cliente:", error);
            message.error(getErrorMessage(error));
        } finally {
            setDisabling(false);
        }
    };

    const columns: ColumnsType<ClienteRow> = [
        {
            title: "Cliente",
            dataIndex: "nombre",
            key: "nombre",
            sorter: (a, b) => a.nombre.localeCompare(b.nombre, "es"),
            render: (_, row) => (
                <div>
                    <div className="font-semibold text-slate-800">{row.nombre}</div>
                    <div className="text-xs text-slate-500">{row.email}</div>
                </div>
            ),
        },
        {
            title: "Empresa",
            key: "empresa",
            sorter: (a, b) =>
                (a.empresa?.nombre ?? "").localeCompare(b.empresa?.nombre ?? "", "es"),
            render: (_, row) => (
                <div>
                    <div className="font-medium text-slate-700">
                        {row.empresa?.nombre ?? "Sin empresa"}
                    </div>
                    <div className="text-xs text-slate-500">
                        RUT: {row.empresa?.detalleEmpresa?.rut ?? "Sin RUT"}
                    </div>
                </div>
            ),
        },
        {
            title: "Alcance",
            key: "alcance",
            render: (_, row) =>
                row.verTodoGrupo && row.empresa?.grupo ? (
                    <Tag color="purple">Todo el grupo: {row.empresa.grupo.nombre}</Tag>
                ) : row.verTodoGrupo ? (
                    <Tag color="orange">Todo el grupo (empresa sin grupo)</Tag>
                ) : (
                    <Tag>Su empresa</Tag>
                ),
        },
        {
            title: "Rol",
            dataIndex: "rol",
            key: "rol",
            render: () => <Tag color="blue">CLIENTE</Tag>,
        },
        {
            title: "Último acceso",
            key: "ultimoAcceso",
            sorter: (a, b) =>
                new Date(a.ultimoAcceso ?? 0).getTime() - new Date(b.ultimoAcceso ?? 0).getTime(),
            render: (_, row) =>
                row.ultimoAcceso ? (
                    <div className="leading-tight">
                        <div className="text-sm text-slate-800">{haceCuanto(row.ultimoAcceso)}</div>
                        <div className="text-xs text-slate-500">
                            {formatFechaHora(row.ultimoAcceso)}
                            {row.ultimoAccesoMetodo ? ` · ${ETIQUETA_METODO[row.ultimoAccesoMetodo] ?? row.ultimoAccesoMetodo}` : ""}
                        </div>
                    </div>
                ) : (
                    <span className="text-xs text-slate-400">Sin accesos registrados</span>
                ),
        },
        {
            title: "Estado",
            dataIndex: "status",
            key: "status",
            render: (status: boolean) =>
                status ? <Tag color="green">Activo</Tag> : <Tag color="red">Inactivo</Tag>,
        },
        {
            title: "Acciones",
            key: "acciones",
            align: "right",
            render: (_, row) => (
                <Space>
                    <Button icon={<HistoryOutlined />} onClick={() => void abrirAccesos(row)}>
                        Accesos
                    </Button>

                    <Button icon={<EditOutlined />} onClick={() => openEdit(row)}>
                        Editar
                    </Button>

                    <Button
                        danger
                        icon={<StopOutlined />}
                        disabled={!row.status}
                        onClick={() => handleDisable(row)}
                    >
                        Desactivar
                    </Button>
                </Space>
            ),
        },
    ];

    const HeaderClientesExternos = (
        <section className="mb-6 overflow-hidden rounded-[28px] border border-cyan-200 bg-white/90 shadow-sm">
            <div className="relative">
                <div className="absolute inset-0 bg-gradient-to-br from-cyan-50 via-white to-sky-50" />

                <div className="relative px-6 py-5">
                    <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0">
                            <div className="mb-3 flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1 text-xs font-semibold text-cyan-700">
                                    Clientes externos
                                </span>

                                <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                                    Portal cliente
                                </span>
                            </div>

                            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                                Clientes{" "}
                                <span className="bg-gradient-to-r from-cyan-600 to-indigo-600 bg-clip-text text-transparent">
                                    externos
                                </span>
                            </h1>

                            <p className="mt-1 max-w-2xl text-sm text-slate-600">
                                Gestión de accesos externos asociados a empresas clientes de la intranet.
                            </p>
                        </div>

                        <div className="flex w-full flex-col gap-3 lg:w-auto lg:flex-row lg:items-center">
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:min-w-[360px]">
                                <div className="rounded-2xl border border-cyan-200 bg-white px-4 py-3 shadow-sm">
                                    <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-cyan-700">
                                        <UserOutlined />
                                        Total
                                    </div>
                                    <div className="mt-1 text-sm font-black text-slate-950">
                                        {totalClientes}
                                    </div>
                                </div>

                                <div className="rounded-2xl border border-cyan-200 bg-white px-4 py-3 shadow-sm">
                                    <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-cyan-700">
                                        <SafetyCertificateOutlined />
                                        Activos
                                    </div>
                                    <div className="mt-1 text-sm font-black text-slate-950">
                                        {clientesActivos}
                                    </div>
                                </div>

                                <div className="rounded-2xl border border-cyan-200 bg-white px-4 py-3 shadow-sm">
                                    <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-cyan-700">
                                        <BankOutlined />
                                        Empresas
                                    </div>
                                    <div className="mt-1 text-sm font-black text-slate-950">
                                        {totalEmpresasVinculadas}
                                    </div>
                                </div>
                            </div>

                            <div className="flex gap-2">
                                <Button
                                    icon={<ReloadOutlined />}
                                    onClick={fetchClientes}
                                    loading={loading}
                                    className="h-11 rounded-2xl border-cyan-200"
                                />

                                <Button
                                    type="primary"
                                    icon={<PlusOutlined />}
                                    onClick={openCreate}
                                    className="h-11 rounded-2xl bg-cyan-600 px-5 font-semibold"
                                >
                                    Nuevo cliente
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="relative border-t border-cyan-100 bg-white/80 px-6 py-3">
                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                        <h2 className="text-xs text-slate-500">
                            Busca, crea, edita o desactiva accesos externos.
                        </h2>
                    </div>
                </div>
            </div>
        </section>
    );

    return (
        <div className="pagina-fondo-completo relative overflow-hidden bg-gradient-to-b from-white via-white to-cyan-50">
            {/* Fondo decorativo (mismo de Visitas, Mantenciones, Tickets y Home) */}
            <div className="pointer-events-none absolute inset-0 -z-10">
                <div className="absolute inset-0 [background:radial-gradient(circle_at_1px_1px,rgba(14,165,233,0.08)_1px,transparent_0)_0_0/22px_22px]" />
                <div className="absolute -top-32 -left-32 w-[60vw] max-w-[520px] aspect-square rounded-full blur-3xl bg-gradient-to-br from-cyan-200 to-indigo-200 opacity-40" />
                <div className="absolute -bottom-40 -right-40 w-[65vw] max-w-[560px] aspect-square rounded-full blur-3xl bg-gradient-to-tr from-fuchsia-200 to-cyan-200 opacity-40" />
            </div>

            <div className="mx-auto w-full max-w-[1600px] px-3 pt-4 pb-10 sm:px-4 sm:pt-6 md:px-6 lg:px-8">
                {HeaderClientesExternos}

                <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                        <Input.Search
                            allowClear
                            placeholder="Buscar por nombre, email o empresa"
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value);
                                setPagination((prev) => ({
                                    ...prev,
                                    current: 1,
                                }));
                            }}
                            className="w-full md:max-w-[420px]"
                        />

                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center md:flex-1">
                            <Select
                                allowClear
                                showSearch
                                optionFilterProp="label"
                                placeholder="Todas las empresas"
                                value={filtroEmpresa ?? undefined}
                                onChange={(valor?: number) => {
                                    setFiltroEmpresa(valor ?? null);
                                    setPagination((prev) => ({ ...prev, current: 1 }));
                                }}
                                options={opcionesEmpresa}
                                className="w-full sm:w-[260px]"
                            />

                            <Select
                                value={filtroEstado}
                                onChange={(valor: "todos" | "activos" | "inactivos") => {
                                    setFiltroEstado(valor);
                                    setPagination((prev) => ({ ...prev, current: 1 }));
                                }}
                                options={[
                                    { value: "todos", label: "Todos los estados" },
                                    { value: "activos", label: "Activos" },
                                    { value: "inactivos", label: "Inactivos" },
                                ]}
                                className="w-full sm:w-[180px]"
                            />

                            {hayFiltros && (
                                <Button type="link" onClick={limpiarFiltros} className="px-0">
                                    Limpiar filtros
                                </Button>
                            )}
                        </div>

                        <div className="text-xs text-slate-500 md:shrink-0">
                            {filteredClientes.length} cliente(s) encontrados
                        </div>
                    </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
                    <Table
                        rowKey="id_tecnico"
                        columns={columns}
                        dataSource={filteredClientes}
                        loading={loading}
                        scroll={{ x: 900 }}
                        pagination={{
                            current: pagination.current,
                            pageSize: pagination.pageSize,
                            showSizeChanger: true,
                            pageSizeOptions: ["5", "10", "20", "50", "100"],
                            showTotal: (total, range) =>
                                `${range[0]}-${range[1]} de ${total} clientes`,
                            onChange: (page, pageSize) => {
                                setPagination({
                                    current: page,
                                    pageSize,
                                });
                            },
                            onShowSizeChange: (_current, size) => {
                                setPagination({
                                    current: 1,
                                    pageSize: size,
                                });
                            },
                        }}
                    />
                </div>

                <Modal
                    title={editing ? "Editar cliente" : "Nuevo cliente"}
                    open={modalOpen}
                    onCancel={closeModal}
                    onOk={handleSubmit}
                    confirmLoading={saving}
                    okText={editing ? "Guardar cambios" : "Crear cliente"}
                    cancelText="Cancelar"
                    destroyOnClose
                >
                    <Form form={form} layout="vertical">
                        <Form.Item
                            label="Nombre"
                            name="nombre"
                            rules={[
                                {
                                    required: true,
                                    message: "Ingresa el nombre del cliente",
                                },
                            ]}
                        >
                            <Input placeholder="Ej: Cliente Empresa Demo" />
                        </Form.Item>

                        <Form.Item
                            label="Email"
                            name="email"
                            rules={[
                                {
                                    required: true,
                                    message: "Ingresa el email",
                                },
                                {
                                    type: "email",
                                    message: "Ingresa un email válido",
                                },
                            ]}
                        >
                            <Input placeholder="cliente@empresa.cl" />
                        </Form.Item>

                        <Form.Item
                            label="Empresa asociada"
                            name="empresaId"
                            rules={[
                                {
                                    required: true,
                                    message: "Selecciona una empresa",
                                },
                            ]}
                        >
                            <Select
                                showSearch
                                placeholder="Selecciona empresa"
                                optionFilterProp="label"
                                options={empresas.map((e) => ({
                                    value: e.id_empresa,
                                    label: `${e.nombre}${e.detalleEmpresa?.rut ? ` - ${e.detalleEmpresa.rut}` : ""
                                        }`,
                                }))}
                            />
                        </Form.Item>

                        <Form.Item
                            label={editing ? "Nueva contraseña" : "Contraseña"}
                            name="password"
                            rules={
                                editing
                                    ? [
                                        {
                                            min: 6,
                                            message: "Debe tener al menos 6 caracteres",
                                        },
                                    ]
                                    : [
                                        {
                                            required: true,
                                            message: "Ingresa una contraseña",
                                        },
                                        {
                                            min: 6,
                                            message: "Debe tener al menos 6 caracteres",
                                        },
                                    ]
                            }
                            extra={
                                editing
                                    ? "Déjalo vacío si no quieres cambiar la contraseña."
                                    : undefined
                            }
                        >
                            <Input.Password placeholder="Contraseña de acceso" />
                        </Form.Item>

                        <Form.Item
                            label="Ver todo el grupo"
                            name="verTodoGrupo"
                            valuePropName="checked"
                            extra={
                                grupoEmpresaForm
                                    ? `Podrá cambiar entre las empresas activas del grupo «${grupoEmpresaForm.nombre}» en el portal.`
                                    : "La empresa asociada no pertenece a un grupo: el cliente solo verá su empresa."
                            }
                        >
                            <Switch checkedChildren="Todo el grupo" unCheckedChildren="Su empresa" />
                        </Form.Item>

                        {editing && (
                            <Form.Item
                                label="Activo"
                                name="status"
                                valuePropName="checked"
                            >
                                <Switch checkedChildren="Activo" unCheckedChildren="Inactivo" />
                            </Form.Item>
                        )}
                    </Form>
                </Modal>
                <Modal
                    title="Desactivar cliente"
                    open={disableModalOpen}
                    onCancel={() => {
                        if (disabling) return;
                        setDisableModalOpen(false);
                        setClienteToDisable(null);
                    }}
                    onOk={confirmDisableCliente}
                    okText="Desactivar"
                    cancelText="Cancelar"
                    confirmLoading={disabling}
                    okButtonProps={{
                        danger: true,
                    }}
                    destroyOnHidden
                >
                    <p>
                        ¿Seguro que deseas desactivar a{" "}
                        <strong>{clienteToDisable?.nombre}</strong>?
                    </p>

                    <p className="text-sm text-slate-500">
                        El cliente no podrá seguir accediendo al portal mientras esté inactivo.
                    </p>
                </Modal>

                <Modal
                    title={
                        accesosCliente ? (
                            <div>
                                <div>Historial de accesos</div>
                                <div className="text-xs font-normal text-slate-500">
                                    {accesosCliente.nombre} · {accesosCliente.email}
                                </div>
                            </div>
                        ) : null
                    }
                    open={!!accesosCliente}
                    onCancel={() => setAccesosCliente(null)}
                    footer={null}
                    width={900}
                    destroyOnHidden
                >
                    <div className="mb-3 flex flex-wrap gap-2 text-xs">
                        <Tag color="blue">{accesosTotales.total} intento(s) registrados</Tag>
                        <Tag color={accesosTotales.fallidos > 0 ? "red" : "default"}>
                            {accesosTotales.fallidos} fallido(s)
                        </Tag>
                        {accesosTotales.total > accesos.length && (
                            <span className="text-slate-500">Se muestran los {accesos.length} más recientes.</span>
                        )}
                    </div>

                    <Table<AccesoRow>
                        rowKey="id"
                        size="small"
                        loading={loadingAccesos}
                        dataSource={accesos}
                        pagination={{ pageSize: 10, showSizeChanger: false }}
                        locale={{ emptyText: "Este cliente aún no tiene accesos registrados." }}
                        columns={[
                            {
                                title: "Fecha",
                                dataIndex: "fecha",
                                render: (v: string) => (
                                    <div className="leading-tight">
                                        <div>{formatFechaHora(v)}</div>
                                        <div className="text-xs text-slate-500">{haceCuanto(v)}</div>
                                    </div>
                                ),
                            },
                            {
                                title: "Resultado",
                                key: "exito",
                                render: (_, a) =>
                                    a.exito ? (
                                        <Tag color="green">Exitoso</Tag>
                                    ) : (
                                        <div className="flex flex-col gap-0.5">
                                            <Tag color="red" className="w-fit">Fallido</Tag>
                                            {a.motivo && <span className="text-xs text-slate-500">{a.motivo}</span>}
                                        </div>
                                    ),
                            },
                            {
                                title: "Método",
                                dataIndex: "metodo",
                                render: (v: string) => ETIQUETA_METODO[v] ?? v,
                            },
                            { title: "IP", dataIndex: "ip", render: (v: string | null) => v || "—" },
                            {
                                title: "Navegador",
                                dataIndex: "userAgent",
                                render: (v: string | null) => (
                                    <span title={v ?? ""}>{describirNavegador(v)}</span>
                                ),
                            },
                        ]}
                    />
                </Modal>
            </div>
        </div>
    );
};

export default Clientes;