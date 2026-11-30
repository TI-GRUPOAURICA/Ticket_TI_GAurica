import { createClient } from "npm:@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const supabase = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });
const EMPRESA = "METALAB";
const region = String(Deno.env.get("ESET_API_REGION") || "us").toLowerCase();
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json" },
});

async function usuarioAutorizado(req: Request) {
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return false;
  const response = await fetch("https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName", {
    headers: { Authorization: auth },
  });
  if (!response.ok) return false;
  const me = await response.json();
  const emails = [me.mail, me.userPrincipalName].filter(Boolean).map((e: string) => e.trim().toLowerCase());
  const { data, error } = await supabase.from("accesos_empresa")
    .select("correo, rol, empresa, activo").in("correo", emails).maybeSingle();
  if (error) throw error;
  return Boolean(data?.activo && (
    data.rol === "admin_global" ||
    (data.rol === "ti_empresa" && String(data.empresa || "").trim().toUpperCase() === EMPRESA)
  ));
}

async function descargarDispositivos() {
  const username = Deno.env.get("ESET_API_USERNAME");
  const password = Deno.env.get("ESET_API_PASSWORD");
  if (!username || !password) throw new Error("Configura ESET_API_USERNAME y ESET_API_PASSWORD en los secretos de Supabase.");
  if (!["us", "eu", "de", "ca", "jpn"].includes(region)) throw new Error("ESET_API_REGION no es válida.");

  const tokenResponse = await fetch("https://" + region + ".business-account.iam.eset.systems/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ grant_type: "password", username, password }).toString(),
  });
  if (!tokenResponse.ok) throw new Error("ESET rechazó la autenticación (HTTP " + tokenResponse.status + ").");
  const tokenData = await tokenResponse.json();
  if (!tokenData.access_token) throw new Error("ESET no devolvió un token de acceso.");

  const devices: any[] = [];
  const seenTokens = new Set<string>();
  let pageToken = "";
  let pageCount = 0;
  do {
    pageCount += 1;
    if (pageCount > 1000) throw new Error("Se alcanzó el límite de páginas de ESET.");
    const url = new URL("https://" + region + ".device-management.eset.systems/v1/devices");
    url.searchParams.set("pageSize", "1000");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const response = await fetch(url, {
      headers: { Authorization: "Bearer " + tokenData.access_token, Accept: "application/json" },
    });
    if (!response.ok) throw new Error("ESET no pudo listar dispositivos (HTTP " + response.status + ").");
    const page = await response.json();
    if (!Array.isArray(page.devices)) throw new Error("ESET devolvió una lista de dispositivos inválida.");
    devices.push(...page.devices);
    pageToken = String(page.nextPageToken || "");
    if (pageToken && seenTokens.has(pageToken)) throw new Error("ESET repitió un token de paginación.");
    if (pageToken) seenTokens.add(pageToken);
  } while (pageToken);
  return devices;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ message: "Método no permitido." }, 405);
  try {
    if (!await usuarioAutorizado(req)) return json({ message: "Solo TI de METALAB o un administrador global puede consultar ESET." }, 403);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "list");

    if (action === "list") {
      const { data, error } = await supabase.from("eset_dispositivos")
        .select("eset_uuid, empresa, hostname, display_name, operating_system, functionality_status, functionality_problem_count, last_sync_time, active_products, deployed_components, device_type, enrollment_status, activo, sincronizado_en")
        .eq("empresa", EMPRESA).eq("activo", true).order("hostname", { ascending: true }).limit(10000);
      if (error) throw error;
      const lastSync = (data || []).map((d: any) => d.sincronizado_en).filter(Boolean).sort().at(-1) || null;
      return json({ devices: data || [], lastSync });
    }
    if (action !== "sync") return json({ message: "Acción no válida." }, 400);

    const devices = await descargarDispositivos();
    if (!devices.length) return json({ message: "ESET devolvió cero dispositivos; se conservaron los datos anteriores.", synced: 0, preserved: true });
    const snapshotId = crypto.randomUUID();
    const syncedAt = new Date().toISOString();
    const rows = devices.filter((d: any) => d?.uuid).map((d: any) => ({
      eset_uuid: String(d.uuid), empresa: EMPRESA,
      hostname: d.systemHostname ? String(d.systemHostname).trim() : null,
      display_name: d.displayName ? String(d.displayName).trim() : null,
      operating_system: d.operatingSystem?.displayName ? String(d.operatingSystem.displayName).trim() : null,
      functionality_status: d.functionalityStatus || null,
      functionality_problem_count: Number(d.functionalityProblemCount || 0),
      last_sync_time: d.lastSyncTime || null,
      active_products: Array.isArray(d.activeProducts) ? d.activeProducts : [],
      deployed_components: Array.isArray(d.deployedComponents) ? d.deployedComponents : [],
      device_type: d.deviceType || null, enrollment_status: d.enrollmentStatus || null,
      snapshot_id: snapshotId, sincronizado_en: syncedAt, activo: true,
    }));
    if (!rows.length) throw new Error("ESET devolvió equipos sin identificador; no se actualizó el inventario.");
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await supabase.from("eset_dispositivos").upsert(rows.slice(i, i + 500), { onConflict: "eset_uuid" });
      if (error) throw error;
    }
    const { error: staleError } = await supabase.from("eset_dispositivos").update({ activo: false })
      .eq("empresa", EMPRESA).neq("snapshot_id", snapshotId).eq("activo", true);
    if (staleError) throw staleError;
    return json({ synced: rows.length, lastSync: syncedAt });
  } catch (error) {
    console.error("Error en integración ESET:", error instanceof Error ? error.message : "error desconocido");
    return json({ message: error instanceof Error ? error.message : "No se pudo completar la operación ESET." }, 502);
  }
});
