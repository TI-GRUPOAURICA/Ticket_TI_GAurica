import { useState, useEffect, useMemo } from "react";
import { useMsal } from "@azure/msal-react";
import { InteractionStatus } from "@azure/msal-browser";
import { supabase } from "../lib/supabase";
import { loginRequest } from "../Config/authConfig";
import {
  Ticket,
  CircleAlert,
  Clock3,
  CircleCheckBig,
  FileSpreadsheet,
  Monitor,
  MapPin,
  Building2,
  Bell,
  KeyRound,
  ChevronRight,
  WifiOff,
  Server,
  ShieldCheck,
} from "lucide-react";

const MICROSOFT365_EDGE_FUNCTION =
  "https://kugmjzhaxdzyuizjtvjh.supabase.co/functions/v1/sync-microsoft365";

// Empresas que NO deben aparecer como filtro (typos de datos ya
// identificados; en cuanto se corrijan en Supabase, esta lista
// puede quedar vacía).
const EMPRESAS_EXCLUIDAS_FILTRO = ["TERREMETAL"];

// Umbrales (en días) para las alertas de "equipo sin sincronizar".
const DIAS_ALERTA_ATENCION = 3; // 3 a 6 días -> amarillo
const DIAS_ALERTA_CRITICO = 7;  // 7+ días -> rojo
const normalizarHostEset = (valor) => String(valor || "").trim().toUpperCase()
  .replace(/\.[A-Z0-9.-]+$/, "").replace(/[^A-Z0-9]/g, "");
const codigoEquipoEset = (valor) => {
  const coincidencia = normalizarHostEset(valor).match(/(PC|LAP)0*(\d+)/);
  return coincidencia ? coincidencia[1] + Number(coincidencia[2]) : "";
};
const esDispositivoComputoEset = (dispositivo) => {
  const sistema = normalizarHostEset(dispositivo?.operating_system);
  if (!sistema || /ANDROID|IOS|IPADOS|IPHONE|IPAD|MOBILE|TABLET|WATCH/.test(sistema)) return false;
  return /WINDOWS|MACOS|MAC OS|LINUX|UBUNTU|DEBIAN|CHROME ?OS/.test(sistema);
};
 
