import { useCallback, useEffect, useState } from "react";
import { CalendarDays, Check, LoaderCircle, RefreshCw, X } from "lucide-react";
import { supabase } from "../lib/supabase";

const ESTADOS = { pendiente: "Pendiente", aprobada: "Aprobada", rechazada: "Rechazada", entregada: "Entregada", devuelta: "Devuelta" };

export default function ReservasLaptop({ adminEmail = "" }) {
  const [reservas, setReservas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [actualizando, setActualizando] = useState(null);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  const cargar = useCallback(async () => {
    setCargando(true);
    setError("");
    const { data, error: errorCarga } = await supabase.from("reservas_laptop")
      .select("id,laptop_id,fecha,bloque_horario,motivo,nombre_colaborador,solicitante_email,empresa,estado,created_at")
      .order("fecha", { ascending: true }).order("bloque_horario", { ascending: true });
    if (errorCarga) setError(errorCarga.message || "No se pudieron cargar las reservas.");
    else setReservas(data || []);
    setCargando(false);
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const resolver = async (reserva, estado) => {
    setActualizando(reserva.id);
    setError("");
    setMensaje("");
    const { data, error: errorCambio } = await supabase.from("reservas_laptop")
      .update({ estado, revisado_por: adminEmail, updated_at: new Date().toISOString() })
      .eq("id", reserva.id).eq("estado", "pendiente")
      .select("id,estado").maybeSingle();
    if (errorCambio) setError(errorCambio.message || "No se pudo responder la solicitud.");
    else if (!data) setError("La solicitud ya fue revisada. Actualiza la lista.");
    else {
      setReservas((actuales) => actuales.map((item) => item.id === reserva.id ? { ...item, estado } : item));
      setMensaje(estado === "aprobada" ? "Reserva aprobada." : "Solicitud rechazada.");
    }
    setActualizando(null);
  };

  const fecha = (valor) => new Date(valor + "T12:00:00").toLocaleDateString("es-PE", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div><div className="flex items-center gap-2 text-[#345D9D]"><CalendarDays size={23} /><h1 className="text-2xl font-bold">Reservas de laptops</h1></div><p className="mt-1 text-sm text-slate-500">Revisa y responde las solicitudes de préstamo.</p></div>
        <button onClick={cargar} disabled={cargando} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><RefreshCw size={16} /> Actualizar</button>
      </div>
      {error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {mensaje && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{mensaje}</p>}
      {cargando ? <div className="flex items-center justify-center gap-2 rounded-2xl bg-white py-16 text-sm text-slate-500"><LoaderCircle size={18} className="animate-spin" /> Cargando solicitudes…</div> :
        !reservas.length ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center text-sm text-slate-500">Todavía no hay solicitudes de laptop.</div> :
        <div className="space-y-3">{reservas.map((reserva) => (
          <article key={reserva.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><div className="flex flex-wrap items-center gap-2"><h2 className="font-bold text-slate-900">{reserva.nombre_colaborador}</h2><span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">{reserva.empresa}</span><span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700">{ESTADOS[reserva.estado] || reserva.estado}</span></div>
                <p className="mt-2 text-sm text-slate-700">{reserva.laptop_id} · {fecha(reserva.fecha)} · {reserva.bloque_horario.replace("-", " - ")}</p><p className="mt-1 text-sm text-slate-500">{reserva.motivo}</p><p className="mt-1 text-xs text-slate-400">{reserva.solicitante_email}</p></div>
              {reserva.estado === "pendiente" && <div className="flex gap-2"><button onClick={() => resolver(reserva, "aprobada")} disabled={actualizando === reserva.id} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"><Check size={16} /> Aprobar</button><button onClick={() => resolver(reserva, "rechazada")} disabled={actualizando === reserva.id} className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-sm font-semibold text-red-700 ring-1 ring-red-200 hover:bg-red-50 disabled:opacity-50"><X size={16} /> Rechazar</button></div>}
            </div>
          </article>
        ))}</div>}
    </div>
  );
}