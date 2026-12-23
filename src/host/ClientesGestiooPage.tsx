// src/host/ClientesGestiooPage.tsx
// Diseño: kit ECONNET (components/econnet-ui), mismo estilo que Cotizaciones.
import React, {
    useEffect,
    useState,
    useCallback,
    useMemo,
    useRef,
} from "react";
import {
    Building2,
    Pencil,
    Trash2,
    Plus,
    Search,
    Mail,
    Phone,
    MapPin,
    Hash,
    User,
    AlertCircle,
    Loader2,
    CheckCircle2,
} from "lucide-react";

import { api } from "../api/api";
import {
    EconnetPagina,
    EconnetEncabezado,
    EconnetContador,
    EconnetBuscador,
    EconnetFiltros,
    EconnetFiltro,
    EconnetListado,
    EconnetVacio,
    EconnetPaginacion,
    ECONNET_OPCIONES_FILAS,
    econnetClases,
    EconnetModal,
    EconnetCampo,
    econnetModalClases,
} from "../components/econnet-ui/EconnetUI";

/* =====================================================================
   TIPOS
===================================================================== */
type TipoEntidad = "EMPRESA" | "PERSONA";
type OrigenEntidad = "RIDS" | "ECONNET" | "OTRO";
type TipoFiltroEntidad = "TODOS" | TipoEntidad;
type OrigenFiltroEntidad = "TODOS" | OrigenEntidad;

interface Cliente {
    id: number;
    nombre: string;
    rut?: string;
    correo?: string;
    telefono?: string;
    direccion?: string;
    tipo: TipoEntidad;
    origen?: OrigenEntidad;
}

type CamposValidables = "nombre" | "rut" | "correo" | "telefono" | "direccion";

/* =====================================================================
   UTIL — Debounce
===================================================================== */
function debounce(fn: (...args: any[]) => void, delay: number) {
    let timer: any;

    return (...args: any[]) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), delay);
    };
}

/* =====================================================================
   VALIDACIONES CHILENAS
===================================================================== */
const validarRUT = (rut: string): boolean => {
    if (!rut || rut.length < 3) return false;

    const cleanRut = rut.replace(/\./g, "").replace("-", "").toUpperCase();

    if (cleanRut.length < 8) return false;

    const cuerpo = cleanRut.slice(0, -1);
    const dv = cleanRut.slice(-1);

    if (!/^\d+$/.test(cuerpo)) return false;

    let suma = 0;
    let multiplo = 2;

    for (let i = cuerpo.length - 1; i >= 0; i -= 1) {
        suma += multiplo * Number(cuerpo[i]);
        multiplo = multiplo === 7 ? 2 : multiplo + 1;
    }

    let dvEsperado: string | number = 11 - (suma % 11);

    if (dvEsperado === 11) dvEsperado = 0;
    else if (dvEsperado === 10) dvEsperado = "K";

    return String(dvEsperado) === dv;
};

const validarEmail = (email: string): boolean =>
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const validarTelefono = (telefono: string): boolean => {
    const clean = telefono.replace(/\D/g, "");
    return /^9\d{8}$/.test(clean);
};

const formatRut = (rut: string): string => {
    if (!rut) return "";

    const clean = rut.replace(/[^0-9kK]/g, "").toUpperCase();

    if (clean.length <= 1) return clean;

    const cuerpo = clean.slice(0, -1);
    const dv = clean.slice(-1);

    return `${cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}-${dv}`;
};

const buildEntidadPayload = (form: Cliente) => ({
    nombre: form.nombre.trim(),
    rut: form.rut?.trim() || null,
    correo: form.correo?.trim() || null,
    telefono: form.telefono?.trim() || null,
    direccion: form.direccion?.trim() || null,
    tipo: form.tipo,
    origen: form.origen || "OTRO",
});

const getTipoBadgeClass = (tipo?: TipoEntidad) => {
    if (tipo === "PERSONA") {
        return "bg-violet-50 text-violet-700 border-violet-200";
    }

    return "bg-cyan-50 text-cyan-700 border-cyan-200";
};

const getOrigenBadgeClass = (origen?: OrigenEntidad) => {
    if (origen === "RIDS") {
        return "bg-blue-50 text-blue-700 border-blue-200";
    }

    if (origen === "ECONNET") {
        return "bg-green-50 text-green-700 border-green-200";
    }

    return "bg-gray-50 text-gray-700 border-gray-200";
};

