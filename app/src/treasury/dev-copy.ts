import type { Lang } from "./copy";

/** Words of the developers' dashboard. It loads only there, so it does not weigh on the first page. */
const en = {
  title: "Developers", back: "Back to Upbeat",
  nav: { home: "Overview", try: "Playground", sdk: "SDK", api: "HTTP API", contract: "Contract" },
  treasury: "Treasury", example: "Public example", shortExample: "Example", mine: "Your demo", readOnly: "Read only", canMove: "Can move money",
  open: "Open a demo treasury", openWhy: "It gives you test keys and 500 test dollars, so you can pay from here.",
  home: {
    h: "Add a treasury with limits to your app", lead: "Your code asks for a payment. The contract on Stellar decides if it goes out.",
    total: "Total balance", left: "Can still go out today", stranger: "Could reach a stranger",
    ways: [
      ["try", "Playground", "Make real calls on testnet and copy the code."],
      ["sdk", "SDK", "TypeScript, in Node and in the browser."],
      ["api", "HTTP API", "Any language. You run it next to your backend."],
      ["contract", "Contract", "Read the treasury from another contract or a terminal."],
    ] as ["try" | "sdk" | "api" | "contract", string, string][],
    start: "First call", startLead: "With the SDK you need no key to read a treasury or to ask if a payment is allowed.",
    build: "What you can build with it",
    uses: [
      ["Payroll and marketplaces", "Send your bills with your own reference. The same one is not paid twice."],
      ["Wallets", "Show a treasury and let its owner sign approvals and limits in the wallet they already use."],
      ["AI agents", "Give an agent a budget it cannot break, even if someone steals its key."],
    ],
  },
  play: {
    h: "Playground", lead: "Real calls on Stellar testnet. The answer is what your code would get.",
    calls: { state: "Read the treasury", check: "Check a payment", pay: "Pay", review: "Put idle money to work", arrival: "Follow a payment abroad", activity: "List what happened" },
    who: "Who gets paid", stranger: "Someone never approved", other: "Another address", network: "Network", to: "Address", amount: "Amount in dollars", reference: "Bill number", hold: "Keep ready, in dollars", tx: "Payment to follow",
    run: "Send request", running: "Waiting for Stellar…", needs: "This call moves money, so it needs a treasury of yours.",
    response: "Response", empty: "Send a request to see the answer here.", proof: "Open the proof",
    log: "Requests", logEmpty: "What you send appears here. It is not saved.", when: "Time", call: "Call", result: "Result", took: "Took",
    busy: "Another tab is moving money in this treasury. Try again when it finishes.",
  },
  copy: "Copy", copied: "Copied",
  sdk: {
    h: "SDK", lead: "The same code this app uses. It talks to Stellar directly: there is no account to open and no server of ours.",
    install: "Install", installLead: "It installs from this page. It is not on npm yet.", browser: "Or in a page, without installing",
    read: "Read and ask first", readLead: "Neither needs a key.", pay: "Pay", payLead: "It needs the agent's key, so keep it on your server. Money that is earning comes back by itself, only what is missing.",
    owner: "What only the owner can do", ownerLead: "Approve someone, change limits, pause or withdraw. You get a transaction, the owner signs it in their wallet, and you send it. You never see that key.",
    create: "A new treasury for your user", createLead: "Your user is the owner from the first second. The agent's account pays for the setup.",
    safe: "Before you ship",
    notes: ["Testnet only, and not audited.", "Repeat a payment with the same reference if you get no answer. On other networks it is blocked forever; on Stellar, for about a day.", "The owner needs a classic Stellar account (G...) to sign what you prepare."],
  },
  api: {
    h: "HTTP API", lead: "You run it next to your backend. It holds the agent's key, never the owner's, and the contract keeps the limits even if someone takes the server.",
    start: "Start it", startLead: "The first run saves your API key in agent/.env.treasury.", call: "Call it", endpoints: "Endpoints", spec: "Download the OpenAPI file",
    body: "Body", params: "Parameters", example: "Example", required: "required", answers: "Answers",
  },
  contract: {
    h: "Contract", lead: "Everything above ends here. Anyone can read it, and nobody can replace its code.",
    treasury: "This treasury", code: "Code hash", terminal: "From a terminal", terminalLead: "Reading is free. Any account you have in the Stellar CLI works as the source.",
    rust: "From another contract", rustLead: "Download the code once and import it. Your contract can read the balance, the limits, and if a bill sent to another network was paid.",
    errors: "Why it says no", errorsLead: "The number in the network's error, and its name.", explorer: "Open in Stellar Expert",
  },
  offline: "The network did not answer. Try again in a moment.",
};
const es: typeof en = {
  title: "Developers", back: "Volver a Upbeat",
  nav: { home: "Resumen", try: "Consola", sdk: "SDK", api: "API HTTP", contract: "Contrato" },
  treasury: "Tesorería", example: "Ejemplo público", shortExample: "Ejemplo", mine: "Tu demo", readOnly: "Solo lectura", canMove: "Puede mover dinero",
  open: "Abrir una tesorería de prueba", openWhy: "Te da llaves y 500 dólares de prueba para que puedas pagar desde aquí.",
  home: {
    h: "Suma una tesorería con límites a tu app", lead: "Tu código pide un pago. El contrato en Stellar decide si sale.",
    total: "Saldo total", left: "Todavía puede salir hoy", stranger: "Podría llegar a un extraño",
    ways: [
      ["try", "Consola", "Haz llamadas reales en la red de pruebas y copia el código."],
      ["sdk", "SDK", "TypeScript, en Node y en el navegador."],
      ["api", "API HTTP", "Desde cualquier lenguaje. La corres junto a tu backend."],
      ["contract", "Contrato", "Lee la tesorería desde otro contrato o una terminal."],
    ],
    start: "Primera llamada", startLead: "Con el SDK no necesitas llave para leer una tesorería ni para preguntar si un pago está permitido.",
    build: "Qué puedes construir",
    uses: [
      ["Nóminas y marketplaces", "Manda tus facturas con tu propia referencia. La misma no se paga dos veces."],
      ["Billeteras", "Muestra una tesorería y deja que su dueño firme aprobaciones y límites en la billetera que ya usa."],
      ["Agentes de IA", "Dale a un agente un presupuesto que no puede romper, aunque le roben la llave."],
    ],
  },
  play: {
    h: "Consola", lead: "Llamadas reales en la red de pruebas de Stellar. La respuesta es la que recibiría tu código.",
    calls: { state: "Leer la tesorería", check: "Revisar un pago", pay: "Pagar", review: "Poner a rendir el dinero quieto", arrival: "Seguir un pago a otra red", activity: "Ver lo que pasó" },
    who: "Quién recibe", stranger: "Alguien que nunca se aprobó", other: "Otra dirección", network: "Red", to: "Dirección", amount: "Monto en dólares", reference: "Número de factura", hold: "Dejar listo, en dólares", tx: "Pago a seguir",
    run: "Enviar", running: "Esperando a Stellar…", needs: "Esta llamada mueve dinero, así que necesita una tesorería tuya.",
    response: "Respuesta", empty: "Envía una llamada para ver aquí la respuesta.", proof: "Abrir la prueba",
    log: "Llamadas", logEmpty: "Aquí aparece lo que envías. No se guarda.", when: "Hora", call: "Llamada", result: "Resultado", took: "Tardó",
    busy: "Otra pestaña está moviendo dinero de esta tesorería. Intenta de nuevo cuando termine.",
  },
  copy: "Copiar", copied: "Copiado",
  sdk: {
    h: "SDK", lead: "El mismo código que usa esta app. Habla directo con Stellar: no abres cuenta y no hay un servidor nuestro.",
    install: "Instalar", installLead: "Se instala desde esta página. Todavía no está en npm.", browser: "O en una página, sin instalar",
    read: "Leer y preguntar antes", readLead: "Ninguna de las dos necesita llave.", pay: "Pagar", payLead: "Necesita la llave del agente, así que guárdala en tu servidor. El dinero que está rindiendo vuelve solo, únicamente lo que falta.",
    owner: "Lo que solo puede hacer el dueño", ownerLead: "Aprobar a alguien, cambiar límites, pausar o retirar. Recibes una transacción, el dueño la firma en su billetera y tú la envías. Nunca ves esa llave.",
    create: "Una tesorería nueva para tu usuario", createLead: "Tu usuario es el dueño desde el primer segundo. La cuenta del agente paga la creación.",
    safe: "Antes de lanzar",
    notes: ["Solo funciona en la red de pruebas y no está auditado.", "Si no recibes respuesta, repite el pago con la misma referencia. En otras redes queda bloqueado para siempre; en Stellar, cerca de un día.", "El dueño necesita una cuenta clásica de Stellar (G...) para firmar lo que preparas."],
  },
  api: {
    h: "API HTTP", lead: "La corres junto a tu backend. Guarda la llave del agente, nunca la del dueño, y el contrato mantiene los límites aunque alguien tome el servidor.",
    start: "Iniciarla", startLead: "La primera vez guarda tu llave de API en agent/.env.treasury.", call: "Llamarla", endpoints: "Rutas", spec: "Descargar el archivo OpenAPI",
    body: "Cuerpo", params: "Parámetros", example: "Ejemplo", required: "obligatorio", answers: "Respuestas",
  },
  contract: {
    h: "Contrato", lead: "Todo lo anterior termina aquí. Cualquiera puede leerlo y nadie puede reemplazar su código.",
    treasury: "Esta tesorería", code: "Hash del código", terminal: "Desde una terminal", terminalLead: "Leer es gratis. Sirve cualquier cuenta que tengas en la CLI de Stellar.",
    rust: "Desde otro contrato", rustLead: "Descarga el código una vez e impórtalo. Tu contrato puede leer el saldo, los límites y si ya se pagó una factura enviada a otra red.",
    errors: "Por qué dice que no", errorsLead: "El número que trae el error de la red y su nombre.", explorer: "Abrir en Stellar Expert",
  },
  offline: "La red no respondió. Intenta de nuevo en un momento.",
};
export const DEV: Record<Lang, typeof en> = { en, es };
