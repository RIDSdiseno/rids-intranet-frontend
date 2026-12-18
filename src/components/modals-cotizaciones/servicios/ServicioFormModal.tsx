// src/components/modals-cotizaciones/servicios/ServicioFormModal.tsx
// Formulario compartido para crear y editar servicios (lo usan NewServicio y EditServicio).
// - Categoría: selector solo con las categorías existentes de servicios (obligatoria;
//   no se crean categorías nuevas desde aquí).
// - Precio en pesos con formato chileno (InputDecimal, sin decimales).
// - Si la pantalla no entrega las categorías, el modal las carga desde /servicios-gestioo.
// - Antes de guardar revisa servicio ↔ producto (verificarTipoItem): bloquea si el nombre ya
//   es un producto activo o la categoría no es de servicios; si el nombre parece de producto
//   pide confirmar y envía confirmarTipo: true.
// - Diseño: EconnetModal (components/econnet-ui), igual que el resto del grupo ECONNET.
import React, { useEffect, useMemo, useState } from "react";
import { Wrench, Check } from "lucide-react";

import InputDecimal from "../comun/InputDecimal";
import { http } from "../../../service/http";
import { verificarTipoItem, useConfirmarTipoItem } from "../comun/verificarTipoItem";
import { EconnetModal, econnetModalClases } from "../../econnet-ui/EconnetUI";

const MAX_DESCRIPCION = 300;

export interface ServicioFormData {
    nombre: string;
    descripcion: string | null;
    precio: number;
    categoria: string;
    duracionHoras: number | null;
    /** true cuando el usuario confirmó que es un servicio aunque el nombre parezca producto. */
    confirmarTipo?: boolean;
}

interface ServicioFormModalProps {
    show: boolean;
    modo: "crear" | "editar";
    servicio?: any;
    onClose: () => void;
    onSave: (data: ServicioFormData) => void;
    apiLoading: boolean;
    categoriasDisponibles?: string[];
}

function esCategoriaReal(c?: string | null) {
    const limpia = (c ?? "").trim();
    if (!limpia) return false;
    return (
        limpia.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() !==
        "sin categoria"
    );
}

// Campo base del kit ECONNET; borde() agrega el rojo cuando falta un dato obligatorio
const inputBase = econnetModalClases.campo;

