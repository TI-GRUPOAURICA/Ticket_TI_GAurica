import { createClient } from "npm:@supabase/supabase-js@2";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const EMPRESAS = new Set(["AURICA", "METALAB", "MINERALAB", "GIANLU", "TERRIMETAL", "ALENCORSRL", "MAPAJOYA"]);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...CORS, "Content-Type": "application/json" },
});

async function autenticar(req: Request) {
  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return null;
  const response = await fetch("https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName", {
    headers: { Authorization: authorization },
  });
  if (!response.ok) return null;
  const me = await response.json();
  const correos = [me.mail, me.userPrincipalName]
    .filter(Boolean)
    .map((correo: string) => correo.trim().toLowerCase());
  if (!correos.length) return null;
  const { data, error } = await supabase.from("accesos_empresa")
    .select("correo,rol,empresa,activo")
    .in("correo", correos)
    .eq("activo", true)
    .limit(10);
  if (error) throw error;
  const acceso = (data || []).find((registro: { rol: string }) => ["admin_global", "ti_empresa"].includes(registro.rol));
  if (!acceso) return null;
  return { correo: acceso.correo, rol: acceso.rol, empresa: acceso.empresa };
}

function empresaDe(usuario: { rol: string; empresa: string | null }, propuesta: unknown) {
  if (usuario.rol === "ti_empresa") return usuario.empresa;
  const empresa = String(propuesta || "").trim().toUpperCase();
  return EMPRESAS.has(empresa) ? empresa : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  try {
    const usuario = await autenticar(req);
    if (!usuario) return json({ error: "Solo usuarios de TI autorizados pueden administrar activos." }, 403);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    if (action === "listar") {
      let activos = supabase.from("activos_ti").select("*").order("created_at", { ascending: false }).limit(5000);
      let asignaciones = supabase.from("asignaciones_activos").select("*").order("fecha_asignacion", { ascending: false }).limit(5000);
      let colaboradores = supabase.from("colaboradores").select("id,colaborador,correo,empresa,cargo,host").order("colaborador").limit(5000);
      let comentarios = supabase.from("activos_ti_comentarios").select("*").order("created_at", { ascending: false }).limit(5000);
      if (usuario.rol === "ti_empresa") {
        activos = activos.eq("empresa", usuario.empresa);
        asignaciones = asignaciones.eq("empresa", usuario.empresa);
        colaboradores = colaboradores.eq("empresa", usuario.empresa);
        comentarios = comentarios.eq("empresa", usuario.empresa);
      }
      const [activosResp, asignacionesResp, colaboradoresResp, comentariosResp] = await Promise.all([activos, asignaciones, colaboradores, comentarios]);
      const error = activosResp.error || asignacionesResp.error || colaboradoresResp.error || comentariosResp.error;
      if (error) throw error;
      return json({
        activos: activosResp.data || [],
        asignaciones: asignacionesResp.data || [],
        colaboradores: colaboradoresResp.data || [],
        comentarios: comentariosResp.data || [],
      });
    }

    if (action === "agregar-comentario") {
      const colaboradorId = String(body.colaboradorId || "").trim();
      const comentario = String(body.comentario || "").trim();
      if (!colaboradorId || !comentario || comentario.length > 2000) {
        return json({ error: "Escribe un comentario de hasta 2000 caracteres." }, 400);
      }
      let personaQuery = supabase.from("colaboradores")
        .select("id,empresa").eq("id", colaboradorId);
      if (usuario.rol === "ti_empresa") personaQuery = personaQuery.eq("empresa", usuario.empresa);
      const { data: persona, error: personaError } = await personaQuery.maybeSingle();
      if (personaError) throw personaError;
      if (!persona) return json({ error: "No se encontró al colaborador dentro de tu empresa." }, 404);
      const { error } = await supabase.from("activos_ti_comentarios").insert({
        colaborador_id: String(persona.id),
        empresa: persona.empresa,
        comentario,
        creado_por: usuario.correo,
      });
      if (error) throw error;
      return json({ success: true });
    }

    if (action === "crear-activo") {
      const empresa = empresaDe(usuario, body.empresa);
      const nombre = String(body.nombre || "").trim();
      const categoria = String(body.categoria || "").trim();
      const condicion = String(body.condicion || "Bueno");
      if (!empresa || !nombre || nombre.length > 120 || !categoria || categoria.length > 80 ||
          !["Nuevo", "Bueno", "Regular", "Malo"].includes(condicion)) {
        return json({ error: "Revisa empresa, nombre, categoría y condición del activo." }, 400);
      }
      const { data, error } = await supabase.from("activos_ti").insert({
        empresa, categoria, nombre, condicion,
        marca: String(body.marca || "").trim() || null,
        modelo: String(body.modelo || "").trim() || null,
        codigo_activo: String(body.codigo_activo || "").trim() || null,
        numero_serie: String(body.numero_serie || "").trim() || null,
        ubicacion: String(body.ubicacion || "").trim() || null,
        observaciones: String(body.observaciones || "").trim() || null,
        creado_por: usuario.correo,
      }).select("id").single();
      if (error) throw error;
      return json({ success: true, id: data.id });
    }

    if (action === "asignar") {
      const activoId = String(body.activoId || "");
      const colaboradorId = String(body.colaboradorId || "");
      if (!activoId || !colaboradorId) return json({ error: "Selecciona el activo y el colaborador." }, 400);
      let personaQuery = supabase.from("colaboradores")
        .select("id,colaborador,correo,empresa").eq("id", colaboradorId);
      let activoQuery = supabase.from("activos_ti").select("id,empresa,estado").eq("id", activoId);
      if (usuario.rol === "ti_empresa") {
        personaQuery = personaQuery.eq("empresa", usuario.empresa);
        activoQuery = activoQuery.eq("empresa", usuario.empresa);
      }
      const [{ data: persona, error: personaError }, { data: activo, error: activoError }] = await Promise.all([
        personaQuery.maybeSingle(), activoQuery.maybeSingle(),
      ]);
      if (personaError) throw personaError;
      if (activoError) throw activoError;
      if (!persona) return json({ error: "No se encontró al colaborador dentro de tu empresa." }, 404);
      if (!activo || activo.empresa !== persona.empresa || activo.estado !== "disponible") {
        return json({ error: "El activo no está disponible para esa empresa." }, 409);
      }
      const { error } = await supabase.from("asignaciones_activos").insert({
        activo_id: activo.id,
        empresa: activo.empresa,
        colaborador_id: String(persona.id),
        colaborador_nombre: persona.colaborador,
        colaborador_correo: persona.correo || null,
        asignado_por: usuario.correo,
      });
      if (error?.code === "23505") return json({ error: "Ese activo ya tiene una asignación vigente." }, 409);
      if (error) throw error;
      return json({ success: true });
    }

    if (action === "devolver") {
      const id = String(body.asignacionId || "");
      if (!id) return json({ error: "No se indicó la asignación." }, 400);
      let query = supabase.from("asignaciones_activos")
        .update({ fecha_devolucion: new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(new Date()) })
        .eq("id", id).is("fecha_devolucion", null);
      if (usuario.rol === "ti_empresa") query = query.eq("empresa", usuario.empresa);
      const { data, error } = await query.select("id").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "La asignación ya fue devuelta o no existe." }, 404);
      return json({ success: true });
    }

    if (action === "estado") {
      const id = String(body.activoId || "");
      const estado = String(body.estado || "");
      if (!id || !["disponible", "mantenimiento", "baja"].includes(estado)) {
        return json({ error: "El estado del activo no es válido." }, 400);
      }
      let asignacionQuery = supabase.from("asignaciones_activos")
        .select("id").eq("activo_id", id).is("fecha_devolucion", null);
      if (usuario.rol === "ti_empresa") asignacionQuery = asignacionQuery.eq("empresa", usuario.empresa);
      const { data: asignacion, error: asignacionError } = await asignacionQuery.maybeSingle();
      if (asignacionError) throw asignacionError;
      if (asignacion) return json({ error: "Registra la devolución antes de cambiar el estado." }, 409);
      let query = supabase.from("activos_ti").update({ estado, updated_at: new Date().toISOString() }).eq("id", id);
      if (usuario.rol === "ti_empresa") query = query.eq("empresa", usuario.empresa);
      const { data, error } = await query.select("id").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "No se encontró el activo en tu empresa." }, 404);
      return json({ success: true });
    }

    return json({ error: "Acción no válida." }, 400);
  } catch (error) {
    console.error("Error en activos-ti:", error);
    return json({ error: error instanceof Error ? error.message : "No se pudo procesar la solicitud." }, 500);
  }
});
