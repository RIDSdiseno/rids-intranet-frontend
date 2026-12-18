// src/components/modals-cotizaciones/entidades/EditEntidad.tsx
// Modal para editar una persona (entidad tipo PERSONA).
// Diseño: EconnetModal (components/econnet-ui), igual que el resto del grupo ECONNET.
import React from "react";
import { UserPen, Check } from "lucide-react";

import { formatearRut, validarRut } from "../comun/utils";
import type { EntidadGestioo } from "../comun/types";
import { EconnetModal, EconnetCampo, econnetModalClases } from "../../econnet-ui/EconnetUI";

interface EditEntidadModalProps {
    show: boolean;
    entidad: EntidadGestioo | null;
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

const EditEntidadModal: React.FC<EditEntidadModalProps> = ({
    show,
    entidad,
    onClose,
    onSubmit,
    formData,
    onFormChange,
    apiLoading,
}) => {
    if (!show || !entidad) return null;

    // Validaciones (el RUT es opcional al editar, pero si se escribe debe ser válido)
    const nombreInvalido = !formData.nombre.trim();
    const rutInvalido = formData.rut !== "" && !validarRut(formData.rut);
    const tieneErrores = nombreInvalido || rutInvalido;

    const errorNombre = nombreInvalido ? "El nombre es obligatorio" : null;
    const errorRut = rutInvalido ? "RUT no válido. Verifique el dígito verificador." : null;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (tieneErrores || apiLoading) return;
        onSubmit(formData);
    };

    const campo = (error: string | null) =>
        error ? econnetModalClases.campoError : econnetModalClases.campo;

    return (
        <EconnetModal
            show={show}
            onClose={onClose}
            icono={<UserPen size={20} />}
            titulo="Editar persona"
            subtitulo={`ID ${entidad.id}`}
            onSubmit={handleSubmit}
            pie={
                <>
                    <button type="button" onClick={onClose} className={econnetModalClases.botonCancelar}>
                        Cancelar
                    </button>
                    <button type="submit" disabled={apiLoading} className={econnetModalClases.botonGuardar}>
                        <Check size={16} />
                        {apiLoading ? "Guardando..." : "Guardar cambios"}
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

export default EditEntidadModal;