/* =====================================================================
   MODAL
===================================================================== */
interface ModalProps {
    show: boolean;
    title: string;
    onClose: () => void;
    onSave: () => void;
    isSaving?: boolean;
    form: Cliente;
    setForm: React.Dispatch<React.SetStateAction<Cliente>>;
    errors: Record<CamposValidables, string>;
    touched: Record<CamposValidables, boolean>;
    handleBlur: (campo: CamposValidables) => void;
    modalError?: string | null;
}

const Modal: React.FC<ModalProps> = React.memo(
    ({
        show,
        title,
        onClose,
        onSave,
        isSaving = false,
        form,
        setForm,
        errors,
        touched,
        handleBlur,
        modalError,
    }) => {
        const [, setIsClosing] = useState(false);
        const firstInputRef = useRef<HTMLInputElement>(null);

        const handleClose = useCallback(() => {
            setIsClosing(true);

            setTimeout(() => {
                onClose();
                setIsClosing(false);
            }, 200);
        }, [onClose]);

        useEffect(() => {
            if (show && firstInputRef.current) {
                setTimeout(() => firstInputRef.current?.focus(), 100);
            }
        }, [show]);

        if (!show) return null;

        const handleRutChange = (e: React.ChangeEvent<HTMLInputElement>) => {
            const value = e.target.value;
            const clean = value.replace(/[^0-9kK.-]/g, "");

            setForm((prev) => ({
                ...prev,
                rut: clean,
            }));
        };

        const handleTelefonoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
            const value = e.target.value.replace(/\D/g, "");

            if (value.length <= 9) {
                setForm((prev) => ({
                    ...prev,
                    telefono: value,
                }));
            }
        };

        const claseCampo = (campo: CamposValidables) =>
            errors[campo] && touched[campo] ? econnetModalClases.campoError : econnetModalClases.campo;
        const errorDe = (campo: CamposValidables) =>
            errors[campo] && touched[campo] ? errors[campo] : undefined;

        return (
            <EconnetModal
                show={show}
                onClose={handleClose}
                icono={form.tipo === "PERSONA" ? <User size={20} /> : <Building2 size={20} />}
                titulo={title}
                subtitulo="Complete los campos obligatorios (*)"
                capa="z-50"
                onSubmit={(e) => {
                    e.preventDefault();
                    onSave();
                }}
                pie={
                    <>
                        <button
                            type="button"
                            onClick={handleClose}
                            disabled={isSaving}
                            className={econnetModalClases.botonCancelar}
                        >
                            Cancelar
                        </button>
                        <button type="submit" disabled={isSaving} className={econnetModalClases.botonGuardar}>
                            {isSaving ? (
                                <>
                                    <Loader2 size={16} className="animate-spin" /> Guardando...
                                </>
                            ) : (
                                <>
                                    <CheckCircle2 size={16} /> Guardar {form.tipo === "PERSONA" ? "persona" : "empresa"}
                                </>
                            )}
                        </button>
                    </>
                }
            >
                {modalError && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                        <div className="flex items-start gap-2">
                            <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-500" />
                            <div>
                                <p className="font-semibold">No se pudo guardar la entidad</p>
                                <p className="mt-0.5">{modalError}</p>
                            </div>
                        </div>
                    </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <EconnetCampo etiqueta="Tipo de entidad" obligatorio>
                        <select
                            className={econnetModalClases.campo}
                            value={form.tipo}
                            onChange={(e) => {
                                const tipo = e.target.value as TipoEntidad;
                                setForm((prev) => ({ ...prev, tipo, origen: prev.origen || "OTRO" }));
                            }}
                            disabled={isSaving}
                        >
                            <option value="EMPRESA">Empresa</option>
                            <option value="PERSONA">Persona</option>
                        </select>
                    </EconnetCampo>

                    <EconnetCampo etiqueta="Origen">
                        <select
                            className={econnetModalClases.campo}
                            value={form.origen ?? "OTRO"}
                            onChange={(e) =>
                                setForm((prev) => ({ ...prev, origen: e.target.value as OrigenEntidad }))
                            }
                            disabled={isSaving}
                        >
                            <option value="RIDS">RIDS</option>
                            <option value="ECONNET">ECONNET</option>
                            <option value="OTRO">Otro</option>
                        </select>
                    </EconnetCampo>

                    <EconnetCampo
                        etiqueta={form.tipo === "PERSONA" ? "Nombre completo" : "Nombre empresa"}
                        obligatorio
                        error={errorDe("nombre")}
                        className="sm:col-span-2"
                    >
                        <input
                            ref={firstInputRef}
                            className={claseCampo("nombre")}
                            placeholder={form.tipo === "PERSONA" ? "Ej: Juan Pérez López" : "Ej: Empresa SpA"}
                            value={form.nombre}
                            onChange={(e) => setForm((prev) => ({ ...prev, nombre: e.target.value }))}
                            onBlur={() => handleBlur("nombre")}
                            disabled={isSaving}
                            maxLength={100}
                        />
                    </EconnetCampo>

                    <EconnetCampo etiqueta="RUT" ayuda="Opcional" error={errorDe("rut")}>
                        <input
                            className={claseCampo("rut")}
                            placeholder="12.345.678-9"
                            value={formatRut(String(form.rut ?? ""))}
                            onChange={handleRutChange}
                            onBlur={() => handleBlur("rut")}
                            disabled={isSaving}
                        />
                    </EconnetCampo>

                    <EconnetCampo etiqueta="Teléfono" error={errorDe("telefono")}>
                        <input
                            className={claseCampo("telefono")}
                            placeholder="912345678"
                            value={String(form.telefono ?? "")}
                            onChange={handleTelefonoChange}
                            onBlur={() => handleBlur("telefono")}
                            disabled={isSaving}
                            maxLength={9}
                        />
                    </EconnetCampo>

                    <EconnetCampo etiqueta="Correo electrónico" error={errorDe("correo")} className="sm:col-span-2">
                        <input
                            type="email"
                            className={claseCampo("correo")}
                            placeholder={form.tipo === "PERSONA" ? "persona@correo.cl" : "contacto@empresa.cl"}
                            value={String(form.correo ?? "")}
                            onChange={(e) => setForm((prev) => ({ ...prev, correo: e.target.value }))}
                            onBlur={() => handleBlur("correo")}
                            disabled={isSaving}
                            maxLength={100}
                        />
                    </EconnetCampo>

                    <EconnetCampo etiqueta="Dirección" error={errorDe("direccion")} className="sm:col-span-2">
                        <input
                            className={claseCampo("direccion")}
                            placeholder="Calle, número, comuna, ciudad"
                            value={String(form.direccion ?? "")}
                            onChange={(e) => setForm((prev) => ({ ...prev, direccion: e.target.value }))}
                            onBlur={() => handleBlur("direccion")}
                            disabled={isSaving}
                            maxLength={200}
                        />
                    </EconnetCampo>
                </div>
            </EconnetModal>
        );
    }
);

