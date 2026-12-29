import React, { useEffect, useState } from "react";
import { Modal, Select, Alert, Popover, TimePicker } from "antd";
import { CalendarOutlined, DownOutlined, RightOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import type {
  Tecnico,
  Empresa,
  Sucursal,
  TipoEmpresaAgenda,
} from "./tiposAgenda";
import { getAgendaEmpresaOptionLabel } from "./agendaEmpresaLabel";
import SeleccionarFechasCalendario from "./SeleccionarFechasCalendario";

// Las horas se guardan como "HH:mm"; el TimePicker de antd trabaja con Dayjs
function horaADayjs(hora: string | null | undefined) {
  if (!hora) return null;
  const [h, m] = hora.split(":").map(Number);
  if (h === undefined || Number.isNaN(h)) return null;
  return dayjs().hour(h).minute(m ?? 0).second(0).millisecond(0);
}

export interface FechaLote {
  fecha: string; // YYYY-MM-DD
  horaInicio: string;
  horaFin: string;
}

export interface CrearVisitaManualProps {
  open: boolean;

  creating: boolean;

  errorText?: string;

  tipoEmpresa:
  TipoEmpresaAgenda;

  empresaId:
  number |
  null;

  empresaExternaNombre:
  string;

  sucursalId:
  number |
  null;

  tecnicoId:
  number |
  null;

  horaInicio:
  string;

  horaFin:
  string;

  finalidad:
  string;

  notas:
  string;

  empresasDisponibles:
  Empresa[];

  sucursalesDisponibles:
  Sucursal[];

  sucursalesLoading?:
  boolean;

  tecnicosDisponibles:
  Tecnico[];

  onTipoEmpresaChange:
  (
    value:
      TipoEmpresaAgenda
  ) => void;

  onEmpresaChange:
  (
    id:
      number
  ) => void;

  onEmpresaExternaNombreChange:
  (
    value:
      string
  ) => void;

  onSucursalChange:
  (
    id:
      number |
      null
  ) => void;

  onTecnicoChange:
  (
    id:
      number
  ) => void;

  onHoraInicioChange:
  (
    value:
      string
  ) => void;

  onHoraFinChange:
  (
    value:
      string
  ) => void;

  onFinalidadChange:
  (
    value:
      string
  ) => void;

  onNotasChange:
  (
    value:
      string
  ) => void;

  onOk:
  () => void;

  onCancel:
  () => void;

  fechasLote:
  FechaLote[];

  onFechasLoteChange:
  (
    fechas:
      FechaLote[]
  ) => void;
}

export function CrearVisitaManual({
  open,
  creating,
  errorText,

  tipoEmpresa,
  empresaId,
  empresaExternaNombre,

  sucursalId,
  tecnicoId,

  horaInicio,
  horaFin,

  finalidad,
  notas,

  empresasDisponibles,
  sucursalesDisponibles,
  sucursalesLoading,
  tecnicosDisponibles,

  onTipoEmpresaChange,
  onEmpresaChange,
  onEmpresaExternaNombreChange,

  onSucursalChange,
  onTecnicoChange,

  onHoraInicioChange,
  onHoraFinChange,

  onFinalidadChange,
  onNotasChange,

  onOk,
  onCancel,

  fechasLote,
  onFechasLoteChange,
}: CrearVisitaManualProps) {
  const [calendarioAbierto, setCalendarioAbierto] = useState(false);
  const [listaFechasAbierta, setListaFechasAbierta] = useState(false);

  function toggleFechaLote(fechaClave: string) {
    const existe = fechasLote.find((f) => f.fecha === fechaClave);
    if (existe) {
      onFechasLoteChange(fechasLote.filter((f) => f.fecha !== fechaClave));
    } else {
      onFechasLoteChange(
        [...fechasLote, { fecha: fechaClave, horaInicio: horaInicio || "", horaFin: horaFin || "" }].sort((a, b) =>
          a.fecha.localeCompare(b.fecha)
        )
      );
    }
  }

  function actualizarHorarioFechaLote(fechaClave: string, campo: "horaInicio" | "horaFin", valor: string) {
    onFechasLoteChange(fechasLote.map((f) => (f.fecha === fechaClave ? { ...f, [campo]: valor } : f)));
  }

  // Si una fecha quedó sin horario propio (ej: se precargó desde el calendario
  // principal antes de escribir la hora), se completa sola con el horario por
  // defecto apenas el usuario lo escribe — sin pisar horarios ya personalizados.
  useEffect(() => {
    if (!horaInicio && !horaFin) return;
    const necesitaCompletar = fechasLote.some((f) => (!f.horaInicio && horaInicio) || (!f.horaFin && horaFin));
    if (!necesitaCompletar) return;
    onFechasLoteChange(
      fechasLote.map((f) => ({
        ...f,
        horaInicio: f.horaInicio || horaInicio,
        horaFin: f.horaFin || horaFin,
      }))
    );
    // Se sincroniza deliberadamente solo con los valores por defecto: no queremos
    // reejecutar esto cuando el usuario edita una fecha puntual.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [horaInicio, horaFin]);

  const empresaValida =
    tipoEmpresa ===
      "INTERNA"
      ? empresaId !==
      null
      : Boolean(
        empresaExternaNombre
          .trim()
      );

  const puedeCrear =
    empresaValida &&
    tecnicoId !==
    null &&
    fechasLote.length >
    0 &&
    fechasLote.every(
      fecha =>
        Boolean(
          fecha.horaInicio &&
          fecha.horaFin
        )
    );

  return (
    <Modal
      title="Agregar visita manual"
      open={open}
      onCancel={onCancel}
      onOk={onOk}
      confirmLoading={creating}
      okText={fechasLote.length > 1 ? `Crear ${fechasLote.length} visitas` : "Crear visita"}
      cancelText="Cancelar"
      okButtonProps={{ disabled: !puedeCrear }}
      destroyOnHidden
      width={560}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 16, marginTop: 8 }}>
        {errorText ? (
          <Alert type="error" showIcon message={errorText} />
        ) : null}

        <div>
          <p
            style={{
              color:
                "var(--color-text-soft)",

              fontSize:
                13,

              marginBottom:
                6,
            }}
          >
            Tipo de empresa
          </p>

          <Select
            style={{
              width:
                "100%",
            }}
            value={
              tipoEmpresa
            }
            onChange={
              onTipoEmpresaChange
            }
            options={[
              {
                label:
                  "Empresa interna",

                value:
                  "INTERNA",
              },

              {
                label:
                  "Empresa externa",

                value:
                  "EXTERNA",
              },
            ]}
          />
        </div>

        {tipoEmpresa ===
          "INTERNA" ? (
          <div>
            <p
              style={{
                color:
                  "var(--color-text-soft)",

                fontSize:
                  13,

                marginBottom:
                  6,
              }}
            >
              Empresa
            </p>

            <Select
              style={{
                width:
                  "100%",
              }}
              placeholder="Seleccionar empresa"
              value={
                empresaId
              }
              onChange={
                onEmpresaChange
              }
              options={
                empresasDisponibles.map(
                  empresa => ({
                    label:
                      getAgendaEmpresaOptionLabel(
                        empresa
                      ),

                    value:
                      empresa.id_empresa,
                  })
                )
              }
              showSearch
              filterOption={(
                input,
                option
              ) =>
                (
                  (
                    option
                      ?.label as
                    string
                  ) ??
                  ""
                )
                  .toLowerCase()
                  .includes(
                    input.toLowerCase()
                  )
              }
            />
          </div>
        ) : (
          <div>
            <p
              style={{
                color:
                  "var(--color-text-soft)",

                fontSize:
                  13,

                marginBottom:
                  6,
              }}
            >
              Nombre empresa externa
            </p>

            <input
              type="text"
              value={
                empresaExternaNombre
              }
              onChange={
                event =>
                  onEmpresaExternaNombreChange(
                    event
                      .target
                      .value
                  )
              }
              maxLength={
                150
              }
              placeholder="Ej: Empresa externa SpA"
              style={{
                width:
                  "100%",

                padding:
                  "6px 10px",

                borderRadius:
                  6,

                border:
                  "1px solid #d9d9d9",

                fontSize:
                  14,

                boxSizing:
                  "border-box",
              }}
            />

            <div
              style={{
                marginTop:
                  3,

                textAlign:
                  "right",

                color:
                  "#94a3b8",

                fontSize:
                  11,
              }}
            >
              {
                empresaExternaNombre
                  .length
              }
              /150
            </div>
          </div>
        )}

        {tipoEmpresa ===
          "INTERNA" &&
          sucursalesDisponibles.length >
          0 && (
            <div>
              <p
                style={{
                  color:
                    "var(--color-text-soft)",

                  fontSize:
                    13,

                  marginBottom:
                    6,
                }}
              >
                Sucursal de destino
              </p>

              <Select
                style={{
                  width:
                    "100%",
                }}
                placeholder="Ubicación principal de la empresa"
                value={
                  sucursalId
                }
                onChange={
                  value =>
                    onSucursalChange(
                      value ??
                      null
                    )
                }
                loading={
                  sucursalesLoading
                }
                allowClear
                options={
                  sucursalesDisponibles.map(
                    sucursal => ({
                      label:
                        sucursal.nombre,

                      value:
                        sucursal.id_sucursal,
                    })
                  )
                }
              />
            </div>
          )}

        <div>
          <p style={{ color: "var(--color-text-soft)", fontSize: 13, marginBottom: 6 }}>Técnico</p>
          <Select
            style={{ width: "100%" }}
            placeholder="Seleccionar técnico"
            value={tecnicoId}
            onChange={onTecnicoChange}
            options={tecnicosDisponibles.map((t) => ({
              label: t.nombre,
              value: t.id_tecnico,
            }))}
            showSearch
            filterOption={(input, option) =>
              (option?.label as string ?? "").toLowerCase().includes(input.toLowerCase())
            }
          />
        </div>

        <div style={{ display: "flex", gap: 12 }}>
          <div style={{ flex: 1 }}>
            <p style={{ color: "var(--color-text-soft)", fontSize: 13, marginBottom: 6 }}>Hora inicio *</p>
            <TimePicker
              format="HH:mm"
              value={horaADayjs(horaInicio)}
              onChange={(t) => onHoraInicioChange(t ? t.format("HH:mm") : "")}
              needConfirm={false}
              allowClear={false}
              placeholder="--:--"
              status={horaInicio ? undefined : "error"}
              style={{ width: "100%" }}
            />
          </div>
          <div style={{ flex: 1 }}>
            <p style={{ color: "var(--color-text-soft)", fontSize: 13, marginBottom: 6 }}>Hora fin *</p>
            <TimePicker
              format="HH:mm"
              value={horaADayjs(horaFin)}
              onChange={(t) => onHoraFinChange(t ? t.format("HH:mm") : "")}
              needConfirm={false}
              allowClear={false}
              placeholder="--:--"
              status={horaFin ? undefined : "error"}
              style={{ width: "100%" }}
            />
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 13, color: "var(--color-text-soft)" }}>Seleccionar fechas</span>
          <Popover
            trigger="click"
            open={calendarioAbierto}
            onOpenChange={setCalendarioAbierto}
            placement="bottomLeft"
            getPopupContainer={() => document.body}
            content={
              <div style={{ width: 260 }}>
                <SeleccionarFechasCalendario
                  fechasSeleccionadas={fechasLote.map((f) => f.fecha)}
                  onToggleFecha={toggleFechaLote}
                />
              </div>
            }
          >
            <button
              type="button"
              aria-label="Abrir calendario"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: 28,
                height: 28,
                color: "#0891b2",
                background: calendarioAbierto ? "#e0f2fe" : "none",
                border: "1px solid #0891b2",
                borderRadius: 6,
                cursor: "pointer",
              }}
            >
              <CalendarOutlined />
            </button>
          </Popover>
        </div>

        {fechasLote.length > 0 && (
          <div style={{ border: "1px solid #e2e8f0", borderRadius: 8 }}>
            <button
              type="button"
              onClick={() => setListaFechasAbierta((v) => !v)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                width: "100%",
                padding: "8px 10px",
                background: "none",
                border: "none",
                cursor: "pointer",
                textAlign: "left",
                fontSize: 13,
                color: "var(--color-text-strong)",
              }}
            >
              {listaFechasAbierta ? <DownOutlined style={{ fontSize: 10 }} /> : <RightOutlined style={{ fontSize: 10 }} />}
              {fechasLote.length} fecha{fechasLote.length === 1 ? "" : "s"} seleccionada
              {fechasLote.length === 1 ? "" : "s"} — ajusta el horario si algún día es distinto
            </button>
            {listaFechasAbierta && (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  maxHeight: 220,
                  overflowY: "auto",
                  padding: "0 10px 10px",
                }}
              >
                {fechasLote.map((f) => (
                  <div key={f.fecha} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: 13, width: 90, color: "var(--color-text-strong)" }}>
                      {dayjs(f.fecha).format("DD/MM/YYYY")}
                    </span>
                    <TimePicker
                      format="HH:mm"
                      value={horaADayjs(f.horaInicio)}
                      onChange={(t) => actualizarHorarioFechaLote(f.fecha, "horaInicio", t ? t.format("HH:mm") : "")}
                      needConfirm={false}
                      allowClear={false}
                      placeholder="--:--"
                      status={f.horaInicio ? undefined : "error"}
                      size="small"
                      style={{ flex: 1 }}
                    />
                    <TimePicker
                      format="HH:mm"
                      value={horaADayjs(f.horaFin)}
                      onChange={(t) => actualizarHorarioFechaLote(f.fecha, "horaFin", t ? t.format("HH:mm") : "")}
                      needConfirm={false}
                      allowClear={false}
                      placeholder="--:--"
                      status={f.horaFin ? undefined : "error"}
                      size="small"
                      style={{ flex: 1 }}
                    />
                    <button
                      type="button"
                      onClick={() => toggleFechaLote(f.fecha)}
                      style={{ background: "none", border: "none", color: "#ef4444", cursor: "pointer", fontSize: 16, lineHeight: 1 }}
                      aria-label="Quitar fecha"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div>
          <p
            style={{
              color:
                "var(--color-text-soft)",

              fontSize:
                13,

              marginBottom:
                6,
            }}
          >
            Finalidad de la visita

            <span
              style={{
                marginLeft:
                  4,

                color:
                  "#94a3b8",
              }}
            >
              (opcional)
            </span>
          </p>

          <textarea
            value={
              finalidad
            }
            onChange={
              event =>
                onFinalidadChange(
                  event
                    .target
                    .value
                )
            }
            rows={
              2
            }
            maxLength={
              300
            }
            placeholder="Ej: Reunión, instalación, levantamiento técnico..."
            style={{
              width:
                "100%",

              padding:
                "4px 8px",

              borderRadius:
                6,

              border:
                "1px solid #d9d9d9",

              fontSize:
                13,

              resize:
                "vertical",

              boxSizing:
                "border-box",
            }}
          />

          <div
            style={{
              marginTop:
                3,

              textAlign:
                "right",

              color:
                "#94a3b8",

              fontSize:
                11,
            }}
          >
            {finalidad.length}/300
          </div>
        </div>

        <div>
          <p style={{ color: "var(--color-text-soft)", fontSize: 13, marginBottom: 6 }}>Notas</p>
          <textarea
            value={notas}
            onChange={(e) => onNotasChange(e.target.value)}
            rows={2}
            placeholder="Notas internas opcionales"
            style={{ width: "100%", padding: "4px 8px", borderRadius: 6, border: "1px solid #d9d9d9", fontSize: 13, resize: "vertical", boxSizing: "border-box" }}
          />
        </div>
      </div>
    </Modal>
  );
}
