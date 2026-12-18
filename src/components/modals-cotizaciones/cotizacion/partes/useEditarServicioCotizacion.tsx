// src/components/modals-cotizaciones/cotizacion/partes/useEditarServicioCotizacion.tsx
// Lápiz de un servicio dentro de una cotización, compartido por «Nueva cotización» y «Editar cotización».
// Igual que con productos: abre el servicio del CATÁLOGO (con su categoría y su código SERV real),
// lo guarda en Servicios (PUT, pasa por el control producto ↔ servicio) y luego el modal actualiza
// sus ítems con `aplicar`. Si el ítem no tiene servicioId (ítems antiguos) o no se pudo cargar, se edita
// solo el ítem de esa cotización.
//
// Uso:
//   const editarServicio = useEditarServicioCotizacion((item, datos, esDelCatalogo) => { …actualizar ítems… });
//   editarServicio.abrir(item)      // desde el lápiz
//   {editarServicio.elemento}       // dentro del JSX del modal
import { useState } from "react";
import { message } from "antd";
import { api } from "../../../../api/api";
import EditServicioModal from "../../servicios/EditServicio";
import type { CotizacionItemGestioo } from "../../comun/types";

export interface DatosServicioEditado {
    nombre: string;
    descripcion: string | null;
    precio: number;
    categoria: string;
    duracionHoras: number | null;
}

export function useEditarServicioCotizacion(
    aplicar: (item: CotizacionItemGestioo, datos: DatosServicioEditado, esDelCatalogo: boolean) => void
) {
    const [visible, setVisible] = useState(false);
    // Lo que muestra el modal: el servicio del catálogo o, si no hay, el propio ítem
    const [servicio, setServicio] = useState<any | null>(null);
    // Ítem de la cotización desde el que se abrió el lápiz
    const [item, setItem] = useState<CotizacionItemGestioo | null>(null);
    const [guardando, setGuardando] = useState(false);
    // Mensajes con hook (los métodos estáticos de antd no se muestran con React 19)
    const [mensajeApi, mensajeHolder] = message.useMessage();

    const cerrar = () => {
        setVisible(false);
        setServicio(null);
        setItem(null);
    };

    const abrir = async (itemCotizacion: CotizacionItemGestioo) => {
        setItem(itemCotizacion);

        if (itemCotizacion.servicioId) {
            try {
                const res = await api.get(`/servicios-gestioo/${itemCotizacion.servicioId}`);
                const delCatalogo = res.data?.data ?? res.data;
                if (delCatalogo?.id) {
                    setServicio(delCatalogo);
                    setVisible(true);
                    return;
                }
            } catch (error) {
                console.error("❌ No se pudo cargar el servicio del catálogo:", error);
            }
        }

        setServicio(itemCotizacion);
        setVisible(true);
    };

    const guardar = async (datos: DatosServicioEditado) => {
        if (!item || !servicio) return;

        const servicioId = item.servicioId ?? null;
        const esDelCatalogo = !!servicioId && servicio.id === servicioId;

        // 1) Guardar en el catálogo de Servicios
        if (esDelCatalogo) {
            setGuardando(true);
            try {
                await api.put(`/servicios-gestioo/${servicioId}`, datos);
            } catch (error: any) {
                mensajeApi.error(
                    error?.response?.data?.message ||
                    error?.response?.data?.error ||
                    "No se pudo actualizar el servicio"
                );
                return;
            } finally {
                setGuardando(false);
            }
        }

        // 2) El modal actualiza sus ítems
        aplicar(item, datos, esDelCatalogo);

        cerrar();
        mensajeApi.success(
            esDelCatalogo
                ? "Servicio actualizado en Servicios y en la cotización"
                : "Servicio actualizado en la cotización"
        );
    };

    const elemento = (
        <>
            {mensajeHolder}
            <EditServicioModal
                show={visible}
                servicio={servicio}
                apiLoading={guardando}
                onClose={cerrar}
                onSave={guardar}
            />
        </>
    );

    return { abrir, elemento };
}