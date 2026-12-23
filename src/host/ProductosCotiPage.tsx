// src/host/ProductosCotiPage.tsx
// Diseño: kit ECONNET (components/econnet-ui), mismo estilo que Cotizaciones.
import React, {
    useEffect,
    useState,
    useCallback,
    useMemo,
} from "react";
import {
    Plus,
    Pencil,
    Package,
    Search,
    X,
    AlertCircle,
    CheckCircle2,
    Eye,
    Power,
    RotateCcw,
} from "lucide-react";

import { http } from "../service/http";

import NewProducto from "../components/modals-cotizaciones/productos/NewProducto";
import EditProductoModal from "../components/modals-cotizaciones/productos/EditProducto";
import type { ProductoForm } from "../components/modals-cotizaciones/comun/types";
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
} from "../components/econnet-ui/EconnetUI";

interface Producto {
    id: number;
    nombre: string;
    descripcion?: string | null;
    categoria?: string | null;

    precio: number;
    precioCosto?: number | null;
    porcGanancia?: number | null;
    precioTotal?: number | null;
    precioOriginalCLP?: number | null;

    stock: number;
    serie?: string | null;
    sku?: string | null;
    codigo?: string | null;
    proveedor?: string | null;
    fecha_creacion?: string;
    estado?: string;
    activo?: boolean;

    imagen?: string | null;
    publicId?: string | null;
    imagenFile?: File | null;
}

/* ==========================================
   Utils
========================================== */
const debounce = (fn: (...args: any[]) => void, delay: number) => {
    let timer: any;
    return (...args: any[]) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), delay);
    };
};

/* ==========================================
   Modal Ver Producto (solo lectura)
========================================== */
interface ModalViewProductoProps {
    show: boolean;
    onClose: () => void;
    form: Producto;
}

// modal para ver detalle del producto (solo lectura)
const ModalViewProducto: React.FC<ModalViewProductoProps> = ({
    show,
    onClose,
    form,
}) => {
    if (!show) return null;


    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg">
                <div className="p-6">
                    <div className="flex justify-between items-center mb-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2 bg-cyan-50 rounded-xl">
                                <Eye className="w-5 h-5 text-cyan-600" />
                            </div>
                            <h2 className="text-xl font-semibold text-slate-900">
                                Detalle del Producto
                            </h2>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-1.5 hover:bg-slate-100 rounded-lg transition-colors"
                        >
                            <X size={20} className="text-slate-500" />
                        </button>
                    </div>

                    <div className="space-y-3 text-sm">
                        <div>
                            <span className="font-semibold text-slate-700">
                                Nombre:
                            </span>{" "}
                            <span className="text-slate-800">{form.nombre}</span>
                        </div>
                        <div>
                            <span className="font-semibold text-slate-700">
                                Categoría:
                            </span>{" "}
                            <span className="text-slate-800">
                                {form.categoria || "Sin categoría"}
                            </span>
                        </div>
                        <div>
                            <span className="font-semibold text-slate-700">
                                Serie:
                            </span>{" "}
                            <span className="text-slate-800">
                                {form.serie || "—"}
                            </span>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <span className="font-semibold text-slate-700">
                                    Precio costo:
                                </span>
                                <div className="font-mono text-slate-800">
                                    ${form.precio.toLocaleString("es-CL")}
                                </div>
                            </div>
                            <div>
                                <span className="font-semibold text-slate-700">
                                    Precio venta:
                                </span>
                                <div className="font-mono text-slate-800">
                                    $
                                    {Number(
                                        form.precioTotal || form.precio
                                    ).toLocaleString("es-CL")}
                                </div>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <span className="font-semibold text-slate-700">
                                    % Ganancia:
                                </span>
                                <div className="text-slate-800">
                                    {form.porcGanancia ?? 0}%
                                </div>
                            </div>
                            <div>
                                <span className="font-semibold text-slate-700">
                                    Stock:
                                </span>
                                <div className="text-slate-800">
                                    {form.stock} unidades
                                </div>
                            </div>
                        </div>
                        {form.descripcion && (
                            <div>
                                <span className="font-semibold text-slate-700">
                                    Descripción:
                                </span>
                                <p className="text-slate-800 mt-1 whitespace-pre-wrap">
                                    {form.descripcion}
                                </p>
                            </div>
                        )}
                    </div>
                </div>

                <div className="px-6 py-4 border-t bg-slate-50 rounded-b-2xl flex justify-end">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 text-slate-700 hover:bg-slate-100 rounded-lg font-medium transition-colors"
                    >
                        Cerrar
                    </button>
                </div>
            </div>
        </div>
    );
};

