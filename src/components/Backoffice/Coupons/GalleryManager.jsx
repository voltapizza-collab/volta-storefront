import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../../../setupAxios";
import CouponDirectory from "./CouponDirectory";
import { DndContext, closestCenter } from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

const formatGalleryType = (type = "") => {
  const labels = {
    DELIVERY_FREE: "Delivery Free",
    FIXED_AMOUNT: "Importe fijo",
    SURPRISE_AMOUNT: "Cupón sorpresa",
    FIXED_PERCENT: "Porcentaje fijo",
    RANDOM_PERCENT: "Porcentaje variable",
  };

  return labels[String(type || "").toUpperCase()] || String(type || "Cupon").replaceAll("_", " ");
};

const formatPoolScope = (pool) => {
  const stores = pool?.territory?.storeIds || [];
  const zipCodes = pool?.territory?.zipCodes || [];
  if (!stores.length && !zipCodes.length) return "Todas las tiendas y códigos postales";

  return [
    stores.length ? `${stores.length} tienda${stores.length === 1 ? "" : "s"}` : "",
    zipCodes.length ? `${zipCodes.length} CP` : "",
  ].filter(Boolean).join(" - ");
};

const galleryPoolId = (pool) => `${pool.type}:${pool.key}:${pool.gameId || ""}`;

function SortableGalleryPool({ id, children }) {
  const {
    setNodeRef,
    transform,
    transition,
    attributes,
    listeners,
    isDragging,
  } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div ref={setNodeRef} style={style} className={isDragging ? "is-dragging" : ""} {...attributes}>
      {children(listeners)}
    </div>
  );
}

