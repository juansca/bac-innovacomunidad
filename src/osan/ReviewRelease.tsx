import { useState, useRef } from "react";
import { createPortal } from "react-dom";
import type { Cube } from "./surveyCube";
import { prepareRelease } from "./releaseHtml";
import { Icon } from "./Icon";
import s from "./reviewRelease.module.css";
declare const __REVIEW_TEMPLATE__: string;

export function ReviewRelease({ db }: { db: Cube }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [copy, setCopy] = useState<ReturnType<typeof prepareRelease>>();
  const [ok, confirm] = useState(false);
  const [saved, downloaded] = useState(false);
  function open() {
    try {
      setCopy(prepareRelease(db, __REVIEW_TEMPLATE__));
    } catch {
      setCopy(undefined);
    }
    confirm(false);
    downloaded(false);
    modal.current?.showModal();
  }
  function save() {
    if (!ok || !copy) return;
    const url = URL.createObjectURL(new Blob([copy.file], { type: "text/html;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "index.html";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    downloaded(true);
    confirm(false);
  }
  return (
    <>
      <button onClick={open}>
        <Icon name="quality" />
        Revisar publicación
      </button>
      {createPortal(
        <dialog className={s.modal} ref={modal} aria-labelledby="release-title" onClose={() => setCopy(undefined)}>
          <button className={s.exit} onClick={() => modal.current?.close()} aria-label="Cerrar revisión">
            <Icon name="close" />
          </button>
          <small>OSAN · Revisión local</small>
          <h2 id="release-title">Preparar una versión pública</h2>
          {!copy ? (
            <p role="alert">La base o la plantilla no pasó los controles. La descarga está bloqueada.</p>
          ) : (
            <>
              <p>
                Este paso crea una copia sin cifrar en tu computadora. Nadie más recibe el archivo desde este
                botón.
              </p>
              <h3>Qué incluye</h3>
              <p>
                {copy.data.metrics.length} indicadores, {copy.data.pairs.length} cruces y los resultados
                disponibles de {copy.data.areas.map((a) => a.label).join(", ")}. Incluye todas las vistas, incluso
                las que ocultaste con los filtros.
              </p>
              <p>
                El mapa lleva límites públicos y etiquetas de áreas. No incluye domicilios, puntos GPS, nombres,
                claves ni respuestas individuales. Las celdas reservadas siguen ocultas.
              </p>
              <details>
                <summary>Ver todos los datos que irían en el archivo</summary>
                <pre>{copy.text}</pre>
              </details>
              <label>
                <input type="checkbox" checked={ok} onChange={(e) => confirm(e.target.checked)} />
                Revisé esta versión. Entiendo que, si la publico, cualquier visitante podrá descargar estos
                resultados.
              </label>
              <button className={s.save} disabled={!ok} onClick={save}>
                <Icon name="download" />
                OK, descargar versión agrupada
              </button>
              {saved && (
                <div role="status">
                  <h3>Descarga solicitada · Sin publicar</h3>
                  <p>
                    Abrí el archivo para comprobar el mapa. Si decidís publicarlo, cargá solo ese archivo como{" "}
                    <b>index.html</b> en el proyecto existente <b>observatorio-bac</b> del equipo InnovaComunidad.
                    El despliegue reemplazará la demo del enlace público.
                  </p>
                  <a href="https://vercel.com/drop" target="_blank" rel="noreferrer">
                    Continuar en Vercel ↗
                  </a>
                </div>
              )}
            </>
          )}
        </dialog>,
        document.body,
      )}
    </>
  );
}