const ServicioFormModal: React.FC<ServicioFormModalProps> = ({
    show,
    modo,
    servicio,
    onClose,
    onSave,
    apiLoading,
    categoriasDisponibles,
}) => {
    const [nombre, setNombre] = useState("");
    const [descripcion, setDescripcion] = useState("");
    const [precio, setPrecio] = useState<number | null>(null);
    const [duracionHoras, setDuracionHoras] = useState<number | null>(null);
    const [categoriaSel, setCategoriaSel] = useState("");
    const [categoriasCargadas, setCategoriasCargadas] = useState<string[]>([]);
    const [intentoGuardar, setIntentoGuardar] = useState(false);
    const [verificando, setVerificando] = useState(false);
    const [errorTipo, setErrorTipo] = useState<string | null>(null);

    // Diálogo «¿Es un servicio o un producto?» (su contextHolder se renderiza abajo)
    const { confirmar: confirmarTipoItem, contextHolder: confirmarTipoHolder } = useConfirmarTipoItem();

    // Categorías: las que entrega la pantalla o, si no, las cargadas desde la API.
    const categorias = useMemo(() => {
        const base = categoriasDisponibles?.length ? categoriasDisponibles : categoriasCargadas;
        return [...new Set(base.map((c) => c.trim()).filter(esCategoriaReal))].sort((a, b) =>
            a.localeCompare(b, "es")
        );
    }, [categoriasDisponibles, categoriasCargadas]);

    // Al abrir: cargar categorías si hacen falta.
    useEffect(() => {
        if (!show || categoriasDisponibles?.length) return;

        let cancelado = false;
        http.get("/servicios-gestioo")
            .then((res) => {
                if (cancelado) return;
                const lista: any[] = res.data?.data ?? [];
                setCategoriasCargadas(lista.map((s) => String(s?.categoria ?? "")));
            })
            .catch(() => {
                if (!cancelado) setCategoriasCargadas([]);
            });

        return () => {
            cancelado = true;
        };
    }, [show, categoriasDisponibles]);

    // Al abrir: llenar el formulario (vacío al crear, con el servicio al editar).
    useEffect(() => {
        if (!show) return;

        const s = modo === "editar" ? servicio : null;
        setNombre(s?.nombre ?? "");
        setDescripcion(s?.descripcion ?? "");
        setPrecio(s?.precio != null ? Number(s.precio) : null);
        setDuracionHoras(s?.duracionHoras != null ? Number(s.duracionHoras) : null);
        setCategoriaSel(esCategoriaReal(s?.categoria) ? String(s.categoria).trim() : "");
        setIntentoGuardar(false);
        setErrorTipo(null);
    }, [show, modo, servicio]);

    if (!show || (modo === "editar" && !servicio)) return null;

    // Si el servicio tiene una categoría que no está en la lista, se agrega como opción.
    const opciones =
        categoriaSel && !categorias.includes(categoriaSel)
            ? [categoriaSel, ...categorias]
            : categorias;

    const categoriaFinal = categoriaSel.trim();

    const nombreInvalido = !nombre.trim();
    const categoriaInvalida = !esCategoriaReal(categoriaFinal);
    const precioInvalido = precio == null || precio < 0;
    const hayErrores = nombreInvalido || categoriaInvalida || precioInvalido;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIntentoGuardar(true);
        setErrorTipo(null);
        if (hayErrores || verificando) return;

        const nombreFinal = nombre.trim().replace(/\s+/g, " ");
        const categoriaGuardar = categoriaFinal.replace(/\s+/g, " ");

        // Servicio ↔ producto (al editar solo se revisa si cambia el nombre o la categoría).
        setVerificando(true);
        const revision = await verificarTipoItem(
            "servicio",
            nombreFinal,
            categoriaGuardar,
            modo === "editar" ? Number(servicio?.id) : undefined
        );
        setVerificando(false);

        if (revision?.bloqueo) {
            setErrorTipo(revision.bloqueo.mensaje);
            return;
        }

        let confirmarTipo = false;
        if (revision?.sospecha) {
            confirmarTipo = await confirmarTipoItem("servicio", revision.sospecha.mensaje);
            if (!confirmarTipo) return;
        }

        onSave({
            nombre: nombreFinal,
            descripcion: descripcion.trim() || null,
            precio: Math.round(Number(precio ?? 0)),
            categoria: categoriaGuardar,
            duracionHoras: duracionHoras && duracionHoras > 0 ? duracionHoras : null,
            ...(confirmarTipo ? { confirmarTipo: true } : {}),
        });
    };

    const borde = (invalido: boolean) =>
        invalido && intentoGuardar ? "border-rose-300! focus:ring-rose-300!" : "";

    return (
        <EconnetModal
            show={show}
            onClose={onClose}
            icono={<Wrench size={20} />}
            titulo={modo === "crear" ? "Nuevo servicio" : "Editar servicio"}
            subtitulo={
                modo === "crear"
                    ? "Se agrega al catálogo de servicios para cotizar"
                    : `SERV-${String(servicio?.id ?? "").padStart(4, "0")}`
            }
            onSubmit={handleSubmit}
            pie={
                <>
                    <button type="button" onClick={onClose} className={econnetModalClases.botonCancelar}>
                        Cancelar
                    </button>
                    <button
                        type="submit"
                        disabled={apiLoading || verificando}
                        className={econnetModalClases.botonGuardar}
                    >
                        <Check size={16} />
                        {verificando
                            ? "Revisando..."
                            : apiLoading
                                ? "Guardando..."
                                : modo === "crear"
                                    ? "Crear servicio"
                                    : "Guardar cambios"}
                    </button>
                </>
            }
        >
            {confirmarTipoHolder}
            {/* Nombre */}
            <div>
                <label className={econnetModalClases.etiqueta}>
                    Nombre <span className="text-rose-500">*</span>
                </label>
                <input
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    placeholder="Ej. Mantención de impresora"
                    className={`${inputBase} ${borde(nombreInvalido)}`}
                    autoFocus
                />
                {nombreInvalido && intentoGuardar && (
                    <p className="text-xs text-rose-600 mt-1">El nombre es obligatorio</p>
                )}
            </div>

            {/* Categoría */}
            <div>
                <label className={econnetModalClases.etiqueta}>
                    Categoría <span className="text-rose-500">*</span>
                </label>
                <select
                    value={categoriaSel}
                    onChange={(e) => setCategoriaSel(e.target.value)}
                    className={`${inputBase} ${borde(categoriaInvalida)}`}
                >
                    <option value="">Selecciona una categoría</option>
                    {opciones.map((c) => (
                        <option key={c} value={c}>
                            {c}
                        </option>
                    ))}
                </select>

                {categoriaInvalida && intentoGuardar && (
                    <p className="text-xs text-rose-600 mt-1">La categoría es obligatoria</p>
                )}
            </div>

            {/* Precio y duración */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                    <label className={econnetModalClases.etiqueta}>
                        Precio <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm text-slate-500">
                            $
                        </span>
                        <InputDecimal
                            value={precio}
                            onChange={setPrecio}
                            decimales={0}
                            placeholder="Ej. 42.000"
                            className={`${inputBase} pl-8 text-right font-semibold ${borde(precioInvalido)}`}
                        />
                    </div>
                    <p className="text-xs text-slate-400 mt-1">Precio de venta en pesos (CLP)</p>
                </div>

                <div>
                    <label className={econnetModalClases.etiqueta}>
                        Duración
                    </label>
                    <div className="relative">
                        <InputDecimal
                            value={duracionHoras}
                            onChange={setDuracionHoras}
                            decimales={1}
                            placeholder="Ej. 1,5"
                            className={`${inputBase} pr-16 text-right`}
                        />
                        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-slate-500">
                            horas
                        </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">Opcional</p>
                </div>
            </div>

            {/* Descripción */}
            <div>
                <label className={econnetModalClases.etiqueta}>
                    Descripción
                </label>
                <textarea
                    value={descripcion}
                    maxLength={MAX_DESCRIPCION}
                    onChange={(e) => setDescripcion(e.target.value.slice(0, MAX_DESCRIPCION))}
                    rows={3}
                    placeholder="Detalle opcional que se mostrará en la cotización"
                    className={`${inputBase} resize-none`}
                />
                <div className="text-right text-xs text-slate-400">
                    {descripcion.length}/{MAX_DESCRIPCION}
                </div>
            </div>

            {errorTipo && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                    {errorTipo}
                </div>
            )}

        </EconnetModal>
    );
};

export default ServicioFormModal;