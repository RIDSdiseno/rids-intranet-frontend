// src/components/modals-cotizaciones/entidades/NewEmpresa.tsx
// Modal para crear una empresa (entidad tipo EMPRESA).
// Diseño: EconnetModal (components/econnet-ui), igual que el resto del grupo ECONNET.
// Los errores se muestran cuando el campo tiene texto inválido o después de intentar guardar.
import React, { useEffect, useState } from "react";
import { Building2, Check } from "lucide-react";

import {
    formatearRut,
    validarRut,
    validarEmail,
    validarTelefono,
    validarDireccion,
    validarNombre,
} from "../comun/utils";
import type { EmpresaForm } from "../comun/types";
import { EconnetModal, EconnetCampo, econnetModalClases } from "../../econnet-ui/EconnetUI";

interface NewEmpresaModalProps {
    show: boolean;
    onClose: () => void;
    onSubmit: (datos: any) => void;
    formData: EmpresaForm;
    onFormChange: (field: keyof EmpresaForm, value: string) => void;
    apiLoading: boolean;
}

const NewEmpresaModal: React.FC<NewEmpresaModalProps> = ({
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
    const nombreValido = validarNombre(formData.nombre);
    // RUT opcional: solo se valida si se escribió algo
    const rutValido = formData.rut.trim() === "" || validarRut(formData.rut);
    const emailValido = validarEmail(formData.correo);
    const telefonoValido = validarTelefono(formData.telefono);
    const direccionValida = validarDireccion(formData.direccion);

    const formInvalido =
        !nombreValido || !rutValido || !emailValido || !telefonoValido || !direccionValida;

    // Nombre y RUT: error si ya se escribió algo inválido o si se intentó guardar
    const mostrar = (valor: string) => intentoGuardar || valor.trim() !== "";

    const errorNombre = !nombreValido && mostrar(formData.nombre) ? "Mínimo 3 caracteres" : null;
    const errorRut = !rutValido ? "RUT no válido" : null;
    const errorCorreo = !emailValido ? "Correo no válido" : null;
    const errorTelefono = !telefonoValido ? "Formato +56 9 XXXXXXXX" : null;
    const errorDireccion = !direccionValida ? "Mínimo 5 caracteres" : null;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setIntentoGuardar(true);
        if (formInvalido || apiLoading) return;

        onSubmit({
            ...formData,
            tipo: "EMPRESA",
        });
    };

    const campo = (error: string | null) =>
        error ? econnetModalClases.campoError : econnetModalClases.campo;

    return (
        <EconnetModal
            show={show}
            onClose={onClose}
            icono={<Building2 size={20} />}
            titulo="Nueva empresa"
            subtitulo="Quedará disponible de inmediato para cotizar"
            onSubmit={handleSubmit}
            pie={
                <>
                    <button type="button" onClick={onClose} className={econnetModalClases.botonCancelar}>
                        Cancelar
                    </button>
                    <button type="submit" disabled={apiLoading} className={econnetModalClases.botonGuardar}>
                        <Check size={16} />
                        {apiLoading ? "Creando..." : "Crear empresa"}
                    </button>
                </>
            }
        >
            <EconnetCampo etiqueta="Nombre de la empresa" obligatorio error={errorNombre}>
                <input
                    className={campo(errorNombre)}
                    placeholder="Ej. Mi Empresa SpA"
                    value={formData.nombre}
                    onChange={(e) => onFormChange("nombre", e.target.value)}
                    autoFocus
                />
            </EconnetCampo>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <EconnetCampo etiqueta="RUT" ayuda="Opcional" error={errorRut}>
                    <input
                        className={campo(errorRut)}
                        placeholder="Ej. 12.345.678-9"
                        value={formData.rut}
                        onChange={(e) => onFormChange("rut", formatearRut(e.target.value))}
                    />
                </EconnetCampo>

                <EconnetCampo etiqueta="Origen" obligatorio>
                    <select
                        className={econnetModalClases.campo}
                        value={formData.origen}
                        onChange={(e) => onFormChange("origen", e.target.value)}
                    >
                        <option value="RIDS">RIDS</option>
                        <option value="ECONNET">ECONNET</option>
                        <option value="OTRO">OTRO</option>
                    </select>
                </EconnetCampo>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <EconnetCampo etiqueta="Correo electrónico" error={errorCorreo}>
                    <input
                        type="email"
                        className={campo(errorCorreo)}
                        placeholder="ejemplo@empresa.com"
                        value={formData.correo}
                        onChange={(e) => onFormChange("correo", e.target.value)}
                    />
                </EconnetCampo>

                <EconnetCampo etiqueta="Teléfono" error={errorTelefono}>
                    <input
                        className={campo(errorTelefono)}
                        placeholder="+56 9 1234 5678"
                        value={formData.telefono}
                        onChange={(e) => onFormChange("telefono", e.target.value)}
                    />
                </EconnetCampo>
            </div>

            <EconnetCampo etiqueta="Dirección" error={errorDireccion}>
                <input
                    className={campo(errorDireccion)}
                    placeholder="Ej. Av. Principal 123, Santiago"
                    value={formData.direccion}
                    onChange={(e) => onFormChange("direccion", e.target.value)}
                />
            </EconnetCampo>
        </EconnetModal>
    );
};

export default NewEmpresaModal;