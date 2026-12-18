// src/components/modals-cotizaciones/entidades/NewEntidad.tsx
// Modal para crear una persona (entidad tipo PERSONA).
// Diseño: EconnetModal (components/econnet-ui), igual que el resto del grupo ECONNET.
// Los errores se muestran cuando el campo tiene texto inválido o después de intentar guardar.
import React, { useEffect, useState } from "react";
import { UserPlus, Check } from "lucide-react";

import { formatearRut, validarRut } from "../comun/utils";
import { EconnetModal, EconnetCampo, econnetModalClases } from "../../econnet-ui/EconnetUI";

interface NewEntidadModalProps {
    show: boolean;
    onClose: () => void;
    onSubmit: (datos: any) => void;
    formData: {
        nombre: string;
        rut: string;
        correo: string;
        telefono: string;
        direccion: string;
    };
    onFormChange: (field: string, value: string) => void;
    apiLoading: boolean;
}

const NewEntidadModal: React.FC<NewEntidadModalProps> = ({
    show,
    onClose,
    onSubmit,
    formData,
    onFormChange,
    apiLoading,
}) => {
    const [intentoGuardar, setIntentoGuardar] = useState(false);

    useEffect(() => {
        if (show) setIntentoGuardar(false);
    }, [show]);

    if (!show) return null;

    // Validaciones
    const nombreInvalido = !formData.nombre.trim();
    // RUT opcional: solo se valida si se escribió algo
    const rutInvalido = formData.rut.trim() !== "" && !validarRut(formData.rut);
    const formInvalido = nombreInvalido || rutInvalido;

    const errorNombre = intentoGuardar && nombreInvalido ? "El nombre es obligatorio" : null;
    const errorRut = rutInvalido ? "RUT no válido. Verifique el dígito verificador." : null;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setIntentoGuardar(true);
        if (formInvalido || apiLoading) return;

        onSubmit({
            ...formData,
            tipo: "PERSONA",
            origen: null,
        });
    };

    const campo = (error: string | null) =>
        error ? econnetModalClases.campoError : econnetModalClases.campo;

    return (
        <EconnetModal
            show={show}
            onClose={onClose}
            icono={<UserPlus size={20} />}
            titulo="Nueva persona"
            subtitulo="Quedará disponible de inmediato para la cotización"
            onSubmit={handleSubmit}
            pie={
                <>
                    <button type="button" onClick={onClose} className={econnetModalClases.botonCancelar}>
                        Cancelar
                    </button>
                    <button type="submit" disabled={apiLoading} className={econnetModalClases.botonGuardar}>
                        <Check size={16} />
                        {apiLoading ? "Creando..." : "Crear persona"}
                    </button>
                </>
            }
        >
            <EconnetCampo etiqueta="Nombre completo" obligatorio error={errorNombre}>
                <input
                    className={campo(errorNombre)}
                    placeholder="Ej. Juan Pérez González"
                    value={formData.nombre}
                    onChange={(e) => onFormChange("nombre", e.target.value)}
                    autoFocus
                />
            </EconnetCampo>

            <EconnetCampo etiqueta="RUT" ayuda="Opcional" error={errorRut}>
                <input
                    className={campo(errorRut)}
                    placeholder="Ej. 12.345.678-9"
                    value={formData.rut}
                    onChange={(e) => onFormChange("rut", formatearRut(e.target.value))}
                />
            </EconnetCampo>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <EconnetCampo etiqueta="Correo electrónico">
                    <input
                        type="email"
                        className={econnetModalClases.campo}
                        placeholder="ejemplo@correo.com"
                        value={formData.correo}
                        onChange={(e) => onFormChange("correo", e.target.value)}
                    />
                </EconnetCampo>

                <EconnetCampo etiqueta="Teléfono">
                    <input
                        className={econnetModalClases.campo}
                        placeholder="+56 9 1234 5678"
                        value={formData.telefono}
                        onChange={(e) => onFormChange("telefono", e.target.value)}
                    />
                </EconnetCampo>
            </div>

            <EconnetCampo etiqueta="Dirección">
                <input
                    className={econnetModalClases.campo}
                    placeholder="Ej. Av. Principal 123, Santiago"
                    value={formData.direccion}
                    onChange={(e) => onFormChange("direccion", e.target.value)}
                />
            </EconnetCampo>
        </EconnetModal>
    );
};

export default NewEntidadModal;