export default function GalleryManager({ partnerId }) {
  const [message, setMessage] = useState("");
  const [report, setReport] = useState(null);
  const [period, setPeriod] = useState("week");
  const [pool, setPool] = useState(null);
  const [failed, setFailed] = useState(false);
  const [galleryPools, setGalleryPools] = useState([]);
  const [galleryLoading, setGalleryLoading] = useState(true);
  const [galleryDeleting, setGalleryDeleting] = useState("");
  const [galleryOrdering, setGalleryOrdering] = useState(false);
  const galleryPoolIds = useMemo(() => galleryPools.map(galleryPoolId), [galleryPools]);

  const loadGalleryPools = useCallback(async () => {
    if (!partnerId) return;

    try {
      setGalleryLoading(true);
      setFailed(false);
      const [{ data }, metrics] = await Promise.all([
        api.get("/api/coupons/gallery-pools?partnerId=" + partnerId),
        api.get("/api/coupons/performance?section=gallery&partnerId=" + partnerId, { timeout: 15000 }).catch(() => null),
      ]);
      setReport(metrics?.data?.report || null);
      setGalleryPools(Array.isArray(data?.cards) ? data.cards : []);
    } catch (requestError) {
      setFailed(true);
    } finally {
      setGalleryLoading(false);
    }
  }, [partnerId]);

  const persistGalleryOrder = async (nextPools) => {
    if (!partnerId) return;

    try {
      setGalleryOrdering(true);
      await api.put("/api/coupons/gallery-pools/order", {
        partnerId,
        items: nextPools.map((pool, index) => ({
          type: pool.type,
          key: pool.key,
          gameId: pool.gameId || null,
          galleryOrder: index,
        })),
      });
    } catch (requestError) {
      console.error("Error saving gallery coupon order", requestError);
      setMessage("No se pudo guardar el orden de CouponGallery.");
      await loadGalleryPools();
    } finally {
      setGalleryOrdering(false);
    }
  };

  const handleGalleryDragEnd = async ({ active, over }) => {
    if (!over || active.id === over.id) return;

    const oldIndex = galleryPoolIds.indexOf(active.id);
    const newIndex = galleryPoolIds.indexOf(over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const nextPools = arrayMove(galleryPools, oldIndex, newIndex);
    setGalleryPools(nextPools);
    await persistGalleryOrder(nextPools);
  };

  const deleteGalleryPool = async (pool) => {
    if (!pool?.type || !pool?.key) return;
    const confirmed = window.confirm(`Retirar de Coupon Gallery los cupones disponibles de "${pool.title}"?`);
    if (!confirmed) return;

    const params = new URLSearchParams({
      partnerId: String(partnerId),
      type: pool.type,
      key: pool.key,
    });

    if (pool.gameId) params.set("gameId", String(pool.gameId));

    try {
      setGalleryDeleting(`${pool.type}:${pool.key}:${pool.gameId || ""}`);
      setMessage("");
      const { data } = await api.delete(`/api/coupons/gallery-pools?${params.toString()}`);
      setMessage(`Cupones retirados de la galería: ${data?.removed || 0}.`);
      await loadGalleryPools();
    } catch (requestError) {
      console.error(requestError);
      setMessage("No se pudo retirar esa oferta de CouponGallery.");
    } finally {
      setGalleryDeleting("");
    }
  };

  useEffect(() => { loadGalleryPools(); }, [loadGalleryPools]);
  const available = galleryPools.some(row => row.remaining == null) ? "Sin límite" :
    galleryPools.reduce((sum,row) => sum + Number(row.remaining || 0), 0);
  return (
    <section className="cp-card cp-galleryManager">
      <div className="cp-galleryManagerHead">
        <div>
          <div className="cp-kicker">Coupon Gallery</div>
          <h3>Cupones publicados</h3>
          <p>Arrastra para cambiar el orden o selecciona una oferta para editar sus cupones.</p>
        </div>
        <button
          type="button"
          className="cp-pill"
          onClick={loadGalleryPools}
          disabled={galleryLoading}
        >
          {galleryLoading || galleryOrdering ? "Actualizando..." : "Actualizar"}
        </button>
      </div>

      {message && <div role="status">{message}</div>}
      {failed && <p role="alert">No se pudo actualizar la galería. Vuelve a intentarlo.</p>}
      {!failed && !report && !galleryLoading && <p role="status">No se han podido consultar las visitas y retiradas. Puedes seguir organizando la galería.</p>}
      {!failed && report && <div className="op-block">
        <div className="op-heading">
          <h4>Actividad de la galería</h4>
          <select aria-label="Periodo de la galería" value={period} onChange={event => setPeriod(event.target.value)}>
            <option value="today">Hoy</option><option value="week">Esta semana</option><option value="month">Últimos 30 días</option>
          </select>
        </div>
        <dl className="op-stats">
          <div><dt>Sesiones con visita</dt><dd>{report.periods[period].visitors}</dd></div>
          <div><dt>Cupones obtenidos</dt><dd>{report.periods[period].claims}</dd></div>
          <div><dt>Disponibles ahora</dt><dd>{available}</dd></div>
        </dl>
        <p>Las visitas cuentan sesiones con permiso de analítica desde el inicio de la medición. Los cupones obtenidos incluyen premios de juegos. Los canjes en pedidos se consultan en Seguimiento.</p>
      </div>}
      {pool && <CouponDirectory key={galleryPoolId(pool)} partnerId={partnerId} pool={pool}
        onClose={() => setPool(null)} onSaved={loadGalleryPools} />}
      {!failed && !pool && <div className="cp-galleryPoolList">
        <DndContext collisionDetection={closestCenter} onDragEnd={handleGalleryDragEnd}>
          <SortableContext items={galleryPoolIds} strategy={verticalListSortingStrategy}>
            {galleryPools.map((pool) => {
              const deleteKey = galleryPoolId(pool);
              return (
                <SortableGalleryPool key={deleteKey} id={deleteKey}>
                  {(listeners) => (
                    <article className="cp-galleryPoolRow">
                      <button
                        type="button"
                        className="cp-galleryDragHandle"
                        aria-label={`Mover ${pool.title}`}
                        disabled={galleryOrdering}
                        {...listeners}
                      >
                        <span />
                        <span />
                        <span />
                      </button>
                      <div className="cp-galleryPoolMain">
                        <strong>{pool.title}</strong>
                        <span>{formatGalleryType(pool.type)} - {formatPoolScope(pool)}</span>
                        <small>Código de ejemplo: {pool.sampleCode || "sin codigo"}</small>
                      </div>
                      <div className="cp-galleryPoolMeta">
                        <b>{pool.remaining == null ? "Sin límite" : pool.remaining}</b>
                        <span>disponibles</span>
                      </div>
                      <div className="op-poolActions">
                      <button type="button" className="cp-pill" onClick={() => setPool(pool)}>Editar</button>
                      <button
                        type="button"
                        className="cp-dangerBtn"
                        onClick={() => deleteGalleryPool(pool)}
                        disabled={galleryDeleting === deleteKey || galleryOrdering}
                      >
                        {galleryDeleting === deleteKey ? "Retirando..." : "Eliminar"}
                      </button>
                      </div>
                    </article>
                  )}
                </SortableGalleryPool>
              );
            })}
          </SortableContext>
        </DndContext>

        {!galleryLoading && !failed && !pool && !galleryPools.length && (
          <div className="cp-empty">Aún no hay cupones públicos activos.</div>
        )}
      </div>}
    </section>
  );
}
