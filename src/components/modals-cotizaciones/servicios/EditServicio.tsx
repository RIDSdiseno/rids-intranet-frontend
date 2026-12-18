// src/components/modals-cotizaciones/servicios/EditServicio.tsx
// Modal para editar un servicio. El formulario está en ServicioFormModal (compartido con NewServicio).
import React from "react";
import ServicioFormModal from "./ServicioFormModal";

interface EditServicioModalProps {
    show: boolean;
    servicio: any;
    onClose: () => void;
    onSave: (servicioData: any) => void;
    apiLoading: boolean;
    // Categorías para el selector; si no se entregan, el modal las carga solo.
    categoriasDisponibles?: string[];
}

const EditServicioModal: React.FC<EditServicioModalProps> = ({
    show,
    servicio,
    onClose,
    onSave,
    apiLoading,
    categoriasDisponibles,
}) => (
    <ServicioFormModal
        show={show}
        modo="editar"
        servicio={servicio}
        onClose={onClose}
        onSave={onSave}
        apiLoading={apiLoading}
        {...(categoriasDisponibles ? { categoriasDisponibles } : {})}
    />
);

export default EditServicioModal;