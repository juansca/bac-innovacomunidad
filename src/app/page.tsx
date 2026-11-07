"use client";
import Link from "next/link";
import { useAppState } from "@/state/provider";
import { donorName, orgName, productName, todayPending } from "@/state/queries";
import { DISPATCH_STATUS, formatDate, formatLongDate, formatQty } from "@/domain/labels";
import { ROLE_NAME, can } from "@/domain/permissions";
import { Card, Empty, LinkButton, PageHeader, Stat, Tag } from "@/components/ui";

export default function HomePage() {
  const { state: s } = useAppState();
  const p = todayPending(s);

  return (
    <>
      <PageHeader
        title={`Hoy, ${formatLongDate(s.today)}`}
        subtitle={`Estás como ${s.users[s.role]} (${ROLE_NAME[s.role]}). Cambiá el rol arriba para ver qué puede hacer cada función.`}
        actions={
          <>
            {can(s.role, "registerOffer") && <LinkButton href="/ofertas/nueva">Registrar oferta</LinkButton>}
            {can(s.role, "createOrder") && <LinkButton href="/pedidos/nuevo">Registrar pedido</LinkButton>}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat title="Ofertas por decidir" value={p.undecidedOffers.length} tone={p.undecidedOffers.length ? "warning" : undefined} href="/ofertas?filtro=por-decidir" />
        <Stat title="Retiros de hoy" value={p.pickupsToday.length} detail="pendientes de registrar" href="/agenda" />
        <Stat title="Recepciones pendientes" value={p.pendingReceipts.length} tone={p.pendingReceipts.length ? "warning" : undefined} href="/deposito?vista=recepciones" />
        <Stat title="Pedidos abiertos" value={p.openOrders.length} detail="pendientes o reservados" href="/pedidos" />
        <Stat title="Despachos abiertos" value={p.openDispatches.length} detail="preparados o en camino" href="/pedidos?filtro=en-camino" />
        <Stat title="Devoluciones en revisión" value={p.returnsUnderReview.length} tone={p.returnsUnderReview.length ? "warning" : undefined} href="/deposito/devoluciones" />
        <Stat title="Lotes por vencer" value={p.expiringLots} detail="en los próximos 7 días" tone={p.expiringLots ? "warning" : undefined} href="/deposito?vista=por-vencer" />
        <Stat title="Organizaciones activas" value={s.organizations.filter((o) => o.linkStatus === "active").length} detail={`${s.organizations.filter((o) => o.linkStatus === "waiting").length} en espera`} href="/organizaciones" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Agenda de hoy" actions={<LinkButton small href="/agenda">Ver agenda</LinkButton>}>
          {p.todayRoute ? (
            <ol className="flex flex-col gap-2">
              {p.todayRoute.stops.map((st) => (
                <li key={st.id} className="flex items-start gap-3 rounded-md border border-crema-200 px-3 py-2">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-verde-900 text-sm font-bold text-white">{st.order}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {st.kind === "pickup" ? "Retiro" : "Entrega"} · {st.name}
                    </p>
                    <p className="text-sm text-tinta-500">
                      {st.window.from}–{st.window.to} h · {st.address}
                    </p>
                  </div>
                  <Tag tone={st.status === "done" ? "ok" : "neutral"}>{st.status === "done" ? "Hecha" : "Pendiente"}</Tag>
                </li>
              ))}
            </ol>
          ) : (
            <Empty>No hay ruta armada para hoy</Empty>
          )}
        </Card>

        <Card title="Ofertas que esperan decisión" actions={<LinkButton small href="/ofertas">Ver ofertas</LinkButton>}>
          {p.undecidedOffers.length ? (
            <ul className="flex flex-col gap-2">
              {p.undecidedOffers.map((o) => (
                <li key={o.id}>
                  <Link href={`/ofertas/${o.id}`} className="block rounded-md border border-crema-200 px-3 py-2 hover:border-verde-500">
                    <p className="font-semibold">
                      {formatQty(o.offeredQty, o.unit)} de {productName(s, o.productId)}
                    </p>
                    <p className="text-sm text-tinta-500">
                      {donorName(s, o.donorId)} · retiro {o.pickup.date === s.today ? "hoy" : formatDate(o.pickup.date)} {o.pickup.from}–{o.pickup.to} h
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No hay ofertas por decidir</Empty>
          )}
        </Card>

        <Card title="Despachos abiertos" actions={<LinkButton small href="/pedidos">Ver pedidos</LinkButton>}>
          {p.openDispatches.length ? (
            <ul className="flex flex-col gap-2">
              {p.openDispatches.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 rounded-md border border-crema-200 px-3 py-2">
                  <div className="min-w-0">
                    <Link href={d.orderId ? `/pedidos/${d.orderId}` : `/ofertas/${d.offerId}`} className="font-semibold hover:underline">
                      {d.id} · {orgName(s, d.organizationId)}
                    </Link>
                    <p className="text-sm text-tinta-500">{d.lines.map((l) => `${formatQty(l.qty)} ${productName(s, l.productId)}`).join(", ")}</p>
                  </div>
                  <Tag tone={DISPATCH_STATUS[d.status].tone}>{DISPATCH_STATUS[d.status].text}</Tag>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No hay despachos abiertos</Empty>
          )}
        </Card>

        <Card title="Para probar la demo">
          <p className="text-tinta-700">
            Esta es una versión navegable con datos simulados. El estado se guarda en este navegador: podés registrar retiros, reservar, despachar y confirmar entregas, y todo se refleja en el stock, la ficha de cada organización y el tablero.
          </p>
          <ul className="mt-3 list-disc pl-5 text-tinta-700">
            <li>
              Empezá por la pregunta central:{" "}
              <Link href="/organizaciones/ORG-007" className="font-semibold text-verde-900 underline">
                ¿qué recibió el Comedor Manos a la Olla?
              </Link>
            </li>
            <li>
              Recorré los casos de uso en el{" "}
              <Link href="/casos" className="font-semibold text-verde-900 underline">
                catálogo
              </Link>
              , cada uno con un botón «Probar».
            </li>
            <li>Donantes y comedores no tienen cuenta: el equipo del Banco registra por ellos. Los cuatro roles del selector son funciones internas del Banco.</li>
            <li>Si algo quedó a medias, usá «Restaurar demo» arriba para volver al estado inicial.</li>
          </ul>
        </Card>
      </div>
    </>
  );
}
