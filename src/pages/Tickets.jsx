import { useState, useEffect } from "react";
import { supabase } from "../lib/supabase";
import emailjs from "@emailjs/browser";
import { Clock, User, MessageSquareText, Star } from "lucide-react";

function formatearFechaCreacion(fecha) {
  if (!fecha) return "Fecha no disponible";
  const fechaTicket = new Date(fecha);
  if (Number.isNaN(fechaTicket.getTime())) return "Fecha no disponible";
  return new Intl.DateTimeFormat("es-PE", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Lima",
  }).format(fechaTicket);
}


function GestionTicket({
  ticketId,
  solucionInicial,
  comentarioInicial,
  adminNombre,
  correoColaborador,
  nombreColaborador,
  categoriaId,
  prioridad,
  estado,
  resueltoAt,
  resueltoPor,
  onActualizado,
}) {

  const [comentarioGuardado, setComentarioGuardado] = useState(comentarioInicial || "");
  const [comentario, setComentario] = useState("");
  const [solucion, setSolucion]     = useState(solucionInicial || "");
  const [guardando, setGuardando]   = useState(false);

  const tieneSeguimiento = comentarioGuardado && comentarioGuardado.trim().length > 0;

  const guardarProceso = async () => {
    if (!comentario.trim()) { alert("Escribe un comentario."); return; }
    setGuardando(true);
    try {
      const fecha = new Intl.DateTimeFormat("es-PE", {
        dateStyle: "medium", timeStyle: "short", timeZone: "America/Lima",
      }).format(new Date());
      const entrada = fecha + " · " + (adminNombre || "Equipo TI") + "\n" + comentario.trim();
      const historial = comentarioGuardado.trim()
        ? comentarioGuardado.trim() + "\n\n────────────────────\n\n" + entrada
        : entrada;
      const { error } = await supabase.from("tickets").update({
        comentario_proceso: historial, estado: "en_proceso", updated_at: new Date().toISOString(),
      }).eq("id", ticketId);
      if (error) throw error;
      setComentarioGuardado(historial);
      setComentario("");
      await onActualizado({ comentario_proceso: historial, estado: "en_proceso" });
      alert("Seguimiento guardado.");
    } catch (error) {
      console.error("Error guardando seguimiento del ticket:", error);
      alert("No se pudo guardar el seguimiento: " + (error.message || "Error inesperado."));
    } finally { setGuardando(false); }
  };
  const resolverTicket = async () => {
    if (!categoriaId) {
      alert("Debes seleccionar una categoría antes de resolver el ticket.");
      return;
    }
    if (!prioridad) {
      alert("Debes seleccionar una prioridad antes de resolver el ticket.");
      return;
    }
    if (!solucion.trim()) {
      alert("Debes escribir una solución.");
      return;
    }
    setGuardando(true);
    try {
      const { error: errorActualizacion } = await supabase
        .from("tickets")
        .update({
          solucion,
          estado:             "resuelto",
          updated_at:         new Date(),
          resuelto_at:        new Date().toISOString(),
          resuelto_por:       adminNombre,
        })
        .eq("id", ticketId);
      if (errorActualizacion) throw errorActualizacion;

      await onActualizado({ solucion, estado: "resuelto", resuelto_at: new Date().toISOString(), resuelto_por: adminNombre });
      alert("Ticket resuelto y guardado correctamente.");

      const { data: colData, error: errorColaborador } = await supabase
        .from("colaboradores")
        .select("correo")
        .eq("colaborador", nombreColaborador)
        .maybeSingle();
      if (errorColaborador) console.warn("No se pudo buscar el correo del colaborador:", errorColaborador);

      const correo = colData?.correo || correoColaborador;
      let errorCorreo = null;
      try {
        const resultadoCorreo = await supabase.functions.invoke(
          "enviar-correo",
          {
            body: {
              tipo: "resuelto",
              ticket_id: ticketId,
              colaborador: nombreColaborador,
              email: correo,
              solucion,
            },
          }
        );
        errorCorreo = resultadoCorreo.error;
      } catch (error) {
        errorCorreo = error;
      }
      if (errorCorreo) {
        console.error("Error enviando correo de resolución:", errorCorreo);
        alert("El ticket se resolvió, pero no se pudo enviar el correo de notificación.");
      }


    } catch (error) {
      console.error("Error resolviendo ticket:", error);
      alert("No se pudo resolver el ticket: " + (error.message || "Error inesperado."));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="space-y-6">

      <div>
        <p className="text-sm font-bold mb-2" style={{ color: "#345D9D" }}>
          {estado === "resuelto" ? "Seguimiento registrado" : "PASO 1 · Seguimiento interno"}
        </p>
                {tieneSeguimiento && (
          <div className="mb-3 rounded-xl p-4 text-sm whitespace-pre-wrap"
            style={{ background: "#f8fafc", border: "1px solid #dbeafe", color: "#334155" }}>
            <p className="mb-2 text-xs font-bold uppercase tracking-wide" style={{ color: "#345D9D" }}>
              Historial guardado
            </p>
            {comentarioGuardado}
          </div>
        )}
        {estado !== "resuelto" && (
        <>
        <textarea
          value={comentario}
          onChange={(e) => setComentario(e.target.value)}
          placeholder="Ejemplo: Se está validando conexión de red..."
          rows={4}
          className="w-full text-sm px-4 py-3 rounded-xl focus:outline-none resize-none"
          style={{ background: "#ffffff", border: "1px solid #dbeafe", color: "#1e293b" }}
        />
        <button
          onClick={guardarProceso}
          disabled={guardando}
          className="mt-3 px-5 py-3 rounded-xl text-sm font-semibold transition disabled:opacity-50"
          style={{ background: "#345D9D", color: "#ffffff" }}
        >
           Guardar seguimiento
        </button>
        </>
        )}
      </div>

      <div>
        <p className="text-sm font-bold mb-2" style={{ color: "#345D9D" }}>
          {estado === "resuelto" ? "Ticket resuelto" : "PASO 2 · Resolver ticket"}
        </p>

        {!tieneSeguimiento && (
          <div
            className="mb-3 p-3 rounded-xl text-sm"
            style={{ background: "#345D9D", color: "#ffffff", border: "1px solid #345D9D" }}
          >
            ⚠ Debe registrar un seguimiento antes de resolver el ticket.
          </div>
        )}

        {estado === "resuelto" ? (
          <div className="rounded-xl p-4 text-sm" style={{ background: "#ecfdf5", border: "1px solid #bbf7d0", color: "#166534" }}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <p className="font-bold">Solución guardada</p>
              {(resueltoAt || resueltoPor) && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium" style={{ color: "#15803d" }}>
                  {resueltoAt && (
                    <span className="inline-flex items-center gap-1.5">
                      <Clock size={13} />
                      {new Intl.DateTimeFormat("es-PE", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Lima" }).format(new Date(resueltoAt))}
                    </span>
                  )}
                  {resueltoPor && (
                    <span className="inline-flex items-center gap-1.5">
                      <User size={13} />
                      {resueltoPor}
                    </span>
                  )}
                </div>
              )}
            </div>
            <p className="whitespace-pre-wrap">{solucion || "No se registró una solución."}</p>
          </div>
        ) : (
        <>
        <textarea
          value={solucion}
          disabled={!tieneSeguimiento || Boolean(comentario.trim())}
          onChange={(e) => setSolucion(e.target.value)}
          placeholder={
            tieneSeguimiento
              ? "Describe la solución aplicada..."
              : "Primero registra un seguimiento."
          }
          rows={4}
          className="w-full text-sm px-4 py-3 rounded-xl focus:outline-none resize-none"
          style={{
            background: "#ffffff",
            border: "1px solid #dbeafe",
            color: "#1e293b",
            opacity: tieneSeguimiento && !comentario.trim() ? 1 : 0.6,
          }}
        />
        <button
          onClick={resolverTicket}
          disabled={guardando || !tieneSeguimiento || Boolean(comentario.trim())}
          className="mt-3 px-5 py-3 rounded-xl text-sm font-semibold transition disabled:opacity-50"
          style={{ background: "#345D9D", color: "#ffffff" }}
        >
          Resolver ticket
        </button>
        </>
        )}
      </div>

    </div>
  );
}

export default function Tickets({ adminNombre, adminCorreo }) {

  const [tickets, setTickets]                       = useState([]);
  const [loading, setLoading]                       = useState(true);
  const [filtroEstado, setFiltroEstado]             = useState("todos");
  const [filtroPrioridad, setFiltroPrioridad]       = useState("todos");
  const [filtroEmpresa, setFiltroEmpresa]           = useState("todas");
  const [ticketSeleccionado, setTicketSeleccionado] = useState(null);
  const [categorias, setCategorias] = useState([]);

useEffect(() => {
    fetchTickets();
    fetchCategorias();
  }, []);

  const fetchCategorias = async () => {
    const { data } = await supabase.from("categorias").select("*");
    if (data) setCategorias(data);
  };

  const fetchTickets = async () => {
    try {
      const { data, error } = await supabase
        .from("tickets")
        .select(`*, profiles:usuario_id(full_name, email), categorias(nombre)`)
        .in("estado", ["abierto", "en_proceso","resuelto"])
        .order("created_at", { ascending: false });
      if (error) throw error;
      setTickets(data || []);
    } catch (error) {
      console.error("Error cargando tickets:", error);
      alert("No se pudieron cargar los tickets: " + (error.message || "Error inesperado."));
    } finally {
      setLoading(false);
    }
  };

  const abrirTicket = (ticket) => {
    setTicketSeleccionado(ticket);
  };

  const cambiarEstado = async (ticketId, nuevoEstado) => {
    try {
      const { error } = await supabase
        .from("tickets")
        .update({ estado: nuevoEstado, updated_at: new Date() })
        .eq("id", ticketId);
      if (error) throw error;
      await fetchTickets();
      setTicketSeleccionado((actual) => actual ? { ...actual, estado: nuevoEstado } : actual);
    } catch (error) {
      console.error("Error actualizando estado del ticket:", error);
      alert("No se pudo cambiar el estado: " + (error.message || "Error inesperado."));
    }
  };

  const estadoConfig = {
    abierto:    { label: "Abierto",    color: "#ef4444", bg: "#fee2e2" },
    en_proceso: { label: "En Proceso", color: "#f59e0b", bg: "#fef3c7" },
    resuelto:   { label: "Resuelto",   color: "#22c55e", bg: "#dcfce7" },
  };

  // 👇 todas las prioridades con #345d9d y fallback también azul
  const prioridadConfig = {
    bajo:       { dot: "#345d9d" },
    medio:      { dot: "#345d9d" },
    alto:       { dot: "#345d9d" },
    critico:    { dot: "#345d9d" },
    emergencia: { dot: "#345d9d" },
  };

  const empresasDisponibles = [...new Set(tickets.map((t) => t.empresa?.trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "es"));

  const ticketsFiltrados = tickets.filter((t) => {
    const estadoOk    = filtroEstado    === "todos" || t.estado    === filtroEstado;
    const prioridadOk = filtroPrioridad === "todos" || t.prioridad === filtroPrioridad;
    const empresaOk   = filtroEmpresa   === "todas" || t.empresa?.trim() === filtroEmpresa;
    return estadoOk && prioridadOk && empresaOk;
  });

  return (
    <div className="flex h-screen">

      <div className={`${ticketSeleccionado ? "w-1/2" : "w-full"} flex flex-col transition-all duration-300`}>

        <div className="p-6" style={{ borderBottom: "1px solid #dbeafe" }}>
          <h1 className="text-2xl font-bold mb-4" style={{ color: "#000000" }}>Tickets</h1>

          <div className="flex gap-3 flex-wrap items-center">

            <select
              value={filtroEstado}
              onChange={(e) => setFiltroEstado(e.target.value)}
              className="text-sm px-3 py-2 rounded-xl focus:outline-none"
              style={{ background: "#ffffff", border: "1px solid #dbeafe", color: "#1e293b" }}
            >
              <option value="todos">Todos los estados</option>
              <option value="abierto">Abierto</option>
              <option value="en_proceso">En Proceso</option>
              <option value="resuelto">Resuelto</option>
            </select>

            <select
              value={filtroPrioridad}
              onChange={(e) => setFiltroPrioridad(e.target.value)}
              className="text-sm px-3 py-2 rounded-xl focus:outline-none"
              style={{ background: "#ffffff", border: "1px solid #dbeafe", color: "#1e293b" }}
            >
              <option value="todos">Todas las prioridades</option>
              <option value="bajo">Bajo</option>
              <option value="medio">Medio</option>
              <option value="alto">Alto</option>
              <option value="critico">Crítico</option>
              <option value="emergencia">Emergencia</option>
            </select>

            <select
              value={filtroEmpresa}
              onChange={(e) => setFiltroEmpresa(e.target.value)}
              className="text-sm px-3 py-2 rounded-xl focus:outline-none"
              style={{ background: "#ffffff", border: "1px solid #dbeafe", color: "#1e293b" }}
            >
              <option value="todas">Todas las empresas</option>
              {empresasDisponibles.map((empresa) => (
                <option key={empresa} value={empresa}>{empresa}</option>
              ))}
            </select>

            <span className="text-xs" style={{ color: "#64748b" }}>
              {ticketsFiltrados.length} tickets
            </span>

          </div>
        </div>

        <div className="flex-1 overflow-auto p-4 space-y-3">
          {loading ? (
            <p className="text-center mt-10 text-sm text-slate-500">Cargando...</p>
          ) : ticketsFiltrados.length === 0 ? (
            <p className="text-center mt-10 text-sm text-slate-500">No hay tickets.</p>
          ) : (
            ticketsFiltrados.map((ticket) => (
              <div
                key={ticket.id}
                onClick={() => abrirTicket(ticket)}
                className="rounded-2xl p-4 cursor-pointer transition-all hover:shadow-md"
                style={{
                  background: "#ffffff",
                  border: ticketSeleccionado?.id === ticket.id
                    ? "1px solid #345D9D"
                    : "1px solid #dbeafe",
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 flex-1 min-w-0">

                    {/* 👇 fallback también azul */}
                    <div
                      className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                      style={{ background: prioridadConfig[ticket.prioridad]?.dot || "#345d9d" }}
                    />

                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 text-sm truncate">
                        {ticket.titulo || "Incidencia"}
                      </p>
                      <p className="text-xs mt-1" style={{ color: "#64748b" }}>
                        #{ticket.id} · {ticket.nombre_colaborador || ticket.profiles?.full_name} · {ticket.empresa || ""} · {ticket.categorias?.nombre}
                      </p>
                      <p className="text-xs mt-1" style={{ color: "#64748b" }}>
                        Creado el {formatearFechaCreacion(ticket.created_at)}
                      </p>
                      {ticket.valoracion_usuario && (
                        <div className="mt-3 rounded-xl px-3 py-2" style={{ background: "#fffbeb", border: "1px solid #fde68a" }}>
                          <div className="flex items-center gap-1 text-sm font-semibold" style={{ color: "#b45309" }}>
                            <Star size={14} fill="currentColor" />
                            {ticket.valoracion_usuario}/5
                            <span className="ml-1 text-xs font-normal" style={{ color: "#92400e" }}>Opinión del usuario</span>
                          </div>
                          {ticket.comentario_valoracion && (
                            <p className="mt-1 text-xs text-slate-700 line-clamp-2">
                              <MessageSquareText size={13} className="mr-1 inline-block align-text-bottom" />
                              {ticket.comentario_valoracion}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                  </div>

                  <span
                    className="text-xs px-2 py-1 rounded-full font-medium"
                    style={{
                      color:      estadoConfig[ticket.estado]?.color,
                      background: estadoConfig[ticket.estado]?.bg,
                    }}
                  >
                    {estadoConfig[ticket.estado]?.label}
                  </span>

                </div>
              </div>
            ))
          )}
        </div>

      </div>

      {ticketSeleccionado && (
<div className="w-1/2 flex flex-col" style={{ borderLeft: "1px solid #dbeafe", height: "100vh", overflow: "hidden" }}>

          <div className="p-6 flex justify-between items-start" style={{ borderBottom: "1px solid #dbeafe" }}>
            <div>
              <p className="text-xs mb-1" style={{ color: "#64748b" }}>Ticket #{ticketSeleccionado.id}</p>
              <h2 className="text-lg font-bold text-slate-800">
                {ticketSeleccionado.titulo || "Incidencia"}
              </h2>
              <p className="text-xs mt-1" style={{ color: "#64748b" }}>
                {ticketSeleccionado.nombre_colaborador || ticketSeleccionado.profiles?.full_name}
                {" · "}
                {ticketSeleccionado.empresa}
              </p>
              <p className="text-xs mt-1" style={{ color: "#64748b" }}>Creado el {formatearFechaCreacion(ticketSeleccionado.created_at)}</p>
            </div>
            <button
              onClick={() => setTicketSeleccionado(null)}
              className="text-slate-400 hover:text-slate-700 text-xl"
            >
              ✕
            </button>
          </div>

<div className="flex-1 overflow-auto p-4 space-y-3" style={{ background: "#f0f3f8" }}>

            <div className="rounded-2xl p-5" style={{ background: "#ffffff", border: "1px solid #dbeafe" }}>
              <p className="text-sm font-semibold text-slate-700 mb-2">Descripción</p>
              <p className="text-sm whitespace-pre-wrap" style={{ color: "#334155" }}>
                {ticketSeleccionado.descripcion || "Sin descripción"}
              </p>
            </div>

            <div className="rounded-2xl p-5" style={{ background: ticketSeleccionado.valoracion_usuario ? "#fffbeb" : "#ffffff", border: ticketSeleccionado.valoracion_usuario ? "1px solid #fde68a" : "1px solid #dbeafe" }}>
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-slate-700">Opinión del usuario</p>
                {ticketSeleccionado.valoracion_usuario ? (
                  <span className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-semibold" style={{ color: "#b45309", background: "#fef3c7" }}>
                    <Star size={15} fill="currentColor" /> {ticketSeleccionado.valoracion_usuario}/5
                  </span>
                ) : (
                  <span className="text-xs text-slate-500">Aún no recibida</span>
                )}
              </div>
              {ticketSeleccionado.valoracion_usuario ? (
                <>
                  <p className="mt-3 text-sm whitespace-pre-wrap text-slate-700">
                    {ticketSeleccionado.comentario_valoracion?.trim() || "El usuario calificó sin dejar un comentario escrito."}
                  </p>
                  {ticketSeleccionado.fecha_valoracion && (
                    <p className="mt-2 text-xs text-slate-500">Recibida el {formatearFechaCreacion(ticketSeleccionado.fecha_valoracion)}</p>
                  )}
                </>
              ) : (
                <p className="mt-2 text-sm text-slate-500">Cuando el usuario responda al correo de evaluación, su calificación y comentario aparecerán aquí.</p>
              )}
            </div>

            <div className="rounded-2xl p-5" style={{ background: "#ffffff", border: "1px solid #dbeafe" }}>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-slate-500 mb-1">Hostname</p>
                  <p className="font-medium text-slate-800">{ticketSeleccionado.hostname || "—"}</p>
                </div>
                <div>
                  <p className="text-slate-500 mb-1">AnyDesk</p>
                  <p className="font-medium text-slate-800">{ticketSeleccionado.anydesk || "—"}</p>
                </div>
                <div>
                  <p className="text-slate-500 mb-1">Categoría</p>
                  <p className="font-medium text-slate-800">{ticketSeleccionado.categorias?.nombre || "—"}</p>
                </div>
                <div>
                  <p className="text-slate-500 mb-1">Prioridad</p>
                  <p className="font-medium text-slate-800 capitalize">{ticketSeleccionado.prioridad}</p>
                </div>
              </div>
            </div>
              <div className="rounded-2xl p-5" style={{ background: "#ffffff", border: "1px solid #dbeafe" }}>
                        
  <p className="text-sm font-semibold text-slate-700 mb-3">Prioridad</p>
  <div className="flex gap-3 flex-wrap">
    {["bajo", "medio", "alto", "critico", "emergencia"].map((p) => (
      <button
        key={p}
        onClick={async () => {
          try {
            const { error } = await supabase
              .from("tickets")
              .update({ prioridad: p })
              .eq("id", ticketSeleccionado.id);
            if (error) throw error;
            setTicketSeleccionado({ ...ticketSeleccionado, prioridad: p });
            await fetchTickets();
          } catch (error) {
            console.error("Error actualizando prioridad del ticket:", error);
            alert("No se pudo cambiar la prioridad: " + (error.message || "Error inesperado."));
          }
        }}
        className="px-4 py-2 rounded-xl text-sm font-medium capitalize"
        style={{
          background: ticketSeleccionado.prioridad === p ? "#345d9d" : "#f0f3f8",
          color: ticketSeleccionado.prioridad === p ? "#ffffff" : "#345d9d",
          border: "1px solid #dbeafe",
        }}
      >
        {p}
      </button>
    ))}
  </div>
</div>
              <div className="rounded-2xl p-5" style={{ background: "#ffffff", border: "1px solid #dbeafe" }}>

  <p className="text-sm font-semibold text-slate-700 mb-3">Categoría</p>
  <div className="flex gap-3 flex-wrap">
    {[...categorias.filter((item) => item.nombre.trim().toLowerCase() !== "otros"), { id: "otros", nombre: "Otros" }].map((c) => (
      <button
        key={c.id}
        onClick={async () => {
          try {
            let categoriaAsignada = c;
            if (c.nombre.trim().toLowerCase() === "otros") {
              const nombre = window.prompt("Escribe el nombre de la categoría:")?.trim();
              if (!nombre) return;
              const existente = categorias.find((item) => item.nombre.trim().toLowerCase() === nombre.toLowerCase());
              if (existente) categoriaAsignada = existente;
              else {
                const { data: nuevaCategoria, error: errorCategoria } = await supabase.from("categorias").insert({ nombre }).select("id, nombre").single();
                if (errorCategoria) throw errorCategoria;
                categoriaAsignada = nuevaCategoria;
                setCategorias((actuales) => [...actuales, nuevaCategoria]);
              }
            }
            const { error } = await supabase
              .from("tickets")
              .update({ categoria_id: categoriaAsignada.id })
              .eq("id", ticketSeleccionado.id);
            if (error) throw error;
            setTicketSeleccionado({ ...ticketSeleccionado, categoria_id: categoriaAsignada.id, categorias: { nombre: categoriaAsignada.nombre } });
            await fetchTickets();
          } catch (error) {
            console.error("Error actualizando categoría del ticket:", error);
            alert("No se pudo cambiar la categoría: " + (error.message || "Error inesperado."));
          }
        }}
        className="px-4 py-2 rounded-xl text-sm font-medium capitalize"
        style={{
          background: ticketSeleccionado.categoria_id === c.id ? "#345d9d" : "#f0f3f8",
          color: ticketSeleccionado.categoria_id === c.id ? "#ffffff" : "#345d9d",
          border: "1px solid #dbeafe",
        }}
      >
        {c.nombre}
      </button>
    ))}
  </div>
</div>
            <div className="rounded-2xl p-5" style={{ background: "#ffffff", border: "1px solid #dbeafe" }}>
              <p className="text-sm font-semibold text-slate-700 mb-3">Resolver ticket</p>
              <GestionTicket
                key={ticketSeleccionado.id}
                ticketId={ticketSeleccionado.id}
                solucionInicial={ticketSeleccionado.solucion}
                comentarioInicial={ticketSeleccionado.comentario_proceso}
                adminNombre={adminNombre}
                correoColaborador={ticketSeleccionado.email}
                nombreColaborador={ticketSeleccionado.nombre_colaborador}
                categoriaId={ticketSeleccionado.categoria_id}
                prioridad={ticketSeleccionado.prioridad}
                estado={ticketSeleccionado.estado}
                resueltoAt={ticketSeleccionado.resuelto_at}
                resueltoPor={ticketSeleccionado.resuelto_por}
                onActualizado={async (cambios) => {
                  setTicketSeleccionado((actual) => actual ? { ...actual, ...cambios } : actual);
                  await fetchTickets();
                }}
              />
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