/* ==========================================
   Página principal
========================================== */
const ProductosPage: React.FC = () => {
    const [productos, setProductos] = useState<Producto[]>([]);
    const [query, setQuery] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [notification, setNotification] = useState<{
        type: "success" | "error";
        message: string;
    } | null>(null);

    const [pagina, setPagina] = useState(1);
    const [itemsPorPagina, setItemsPorPagina] = useState(ECONNET_OPCIONES_FILAS[0]);

    const [categoriaFiltro, setCategoriaFiltro] = useState("Todas");
    const [estadoFiltro, setEstadoFiltro] = useState<"activos" | "inactivos" | "todos">("activos");

    const [showCreate, setShowCreate] = useState(false);
    const [showEdit, setShowEdit] = useState(false);
    const [showView, setShowView] = useState(false);

    const [productoAEditar, setProductoAEditar] = useState<Producto | null>(null);

    const [productoForm, setProductoForm] = useState<ProductoForm>({
        nombre: "",
        descripcion: "",
        precio: 0,
        porcGanancia: 0,
        precioTotal: 0,
        categoria: "",
        stock: 0,
        serie: "",
        imagen: null,
        imagenFile: null,
    });

    const [form, setForm] = useState<Producto>({
        id: 0,
        nombre: "",
        descripcion: "",
        categoria: "",
        precio: 0,
        porcGanancia: 0,
        precioTotal: 0,
        stock: 0,
        serie: "",
        sku: "",
        proveedor: "",
        imagen: null,
        imagenFile: null,
    });

    const showNotification = useCallback(
        (type: "success" | "error", message: string) => {
            setNotification({ type, message });
            setTimeout(() => setNotification(null), 3000);
        },
        []
    );

    // carga productos desde la API
    const loadProductos = async () => {
        setIsLoading(true);
        try {
            const res = await http.get("/productos-gestioo");
            const productosData = Array.isArray(res.data)
                ? res.data
                : Array.isArray(res.data?.data)
                    ? res.data.data
                    : [];

            const formateados = productosData.map((p: Producto) => ({
                ...p,
                precio: Number(p.precio) || 0,
                precioTotal: Number(p.precioTotal) || Number(p.precio) || 0,
                porcGanancia: Number(p.porcGanancia) || 0,
                stock: Number(p.stock) || 0,
                categoria: p.categoria || "Sin categoría",
                serie:
                    p.serie || `PROD-${p.id?.toString().padStart(4, "0") ?? "0000"}`,
                estado: p.stock > 0 ? "Disponible" : "Agotado",
                activo: p.activo !== false,
            }));

            setProductos(formateados);
        } catch (err) {
            console.error("❌ Error cargando productos", err);
            showNotification("error", "Error al cargar los productos");
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        loadProductos();
    }, []);

    const categoriasDisponibles = useMemo(() => {
        const set = new Set<string>();
        productos.forEach((p) => set.add(p.categoria || "Sin categoría"));
        return ["Todas", ...Array.from(set)];
    }, [productos]);

    const activos = useMemo(
        () => productos.filter((p) => p.activo !== false),
        [productos]
    );

    const filtrados = useMemo(() => {
        let lista = productos;

        if (estadoFiltro === "activos") {
            lista = lista.filter((p) => p.activo !== false);
        } else if (estadoFiltro === "inactivos") {
            lista = lista.filter((p) => p.activo === false);
        }

        if (categoriaFiltro !== "Todas") {
            lista = lista.filter(
                (p) => (p.categoria || "Sin categoría") === categoriaFiltro
            );
        }

        const q = query.toLowerCase();

        lista = lista.filter(
            (p) =>
                p.nombre.toLowerCase().includes(q) ||
                (p.categoria || "").toLowerCase().includes(q) ||
                (p.serie || "").toLowerCase().includes(q) ||
                (p.descripcion || "").toLowerCase().includes(q)
        );

        return lista;
    }, [productos, query, categoriaFiltro, estadoFiltro]);

    const totalPaginas = Math.ceil(filtrados.length / itemsPorPagina);
    const paginados = useMemo(() => {
        const inicio = (pagina - 1) * itemsPorPagina;
        return filtrados.slice(inicio, inicio + itemsPorPagina);
    }, [filtrados, pagina, itemsPorPagina]);

    const debouncedSearch = useMemo(
        () =>
            debounce((value: string) => {
                setQuery(value);
            }, 300),
        []
    );

    const getEstadoColor = (stock: number) => {
        if (stock > 50)
            return {
                bg: "bg-green-50",
                text: "text-green-700",
                border: "border-green-200",
            };
        if (stock > 10)
            return {
                bg: "bg-blue-50",
                text: "text-blue-700",
                border: "border-blue-200",
            };
        if (stock > 0)
            return {
                bg: "bg-yellow-50",
                text: "text-yellow-700",
                border: "border-yellow-200",
            };
        return {
            bg: "bg-red-50",
            text: "text-red-700",
            border: "border-red-200",
        };
    };

    const getGananciaColor = (porcGanancia?: number | null) => {
        const ganancia = Number(porcGanancia ?? 0);

        if (ganancia > 50) return "text-green-600";
        if (ganancia > 20) return "text-cyan-600";
        if (ganancia > 0) return "text-yellow-600";
        return "text-slate-600";
    };

    const resetProductoForm = () => {
        setProductoForm({
            nombre: "",
            descripcion: "",
            precio: 0,
            porcGanancia: 0,
            precioTotal: 0,
            categoria: "",
            stock: 0,
            serie: "",
            imagen: null,
            imagenFile: null,
        });
    };

    const openCreate = () => {
        resetProductoForm();
        resetProductoForm();
        setShowCreate(true);
    };

    const closeCreate = () => {
        setShowCreate(false);
        resetProductoForm();
    };

    const openEdit = (producto: Producto) => {
        setProductoAEditar({
            ...producto,
            nombre: producto.nombre ?? "",
            descripcion: producto.descripcion ?? "",
            categoria: producto.categoria ?? "",
            precio: Number(producto.precio ?? 0),
            precioCosto: Number(producto.precioCosto ?? producto.precio ?? 0),
            precioTotal: Number(producto.precioTotal ?? producto.precio ?? 0),
            precioOriginalCLP: Number(
                producto.precioOriginalCLP ??
                producto.precioTotal ??
                producto.precio ??
                0
            ),
            porcGanancia: Number(producto.porcGanancia ?? 0),
            stock: Number(producto.stock ?? 0),
            serie: producto.serie ?? "",
            sku: producto.sku ?? "",
            codigo: producto.codigo ?? producto.serie ?? "",
            imagen: producto.imagen ?? null,
            publicId: producto.publicId ?? null,
            imagenFile: null,
        });

        setShowEdit(true);
    };

    const closeEdit = () => {
        setShowEdit(false);
        setProductoAEditar(null);
    };

    const openView = (p: Producto) => {
        setForm(p);
        setShowView(true);
    };

    const handleProductoFormChange = (
        field: keyof ProductoForm,
        value: any
    ) => {
        setProductoForm((prev) => ({
            ...prev,
            [field]: value,
        }));
    };

    // función para actualizar un producto existente, con validaciones y manejo de imagen
    const handleGuardarProductoEditado = async (productoData: any) => {
        if (!productoData?.id) return;
        if (isSaving) return;

        setIsSaving(true);

        try {
            await http.put(`/productos-gestioo/${productoData.id}`, {
                nombre: productoData.nombre,
                descripcion: productoData.descripcion,
                precio: Number(
                    productoData.precioCosto ??
                    productoData.precio ??
                    0
                ),
                porcGanancia: Number(productoData.porcGanancia ?? 0),
                precioTotal: Number(
                    productoData.precioTotal ??
                    productoData.precioOriginalCLP ??
                    productoData.precio ??
                    productoData.precioCosto ??
                    0
                ),
                categoria: productoData.categoria,
                stock: Number(productoData.stock ?? 0),
                serie: productoData.serie ?? productoData.codigo ?? null,
                imagen: productoData.imagen,
                publicId: productoData.publicId,
            });

            showNotification("success", "Producto actualizado exitosamente");
            closeEdit();
            await loadProductos();
            showNotification("success", "Producto actualizado exitosamente");
            closeEdit();
            await loadProductos();
        } catch (err: any) {
            console.error("❌ Error actualizando producto:", err);

            console.error("❌ Error actualizando producto:", err);

            const msg =
                err?.response?.data?.message ||
                err?.response?.data?.message ||
                err?.response?.data?.error ||
                err?.message ||
                "Error al actualizar el producto";

            err?.message ||
                "Error al actualizar el producto";

            showNotification("error", msg);
        } finally {
            setIsSaving(false);
        }
    };

    // función para eliminar un producto, con confirmación y manejo de errores
    // Activa o desactiva un producto (PATCH /productos-gestioo/:id/activo).
    const cambiarActivo = async (p: Producto, activo: boolean) => {
        setIsSaving(true);
        try {
            await http.patch(`/productos-gestioo/${p.id}/activo`, { activo });
            showNotification(
                "success",
                activo
                    ? "Producto reactivado"
                    : "Producto desactivado: ya no aparece en cotizaciones nuevas"
            );
            loadProductos();
        } catch (err: any) {
            console.error("❌ Error cambiando estado del producto", err);
            showNotification(
                "error",
                err?.response?.data?.error || "No se pudo cambiar el estado del producto"
            );
        } finally {
            setIsSaving(false);
        }
    };

    const handleToggleActivo = (p: Producto) => {
        const activar = p.activo === false;
        const mensaje = activar
            ? `¿Reactivar «${p.nombre}»? Volverá a aparecer en el catálogo de cotizaciones.`
            : `¿Desactivar «${p.nombre}»? Deja de aparecer en cotizaciones nuevas; las cotizaciones existentes no cambian.`;

        if (!window.confirm(mensaje)) return;
        void cambiarActivo(p, activar);
    };

    // Elimina solo si el producto nunca se usó; si está en uso, ofrece desactivarlo.
    const handleDelete = async (p: Producto) => {
        if (
            !window.confirm(
                `¿Eliminar «${p.nombre}»?\n\nSolo se borra si nunca se usó. Si aparece en cotizaciones, trabajos o equipos, se ofrecerá desactivarlo.`
            )
        )
            return;

        setIsSaving(true);
        try {
            await http.delete(`/productos-gestioo/${p.id}`);
            showNotification("success", "Producto eliminado exitosamente");
            loadProductos();
        } catch (err: any) {
            const data = err?.response?.data;

            if (err?.response?.status === 409 && data?.enUso) {
                setIsSaving(false);

                if (p.activo !== false && window.confirm(`${data.error}\n\n¿Desactivarlo en su lugar?`)) {
                    await cambiarActivo(p, false);
                } else if (p.activo === false) {
                    showNotification("error", data.error);
                }
                return;
            }

            console.error("❌ Error eliminando producto", err);
            showNotification("error", data?.error || "Error al eliminar el producto");
        } finally {
            setIsSaving(false);
        }
    };

    const accionesFila = (p: Producto) => (
        <div className="flex items-center gap-0.5">
            <button
                onClick={() => openView(p)}
                className={`${econnetClases.botonIcono} text-blue-600 hover:bg-blue-50 hover:text-blue-700`}
                title="Ver detalles"
            >
                <Eye size={16} />
            </button>
            <button
                onClick={() => openEdit(p)}
                className={`${econnetClases.botonIcono} text-cyan-600 hover:bg-cyan-50 hover:text-cyan-700`}
                title="Editar"
            >
                <Pencil size={16} />
            </button>
            <button
                onClick={() => handleToggleActivo(p)}
                className={`${econnetClases.botonIcono} ${p.activo === false ? "text-green-600 hover:bg-green-50 hover:text-green-700" : "text-amber-600 hover:bg-amber-50 hover:text-amber-700"}`}
                title={p.activo === false ? "Reactivar" : "Desactivar"}
            >
                {p.activo === false ? <RotateCcw size={16} /> : <Power size={16} />}
            </button>
            <button
                onClick={() => handleDelete(p)}
                className={`${econnetClases.botonIcono} text-red-600 hover:bg-red-50 hover:text-red-700`}
                title="Eliminar"
            >
                <TrashIcon />
            </button>
        </div>
    );

    const nombreConEstado = (p: Producto) => (
        <div className="text-sm font-semibold text-slate-900 break-words">
            {p.nombre}
            {p.activo === false && (
                <span className="ml-2 inline-block rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 align-middle text-xs font-medium text-slate-600">
                    Inactivo
                </span>
            )}
        </div>
    );

    const etiquetaStock = (p: Producto) => {
        const color = getEstadoColor(p.stock);
        return (
            <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-sm font-semibold text-slate-900">{p.stock}</span>
                <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${color.bg} ${color.text} ${color.border}`}>
                    {p.stock > 0 ? "Disponible" : "Agotado"}
                </span>
            </span>
        );
    };

    const venta = (p: Producto) => Number(p.precioTotal || p.precio);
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
                    icono={<Package size={20} />}
                    titulo="Productos"
                    subtitulo="Gestión de inventario y precios."
                    contadores={
                        <>
                            <EconnetContador valor={activos.length} texto="activos" tono="cyan" />
                            <EconnetContador valor={productos.length - activos.length} texto="inactivos" />
                            <EconnetContador valor={activos.filter((p) => p.stock > 0).length} texto="disponibles" tono="verde" />
                            <EconnetContador valor={activos.reduce((acc, p) => acc + p.stock, 0)} texto="en stock" tono="azul" />
                        </>
                    }
                    acciones={
                        <button onClick={openCreate} className={econnetClases.botonPrimario}>
                            <Plus size={16} /> Nuevo producto
                        </button>
                    }
                >
                    <EconnetBuscador
                        onCambiar={(texto) => {
                            debouncedSearch(texto);
                            setPagina(1);
                        }}
                        placeholder="Buscar productos por nombre, categoría, código o descripción..."
                        icono={<Search size={16} />}
                        resultado={query ? `${filtrados.length} resultados` : undefined}
                    />

                    <EconnetFiltros>
                        <EconnetFiltro etiqueta="Filtrar por categoría">
                            <select
                                value={categoriaFiltro}
                                onChange={(e) => {
                                    setCategoriaFiltro(e.target.value);
                                    setPagina(1);
                                }}
                                className={econnetClases.input}
                            >
                                {categoriasDisponibles.map((cat) => (
                                    <option key={cat} value={cat}>
                                        {cat === "Todas" ? "Todas las categorías" : cat}
                                    </option>
                                ))}
                            </select>
                        </EconnetFiltro>

                        <EconnetFiltro etiqueta="Filtrar por estado">
                            <select
                                value={estadoFiltro}
                                onChange={(e) => {
                                    setEstadoFiltro(e.target.value as "activos" | "inactivos" | "todos");
                                    setPagina(1);
                                }}
                                className={econnetClases.input}
                            >
                                <option value="activos">Activos</option>
                                <option value="inactivos">Inactivos</option>
                                <option value="todos">Todos</option>
                            </select>
                        </EconnetFiltro>
                    </EconnetFiltros>
                </EconnetEncabezado>

                <EconnetListado
                    pie={
                        <EconnetPaginacion
                            pagina={pagina}
                            totalPaginas={Math.max(1, totalPaginas)}
                            onCambiar={setPagina}
                            resumen={`Mostrando ${desde}-${hasta} de ${filtrados.length} productos`}
                            porPagina={itemsPorPagina}
                            onPorPagina={(n) => {
                                setItemsPorPagina(n);
                                setPagina(1);
                            }}
                        />
                    }
                >
                    {isLoading ? (
                        <EconnetVacio texto="Cargando productos…" />
                    ) : filtrados.length === 0 ? (
                        <EconnetVacio
                            texto={query ? "No se encontraron productos con esa búsqueda." : "No hay productos con estos filtros."}
                        />
                    ) : (
                        <>
                            {/* MÓVIL */}
                            <div className="divide-y divide-cyan-100 md:hidden">
                                {paginados.map((p) => (
                                    <div key={p.id} className={`px-4 py-4 ${p.activo === false ? "opacity-70" : ""}`}>
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                {nombreConEstado(p)}
                                                <div className="mt-0.5 font-mono text-xs text-slate-500">{p.serie}</div>
                                            </div>
                                            <div className="shrink-0 text-right">
                                                <div className="text-sm font-bold text-slate-900">${venta(p).toLocaleString("es-CL")}</div>
                                                <div className="text-xs text-slate-500">Costo ${p.precio.toLocaleString("es-CL")}</div>
                                            </div>
                                        </div>
                                        <div className="mt-2 flex flex-wrap items-center gap-2">
                                            <span className={econnetClases.insignia}>{p.categoria}</span>
                                            {etiquetaStock(p)}
                                        </div>
                                        <div className="mt-3 flex justify-end">{accionesFila(p)}</div>
                                    </div>
                                ))}
                            </div>

                            {/* ESCRITORIO */}
                            <div className="hidden md:block">
                                <table className={econnetClases.tabla}>
                                    <thead className={econnetClases.thead}>
                                        <tr>
                                            <th className={`${econnetClases.th} w-[8%]`}>Código</th>
                                            <th className={`${econnetClases.th} w-[32%]`}>Producto</th>
                                            <th className={`${econnetClases.th} w-[15%]`}>Categoría</th>
                                            <th className={`${econnetClases.th} w-[15%] text-right`}>Venta / Costo</th>
                                            <th className={`${econnetClases.th} w-[10%] text-right`}>Ganancia</th>
                                            <th className={`${econnetClases.th} w-[12%]`}>Stock</th>
                                            <th className={`${econnetClases.th} w-[140px]`}>Acciones</th>
                                        </tr>
                                    </thead>
                                    <tbody className={econnetClases.tbody}>
                                        {paginados.map((p) => (
                                            <tr key={p.id} className={`${econnetClases.fila} ${p.activo === false ? "opacity-70" : ""}`}>
                                                <td className={`${econnetClases.td} break-all font-mono text-xs text-slate-600`}>{p.serie}</td>
                                                <td className={econnetClases.td}>
                                                    <div className="flex min-w-0 items-center gap-3">
                                                        {p.imagen && (
                                                            <img src={p.imagen} className="h-10 w-10 shrink-0 rounded-lg border object-cover" />
                                                        )}
                                                        <div className="min-w-0">
                                                            {nombreConEstado(p)}
                                                            {p.descripcion && (
                                                                <div className="truncate text-xs text-slate-500" title={p.descripcion}>
                                                                    {p.descripcion}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className={econnetClases.td}>
                                                    <span className={econnetClases.insignia}>{p.categoria}</span>
                                                </td>
                                                <td className={`${econnetClases.td} text-right`}>
                                                    <div className="font-bold text-slate-900">${venta(p).toLocaleString("es-CL")}</div>
                                                    <div className="text-xs text-slate-500">Costo ${p.precio.toLocaleString("es-CL")}</div>
                                                </td>
                                                <td className={`${econnetClases.td} text-right`}>
                                                    <div className={`font-semibold ${getGananciaColor(p.porcGanancia)}`}>
                                                        {p.porcGanancia ? `${p.porcGanancia}%` : "0%"}
                                                    </div>
                                                    <div className="text-xs text-slate-500">
                                                        ${(venta(p) - p.precio).toLocaleString("es-CL")}
                                                    </div>
                                                </td>
                                                <td className={econnetClases.td}>{etiquetaStock(p)}</td>
                                                <td className={`${econnetClases.td} whitespace-nowrap`}>{accionesFila(p)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    )}
                </EconnetListado>
            </EconnetPagina>

            {/* MODALES */}
            <NewProducto
                show={showCreate}
                onClose={closeCreate}
                onSubmit={async () => {
                    closeCreate();
                    await loadProductos();
                    showNotification("success", "Producto creado exitosamente");
                }}
                formData={productoForm}
                onFormChange={handleProductoFormChange}
                categoriasDisponibles={categoriasDisponibles.filter(
                    (cat) => cat !== "Todas" && cat !== "Sin categoría"
                )}
                apiLoading={isSaving}
            />

            <EditProductoModal
                show={showEdit}
                producto={productoAEditar}
                categoriasDisponibles={categoriasDisponibles.filter(
                    (cat) => cat !== "Todas" && cat !== "Sin categoría"
                )}
                onClose={closeEdit}
                onSave={handleGuardarProductoEditado}
                onBackToSelector={closeEdit}
                apiLoading={isSaving}
            />

            <ModalViewProducto
                show={showView}
                onClose={() => setShowView(false)}
                form={form}
            />
        </>
    );
};

/* Pequeño icono Trash para no ampliar el import */
const TrashIcon: React.FC = () => (
    <svg
        className="w-4 h-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        viewBox="0 0 24 24"
    >
        <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862A2 2 0 015.867 19.142L5 7m5 4v6m4-6v6M9 7h6m-5-3h4a1 1 0 011 1v2H8V5a1 1 0 011-1z"
        />
    </svg>
);

export default ProductosPage;