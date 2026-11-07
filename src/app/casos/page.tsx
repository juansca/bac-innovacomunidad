// Use-case catalog: one card per preloaded scenario, grouped by area, plus the 10-minute demo script.
// Standalone page (the shell hides the side navigation): can be sent to the board as a link.
import type { Metadata } from "next";
import Link from "next/link";
import { SCENARIOS } from "@/data/scenarios";
import { ROLE_NAME } from "@/domain/permissions";
import type { Role } from "@/domain/types";
import { Card, LinkButton, Notice, PageHeader, Tag } from "@/components/ui";

export const metadata: Metadata = { title: "Catálogo de casos de uso" };

// Section 01 of the proposal: the six requirements of the Bank.
const REQUIREMENT: Record<number, string> = {
  1: "Ficha integral de la organización",
  2: "Visitas y relevamientos desde el celular",
  3: "Pedidos y entregas",
  4: "Georreferenciación y mapa",
  5: "Tablero de gestión",
  6: "Gobernanza y protección",
};

interface UseCase {
  id: string;
  name: string;
  role: Role;
  problem: string;
  requirements: number[];
  steps: string[];
}

interface Group {
  id: string;
  title: string;
  intro?: string;
  cases: UseCase[];
}

const GROUPS: Group[] = [
  {
    id: "organizaciones",
    title: "Organizaciones y pedidos",
    cases: [
      {
        id: "ficha-comedor",
        name: "Saber qué recibió un comedor",
        role: "org_support",
        problem: "Hoy, para conocer la situación de un comedor, el equipo tiene que reunir su ficha, sus pedidos y sus entregas desde planillas distintas. Una sola ficha reúne qué pidió, qué se le asignó, de qué lote provino y cuánto confirmó recibir.",
        requirements: [1, 3],
        steps: [
          "Abrí la ficha del Comedor Manos a la Olla (ORG-007).",
          "En «Resumen», recorré los indicadores y la tabla «¿Qué recibió este comedor?»: fecha, origen, artículo, lo que pidió, lo asignado o despachado, el lote de origen, lo que confirmó recibir y el estado.",
          "Pasá a «Pedidos y entregas» para ver cada pedido con sus parciales y su saldo pendiente.",
          "En «Datos de la ficha» revisá identificador, tipo, referentes, domicilio, horarios, estado del vínculo y conservación. Con «Editar ficha» podés actualizarlos; cambiar el estado del vínculo exige un motivo.",
          "En «Historial» queda cada cambio con quién lo hizo, cuándo y por qué. La misma ficha se consulta desde el celular con conexión.",
        ],
      },
      {
        id: "nuevo-pedido",
        name: "Registrar el pedido de un comedor",
        role: "org_support",
        problem: "El pedido llega por teléfono o mensaje y se anota en una planilla aparte, sin saber qué hay disponible ni quedar vinculado a la ficha de la organización.",
        requirements: [3],
        steps: [
          "Desde la ficha, tocá «Nuevo pedido» (o abrí Pedidos → Nuevo).",
          "Elegí la organización y el canal por el que llegó el pedido; si hace falta, dejá una nota.",
          "Agregá líneas con producto y cantidad: el sistema muestra el stock disponible de cada artículo.",
          "Tocá «Registrar pedido». Queda «Pendiente» y aparece en la ficha de la organización.",
        ],
      },
      {
        id: "asignacion-banco",
        name: "Asignar alimento por decisión del Banco",
        role: "coordination",
        problem: "El circuito no siempre empieza con un pedido: a veces el Banco decide repartir un lote que está por vencer. Hoy esa asignación no se distingue de un pedido del comedor.",
        requirements: [3, 5],
        steps: [
          "Abrí «Nuevo pedido» con origen «Asignación del Banco».",
          "Elegí la organización destino y agregá las líneas (por ejemplo, el lote por vencer que sugiere el depósito).",
          "Tocá «Registrar asignación».",
          "En la ficha de la organización, el movimiento figura con origen «Asignación del Banco», no como pedido del comedor.",
        ],
      },
      {
        id: "entrega-parcial",
        name: "Completar un pedido con entrega parcial",
        role: "coordination",
        problem: "Cuando falta un artículo, el saldo pendiente se pierde entre planillas y nadie sabe si el comedor sigue esperando. El sistema conserva el saldo y permite completarlo con otro lote cuando llega.",
        requirements: [3],
        steps: [
          "Abrí el pedido de ORG-007: harina y aceite ya entregados, 50 kg de lentejas pendientes (estado «Entrega parcial», saldo destacado).",
          "Llegaron lentejas: tocá «Reservar 50 kg» y confirmá la reserva.",
          "Tocá «Preparar despacho» y luego «Despachar».",
          "En la tarjeta del despacho, «Marcar en camino» y después «Confirmar entrega en destino».",
          "El pedido pasa a «Completado» y la ficha del comedor muestra cada artículo con su lote de origen y lo confirmado.",
        ],
      },
      {
        id: "cancelacion",
        name: "Cancelar un pedido con motivo",
        role: "coordination",
        problem: "Si un pedido se cancela, el alimento reservado sigue apartado en la planilla y nadie recuerda quién lo canceló ni por qué.",
        requirements: [3, 6],
        steps: [
          "Abrí el pedido reservado de ORG-002.",
          "Tocá «Cancelar pedido» y escribí el motivo (obligatorio).",
          "Confirmá: las reservas se liberan y el stock disponible vuelve a subir.",
          "En «Historial» queda registrado quién canceló, cuándo y por qué.",
        ],
      },
    ],
  },
  {
    id: "oferentes",
    title: "Oferentes y ofertas",
    intro: "La gestión de donantes de alimentos y puntos de retiro integra el núcleo. No hace falta crear cuentas para donantes ni comedores.",
    cases: [
      {
        id: "ficha-oferente",
        name: "Consultar la ficha de un oferente",
        role: "org_support",
        problem: "Los contactos del donante, sus puntos de retiro y lo que aportó están en registros distintos; el seguimiento depende de la memoria de quien lo atiende.",
        requirements: [4, 3],
        steps: [
          "Abrí la ficha del oferente DON-01.",
          "Revisá contactos y puntos de retiro; tocá «Ver en el mapa» en uno de ellos.",
          "Mirá las ofertas registradas con lo retirado y lo confirmado en destino.",
          "Agregá una tarea de seguimiento y marcala como hecha.",
          "Consultá el historial de la ficha.",
        ],
      },
      {
        id: "nueva-oferta",
        name: "Registrar una oferta de alimentos",
        role: "coordination",
        problem: "La oferta llega por el canal que use el donante y se anota sin producto, cantidad ni horario normalizados. Cada oferta guarda qué, cuánto, en qué unidad, cómo se conserva y cuándo se retira.",
        requirements: [3],
        steps: [
          "En Ofertas, tocá «Registrar oferta» y elegí el oferente y el punto de retiro.",
          "Indicá producto, descripción declarada, cantidad y unidad.",
          "Cargá conservación y vencimiento si corresponde, y la ventana de retiro.",
          "En «Tipo», marcá si es una oferta puntual o una recolección habitual; anotá el canal por el que llegó y la referencia.",
          "Tocá «Registrar oferta»: queda «Por decidir».",
        ],
      },
      {
        id: "decision-oferta",
        name: "Decidir qué hacer con una oferta",
        role: "coordination",
        problem: "La decisión de aceptar un alimento, a quién va y por qué recorrido queda en la cabeza de quien atendió el llamado. El sistema sugiere destinos; la decisión la toma el Banco y queda registrada.",
        requirements: [3, 6],
        steps: [
          "Abrí la oferta de galletitas de la panificadora, todavía sin decidir.",
          "Elegí el recorrido: con almacenamiento, paso breve o directo al comedor.",
          "Para paso breve o directo, elegí las organizaciones destino y las cantidades; el sistema sugiere las activas más cercanas que pueden conservar el alimento.",
          "O bien rechazá la oferta con un motivo.",
          "Leé la nota en pantalla: «El sistema sugiere; la decisión la toma el Banco».",
        ],
      },
    ],
  },
  {
    id: "recorridos",
    title: "Los tres recorridos del alimento",
    intro: "El Banco coordina los tres. El movimiento físico determina cuándo cambia el stock: con almacenamiento, con paso breve por el galpón o directo al comedor.",
    cases: [
      {
        id: "recepcion",
        name: "Con almacenamiento: recibir e inspeccionar",
        role: "warehouse",
        problem: "Lo declarado, lo retirado y lo que entra al galpón casi nunca coinciden, y la planilla registra una sola cantidad. Solo lo aceptado queda disponible.",
        requirements: [5, 3],
        steps: [
          "Abrí la recepción del retiro de fideos: 400 kg declarados, 380 kg retirados.",
          "Cargá la cantidad recibida y la aceptada; rechazar una parte exige un motivo.",
          "Indicá ubicación en el depósito y vencimiento.",
          "Tocá «Registrar recepción y crear lote»: se abre la ficha del lote nuevo.",
          "Comprobá que solo lo aceptado figura como disponible.",
        ],
      },
      {
        id: "paso-breve",
        name: "Con paso breve: entra y sale el mismo día",
        role: "coordination",
        problem: "Frutas y verduras se reparten el mismo día, pero si se cargan como ingreso queda un saldo de depósito ficticio. El tránsito se distingue del acopio.",
        requirements: [3, 5],
        steps: [
          "Abrí la oferta de 150 kg de manzana de la feria, aceptada como paso breve a tres organizaciones, con retiro hoy.",
          "Registrá el retiro.",
          "Tocá «Registrar recepción», indicá cantidades recibidas y aceptadas en la zona de tránsito y confirmá con «Registrar ingreso y salida»: en el mismo paso se crean las salidas a cada organización.",
          "Verificá que el lote figura como «tránsito» y que el stock del depósito no cambió.",
          "Marcá en camino y confirmá cada entrega en destino.",
        ],
      },
      {
        id: "oferta-100kg",
        name: "Directo al comedor: una oferta, dos comedores",
        role: "logistics",
        problem: "Lo ofrecido no siempre coincide con lo entregado. Un donante ofrece 100 kg; el Banco retira 90 y entrega 50 a un comedor y 40 a otro. Los 10 kg que quedaron en origen no son merma ni alimento entregado.",
        requirements: [3],
        steps: [
          "Abrí la oferta de 100 kg de papa, aceptada como entrega directa a dos comedores (55/45 planificados).",
          "Registrá el retiro con 90 kg y repartilos 50/40.",
          "Aparecen dos entregas directas «En camino»; confirmá cada una en destino.",
          "Mirá la cadena de cantidades: 100 ofrecidos, 90 retirados, 10 quedaron en origen, 50 + 40 confirmados.",
          "El stock del depósito no cambió: el alimento nunca pasó por el galpón.",
        ],
      },
    ],
  },
  {
    id: "deposito",
    title: "Depósito y stock",
    cases: [
      {
        id: "reserva-fefo",
        name: "Reservar con sugerencia de vencimiento",
        role: "warehouse",
        problem: "Nadie sabe qué lote conviene sacar primero y dos personas pueden comprometer el mismo alimento. El sistema sugiere los lotes aptos más próximos a vencer e impide reservar más de lo disponible.",
        requirements: [3, 5],
        steps: [
          "Abrí el pedido pendiente de ORG-004: 100 l de leche y 30 kg de arroz.",
          "En una línea, tocá «Reservar»: el panel trae la sugerencia prellenada, con los lotes más próximos a vencer primero y la etiqueta «Vence en N d».",
          "Ajustá las cantidades por lote si hace falta y tocá «Confirmar reserva».",
          "Probá reservar más de lo disponible: el sistema lo rechaza.",
          "Repetí con la otra línea; el pedido queda «Reservado».",
        ],
      },
      {
        id: "lote-trazabilidad",
        name: "Seguir un lote de punta a punta",
        role: "warehouse",
        problem: "Para saber de dónde salió un alimento y a dónde fue hay que cruzar varias solapas a mano. El reparto conserva el lote de origen.",
        requirements: [5, 3],
        steps: [
          "Abrí el lote L-0001 (harina).",
          "En «De dónde vino»: oferente, oferta, retiro, recepción e inspección.",
          "Revisá el stock físico, reservado y disponible, y las reservas activas.",
          "En «A dónde fue»: despachos por organización con las cantidades confirmadas.",
          "Consultá el historial del lote.",
        ],
      },
      {
        id: "lote-por-vencer",
        name: "Ver los lotes por vencer",
        role: "coordination",
        problem: "Los vencimientos se descubren tarde, al revisar el galpón. El sistema destaca lo que vence en 7 días o menos y sugiere asignarlo.",
        requirements: [5],
        steps: [
          "Abrí Depósito en la vista «Por vencer».",
          "Los lotes que vencen en 7 días o menos aparecen destacados.",
          "Leé la nota de sugerencia.",
          "Usá el enlace para iniciar una asignación del Banco con ese lote.",
        ],
      },
      {
        id: "devolucion-revision",
        name: "Revisar una devolución",
        role: "warehouse",
        problem: "Lo que vuelve del comedor se guarda sin revisar o se descarta sin registro. Una devolución requiere revisión antes de volver a estar disponible.",
        requirements: [3, 5],
        steps: [
          "Abrí Depósito → Devoluciones: hay 8 kg de pollo pendientes de revisión.",
          "Cargá la cantidad apta y una nota.",
          "Confirmá: la cantidad apta vuelve al lote.",
          "El resto queda registrado como descarte (merma), con quién lo decidió y cuándo.",
        ],
      },
    ],
  },
  {
    id: "logistica",
    title: "Logística",
    cases: [
      {
        id: "despacho-hoy",
        name: "Despachar y confirmar una entrega",
        role: "logistics",
        problem: "Lo despachado y lo que el comedor dice haber recibido se anotan en lugares distintos y las diferencias no se explican. El sistema distingue cantidades despachadas y confirmadas.",
        requirements: [3],
        steps: [
          "Abrí el pedido de ORG-007 con un despacho «Preparado» para hoy.",
          "Tocá «Marcar en camino».",
          "Tocá «Confirmar entrega en destino» y cargá, por línea, la cantidad recibida frente a la esperada.",
          "Si hay diferencia, el sistema exige una observación.",
          "La diferencia queda visible en la ficha del comedor y en el tablero.",
        ],
      },
      {
        id: "cambio-destino",
        name: "Cambiar el destino de un despacho",
        role: "coordination",
        problem: "Si un comedor no puede recibir, el alimento se desvía a otro y la planilla del primero queda como si hubiera recibido. Si una operación cambia de destino, queda quién intervino, cuándo y por qué.",
        requirements: [3, 6],
        steps: [
          "Abrí el pedido de ORG-009 con un despacho preparado.",
          "En la tarjeta del despacho, tocá «Cambiar destino».",
          "Elegí otra organización activa y escribí el motivo.",
          "El pedido original conserva su saldo pendiente.",
          "La ficha de la nueva organización muestra «Cambio de destino desde…» y el historial registra el cambio.",
        ],
      },
      {
        id: "agenda-dia",
        name: "Armar la agenda logística del día",
        role: "logistics",
        problem: "Retiros y entregas del día se coordinan por mensajes sueltos. La agenda reúne dirección, ventana horaria, vehículo, responsable y orden de paradas que arma el equipo.",
        requirements: [4],
        steps: [
          "Abrí la agenda de hoy: vehículo, responsable y paradas ordenadas (retiros y entregas, con horario y dirección).",
          "Mové una parada hacia arriba o hacia abajo.",
          "Marcá una parada como hecha.",
          "Agregá una parada desde los retiros o despachos pendientes.",
          "Exportá el itinerario en CSV. No hay optimización de rutas ni GPS: se cotizan por separado.",
        ],
      },
      {
        id: "mapa",
        name: "Ver organizaciones y puntos de retiro en el mapa",
        role: "coordination",
        problem: "Las ubicaciones están incompletas y en texto libre; ubicar una organización depende de conocer el barrio. El mapa muestra lo que tiene coordenadas disponibles.",
        requirements: [4],
        steps: [
          "Abrí el mapa.",
          "Mirá las organizaciones por estado del vínculo y los puntos de retiro de los donantes.",
          "La ruta de hoy aparece dibujada en el orden que fijó el equipo.",
          "Tocá una organización o un punto de retiro para abrir su ficha.",
        ],
      },
    ],
  },
  {
    id: "seguimiento",
    title: "Seguimiento y gobernanza",
    cases: [
      {
        id: "tablero",
        name: "Consultar el tablero de gestión",
        role: "coordination",
        problem: "Para informar pendientes o diferencias hay que armar un resumen a mano cada vez. El tablero se alimenta de los mismos registros que usan depósito y logística.",
        requirements: [5],
        steps: [
          "Abrí el tablero.",
          "Recorré pedidos, entregas, diferencias, lotes, existencias, reservas y vencimientos.",
          "Aplicá filtros por período, organización o artículo.",
          "Exportá los datos en CSV.",
        ],
      },
      {
        id: "roles",
        name: "Permisos por función",
        role: "warehouse",
        problem: "Una planilla compartida la edita cualquiera y no se sabe quién tocó qué. Cada persona tiene su cuenta y ve solo lo que su función necesita.",
        requirements: [6],
        steps: [
          "La demo abre como Depósito: el menú no muestra «Historial» ni «Importación».",
          "Los botones de acciones que el rol no puede hacer desaparecen (por ejemplo, decidir una oferta).",
          "Cambiá el rol en el selector superior y mirá cómo cambia lo que se ve y lo que se puede hacer.",
          "Donantes y comedores no tienen cuentas: el equipo del Banco registra por ellos.",
        ],
      },
      {
        id: "historial",
        name: "Revisar el historial de cambios",
        role: "coordination",
        problem: "Cuando una cantidad no coincide, no hay forma de saber quién la cambió ni cuándo. Cada cambio queda con fecha, usuario, rol, acción, entidad y motivo.",
        requirements: [6],
        steps: [
          "Abrí el historial.",
          "Filtrá por entidad (por ejemplo, un pedido o un lote) y por usuario.",
          "Buscá un texto en los motivos.",
          "Leé el detalle y el motivo de cada entrada: cancelaciones, cambios de destino, rechazos y devoluciones siempre llevan motivo.",
        ],
      },
    ],
  },
  {
    id: "datos",
    title: "Datos y migración",
    intro: "Las planillas crecieron en varias solapas, con registros sin identificador común, respuestas no estandarizadas y ubicaciones incompletas. La migración conserva los originales e identifica la fuente de cada registro.",
    cases: [
      {
        id: "importacion",
        name: "Importación de ensayo desde planillas",
        role: "coordination",
        problem: "Pasar las planillas a mano repite errores y duplica organizaciones. La importación de ensayo devuelve qué revisar antes de la carga final; no une dos organizaciones por mera similitud de nombre.",
        requirements: [1, 6],
        steps: [
          "Abrí Importación.",
          "Cargá la planilla de muestra, con sus desprolijidades.",
          "Revisá la devolución: duplicados dudosos, campos faltantes y ubicaciones sin confirmar.",
          "Comprobá que dos organizaciones con nombres parecidos no se unen solas: lo decide el Banco.",
          "Cada registro importado conserva su fuente.",
        ],
      },
    ],
  },
];

