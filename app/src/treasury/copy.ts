import type { Plan } from "../../../agent/src/treasury/core";

export type Lang = "en" | "es";
const en = {
  net: "Test network, no real money",
  bridge: "Cash in and out",
  heroTitle: ["Your idle dollars work.", "You set the rules."],
  heroLead: "Confluence is a treasury for startups. An agent moves idle dollars to the best rate you allow, and a contract stops it at your limits.",
  open: "Open a demo treasury",
  watch: "See one already running",
  openNote: "About half a minute. No account, no install. It uses test dollars.",
  today: "Rates right now",
  setup: "Setting up your treasury",
  steps: { accounts: "Creating the owner and the agent", rules: "Writing your rules into a contract", dollars: "Getting test dollars", deposit: "Making the first deposit" },
  retry: "Try again",
  loading: "Reading the treasury from the network…",
  offline: "The network did not answer. It retries by itself.",
  balance: "Total balance", earned: "Earned", working: "Working", ready: "Ready to spend",
  start: "Put it to work", startBusy: "The agent is moving money…", bring: "Bring it all back", bringBusy: "Bringing it back…",
  example: "This is an example treasury. You can look, not touch.", own: "Open your own", leave: "Close this demo",
  leaveAsk: "Close it? This browser holds its only keys, so you will not be able to open it again.", yes: "Close it", no: "Keep it",
  agent: "The agent", next: "Next move", pause: "Pause the agent", resume: "Resume the agent", pausing: "Saving…",
  paused: "Paused. The agent cannot move anything. You still can.", auto: "Reviews every minute while this page is open.", notStarted: "Waiting for you to start it.",
  rules: "Your rules", limit: "Can send out per day", used: (a: string, b: string) => `${a} of ${b} used`, keep: "Always kept ready", change: "Change", save: "Save", cancel: "Cancel",
  resets: (h: string) => `Resets in ${h}`,
  places: "Where it can go", place: "Place", rate: "Yearly rate", here: "Yours there", state: "Your rule",
  allowed: "Allowed", blocked: "Not allowed",
  risk: {
    blend_v21: "Loans backed by collateral. You can take out whatever is not lent at that moment.",
    defindex: "A managed vault. It pays only on the part its manager has invested.",
    blend_v2: "The older version. Its safety reserve was drained in August 2026, so it is off the list even when it pays more.",
  } as Record<string, string>,
  uninvested: "Not invested today", noRate: "No reading",
  ratesNote: "Estimates read live from each place on the test network. They change all the time and are not what you would earn with real money.",
  test: "Try to break the rules",
  testLead: "Send a forbidden order signed by the agent. The network rejects it, and the rejection stays public.",
  tries: { cap: "Go over the daily limit", place: "Use the place that pays more but is not allowed", take: "Take the money out" },
  sending: "Sending…",
  refused: { OverCap: "Refused: over your limit", VenueNotAllowed: "Refused: that place is not on your list", NotOwner: "Refused: only the owner can take money out", Paused: "Refused: the agent is paused" } as Record<string, string>,
  proof: "Proof", history: "What happened and why", empty: "Nothing yet. The first move will show up here.",
  older: "The network keeps about a week of history here. Older moves stay on the public record.",
  ledger: "Open the public record",
  moves: { deposited: "Deposit", withdrawn: "Withdrawal", allocated: "Put to work in", recalled: "Brought back from", policy_set: "Limit changed to", venue_set: "Place updated", paused_set: "", agent_set: "Agent changed" } as Record<string, string>,
  pausedOn: "Agent paused", pausedOff: "Agent resumed", byOwner: "By the owner",
  notDone: "It did not go through", badLimit: "Enter a number from 0 to 1,000,000",
  foot: "Built on Stellar", code: "Code",
};
const es: typeof en = {
  net: "Red de pruebas, sin dinero real",
  bridge: "Entrar y sacar dinero",
  heroTitle: ["Tu dinero quieto rinde.", "Tú pones las reglas."],
  heroLead: "Confluence es una tesorería para startups. Un agente lleva los dólares quietos a la mejor tasa que permitas y un contrato lo frena en tus límites.",
  open: "Abrir una tesorería de prueba",
  watch: "Ver una en marcha",
  openNote: "Medio minuto, más o menos. Sin cuenta ni instalación. Usa dólares de prueba.",
  today: "Tasas en este momento",
  setup: "Preparando tu tesorería",
  steps: { accounts: "Creando al dueño y al agente", rules: "Escribiendo tus reglas en un contrato", dollars: "Consiguiendo dólares de prueba", deposit: "Haciendo el primer depósito" },
  retry: "Intentar de nuevo",
  loading: "Leyendo la tesorería en la red…",
  offline: "La red no respondió. Se reintenta solo.",
  balance: "Saldo total", earned: "Ganado", working: "Rindiendo", ready: "Listo para usar",
  start: "Ponerlo a rendir", startBusy: "El agente está moviendo el dinero…", bring: "Traer todo de vuelta", bringBusy: "Trayéndolo de vuelta…",
  example: "Esta es una tesorería de ejemplo. Puedes mirarla, no moverla.", own: "Abrir la tuya", leave: "Cerrar esta prueba",
  leaveAsk: "¿Cerrarla? Este navegador tiene sus únicas llaves, así que no podrás volver a abrirla.", yes: "Cerrarla", no: "Conservarla",
  agent: "El agente", next: "Próximo movimiento", pause: "Pausar al agente", resume: "Reanudar al agente", pausing: "Guardando…",
  paused: "En pausa. El agente no puede mover nada. Tú sí.", auto: "Revisa cada minuto mientras esta página esté abierta.", notStarted: "Espera a que lo pongas en marcha.",
  rules: "Tus reglas", limit: "Puede mover por día", used: (a, b) => `${a} de ${b} usados`, keep: "Siempre queda disponible", change: "Cambiar", save: "Guardar", cancel: "Cancelar",
  resets: (h) => `Se renueva en ${h}`,
  places: "A dónde puede ir", place: "Lugar", rate: "Tasa anual", here: "Tuyo ahí", state: "Tu regla",
  allowed: "Permitido", blocked: "No permitido",
  risk: {
    blend_v21: "Préstamos con garantía. Puedes sacar lo que no esté prestado en ese momento.",
    defindex: "Un fondo administrado. Solo paga por la parte que su administrador tenga invertida.",
    blend_v2: "La versión anterior. Vaciaron su reserva de seguridad en agosto de 2026, así que queda fuera aunque pague más.",
  },
  uninvested: "Hoy sin invertir", noRate: "Sin lectura",
  ratesNote: "Estimaciones leídas en vivo de cada lugar en la red de pruebas. Cambian todo el tiempo y no son lo que ganarías con dinero real.",
  test: "Intenta romper las reglas",
  testLead: "Envía una orden prohibida firmada por el agente. La red la rechaza y el rechazo queda público.",
  tries: { cap: "Pasarse del límite diario", place: "Usar el lugar que paga más pero no está permitido", take: "Llevarse el dinero" },
  sending: "Enviando…",
  refused: { OverCap: "Rechazado: supera tu límite", VenueNotAllowed: "Rechazado: ese lugar no está en tu lista", NotOwner: "Rechazado: solo el dueño puede sacar dinero", Paused: "Rechazado: el agente está en pausa" },
  proof: "Comprobante", history: "Qué pasó y por qué", empty: "Nada todavía. El primer movimiento aparecerá aquí.",
  older: "Aquí la red guarda cerca de una semana de historial. Lo anterior sigue en el registro público.",
  ledger: "Abrir el registro público",
  moves: { deposited: "Depósito", withdrawn: "Retiro", allocated: "Puesto a rendir en", recalled: "Traído de vuelta desde", policy_set: "Límite cambiado a", venue_set: "Lugar actualizado", paused_set: "", agent_set: "Agente cambiado" },
  pausedOn: "Agente en pausa", pausedOff: "Agente reanudado", byOwner: "Por el dueño",
  notDone: "No se completó", badLimit: "Escribe un número entre 0 y 1.000.000",
  foot: "Construido sobre Stellar", code: "Código",
};
export const COPY = { en, es };

