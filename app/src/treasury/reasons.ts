/** What the agent and the API say, which is written in English, in Spanish. A test checks that none is missing. */
export function reasonIn(lang: "en" | "es", r: string): string {
  if (lang === "en") return r;
  const rules: [RegExp, string][] = [
    [/^Best allowed rate: (.+) at (.+)$/, "La mejor tasa permitida: $1 al $2"],
    [/^(.+) pays (.+%) and (.+) (\d.+%)$/, "$1 paga $2 y $3, $4"],
    [/^(.+) is no longer allowed$/, "$1 ya no está permitido"],
    [/^(.+) is closed or nearly out of cash$/, "$1 está cerrado o casi sin fondos disponibles"],
    [/^Only the (.+) kept available is left$/, "Solo queda lo que siempre se mantiene listo ($1)"],
    [/^The limit of (.+) for this period is used up$/, "Ya se usó el límite de $1 de este periodo"],
    [/^No allowed place pays.*$/, "Ningún lugar permitido paga y deja sacar dinero ahora"],
    [/^Paused by the owner$/, "En pausa por orden del dueño"],
    [/^Owner brings it back$/, "El dueño lo trae de vuelta"],
    [/^What is left of the daily limit is kept for payments$/, "Lo que queda del límite diario se guarda para pagos"],
    [/^Bill (.+) from (.+) needs it$/, "Lo necesita la factura $1 de $2"],
    [/^Bill (.+) from (.+)$/, "Factura $1 de $2"],
    [/^The owner never approved that recipient$/, "El dueño nunca aprobó a ese destinatario"],
    [/^The supplier has not signed that bill$/, "El proveedor no ha firmado esa factura"],
    [/^That signature is not of this bill$/, "Esa firma no es de esta factura"],
    [/^No signed bill took it$/, "Ninguna factura firmada lo usó"],
    [/^Bill (.+), signed by the supplier$/, "Factura $1, firmada por el proveedor"],
    [
      /^Suppliers on Stellar cannot sign for this treasury yet\. Turning the lock off and on adds it$/,
      "Los proveedores de Stellar todavía no pueden firmar para esta tesorería. Apagar y encender el candado lo agrega",
    ],
    [/^The last day to pay that bill went by$/, "Ya pasó el último día para pagar esa factura"],
    [
      /^This treasury only pays signed bills\. Turn that off in its rules first$/,
      "Esta tesorería solo paga facturas firmadas. Primero apágalo en sus reglas",
    ],
    [/^A signed bill needs .+$/, "A la factura firmada le falta la firma o su último día"],
    [/^It is for (\d+)-(\d+)-(\d+), so it waits until that day$/, "Es para el $3/$2/$1, así que espera hasta ese día"],
    [/^The owner switched (.+) off$/, "El dueño apagó a $1"],
    [/^(\S+) is over the limit of (\S+) for one payment$/, "$1 supera el límite de $2 por pago"],
    [/^(\S+) is over the whole daily limit of (\S+)$/, "$1 supera todo el límite diario de $2"],
    [/^Delivery costs (\S+) now and the limit is (\S+)$/, "La entrega cuesta $1 ahora y tu límite es $2"],
    [/^Delivery costs (\S+), more than the payment itself$/, "La entrega cuesta $1, más que el propio pago"],
    [
      /^Only (\S+) of the daily limit is left\. It goes out when the limit resets$/,
      "Solo quedan $1 del límite diario. Sale cuando el límite se renueve",
    ],
    [
      /^(\S+) is missing, counting the (\S+) that must stay ready$/,
      "Faltan $1, contando los $2 que siempre quedan listos",
    ],
    [/^There is no fresh price for the dollar$/, "No hay un precio reciente del dólar"],
    [/^The dollar is worth (\S+), below the floor of (\S+)$/, "El dólar vale $1, por debajo de tu mínimo de $2"],
    [/^Another agent works for this treasury now$/, "Ahora trabaja otro agente en esta tesorería"],
    [/^Bill (.+) is already paid$/, "La factura $1 ya está pagada"],
    [
      /^That account does not accept the treasury's dollar yet$/,
      "Esa cuenta todavía no acepta el dólar de la tesorería",
    ],
    [/^This key was revoked$/, "Esta llave fue revocada"],
    [/^This key has expired$/, "Esta llave ya venció"],
    [/^This key is paused$/, "Esta llave está en pausa"],
    [/^This key may not read$/, "Esta llave no tiene permiso para leer"],
    [/^This key may not check$/, "Esta llave no tiene permiso para revisar pagos"],
    [/^This key may not pay$/, "Esta llave no tiene permiso para pagar"],
    [/^This key may not review$/, "Esta llave no tiene permiso para poner dinero a rendir"],
    [/^This key may not prepare$/, "Esta llave no tiene permiso para preparar lo que firma el dueño"],
    [/^This key may make (\d+) calls a minute$/, "Esta llave puede hacer $1 llamadas por minuto"],
    [/^Payments to (\S+) are off in this project$/, "Los pagos hacia $1 están apagados en este proyecto"],
    [/^This key may not pay on (\S+)$/, "Esta llave no puede pagar en $1"],
    [
      /^(\S+) is over the (\S+) that this key may pay at once$/,
      "$1 supera los $2 que esta llave puede pagar de una vez",
    ],
    [/^(\S+) is over the (\S+) that (\S+) may pay at once$/, "$1 supera el máximo de $2 por pago hacia $3"],
    [/^Only (\S+) of the (\S+) a day of this key is left$/, "A esta llave le quedan $1 de sus $2 al día"],
    [/^Only (\S+) of the (\S+) a day of (\S+) is left$/, "Quedan $1 de los $2 al día hacia $3"],
    [
      /^This bill was sent before and the answer never came\. .+$/,
      "Esta factura ya se envió y la respuesta nunca llegó. Búscala en la actividad. Si no se pagó, mándala con otro número",
    ],
    [
      /^There is no agent key here for that treasury: it can only be read$/,
      "Aquí no está la llave del agente de esa tesorería: solo se puede leer",
    ],
    [/^This key belongs to another project$/, "Esta llave es de otro proyecto"],
    [/^Send your API key as: Authorization: Bearer KEY$/, "Falta la llave de API, o no es correcta"],
    [
      /^Another tab is moving this money\. Try again when it finishes$/,
      "Otra pestaña está moviendo este dinero. Intenta de nuevo cuando termine",
    ],
    [/^"to" is not an address on (.+)$/, "Esa dirección no es de $1"],
    [/^amount must be .+$/, "El monto tiene que ser un número mayor que 0"],
    [/^reference must be .+$/, "Falta el número de la factura, o es demasiado largo"],
    [/^(.+) takes up to 6 decimals$/, "$1 acepta hasta 6 decimales"],
    [/^That is not a transaction of Stellar$/, "Ese no es el código de un pago de Stellar"],
    [/^The operation failed on the network$/, "La red no aceptó la operación"],
    [
      /^The network did not take it\. Try again in a moment\.$/,
      "La red no la recibió. Intenta de nuevo en un momento.",
    ],
    [
      /^The network did not take it\. The signature is not from the right account\.$/,
      "La red no la recibió. La firma no es de la cuenta correcta.",
    ],
    [
      /^The network did not take it\. It took too long to be signed\. Do it again\.$/,
      "La red no la recibió. Pasó mucho tiempo antes de firmarla. Hazlo otra vez.",
    ],
    [
      /^The network did not take it\. The account has no money for the network's fee\.$/,
      "La red no la recibió. La cuenta no tiene con qué pagar la comisión de la red.",
    ],
    [
      /^The network did not take it\. One signature is not enough: another person has to approve it\.$/,
      "Una firma no alcanza: otra persona tiene que aprobarlo.",
    ],
    [
      /^The network did not take it\. The signature is not from the right account, or one is not enough\.$/,
      "La red no lo aceptó. La firma no es de la cuenta correcta, o una no alcanza.",
    ],
    [
      /^Do not sign this\. It says one person, and it leaves somebody else in\.$/,
      "No firmes esto. Dice una sola persona, y deja a alguien más adentro.",
    ],
    [
      /^You stopped waiting\. Until it expires, that order still works if they sign it\.$/,
      "Dejaste de esperar. Hasta que venza, esa orden todavía sirve si la firman.",
    ],
    [
      /^The second person did not approve it in time, so nothing changed\.$/,
      "La segunda persona no lo aprobó a tiempo, así que nada cambió.",
    ],
    [/^The same person cannot approve their own order$/, "La misma persona no puede aprobar su propia orden"],
    [
      /^The network does not see that account yet\. Try again in a moment\.$/,
      "La red todavía no ve esa cuenta. Intenta de nuevo en un momento.",
    ],
    [/^The network did not answer\. Try again in a moment\.$/, "La red no respondió. Intenta de nuevo en un momento."],
    [/^The network is busy\. Try again in a moment\.$/, "La red está ocupada. Intenta de nuevo en un momento."],
    [
      /^It was sent, but the network has not answered\. .+$/,
      "Se envió, pero la red no ha respondido. Envía lo mismo otra vez: si ya se pagó, no se paga de nuevo",
    ],
  ];
  for (const [re, to] of rules) if (re.test(r)) return r.replace(re, to);
  return r;
}