const SCRIPT: { minute: string; title: string; open: { id: string; text: string }[]; say: string; show: string }[] = [
  {
    minute: "0:00",
    title: "¿Qué recibió este comedor?",
    open: [{ id: "ficha-comedor", text: "Ficha del Comedor Manos a la Olla" }],
    say: "Hoy, para responder, el equipo cruza la ficha con los pedidos y las entregas de distintas planillas. Acá una ficha reúne lo que el comedor pidió, qué lote le asignó el Banco y cuánto confirmó haber recibido.",
    show: "La tabla «¿Qué recibió este comedor?» en «Resumen»; después, la solapa «Pedidos y entregas» con un parcial y su saldo.",
  },
  {
    minute: "1:30",
    title: "Una oferta, dos comedores",
    open: [{ id: "oferta-100kg", text: "Oferta de 100 kg de papa" }],
    say: "Lo ofrecido no siempre coincide con lo entregado. El Banco coordina aunque el alimento no pase por el galpón: 100 ofrecidos, 90 retirados, 50 + 40 confirmados. Los 10 kg que quedaron en origen no cuentan como merma ni como alimento entregado.",
    show: "Registrar el retiro con 90 kg, repartir 50/40, confirmar las dos entregas y leer la cadena de cantidades.",
  },
  {
    minute: "3:00",
    title: "Con almacenamiento: recepción y reserva",
    open: [
      { id: "recepcion", text: "Recepción de fideos" },
      { id: "reserva-fefo", text: "Reserva con sugerencia FEFO" },
    ],
    say: "Solo lo aceptado queda disponible. La reserva aparta cantidad y la salida física se registra al despachar. El sistema sugiere usar primero los lotes aptos más próximos a vencer e impide reservar más de lo disponible; la decisión permanece en el Banco.",
    show: "Aceptar menos de lo recibido con un motivo y ver el lote creado. Luego el panel de reserva con la sugerencia prellenada y el rechazo al superar lo disponible.",
  },
  {
    minute: "4:30",
    title: "Paso breve por el galpón",
    open: [{ id: "paso-breve", text: "Manzanas de la feria" }],
    say: "Frutas y verduras que se distribuyen el mismo día: se registran la entrada y la salida vinculadas. El tránsito se distingue del acopio y no queda un saldo de depósito ficticio.",
    show: "La recepción en la zona de tránsito que crea las salidas a tres organizaciones; el stock del depósito no cambia.",
  },
  {
    minute: "5:30",
    title: "Devolución y diferencias",
    open: [
      { id: "devolucion-revision", text: "Devolución de pollo" },
      { id: "despacho-hoy", text: "Confirmar una entrega con diferencia" },
    ],
    say: "Una devolución requiere revisión antes de volver a estar disponible. Si lo recibido no coincide con lo despachado, la diferencia exige una observación y queda a la vista.",
    show: "Cargar la cantidad apta (el resto queda como merma). Si hay tiempo, confirmar la entrega de hoy con una cantidad distinta.",
  },
  {
    minute: "6:30",
    title: "Agenda y mapa",
    open: [
      { id: "agenda-dia", text: "Agenda del día" },
      { id: "mapa", text: "Mapa" },
    ],
    say: "La agenda reúne dirección, ventana horaria, vehículo, responsable y orden de paradas. El equipo arma el itinerario y lo exporta. No incluye optimización de rutas ni GPS.",
    show: "Reordenar una parada, exportar el CSV y ver la misma ruta dibujada en el mapa junto a organizaciones y puntos de retiro.",
  },
  {
    minute: "7:30",
    title: "Tablero de gestión",
    open: [{ id: "tablero", text: "Tablero" }],
    say: "Pedidos, entregas, diferencias, lotes, existencias, reservas y vencimientos salen de los mismos registros que usa el equipo todos los días, con filtros y exportación.",
    show: "Un filtro por organización y la exportación en CSV.",
  },
  {
    minute: "8:30",
    title: "Roles e historial",
    open: [
      { id: "roles", text: "Entrar como Depósito" },
      { id: "historial", text: "Historial de cambios" },
    ],
    say: "Cuentas individuales, permisos por función e historial de cambios. Donantes y comedores no necesitan cuentas. Si una operación cambia de destino, se cancela o vuelve al depósito, queda quién intervino, cuándo y por qué.",
    show: "El menú recortado y los botones que desaparecen al cambiar de rol; una fila del historial con su motivo.",
  },
  {
    minute: "9:30",
    title: "Cierre: próximas etapas y dos decisiones",
    open: [],
    say: "Lo que vieron es el núcleo del contrato de USD 20.000, en cuatro meses. Visitas sin conexión, relevamientos sociales y nutricionales y el observatorio son ampliaciones con financiamiento propio; el núcleo no depende de ellas. Las dos decisiones del Banco: validar los tres recorridos y designar un referente para acordar el inicio; y definir si acompaña la preparación de FID, COLANSA o ambas.",
    show: "La página «Próximas etapas», con la tabla de financiamiento al pie.",
  },
];

