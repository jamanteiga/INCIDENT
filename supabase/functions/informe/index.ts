// Función de servidor (Supabase Edge Function): envía el informe periódico por email con Resend.
// Despliegue y programación: ver LEEME.md (apartado "Informe automático por email").
import "./informe.js";
declare const INFORME: any;
declare const Deno: any;

const SB = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!; // lo aporta Supabase a la función; nunca va a la app
const RESEND = Deno.env.get("RESEND_API_KEY");
const FROM = Deno.env.get("INFORME_FROM") ?? "Incidencias <onboarding@resend.dev>";
const SECRET = Deno.env.get("INFORME_SECRET");

async function rest(path: string) {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    const r = await fetch(`${SB}/rest/v1/${path}`, {
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, Range: `${from}-${from + 999}`, "Range-Unit": "items" },
    });
    if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
    const page = await r.json();
    out.push(...page);
    if (page.length < 1000) return out;
  }
}

Deno.serve(async (req: Request) => {
  if (!SECRET || req.headers.get("x-informe-secret") !== SECRET) return new Response("forbidden", { status: 403 });
  try {
    const q = new URL(req.url).searchParams;
    const [cfgRows, incs] = await Promise.all([rest("config?select=data&id=eq.1"), rest("incidencias?select=num,data&order=num")]);
    const cfg = cfgRows[0]?.data ?? {};
    const hoy = new Date().toISOString().slice(0, 10);
    const r = INFORME.run({ data: incs.map((x: any) => ({ ...x.data, num: x.num })), cfg, hoy, forzar: q.get("forzar") === "1" });
    if (r.skip) return Response.json({ enviado: false, motivo: r.skip });
    if (q.get("prueba") === "1") return Response.json({ enviado: false, prueba: true, asunto: r.asunto, destinatarios: r.dest });
    if (!RESEND) throw new Error("Falta el secreto RESEND_API_KEY");
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM, to: r.dest, subject: r.asunto, html: r.html, text: r.text }),
    });
    if (!res.ok) throw new Error(`Resend: ${res.status} ${await res.text()}`);
    return Response.json({ enviado: true, destinatarios: r.dest, asunto: r.asunto });
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
});