export default function Dashboard({ onNavigate }) {

  const { instance, accounts, inProgress } = useMsal();

  // ---- Datos "crudos" tal cual vienen de Supabase ----
  const [ticketsRaw, setTicketsRaw] = useState([]);
  const [equiposRaw, setEquiposRaw] = useState([]);
  const [usuariosMicrosoftRaw, setUsuariosMicrosoftRaw] = useState([]);
  const [estadosRaw, setEstadosRaw] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingInventario, setLoadingInventario] = useState(true);
  const [loadingLicencias, setLoadingLicencias] = useState(true);
  const [errorLicenciasMicrosoft, setErrorLicenciasMicrosoft] = useState("");
  const [loadingEstados, setLoadingEstados] = useState(true);
  const [dispositivosEset, setDispositivosEset] = useState([]);
  const [ultimaSyncEset, setUltimaSyncEset] = useState(null);
  const [loadingEset, setLoadingEset] = useState(true);
  const [errorEset, setErrorEset] = useState("");

  // ---- Filtro activo del dashboard ----
  // "" = todas las empresas
  const [filtroEmpresa, setFiltroEmpresa] = useState("");
  const [mostrarTodasLicencias, setMostrarTodasLicencias] = useState(false);
  const [mostrarTodosEquipos, setMostrarTodosEquipos] = useState(false);
 
  useEffect(() => {
    fetchData();
    fetchInventario();
    fetchEstadosAgente();
  }, []);
  useEffect(() => {
    if (inProgress !== InteractionStatus.None) return undefined;
    if (!accounts?.length) {
      setLoadingEset(false);
      return undefined;
    }
    let vigente = true;
    const cargarResumenEset = async () => {
      setLoadingEset(true);
      setErrorEset("");
      try {
        const token = await instance.acquireTokenSilent({
          account: accounts[0],
          scopes: loginRequest?.scopes || ["User.Read"],
        });
        const base = String(import.meta.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
        const response = await fetch(base + "/functions/v1/eset-inventory", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
            Authorization: "Bearer " + token.accessToken,
          },
          body: JSON.stringify({ action: "list" }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.message || "No se pudo consultar ESET.");
        if (vigente) {
          setDispositivosEset(data.devices || []);
          setUltimaSyncEset(data.lastSync || null);
        }
      } catch (error) {
        if (vigente) setErrorEset(error?.message || "No se pudo cargar el resumen ESET.");
      } finally {
        if (vigente) setLoadingEset(false);
      }
    };
    cargarResumenEset();
    return () => { vigente = false; };
  }, [instance, accounts, inProgress]);
 
  const fetchData = async () => {
    const { data } = await supabase
      .from("tickets")
      .select(`*, categorias(nombre)`);

    if (data) setTicketsRaw(data);
    setLoading(false);
  };

  const fetchInventario = async () => {
    const { data, error } = await supabase
      .from("colaboradores")
      .select("empresa, sede, tipo, host, colaborador");

    if (error) {
      console.error(error);
      setLoadingInventario(false);
      return;
    }

    if (data) setEquiposRaw(data);
    setLoadingInventario(false);
  };

  // ----------------------------------------------------------
  // FETCH LICENCIAS DESDE MICROSOFT 365
  // ----------------------------------------------------------
  useEffect(() => {
    if (inProgress !== InteractionStatus.None) return;
    if (!accounts?.length) {
      setLoadingLicencias(false);
      setErrorLicenciasMicrosoft("No hay una sesión activa de Microsoft 365.");
      return;
    }

    let vigente = true;
    const cargarLicenciasMicrosoft = async () => {
      setLoadingLicencias(true);
      setErrorLicenciasMicrosoft("");
      try {
        const token = await instance.acquireTokenSilent({
          account: accounts[0],
          scopes: loginRequest?.scopes || ["User.Read"],
        });
        const response = await fetch(MICROSOFT365_EDGE_FUNCTION, {
          headers: {
            Authorization: `Bearer ${token.accessToken}`,
            "Content-Type": "application/json",
          },
        });
        const data = await response.json();
        if (!response.ok || !data.success) {
          throw new Error(data?.error || "No se pudieron consultar las licencias de Microsoft 365.");
        }
        if (vigente) setUsuariosMicrosoftRaw(data.usuarios || []);
      } catch (error) {
        console.error("Error cargando licencias de Microsoft 365 en el dashboard:", error);
        if (vigente) setErrorLicenciasMicrosoft(error?.message || "No se pudo cargar Microsoft 365.");
      } finally {
        if (vigente) setLoadingLicencias(false);
      }
    };

    cargarLicenciasMicrosoft();
    return () => {
      vigente = false;
    };
  }, [instance, accounts, inProgress]);

  // ----------------------------------------------------------
  // FETCH ESTADO DEL AGENTE (equipos_estado)
  // "ultima_sincronizacion" es el mismo dato que se ve en la
  // pestaña "Agente" del detalle de cada equipo en Inventario.
  // ----------------------------------------------------------
  const fetchEstadosAgente = async () => {
    const { data, error } = await supabase
      .from("equipos_estado")
      .select("hostname, ultima_sincronizacion");

    if (error) {
      console.error(error);
      setLoadingEstados(false);
      return;
    }

    if (data) setEstadosRaw(data);
    setLoadingEstados(false);
  };

  // ----------------------------------------------------------
  // LISTA DE EMPRESAS PARA EL FILTRO
  // Se arma dinámicamente combinando las empresas que aparecen
  // en tickets y en equipos, excluyendo los typos conocidos.
  // ----------------------------------------------------------
  const empresasDisponibles = useMemo(() => {
    const set = new Set();
    ticketsRaw.forEach((t) => t.empresa && set.add(t.empresa));
    equiposRaw.forEach((e) => e.empresa && set.add(e.empresa));
    usuariosMicrosoftRaw.forEach((u) => u.empresa && u.empresa !== "—" && set.add(u.empresa));
    EMPRESAS_EXCLUIDAS_FILTRO.forEach((e) => set.delete(e));
    return Array.from(set).sort();
  }, [ticketsRaw, equiposRaw, usuariosMicrosoftRaw]);

  // ----------------------------------------------------------
  // DATOS FILTRADOS POR EMPRESA
  // ----------------------------------------------------------
  const ticketsFiltrados = useMemo(() => {
    if (!filtroEmpresa) return ticketsRaw;
    return ticketsRaw.filter((t) => t.empresa === filtroEmpresa);
  }, [ticketsRaw, filtroEmpresa]);

  const equiposFiltrados = useMemo(() => {
    if (!filtroEmpresa) return equiposRaw;
    return equiposRaw.filter((e) => e.empresa === filtroEmpresa);
  }, [equiposRaw, filtroEmpresa]);

  // ---- Stats de tickets (derivados de ticketsFiltrados) ----
  const stats = useMemo(() => ({
    abiertos:   ticketsFiltrados.filter((t) => t.estado === "abierto").length,
    en_proceso: ticketsFiltrados.filter((t) => t.estado === "en_proceso").length,
    resueltos:  ticketsFiltrados.filter((t) => t.estado === "resuelto").length,
    total:      ticketsFiltrados.length,
  }), [ticketsFiltrados]);

  const porCategoria = useMemo(() => {
    const catMap = {};
    ticketsFiltrados.forEach((t) => {
      const cat = t.categorias?.nombre || "Sin categoría";
      catMap[cat] = (catMap[cat] || 0) + 1;
    });
    return Object.entries(catMap).sort((a, b) => b[1] - a[1]);
  }, [ticketsFiltrados]);

  const porEmpresa = useMemo(() => {
    const empMap = {};
    ticketsFiltrados.forEach((t) => {
      const emp = t.empresa || "Sin empresa";
      empMap[emp] = (empMap[emp] || 0) + 1;
    });
    return Object.entries(empMap).sort((a, b) => b[1] - a[1]);
  }, [ticketsFiltrados]);

  // ---- Stats de inventario (derivados de equiposFiltrados) ----
  const equipoStats = useMemo(() => {
    const total = equiposFiltrados.length;
    const obtenerSede = (e) => (e.sede || "").trim().toUpperCase();
    const lima = equiposFiltrados.filter((e) => obtenerSede(e) === "LIMA").length;
    const arequipa = equiposFiltrados.filter((e) => obtenerSede(e) === "AREQUIPA").length;
    const chala = equiposFiltrados.filter((e) => obtenerSede(e) === "CHALA").length;
    return { total, lima, arequipa, chala, sinSede: total - lima - arequipa - chala };
  }, [equiposFiltrados]);

  const equiposPorEmpresa = useMemo(() => {
    const empMap = {};
    equiposFiltrados.forEach((e) => {
      const emp = e.empresa || "Sin empresa";
      empMap[emp] = (empMap[emp] || 0) + 1;
    });
    return Object.entries(empMap).sort((a, b) => b[1] - a[1]);
  }, [equiposFiltrados]);

  const equiposPorTipo = useMemo(() => {
    const tipoMap = {};
    equiposFiltrados.forEach((e) => {
      const tipo = e.tipo || "Sin tipo";
      tipoMap[tipo] = (tipoMap[tipo] || 0) + 1;
    });
    return Object.entries(tipoMap).sort((a, b) => b[1] - a[1]);
  }, [equiposFiltrados]);

  // ----------------------------------------------------------
  // ESTADOS DE RENOVACIÓN DE MICROSOFT 365
  // Expirada: pasó la fecha; por vencer: faltan 30 días o menos.
  // ----------------------------------------------------------
  const licenciasMicrosoftConEstado = useMemo(() => {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const items = [];
    usuariosMicrosoftRaw.forEach((usuario) => {
      const empresaUsuario = usuario.empresa || "—";
      if (filtroEmpresa && empresaUsuario !== filtroEmpresa) return;

      (usuario.licencias || []).forEach((licencia) => {
        if (!licencia.fechaFin) return;
        const fechaExpira = String(licencia.fechaFin).slice(0, 10);
        const vencimiento = new Date(`${fechaExpira}T00:00:00`);
        const diasRestantes = Math.ceil((vencimiento - hoy) / (1000 * 60 * 60 * 24));
        const estado = diasRestantes < 0
          ? "expirada"
          : diasRestantes <= 30
            ? "por_vencer"
            : "activa";

        items.push({
          cuenta: usuario.nombre || usuario.displayName || usuario.correo || "Sin nombre",
          correo: usuario.correo || usuario.userPrincipalName || "",
          empresa: empresaUsuario,
          tipo_licencia: licencia.nombre || licencia.skuPartNumber || "Licencia",
          fecha_expira: fechaExpira,
          diasRestantes,
          estado,
        });
      });
    });

    return items.sort((a, b) => a.diasRestantes - b.diasRestantes);
  }, [usuariosMicrosoftRaw, filtroEmpresa]);

  const notificacionesLicencias = licenciasMicrosoftConEstado.filter((n) => n.estado !== "activa");
  const licenciasVencidas = notificacionesLicencias.filter((n) => n.estado === "expirada");
  const licenciasPorVencer = notificacionesLicencias.filter((n) => n.estado === "por_vencer");
  const licenciasActivas = licenciasMicrosoftConEstado.filter((n) => n.estado === "activa");

  // ----------------------------------------------------------
  // NOTIFICACIONES DE EQUIPOS SIN SINCRONIZAR (offline)
  // "Offline" = han pasado 3 días o más desde ultima_sincronizacion.
  //   3-6 días  -> atención (amarillo)
  //   7+ días   -> crítico (rojo)
  // ----------------------------------------------------------
  const notificacionesEquipos = useMemo(() => {
    const hoy = new Date();

    const colabPorHost = {};
    equiposRaw.forEach((e) => {
      if (e.host) colabPorHost[e.host.trim().toUpperCase()] = e;
    });

    const items = [];
    estadosRaw.forEach((es) => {
      if (!es.ultima_sincronizacion || !es.hostname) return;

      const key = es.hostname.trim().toUpperCase();
      const colab = colabPorHost[key];

      if (filtroEmpresa && (!colab || colab.empresa !== filtroEmpresa)) return;

      const ultima = new Date(es.ultima_sincronizacion);
      const diasSinSincronizar = Math.floor((hoy - ultima) / (1000 * 60 * 60 * 24));

      if (diasSinSincronizar < DIAS_ALERTA_ATENCION) return;

      items.push({
        host: es.hostname,
        colaborador: colab?.colaborador || "Sin asignar",
        empresa: colab?.empresa || "Sin empresa",
        diasSinSincronizar,
        nivel: diasSinSincronizar >= DIAS_ALERTA_CRITICO ? "critico" : "atencion",
      });
    });

    return items.sort((a, b) => b.diasSinSincronizar - a.diasSinSincronizar);
  }, [estadosRaw, equiposRaw, filtroEmpresa]);

  const equiposCriticos = notificacionesEquipos.filter((e) => e.nivel === "critico");
  const equiposAtencion = notificacionesEquipos.filter((e) => e.nivel === "atencion");
  const resumenEset = useMemo(() => {
    const agrupados = new Map();
    dispositivosEset.filter(esDispositivoComputoEset).forEach((dispositivo) => {
      const host = dispositivo.hostname || dispositivo.display_name || dispositivo.eset_uuid;
      const codigo = codigoEquipoEset(dispositivo.hostname) || codigoEquipoEset(dispositivo.display_name);
      const clave = codigo || normalizarHostEset(host);
      if (!clave) return;
      const anterior = agrupados.get(clave);
      if (!anterior) {
        agrupados.set(clave, { dispositivo, aliases: new Set([dispositivo.hostname, dispositivo.display_name].filter(Boolean)) });
      } else {
        [dispositivo.hostname, dispositivo.display_name].filter(Boolean).forEach((alias) => anterior.aliases.add(alias));
        if (dispositivo.functionality_status === "DEVICE_FUNCTIONALITY_STATUS_ATTENTION_REQUIRED") anterior.dispositivo = dispositivo;
      }
    });
    const filasEset = [...agrupados.values()].map(({ dispositivo, aliases }) => {
      const aliasesNorm = new Set([...aliases].map(normalizarHostEset));
      const codigos = new Set([...aliases].map(codigoEquipoEset).filter(Boolean));
      const personas = equiposRaw.filter((persona) => persona.host && (
        aliasesNorm.has(normalizarHostEset(persona.host)) ||
        (codigoEquipoEset(persona.host) && codigos.has(codigoEquipoEset(persona.host)))
      ));
      return { dispositivo, personas };
    }).filter((fila) => !filtroEmpresa || fila.personas.some((persona) => persona.empresa === filtroEmpresa));
    const vinculados = new Set(filasEset.flatMap((fila) => fila.personas).map((persona) =>
      [persona.empresa, persona.host, persona.colaborador].map(normalizarHostEset).join(":")
    ));
    const filasCrm = equiposRaw.filter((persona) => {
      if (!persona.host || !codigoEquipoEset(persona.host)) return false;
      if (filtroEmpresa && persona.empresa !== filtroEmpresa) return false;
      const id = [persona.empresa, persona.host, persona.colaborador].map(normalizarHostEset).join(":");
      return !vinculados.has(id);
    });
    return {
      total: filasEset.length + filasCrm.length,
      administrados: filasEset.length,
      noEncontrados: filasCrm.length,
      sinColaborador: filasEset.filter((fila) => !fila.personas.some((persona) => persona.colaborador)).length,
      servidores: filasEset.filter((fila) => /SERVER/.test(normalizarHostEset(fila.dispositivo.operating_system))).length,
      atencion: filasEset.filter((fila) => [
        "DEVICE_FUNCTIONALITY_STATUS_ATTENTION_RECOMMENDED",
        "DEVICE_FUNCTIONALITY_STATUS_ATTENTION_REQUIRED",
      ].includes(fila.dispositivo.functionality_status)).length,
    };
  }, [dispositivosEset, equiposRaw, filtroEmpresa]);
 
  const maxCat = porCategoria[0]?.[1] || 1;
  const maxEmp = porEmpresa[0]?.[1] || 1;
  const maxEmpresaEquipos = equiposPorEmpresa[0]?.[1] || 1;
  const maxTipoEquipos = equiposPorTipo[0]?.[1] || 1;
 
  const statCards = [
    { label: "Total tickets", value: stats.total,      color: "#345D9D", icon: Ticket },
    { label: "Abiertos",      value: stats.abiertos,   color: "#EF4444", icon: CircleAlert },
    { label: "En proceso",    value: stats.en_proceso,  color: "#F59E0B", icon: Clock3 },
    { label: "Resueltos",     value: stats.resueltos,  color: "#22C55E", icon: CircleCheckBig },
  ];

  const equipoStatCards = [
    { label: "Total equipos", value: equipoStats.total,   color: "#345D9D", icon: Monitor },
    { label: "En Lima",       value: equipoStats.lima,     color: "#22C55E", icon: MapPin },
    { label: "En Arequipa",   value: equipoStats.arequipa, color: "#8B5CF6", icon: MapPin },
    { label: "En Chala",      value: equipoStats.chala,    color: "#F59E0B", icon: MapPin },
    { label: "Sin sede",      value: equipoStats.sinSede, color: "#94A3B8", icon: Building2 },
  ];
 
  const esetStatCards = [
    { label: "Equipos en resumen", value: resumenEset.total, color: "#345D9D", icon: Monitor },
    { label: "Administrados por ESET", value: resumenEset.administrados, color: "#16A34A", icon: CircleCheckBig },
    { label: "En CRM, no vistos por ESET", value: resumenEset.noEncontrados, color: "#D97706", icon: CircleAlert },
    { label: "Sin colaborador asociado", value: resumenEset.sinColaborador, color: "#2563EB", icon: ShieldCheck },
    { label: "Servidores", value: resumenEset.servidores, color: "#7C3AED", icon: Server },
    { label: "Requieren atención", value: resumenEset.atencion, color: "#DC2626", icon: CircleAlert },
  ];
  const porcentajeResueltos =
    stats.total > 0 ? Math.round((stats.resueltos / stats.total) * 100) : 0;
 
  return (
    <div className="max-w-[1600px] mx-auto">
 
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black" style={{ color: "#345D9D" }}>
            Dashboard
          </h1>
          <p className="mt-1 text-sm" style={{ color: "#1e293b" }}>Resumen general del sistema</p>
        </div>

        {/* ---- FILTRO POR EMPRESA ---- */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setFiltroEmpresa("")}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold transition"
            style={
              filtroEmpresa === ""
                ? { background: "#345D9D", color: "#ffffff", border: "1px solid #345D9D" }
                : { background: "#ffffff", color: "#345D9D", border: "1px solid #dbeafe" }
            }
          >
            Todas las empresas
          </button>

          {empresasDisponibles.map((emp) => (
            <button
              key={emp}
              onClick={() => setFiltroEmpresa(emp)}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold transition"
              style={
                filtroEmpresa === emp
                  ? { background: "#345D9D", color: "#ffffff", border: "1px solid #345D9D" }
                  : { background: "#ffffff", color: "#345D9D", border: "1px solid #dbeafe" }
              }
            >
              {emp}
            </button>
          ))}
        </div>
      </div>

      {/* ============================================================
          DOS COLUMNAS: contenido principal (izquierda) +
          barra de notificaciones (derecha)
      ============================================================ */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 items-start">

        {/* ================= COLUMNA PRINCIPAL ================= */}
        <div className="lg:col-span-3 min-w-0">
 
          {/* ---- TARJETAS ---- */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-4">
            {statCards.map((card) => (
              <div
                key={card.label}
                className="rounded-2xl p-4 shadow-sm"
                style={{
                  boxShadow: "0 4px 12px rgba(48, 93, 160, 0.08)",
                  background: "#ffffff",
                  border: "1px solid #dbeafe",
                }}
              >
                <p className="text-sm mb-2" style={{ color: "#345D9D" }}>{card.label}</p>
                <div className="flex items-center justify-between">
                  <p className="text-3xl font-bold" style={{ color: "#345D9D" }}>
                    {card.value}
                  </p>
                  <card.icon size={28} color={card.color} strokeWidth={2} />
                </div>
              </div>
            ))}
          </div>
 
          {/* ---- GRÁFICOS ---- */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
 
            {/* Donut */}
            <div
              className="rounded-2xl p-6 flex flex-col items-center justify-center shadow-sm"
              style={{
                boxShadow: "0 4px 12px rgba(48, 93, 160, 0.08)",
                background: "#ffffff",
                border: "1px solid #dbeafe",
              }}
            >
              <p className="text-sm mb-4 font-semibold" style={{ color: "#345D9D" }}>
                Tasa de resolución
              </p>
 
              <div className="relative w-32 h-32">
                <svg viewBox="0 0 36 36" className="w-32 h-32 -rotate-90">
                  <circle cx="18" cy="18" r="15.9" fill="none" stroke="#e2e8f0" strokeWidth="3" />
                  <circle
                    cx="18" cy="18" r="15.9"
                    fill="none"
                    stroke="#22c55e"
                    strokeWidth="3"
                    strokeDasharray={`${porcentajeResueltos} 100`}
                    strokeLinecap="round"
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-2xl font-bold text-slate-800">{porcentajeResueltos}%</span>
                </div>
              </div>
 
              <p className="text-xs mt-3 text-slate-500">
                {stats.resueltos} de {stats.total} tickets
              </p>
            </div>
 
            {/* Por categoría */}
            <div
              className="rounded-2xl p-4 shadow-sm"
              style={{
                boxShadow: "0 4px 12px rgba(48, 93, 160, 0.08)",
                background: "#ffffff",
                border: "1px solid #dbeafe",
              }}
            >
              <h3 className="font-bold mb-3" style={{ color: "#345D9D" }}>
                Tickets por categoría
              </h3>
 
              {loading ? (
                <p className="text-xs text-slate-500">Cargando...</p>
              ) : porCategoria.length === 0 ? (
                <p className="text-xs text-slate-500">Sin datos aún.</p>
              ) : (
                <div className="space-y-3">
                  {porCategoria.slice(0, 5).map(([cat, count]) => (
                    <div key={cat}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-500">{cat}</span>
                        <span style={{ color: "#345D9D" }}>{count}</span>
                      </div>
                      <div className="h-2 rounded-full" style={{ background: "#e2e8f0" }}>
                        <div
                          className="h-2 rounded-full transition-all"
                          style={{ width: `${(count / maxCat) * 100}%`, background: "#345D9D" }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
 
            {/* Por empresa */}
            <div
              className="rounded-2xl p-4 shadow-sm"
              style={{
                boxShadow: "0 4px 12px rgba(48, 93, 160, 0.08)",
                background: "#ffffff",
                border: "1px solid #dbeafe",
              }}
            >
              <h3 className="font-bold mb-3" style={{ color: "#345D9D" }}>
                Tickets por empresa
              </h3>
 
              {loading ? (
                <p className="text-xs text-slate-500">Cargando...</p>
              ) : porEmpresa.length === 0 ? (
                <p className="text-xs text-slate-500">Sin datos aún.</p>
              ) : (
                <div className="space-y-3">
                  {porEmpresa.map(([emp, count]) => (
                    <div key={emp}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-500">{emp}</span>
                        <span style={{ color: "#345D9D" }}>{count}</span>
                      </div>
                      <div className="h-2 rounded-full" style={{ background: "#e2e8f0" }}>
                        <div
                          className="h-2 rounded-full transition-all"
                          style={{ width: `${(count / maxEmp) * 100}%`, background: "#345D9D" }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
 
          </div>

          {/* ============================================================
              SECCIÓN: INVENTARIO
          ============================================================ */}
          <div className="mb-4">
            <h2 className="text-xl font-black" style={{ color: "#345D9D" }}>
              Inventario
            </h2>
            <p className="mt-1 text-sm" style={{ color: "#64748b" }}>
              Resumen de equipos registrados
            </p>
          </div>

          {/* ---- TARJETAS DE INVENTARIO ---- */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 mb-4">
            {equipoStatCards.map((card) => (
              <div
                key={card.label}
                className="rounded-2xl p-4 shadow-sm"
                style={{
                  boxShadow: "0 4px 12px rgba(48, 93, 160, 0.08)",
                  background: "#ffffff",
                  border: "1px solid #dbeafe",
                }}
              >
                <p className="text-sm mb-2" style={{ color: "#345D9D" }}>{card.label}</p>
                <div className="flex items-center justify-between">
                  <p className="text-3xl font-bold" style={{ color: "#345D9D" }}>
                    {card.value}
                  </p>
                  <card.icon size={28} color={card.color} strokeWidth={2} />
                </div>
              </div>
            ))}
          </div>

          {/* ---- GRÁFICOS DE INVENTARIO ---- */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">

            {/* Equipos por empresa */}
            <div
              className="rounded-2xl p-4 shadow-sm"
              style={{
                boxShadow: "0 4px 12px rgba(48, 93, 160, 0.08)",
                background: "#ffffff",
                border: "1px solid #dbeafe",
              }}
            >
              <h3 className="font-bold mb-3" style={{ color: "#345D9D" }}>
                Equipos por empresa
              </h3>

              {loadingInventario ? (
                <p className="text-xs text-slate-500">Cargando...</p>
              ) : equiposPorEmpresa.length === 0 ? (
                <p className="text-xs text-slate-500">Sin datos aún.</p>
              ) : (
                <div className="space-y-3">
                  {equiposPorEmpresa.map(([emp, count]) => (
                    <div key={emp}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-500">{emp}</span>
                        <span style={{ color: "#345D9D" }}>{count}</span>
                      </div>
                      <div className="h-2 rounded-full" style={{ background: "#e2e8f0" }}>
                        <div
                          className="h-2 rounded-full transition-all"
                          style={{ width: `${(count / maxEmpresaEquipos) * 100}%`, background: "#345D9D" }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Equipos por tipo (Laptop / PC) */}
            <div
              className="rounded-2xl p-4 shadow-sm"
              style={{
                boxShadow: "0 4px 12px rgba(48, 93, 160, 0.08)",
                background: "#ffffff",
                border: "1px solid #dbeafe",
              }}
            >
              <h3 className="font-bold mb-3" style={{ color: "#345D9D" }}>
                Equipos por tipo
              </h3>

              {loadingInventario ? (
                <p className="text-xs text-slate-500">Cargando...</p>
              ) : equiposPorTipo.length === 0 ? (
                <p className="text-xs text-slate-500">Sin datos aún.</p>
              ) : (
                <div className="space-y-3">
                  {equiposPorTipo.map(([tipo, count]) => (
                    <div key={tipo}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-500">{tipo}</span>
                        <span style={{ color: "#345D9D" }}>{count}</span>
                      </div>
                      <div className="h-2 rounded-full" style={{ background: "#e2e8f0" }}>
                        <div
                          className="h-2 rounded-full transition-all"
                          style={{ width: `${(count / maxTipoEquipos) * 100}%`, background: "#345D9D" }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>
 
          {/* ---- RESUMEN DE PROTECCIÓN ESET ---- */}
          <section className="mb-6 rounded-2xl p-5 shadow-sm" style={{ background: "#ffffff", border: "1px solid #dbeafe", boxShadow: "0 4px 12px rgba(48, 93, 160, 0.08)" }}>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="rounded-xl p-3" style={{ background: "#eff6ff", color: "#345D9D" }}><ShieldCheck size={22} /></div>
                <div>
                  <h2 className="text-lg font-bold" style={{ color: "#345D9D" }}>Protección ESET</h2>
                  <p className="text-sm text-slate-500">Resumen de equipos y servidores{filtroEmpresa ? " · " + filtroEmpresa : ""}</p>
                  <p className="mt-1 text-xs text-slate-400">Última sincronización: {ultimaSyncEset ? new Date(ultimaSyncEset).toLocaleString("es-PE", { timeZone: "America/Lima" }) : "Sin sincronización"}</p>
                </div>
              </div>
              <button type="button" onClick={() => onNavigate?.("eset")} className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-105" style={{ background: "#345D9D" }}>
                Ver detalle ESET <ChevronRight size={16} />
              </button>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-6">
              {esetStatCards.map((card) => (
                <div key={card.label} className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
                  <div className="flex items-center gap-2 text-xs font-medium text-slate-500"><card.icon size={15} color={card.color} />{card.label}</div>
                  <p className="mt-2 text-2xl font-bold" style={{ color: card.color }}>{loadingEset || errorEset ? "—" : card.value}</p>
                </div>
              ))}
            </div>
            {errorEset && <p className="mt-3 text-xs text-slate-500">No se pudo cargar el resumen ESET para esta sesión. Puedes abrir la vista ESET para revisar el acceso.</p>}
          </section>
          {/* ---- ACCESOS RÁPIDOS ---- */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
 
            <button
              onClick={() => onNavigate("tickets")}
              className="rounded-2xl p-4 text-left transition hover:shadow-md"
              style={{ background: "#ffffff", border: "1px solid #dbeafe" }}
            >
              <Ticket size={30} color="#345D9D" strokeWidth={2} />
              <p className="font-semibold text-slate-800 mt-2">Ver tickets pendientes</p>
              <p className="text-xs mt-1 text-slate-500">
                {stats.abiertos + stats.en_proceso} tickets requieren atención
              </p>
            </button>

            <button
              onClick={() => onNavigate("inventario")}
              className="rounded-2xl p-4 text-left transition hover:shadow-md"
              style={{ background: "#ffffff", border: "1px solid #dbeafe" }}
            >
              <Monitor size={30} color="#345D9D" strokeWidth={2} />
              <p className="font-semibold text-slate-800 mt-2">Ver inventario</p>
              <p className="text-xs mt-1 text-slate-500">
                {equipoStats.total} equipos registrados
              </p>
            </button>
 
            <button
              onClick={() => onNavigate("reportes")}
              className="rounded-2xl p-4 text-left transition hover:shadow-md"
              style={{ background: "#ffffff", border: "1px solid #dbeafe" }}
            >
              <FileSpreadsheet size={30} color="#345D9D" strokeWidth={2} />
              <p className="font-semibold text-slate-800 mt-2">Generar reporte</p>
              <p className="text-xs mt-1 text-slate-500">
                {stats.resueltos} tickets resueltos disponibles
              </p>
            </button>
 
          </div>

        </div>

        {/* ================= BARRA LATERAL: NOTIFICACIONES ================= */}
        <div className="lg:col-span-1 space-y-4">

          {/* ---- Licencias ---- */}
          <div
            className="rounded-2xl p-4 shadow-sm"
            style={{
              boxShadow: "0 4px 12px rgba(48, 93, 160, 0.08)",
              background: "#ffffff",
              border: licenciasVencidas.length > 0
                ? "1px solid #fecaca"
                : licenciasPorVencer.length > 0
                  ? "1px solid #fde68a"
                  : "1px solid #dbeafe",
            }}
          >
            <div className="flex items-center gap-2 mb-3">
              <Bell size={16} style={{ color: "#345D9D" }} />
              <h3 className="font-bold text-sm" style={{ color: "#345D9D" }}>
                Licencias Microsoft 365
              </h3>
            </div>

            <div className="flex items-center gap-2 mb-3">
              {licenciasVencidas.length > 0 && (
                <span
                  className="text-xs font-semibold px-2 py-1 rounded-full"
                  style={{ background: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca" }}
                >
                  {licenciasVencidas.length} expirada{licenciasVencidas.length !== 1 ? "s" : ""}
                </span>
              )}
              {licenciasPorVencer.length > 0 && (
                <span
                  className="text-xs font-semibold px-2 py-1 rounded-full"
                  style={{ background: "#fffbeb", color: "#b45309", border: "1px solid #fde68a" }}
                >
                  {licenciasPorVencer.length} por vencer
                </span>
              )}
              {licenciasActivas.length > 0 && (
                <span
                  className="text-xs font-semibold px-2 py-1 rounded-full"
                  style={{ background: "#ecfdf5", color: "#047857", border: "1px solid #a7f3d0" }}
                >
                  {licenciasActivas.length} activas
                </span>
              )}
            </div>

            {loadingLicencias ? (
              <p className="text-xs text-slate-500">Cargando...</p>
            ) : errorLicenciasMicrosoft ? (
              <p className="text-xs text-red-600">{errorLicenciasMicrosoft} Abre Microsoft 365 para revisar la conexión.</p>
            ) : notificacionesLicencias.length === 0 ? (
              <div className="flex items-center gap-2 py-1">
                <CircleCheckBig size={16} color="#22C55E" />
                <p className="text-xs" style={{ color: "#64748b" }}>
                  Todo al día. {licenciasActivas.length} licencias activas.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {notificacionesLicencias.slice(0, mostrarTodasLicencias ? notificacionesLicencias.length : 6).map((n, i) => (
                  <div
                    key={`${n.cuenta}-${n.tipo_licencia}-${i}`}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl"
                    style={{
                      background: n.estado === "expirada" ? "#fef2f2" : "#fffbeb",
                      border: n.estado === "expirada" ? "1px solid #fecaca" : "1px solid #fde68a",
                    }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <KeyRound
                        size={13}
                        style={{ color: n.estado === "expirada" ? "#dc2626" : "#b45309" }}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate" style={{ color: "#1e293b" }}>
                          {n.cuenta}
                        </p>
                        <p className="text-[11px] truncate" style={{ color: "#94a3b8" }}>
                          {n.tipo_licencia} · {n.empresa}
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <p
                        className="text-[11px] font-bold whitespace-nowrap"
                        style={{ color: n.estado === "expirada" ? "#dc2626" : "#b45309" }}
                      >
                        {n.estado === "expirada" ? "Expirada" : "Por vencer"}
                      </p>
                      <p
                        className="text-[10px] font-semibold whitespace-nowrap"
                        style={{ color: n.estado === "expirada" ? "#dc2626" : "#b45309" }}
                      >
                        {n.estado === "expirada"
                          ? `-${Math.abs(n.diasRestantes)}d`
                          : n.diasRestantes === 0
                            ? "Hoy"
                            : `${n.diasRestantes}d`}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {notificacionesLicencias.length > 6 && (
              <button
                onClick={() => setMostrarTodasLicencias((mostrar) => !mostrar)}
                aria-expanded={mostrarTodasLicencias}
                className="mt-2 text-xs font-semibold flex items-center gap-1"
                style={{ color: "#345D9D" }}
              >
                {mostrarTodasLicencias ? "Ver menos" : `Ver ${notificacionesLicencias.length - 6} más`}
                <ChevronRight size={13} style={{ transform: mostrarTodasLicencias ? "rotate(-90deg)" : undefined }} />
              </button>
            )}
          </div>

          {/* ---- Equipos sin sincronizar ---- */}
          <div
            className="rounded-2xl p-4 shadow-sm"
            style={{
              boxShadow: "0 4px 12px rgba(48, 93, 160, 0.08)",
              background: "#ffffff",
              border: equiposCriticos.length > 0
                ? "1px solid #fecaca"
                : equiposAtencion.length > 0
                  ? "1px solid #fde68a"
                  : "1px solid #dbeafe",
            }}
          >
            <div className="flex items-center gap-2 mb-3">
              <WifiOff size={16} style={{ color: "#345D9D" }} />
              <h3 className="font-bold text-sm" style={{ color: "#345D9D" }}>
                Equipos sin sincronizar
              </h3>
            </div>

            <div className="flex items-center gap-2 mb-3">
              {equiposCriticos.length > 0 && (
                <span
                  className="text-xs font-semibold px-2 py-1 rounded-full"
                  style={{ background: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca" }}
                >
                  {equiposCriticos.length} crítico{equiposCriticos.length !== 1 ? "s" : ""} (7d+)
                </span>
              )}
              {equiposAtencion.length > 0 && (
                <span
                  className="text-xs font-semibold px-2 py-1 rounded-full"
                  style={{ background: "#fffbeb", color: "#b45309", border: "1px solid #fde68a" }}
                >
                  {equiposAtencion.length} en atención
                </span>
              )}
            </div>

            {loadingEstados ? (
              <p className="text-xs text-slate-500">Cargando...</p>
            ) : notificacionesEquipos.length === 0 ? (
              <div className="flex items-center gap-2 py-1">
                <CircleCheckBig size={16} color="#22C55E" />
                <p className="text-xs" style={{ color: "#64748b" }}>
                  Todos los equipos sincronizaron en los últimos {DIAS_ALERTA_ATENCION - 1} días.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {notificacionesEquipos.slice(0, mostrarTodosEquipos ? notificacionesEquipos.length : 6).map((eq, i) => (
                  <div
                    key={`${eq.host}-${i}`}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl"
                    style={{
                      background: eq.nivel === "critico" ? "#fef2f2" : "#fffbeb",
                      border: eq.nivel === "critico" ? "1px solid #fecaca" : "1px solid #fde68a",
                    }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Monitor
                        size={13}
                        style={{ color: eq.nivel === "critico" ? "#dc2626" : "#b45309" }}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate" style={{ color: "#1e293b" }}>
                          {eq.host}
                        </p>
                        <p className="text-[11px] truncate" style={{ color: "#94a3b8" }}>
                          {eq.colaborador} · {eq.empresa}
                        </p>
                      </div>
                    </div>

                    <span
                      className="text-[11px] font-semibold whitespace-nowrap"
                      style={{ color: eq.nivel === "critico" ? "#dc2626" : "#b45309" }}
                    >
                      {eq.diasSinSincronizar}d
                    </span>
                  </div>
                ))}
              </div>
            )}

            {notificacionesEquipos.length > 6 && (
              <button
                onClick={() => setMostrarTodosEquipos((mostrar) => !mostrar)}
                aria-expanded={mostrarTodosEquipos}
                className="mt-2 text-xs font-semibold flex items-center gap-1"
                style={{ color: "#345D9D" }}
              >
                {mostrarTodosEquipos ? "Ver menos" : `Ver ${notificacionesEquipos.length - 6} más`}
                <ChevronRight size={13} style={{ transform: mostrarTodosEquipos ? "rotate(-90deg)" : undefined }} />
              </button>
            )}
          </div>

        </div>

      </div>
 
    </div>
  );
}