const TOC = [...GROUPS.map((g) => ({ href: `#${g.id}`, text: g.title })), { href: "#proximas-etapas", text: "Próximas etapas" }, { href: "#guion", text: "Guion de demo" }];

export default function UseCasesPage() {
  // Each case must map to a preloaded scenario; fail loudly at render time if someone renames one.
  const known = new Set(SCENARIOS.map((sc) => sc.id));
  const unknown = GROUPS.flatMap((g) => g.cases).filter((c) => !known.has(c.id));
  if (unknown.length) throw new Error(`Use cases without scenario: ${unknown.map((c) => c.id).join(", ")}`);

  const total = GROUPS.reduce((n, g) => n + g.cases.length, 0);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        back={{ href: "/", text: "Volver a la demo" }}
        title="Catálogo de casos de uso"
        subtitle="Lo que el equipo del Banco haría en la plataforma cada día, caso por caso. Cada uno tiene un botón «Probar» que abre la demo en un escenario ya preparado; al tocarlo, la demo se reinicia en ese escenario."
      />

      <Notice tone="progress" title="Alcance de este catálogo">
        Los {total} casos corresponden al núcleo del contrato (USD 20.000, cuatro meses). Las ampliaciones aparecen solo al final, en «Próximas etapas», y no están construidas.
      </Notice>

      <nav aria-label="Contenido" className="my-5 rounded-lg border border-crema-200 bg-white p-4">
        <p className="mb-2 text-sm font-semibold text-tinta-500">Contenido</p>
        <ul className="flex flex-wrap gap-x-4 gap-y-2">
          {TOC.map((t) => (
            <li key={t.href}>
              <a href={t.href} className="inline-block py-2 text-[15px] font-semibold text-verde-900 underline-offset-4 hover:underline">
                {t.text}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {GROUPS.map((g) => (
        <section key={g.id} id={g.id} className="mb-8 scroll-mt-20">
          <h2 className="text-xl font-bold text-verde-950 sm:text-2xl">{g.title}</h2>
          {g.intro && <p className="mt-1 max-w-3xl text-tinta-700">{g.intro}</p>}
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            {g.cases.map((c) => (
              <Card key={c.id} className="flex flex-col">
                <h3 className="text-lg font-bold text-verde-900">{c.name}</h3>
                <p className="mt-1 text-sm text-tinta-500">
                  Quién lo hace: <span className="font-semibold text-tinta-700">{ROLE_NAME[c.role]}</span>
                </p>
                <dl className="mt-3 flex flex-1 flex-col gap-3 text-[15px]">
                  <div>
                    <dt className="text-sm font-semibold text-tinta-500">Qué problema de hoy resuelve</dt>
                    <dd className="mt-0.5 text-tinta-700">{c.problem}</dd>
                  </div>
                  <div>
                    <dt className="text-sm font-semibold text-tinta-500">Requerimiento del Banco al que responde</dt>
                    <dd className="mt-1 flex flex-wrap gap-1.5">
                      {c.requirements.map((n) => (
                        <Tag key={n} tone="ok" className="whitespace-normal!">
                          {n} · {REQUIREMENT[n]}
                        </Tag>
                      ))}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm font-semibold text-tinta-500">Pasos</dt>
                    <dd className="mt-1">
                      <ol className="list-decimal space-y-1 pl-5 text-tinta-700">
                        {c.steps.map((st) => (
                          <li key={st}>{st}</li>
                        ))}
                      </ol>
                    </dd>
                  </div>
                </dl>
                <div className="mt-4">
                  <LinkButton href={`/demo/${c.id}`} variant="primary">
                    Probar
                  </LinkButton>
                </div>
              </Card>
            ))}
          </div>
        </section>
      ))}

      <section id="proximas-etapas" className="mb-8 scroll-mt-20">
        <h2 className="text-xl font-bold text-verde-950 sm:text-2xl">Próximas etapas (no incluidas en el núcleo)</h2>
        <Card className="mt-3 border-dashed">
          <p className="text-tinta-700">
            Estas capacidades <strong>no están construidas</strong> en este prototipo ni forman parte del contrato de USD 20.000. Se enumeran para que nadie suponga que están incluidas:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-tinta-700">
            <li>Visitas y relevamientos desde el celular, incluso sin conexión.</li>
            <li>Datos sociales, territoriales y nutricionales de la ficha.</li>
            <li>Observatorio territorial y escenarios SARA; alertas y respuesta territorial.</li>
            <li>Voluntariado y horas; donaciones económicas, campañas y agradecimientos.</li>
            <li>Intercambio automático con la Red y otros ítems cotizados por separado.</li>
          </ul>
          <div className="mt-4">
            <LinkButton href="/proximas-etapas">Ver próximas etapas y vías de financiamiento</LinkButton>
          </div>
        </Card>
      </section>

      <section id="guion" className="mb-8 scroll-mt-20">
        <h2 className="text-xl font-bold text-verde-950 sm:text-2xl">Guion de demo (10 minutos)</h2>
        <p className="mt-1 max-w-3xl text-tinta-700">Para quien presenta. Cada paso indica qué abrir, qué decir y qué mostrar. Los enlaces reinician la demo en el escenario correspondiente.</p>
        <ol className="mt-3 flex flex-col gap-3">
          {SCRIPT.map((step, i) => (
            <li key={step.minute} className="rounded-lg border border-crema-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="rounded bg-verde-900 px-2 py-0.5 text-sm font-bold tabular-nums text-white">{step.minute}</span>
                <h3 className="text-lg font-bold text-verde-900">
                  {i + 1}. {step.title}
                </h3>
              </div>
              <dl className="mt-3 grid gap-3 text-[15px] sm:grid-cols-[auto_1fr] sm:gap-x-6">
                <dt className="text-sm font-semibold text-tinta-500">Abrir</dt>
                <dd className="flex flex-wrap gap-2">
                  {step.open.length ? (
                    step.open.map((o) => (
                      <Link key={o.id} href={`/demo/${o.id}`} className="font-semibold text-verde-900 underline underline-offset-4">
                        {o.text}
                      </Link>
                    ))
                  ) : (
                    <Link href="/proximas-etapas" className="font-semibold text-verde-900 underline underline-offset-4">
                      Próximas etapas
                    </Link>
                  )}
                </dd>
                <dt className="text-sm font-semibold text-tinta-500">Decir</dt>
                <dd className="text-tinta-700">{step.say}</dd>
                <dt className="text-sm font-semibold text-tinta-500">Mostrar</dt>
                <dd className="text-tinta-700">{step.show}</dd>
              </dl>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
