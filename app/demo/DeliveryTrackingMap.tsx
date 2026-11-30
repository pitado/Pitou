"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Clock3, Expand, Navigation, Route, X } from "lucide-react";
import { wazeDirectionsUrl } from "../../lib/navigation";
import "./delivery-map.css";
import LiveMap from "../components/LiveMap";
import { DESTINATION_POINT, LAST_STEP, STORE_POINT, courierPoint, remainingLine, type DemoStatus } from "./demoPath";

type Props = {
  orderId: number;
  status: DemoStatus;
  step: number;
  destinationLabel: string;
  children: ReactNode;
};
type Eta = { minutes: number; distanceKm: number } | null;

const statusLabels: Record<DemoStatus, string> = {
  preparing: "Aguardando saída",
  on_route: "Entrega em andamento",
  arrived: "Entregador no destino",
  delivered: "Entrega concluída",
};

/**
 * Mapa da demonstração: o mesmo LiveMap do app de verdade (mapa escuro do Pitou, moto, pino e rota em
 * verde-limão). Só os dados são de exemplo: o entregador anda por um trajeto fixo de Maringá.
 */
export default function DeliveryTrackingMap({ orderId, status, step, destinationLabel, children }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [eta, setEta] = useState<Eta>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const dragStart = useRef<number | null>(null);
  const detailsId = useId();
  const stepIndex = status === "on_route" ? Math.max(0, Math.min(LAST_STEP, step)) : status === "preparing" ? 0 : LAST_STEP;
  const courier = useMemo(() => courierPoint(status, stepIndex), [status, stepIndex]);
  const line = useMemo(() => status === "on_route" ? remainingLine(stepIndex) : null, [status, stepIndex]);
  const map = {
    courier,
    destination: DESTINATION_POINT,
    // Como na tela real do cliente: a loja só aparece enquanto o pedido está em preparo.
    store: status === "preparing" ? STORE_POINT : null,
    demoStep: status === "on_route" ? stepIndex : null,
    fallbackLine: line,
  };
  const currentEta = status === "on_route" ? eta : null;
  const waze = wazeDirectionsUrl(DESTINATION_POINT);
  const caption = statusLabels[status];

  useEffect(() => {
    if (!expanded || !dialog.current) return;
    const modal = dialog.current;
    const opener = openButton.current;
    const previous = document.body.style.overflow;
    modal.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      modal.close();
      document.body.style.overflow = previous;
      opener?.focus({ preventScroll: true });
    };
  }, [expanded]);

  useEffect(() => {
    if (!expanded || !sheet.current || !scene.current) return;
    const overlay = sheet.current;
    const root = scene.current;
    const resize = new ResizeObserver(() => root.style.setProperty("--trip-sheet-height", overlay.offsetHeight + "px"));
    resize.observe(overlay);
    return () => resize.disconnect();
  }, [expanded]);

  function closeMap() {
    setExpanded(false);
    setDetailsOpen(false);
  }

  return <>
    <section className="trip-tracking-module" aria-label="Mapa e progresso da entrega">
      <div className="trip-tracking-viewport">
        <LiveMap {...map} cooperative className="pt-map-fill" onRoute={setEta} chips={<>
          <span className="pt-map-chip trip-map-simulated"><Route size={15} aria-hidden="true" /> Trajeto simulado</span>
          <button ref={openButton} type="button" className="trip-map-expand" aria-haspopup="dialog"
            aria-label="Ampliar mapa em tela cheia" onClick={() => setExpanded(true)}>
            <Expand size={16} aria-hidden="true" /> Ampliar
          </button>
        </>} />
      </div>
      <div className="trip-tracking-progress" data-status={status}>
        <div className="trip-tracking-status" aria-live="polite"><span className="trip-tracking-led" />{caption}</div>
        {children}
      </div>
    </section>
    {expanded && createPortal(
      <dialog ref={dialog} className="trip-map-fullscreen" aria-label="Acompanhamento do trajeto em tela cheia"
        onCancel={event => { event.preventDefault(); closeMap(); }}>
        <div ref={scene} className="trip-map-scene">
          <LiveMap {...map} className="pt-map-fill" fitPadding={{ top: 120, bottom: 330, left: 60, right: 60 }} />
          <div className="trip-map-overlay">
            <div className="trip-map-overlay-head">
              <div className="trip-map-floating-head">
                <img src="/redesign/route-symbol.webp" width={42} height={42} alt="" />
                <div className="trip-map-title-copy">
                  <strong>Pedido #{orderId}</strong>
                  <span>{destinationLabel}</span>
                </div>
                <button type="button" className="trip-map-close" aria-label="Fechar mapa em tela cheia"
                  onClick={closeMap} autoFocus><X size={23} aria-hidden="true" /></button>
              </div>
              <span className="trip-map-simulation"><Route size={16} aria-hidden="true" /> Simulação</span>
            </div>
            <div ref={sheet} className="trip-map-overlay-sheet">
              <section className="trip-map-bottom-sheet" data-status={status} aria-label="Progresso e navegação">
                <div className="trip-map-sheet-grip" aria-hidden="true"
                  onPointerDown={event => {
                    dragStart.current = event.clientY;
                    event.currentTarget.setPointerCapture(event.pointerId);
                  }}
                  onPointerCancel={() => { dragStart.current = null; }}
                  onPointerUp={event => {
                    if (dragStart.current === null) return;
                    const delta = event.clientY - dragStart.current;
                    if (Math.abs(delta) > 26) setDetailsOpen(delta < 0);
                    dragStart.current = null;
                  }}>
                  <span />
                </div>
                <div className="trip-map-sheet-title" aria-live="polite"><span className="trip-tracking-led" />{caption}</div>
                {children}
                <div className="trip-map-sheet-actions">
                  <button type="button" className="trip-map-details-toggle" aria-expanded={detailsOpen} aria-controls={detailsId}
                    onClick={() => setDetailsOpen(open => !open)}>
                    {detailsOpen ? "Ocultar detalhes" : "Ver detalhes"} <ChevronDown size={17} aria-hidden="true" />
                  </button>
                  {waze && <a href={waze} target="_blank" rel="noopener noreferrer" className="trip-map-waze">
                    Abrir no Waze <Navigation size={17} aria-hidden="true" />
                  </a>}
                </div>
                <div id={detailsId} className="trip-map-details" data-open={detailsOpen} inert={!detailsOpen} aria-hidden={!detailsOpen}>
                  <div className="trip-map-details-content">
                    <dl className="trip-map-metrics">
                      <div><Clock3 size={18} aria-hidden="true" /><dt>Chegada estimada</dt><dd>{currentEta ? currentEta.minutes + " min" : "—"}</dd></div>
                      <div><Route size={18} aria-hidden="true" /><dt>Distância restante</dt><dd>{currentEta ? currentEta.distanceKm.toLocaleString("pt-BR") + " km" : "—"}</dd></div>
                    </dl>
                    {status === "on_route" && !currentEta && <p>Estimativa indisponível para este trajeto.</p>}
                    <p>Destino simulado em Maringá. Confira o endereço no Waze antes de navegar.</p>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>
      </dialog>, document.body)}
  </>;
}