/** The agent records its reasons in English. These are its own sentences in Spanish. */
export function reasonIn(lang: Lang, r: string): string {
  if (lang === "en") return r;
  const rules: [RegExp, string][] = [
    [/^Best allowed rate: (.+) at (.+)$/, "La mejor tasa permitida: $1 al $2"],
    [/^(.+) pays (.+%) and (.+) (\d.+%)$/, "$1 paga $2 y $3, $4"],
    [/^(.+) is no longer allowed$/, "$1 ya no está permitido"],
    [/^(.+) is closed or nearly out of cash$/, "$1 está cerrado o casi sin fondos disponibles"],
    [/^Only the (.+) kept available is left$/, "Solo queda lo que siempre se mantiene disponible ($1)"],
    [/^The limit of (.+) for this period is used up$/, "Ya se usó el límite de $1 de este periodo"],
    [/^No allowed place pays.*$/, "Ningún lugar permitido paga y deja sacar dinero ahora"],
    [/^Paused by the owner$/, "En pausa por orden del dueño"],
    [/^Owner brings it back$/, "El dueño lo trae de vuelta"],
  ];
  for (const [re, to] of rules) if (re.test(r)) return r.replace(re, to);
  return r;
}
export function planText(lang: Lang, p: Plan, usd: (n: number) => string): string {
  if (p.do === "wait") return reasonIn(lang, p.reason);
  const verb = lang === "es" ? (p.do === "allocate" ? "Llevar" : "Traer") : p.do === "allocate" ? "Move" : "Bring back";
  const prep = lang === "es" ? (p.do === "allocate" ? "a" : "de") : p.do === "allocate" ? "to" : "from";
  return `${verb} ${usd(p.amount)} ${prep} ${p.name}. ${reasonIn(lang, p.reason)}.`;
}