/* =====================================================================
   COMPONENTE PRINCIPAL
===================================================================== */
const ClientesPage: React.FC = () => {
    const [clientes, setClientes] = useState<Cliente[]>([]);
    const [query, setQuery] = useState("");
    const [origenFiltro, setOrigenFiltro] =
        useState<OrigenFiltroEntidad>("TODOS");
    const [tipoFiltro, setTipoFiltro] =
        useState<TipoFiltroEntidad>("TODOS");

    const [isLoading, setIsLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    const [notification, setNotification] = useState<{
        type: "success" | "error";
        message: string;
    } | null>(null);
    const [modalError, setModalError] = useState<string | null>(null);

    const [pagina, setPagina] = useState(1);
    const [itemsPorPagina, setItemsPorPagina] = useState(ECONNET_OPCIONES_FILAS[0]);

    const [showCreate, setShowCreate] = useState(false);
    const [showEdit, setShowEdit] = useState(false);

    const [inputValue, setInputValue] = useState("");

    const [form, setForm] = useState<Cliente>({
        id: 0,
        nombre: "",
        rut: "",
        correo: "",
        telefono: "",
        direccion: "",
        tipo: "EMPRESA",
        origen: "OTRO",
    });

    const [errors, setErrors] = useState<Record<CamposValidables, string>>({
        nombre: "",
        rut: "",
        correo: "",
        telefono: "",
        direccion: "",
    });

    const [touched, setTouched] = useState<Record<CamposValidables, boolean>>({
        nombre: false,
        rut: false,
        correo: false,
        telefono: false,
        direccion: false,
    });

    const showNotification = useCallback(
        (type: "success" | "error", message: string) => {
            setNotification({ type, message });
            setTimeout(() => setNotification(null), 3000);
        },
        []
    );

    /* ==============================
       CARGAR CLIENTES / ENTIDADES
    =============================== */
    const loadClientes = useCallback(async () => {
        setIsLoading(true);

        try {
            const params: Record<string, string> = {};

            if (tipoFiltro !== "TODOS") {
                params.tipo = tipoFiltro;
            }

            if (origenFiltro !== "TODOS") {
                params.origen = origenFiltro;
            }

            const res = await api.get("/entidades", { params });

            const lista = Array.isArray(res.data)
                ? res.data
                : Array.isArray(res.data?.data)
                    ? res.data.data
                    : Array.isArray(res.data?.items)
                        ? res.data.items
                        : [];

            const formateados: Cliente[] = lista.map((c: Cliente) => ({
                ...c,
                rut: String(c.rut ?? ""),
                correo: String(c.correo ?? ""),
                telefono: String(c.telefono ?? ""),
                direccion: String(c.direccion ?? ""),
                tipo: c.tipo ?? "EMPRESA",
                origen: c.origen ?? "OTRO",
            }));

            setClientes(formateados);
            setPagina(1);
        } catch (err) {
            console.error("❌ Error cargando entidades", err);
            showNotification("error", "Error al cargar las entidades");
            setClientes([]);
        } finally {
            setIsLoading(false);
        }
    }, [showNotification, origenFiltro, tipoFiltro]);

    useEffect(() => {
        loadClientes();
    }, [loadClientes]);

    /* ==============================
       BUSCADOR
    =============================== */
    const debouncedSearch = useMemo(
        () => debounce((value: string) => setQuery(value), 300),
        []
    );

    const filtrados = useMemo(() => {
        const q = query.trim().toLowerCase();

        if (!q) return clientes;

        return clientes.filter((c) => {
            const nombre = String(c.nombre ?? "").toLowerCase();
            const rut = String(c.rut ?? "").toLowerCase();
            const correo = String(c.correo ?? "").toLowerCase();
            const telefono = String(c.telefono ?? "").toLowerCase();
            const direccion = String(c.direccion ?? "").toLowerCase();
            const origen = String(c.origen ?? "").toLowerCase();
            const tipo = String(c.tipo ?? "").toLowerCase();

            return (
                nombre.includes(q) ||
                rut.includes(q) ||
                correo.includes(q) ||
                telefono.includes(q) ||
                direccion.includes(q) ||
                origen.includes(q) ||
                tipo.includes(q)
            );
        });
    }, [clientes, query]);

    const totalPaginas = Math.ceil(filtrados.length / itemsPorPagina);

    const paginados = useMemo(() => {
        const inicio = (pagina - 1) * itemsPorPagina;
        return filtrados.slice(inicio, inicio + itemsPorPagina);
    }, [filtrados, pagina, itemsPorPagina]);

    const totalEmpresas = useMemo(
        () => clientes.filter((c) => c.tipo === "EMPRESA").length,
        [clientes]
    );

    const totalPersonas = useMemo(
        () => clientes.filter((c) => c.tipo === "PERSONA").length,
        [clientes]
    );

    /* ==============================
       VALIDACIÓN
    =============================== */
    const validarCampo = useCallback((campo: CamposValidables, valor: string) => {
        const v = valor?.trim() ?? "";

        switch (campo) {
            case "nombre":
                return v ? "" : "El nombre es obligatorio.";

            case "rut":
                if (!v) return ""; // opcional: solo se valida si se escribió algo
                return validarRUT(v) ? "" : "RUT inválido (ej: 12.345.678-9).";

            case "correo":
                if (!v) return "";
                return validarEmail(v) ? "" : "Correo inválido.";

            case "telefono":
                if (!v) return "";
                return validarTelefono(v)
                    ? ""
                    : "Teléfono inválido. Debe tener 9 dígitos y comenzar con 9.";

            case "direccion":
                return "";

            default:
                return "";
        }
    }, []);

    const handleBlur = useCallback(
        (campo: CamposValidables) => {
            setTouched((prev) => ({
                ...prev,
                [campo]: true,
            }));

            setErrors((prev) => ({
                ...prev,
                [campo]: validarCampo(campo, String(form[campo] ?? "")),
            }));
        },
        [form, validarCampo]
    );

    const validarFormulario = useCallback(() => {
        const nuevosErrores: Record<CamposValidables, string> = {
            nombre: validarCampo("nombre", String(form.nombre ?? "")),
            rut: validarCampo("rut", String(form.rut ?? "")),
            correo: validarCampo("correo", String(form.correo ?? "")),
            telefono: validarCampo("telefono", String(form.telefono ?? "")),
            direccion: validarCampo("direccion", String(form.direccion ?? "")),
        };

        setErrors(nuevosErrores);

        setTouched({
            nombre: true,
            rut: true,
            correo: true,
            telefono: true,
            direccion: true,
        });

        return Object.values(nuevosErrores).every((e) => e === "");
    }, [form, validarCampo]);

    /* ==============================
       RESET FORM
    =============================== */
    const resetForm = useCallback(() => {
        setForm({
            id: 0,
            nombre: "",
            rut: "",
            correo: "",
            telefono: "",
            direccion: "",
            tipo: "EMPRESA",
            origen: "OTRO",
        });

        setErrors({
            nombre: "",
            rut: "",
            correo: "",
            telefono: "",
            direccion: "",
        });

        setTouched({
            nombre: false,
            rut: false,
            correo: false,
            telefono: false,
            direccion: false,
        });
    }, []);

    /* ==============================
       CREAR
    =============================== */
    const handleCreate = useCallback(async () => {
        if (!validarFormulario()) return;

        setIsSaving(true);

        try {
            await api.post("/entidades", buildEntidadPayload(form));

            setShowCreate(false);
            resetForm();

            showNotification(
                "success",
                form.tipo === "PERSONA"
                    ? "Persona creada exitosamente"
                    : "Empresa creada exitosamente"
            );

            await loadClientes();
        } catch (err: any) {
            console.error("❌ Error creando entidad", err);

            const message =
                err?.response?.data?.error ||
                err?.response?.data?.message ||
                "Error al crear la entidad";

            setModalError(message);
        } finally {
            setIsSaving(false);
        }
    }, [form, validarFormulario, loadClientes, resetForm, showNotification]);

    /* ==============================
       ABRIR MODAL EDITAR
    =============================== */
    const openEdit = useCallback((cliente: Cliente) => {
        setForm({
            id: cliente.id,
            nombre: cliente.nombre ?? "",
            rut: cliente.rut ?? "",
            correo: cliente.correo ?? "",
            telefono: cliente.telefono ?? "",
            direccion: cliente.direccion ?? "",
            tipo: cliente.tipo ?? "EMPRESA",
            origen: cliente.origen ?? "OTRO",
        });

        setErrors({
            nombre: "",
            rut: "",
            correo: "",
            telefono: "",
            direccion: "",
        });

        setTouched({
            nombre: false,
            rut: false,
            correo: false,
            telefono: false,
            direccion: false,
        });

        setModalError(null);
        setShowEdit(true);
    }, []);

    /* ==============================
       ACTUALIZAR
    =============================== */
    const handleUpdate = useCallback(async () => {
        if (!validarFormulario()) return;

        setIsSaving(true);

        try {
            await api.put(`/entidades/${form.id}`, buildEntidadPayload(form));

            setShowEdit(false);
            resetForm();

            showNotification(
                "success",
                form.tipo === "PERSONA"
                    ? "Persona actualizada exitosamente"
                    : "Empresa actualizada exitosamente"
            );

            await loadClientes();
        } catch (err: any) {
            console.error("❌ Error actualizando entidad", err);

            const message =
                err?.response?.data?.error ||
                err?.response?.data?.message ||
                "Error al actualizar la entidad";

            setModalError(message);
        } finally {
            setIsSaving(false);
        }
    }, [form, validarFormulario, loadClientes, resetForm, showNotification]);

    /* ==============================
       ELIMINAR
    =============================== */
    const handleDelete = useCallback(
        async (cliente: Cliente) => {
            const label = cliente.tipo === "PERSONA" ? "esta persona" : "esta empresa";

            if (!window.confirm(`¿Seguro deseas eliminar ${label}?`)) return;

            setIsSaving(true);

            try {
                await api.delete(`/entidades/${cliente.id}`);

                showNotification(
                    "success",
                    cliente.tipo === "PERSONA"
                        ? "Persona eliminada exitosamente"
                        : "Empresa eliminada exitosamente"
                );

                await loadClientes();
            } catch (err) {
                console.error("❌ Error eliminando entidad", err);
                showNotification("error", "Error al eliminar la entidad");
            } finally {
                setIsSaving(false);
            }
        },
        [loadClientes, showNotification]
    );

    const abrirCrear = () => {
        resetForm();
        setModalError(null);
        setShowCreate(true);
    };

    const desde = filtrados.length === 0 ? 0 : (pagina - 1) * itemsPorPagina + 1;
    const hasta = Math.min(pagina * itemsPorPagina, filtrados.length);

    return (
        <>
            <EconnetPagina>
                {/* NOTIFICACIÓN */}
                {notification && (
                    <div
                        className={`mb-4 flex items-center gap-3 rounded-xl border px-4 py-3 text-sm ${notification.type === "success"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : "border-rose-200 bg-rose-50 text-rose-800"
                            }`}
                    >
                        {notification.type === "success" ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
                        <span className="font-medium">{notification.message}</span>
                    </div>
                )}

                <EconnetEncabezado
                    icono={<Building2 size={20} />}
                    titulo="Clientes"
                    subtitulo="Empresas y personas de Gestioo."
                    contadores={
                        <>
                            <EconnetContador valor={clientes.length} texto="cargadas" tono="cyan" />
                            <EconnetContador valor={totalEmpresas} texto="empresas" />
                            <EconnetContador valor={totalPersonas} texto="personas" />
                        </>
                    }
                    acciones={
                        <button onClick={abrirCrear} className={econnetClases.botonPrimario}>
                            <Plus size={16} /> Nueva entidad
                        </button>
                    }
                >
                    <EconnetBuscador
                        valor={inputValue}
                        onCambiar={(texto) => {
                            setInputValue(texto);
                            debouncedSearch(texto);
                            setPagina(1);
                        }}
                        placeholder="Buscar por nombre, RUT, correo, teléfono, dirección, tipo u origen..."
                        icono={<Search size={16} />}
                        resultado={inputValue ? `${filtrados.length} resultados` : undefined}
                    />

                    <EconnetFiltros>
                        <EconnetFiltro etiqueta="Filtrar por tipo">
                            <select
                                value={tipoFiltro}
                                onChange={(e) => {
                                    setTipoFiltro(e.target.value as TipoFiltroEntidad);
                                    setPagina(1);
                                }}
                                className={econnetClases.input}
                            >
                                <option value="TODOS">Empresas y personas</option>
                                <option value="EMPRESA">Solo empresas</option>
                                <option value="PERSONA">Solo personas</option>
                            </select>
                        </EconnetFiltro>

                        <EconnetFiltro etiqueta="Filtrar por origen">
                            <select
                                value={origenFiltro}
                                onChange={(e) => {
                                    setOrigenFiltro(e.target.value as OrigenFiltroEntidad);
                                    setPagina(1);
                                }}
                                className={econnetClases.input}
                            >
                                <option value="TODOS">Todos los orígenes</option>
                                <option value="RIDS">RIDS</option>
                                <option value="ECONNET">ECONNET</option>
                                <option value="OTRO">Otro</option>
                            </select>
                        </EconnetFiltro>
                    </EconnetFiltros>
                </EconnetEncabezado>

                <EconnetListado
                    pie={
                        !isLoading && filtrados.length > 0 ? (
                            <EconnetPaginacion
                                pagina={pagina}
                                totalPaginas={Math.max(totalPaginas, 1)}
                                onCambiar={setPagina}
                                resumen={`Mostrando ${desde}-${hasta} de ${filtrados.length} entidades`}
                                porPagina={itemsPorPagina}
                                onPorPagina={(n) => {
                                    setItemsPorPagina(n);
                                    setPagina(1);
                                }}
                            />
                        ) : undefined
                    }
                >
                    {isLoading ? (
                        <EconnetVacio texto="Cargando entidades…" />
                    ) : filtrados.length === 0 ? (
                        <EconnetVacio
                            texto={query ? "No se encontraron entidades con esa búsqueda." : "No hay entidades registradas."}
                        />
                    ) : (
                        <div className="divide-y divide-cyan-100">
                            {paginados.map((c) => (
                                <div key={c.id} className="px-4 py-4 transition hover:bg-cyan-50 sm:px-6">
                                    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                                        <div className="flex min-w-0 flex-1 items-start gap-3">
                                            <div
                                                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${c.tipo === "PERSONA"
                                                    ? "border-violet-200 bg-violet-50 text-violet-600"
                                                    : "border-cyan-200 bg-cyan-50 text-cyan-600"
                                                    }`}
                                            >
                                                {c.tipo === "PERSONA" ? <User size={18} /> : <Building2 size={18} />}
                                            </div>

                                            <div className="min-w-0 flex-1">
                                                <div className="mb-2 flex flex-wrap items-center gap-2">
                                                    <h3 className="break-words text-sm font-semibold text-slate-900">{c.nombre}</h3>
                                                    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${getTipoBadgeClass(c.tipo)}`}>
                                                        {c.tipo === "PERSONA" ? "Persona" : "Empresa"}
                                                    </span>
                                                    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${getOrigenBadgeClass(c.origen)}`}>
                                                        {c.origen || "OTRO"}
                                                    </span>
                                                </div>

                                                <div className="grid grid-cols-1 gap-2 text-sm text-slate-600 sm:grid-cols-2 xl:grid-cols-4">
                                                    <div className="flex min-w-0 items-center gap-2">
                                                        <Hash size={14} className="shrink-0 text-slate-400" />
                                                        <span className="truncate">{formatRut(String(c.rut ?? "")) || "Sin RUT"}</span>
                                                    </div>
                                                    <div className="flex min-w-0 items-center gap-2">
                                                        <Mail size={14} className="shrink-0 text-slate-400" />
                                                        <span className="truncate">{c.correo || "Sin correo"}</span>
                                                    </div>
                                                    <div className="flex min-w-0 items-center gap-2">
                                                        <Phone size={14} className="shrink-0 text-slate-400" />
                                                        <span className="truncate">{c.telefono || "Sin teléfono"}</span>
                                                    </div>
                                                    <div className="flex min-w-0 items-center gap-2">
                                                        <MapPin size={14} className="shrink-0 text-slate-400" />
                                                        <span className="truncate" title={c.direccion || ""}>{c.direccion || "Sin dirección"}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-0.5 lg:shrink-0">
                                            <button
                                                onClick={() => openEdit(c)}
                                                disabled={isSaving}
                                                className={`${econnetClases.botonIcono} text-cyan-600 hover:bg-cyan-50 hover:text-cyan-700`}
                                                title="Editar"
                                            >
                                                <Pencil size={16} />
                                            </button>
                                            <button
                                                onClick={() => handleDelete(c)}
                                                disabled={isSaving}
                                                className={`${econnetClases.botonIcono} text-red-600 hover:bg-red-50 hover:text-red-700`}
                                                title="Eliminar"
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </EconnetListado>
            </EconnetPagina>

            {/* MODAL CREAR */}
            <Modal
                show={showCreate}
                title="Crear entidad"
                onClose={() => {
                    setShowCreate(false);
                    setModalError(null);
                    resetForm();
                }}
                onSave={handleCreate}
                isSaving={isSaving}
                form={form}
                setForm={setForm}
                errors={errors}
                touched={touched}
                handleBlur={handleBlur}
                modalError={modalError}
            />

            {/* MODAL EDITAR */}
            <Modal
                show={showEdit}
                title="Editar entidad"
                onClose={() => {
                    setShowEdit(false);
                    setModalError(null);
                    resetForm();
                }}
                onSave={handleUpdate}
                isSaving={isSaving}
                form={form}
                setForm={setForm}
                errors={errors}
                touched={touched}
                handleBlur={handleBlur}
                modalError={modalError}
            />
        </>
    );
};

export default ClientesPage;