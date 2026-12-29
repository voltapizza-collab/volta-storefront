import { useEffect, useState } from "react";
import { sfText, storefrontLocale } from "../../utils/storefrontLocale";
import "../../styles/IncentiveBanner.css";

// A dated campaign can start outside today's recurring window.
function startTime(offer) {
  const start = offer.windowStart;
  if (start == null || start < 0 || start >= 1440 ||
      (offer.startsAt && Date.parse(offer.startsAt) > offer.fetchedAtMs) ||
      offer.startsInMs >= 86400000) return null;
  const pad = n => String(n).padStart(2, "0");
  return pad(Math.floor(start / 60)) + ":" + pad(start % 60);
}

// Use the shop's calendar even if the customer's clock or time zone differs.
export function giftSchedule(offer, remaining = offer?.startsInMs) {
  if (!offer) return null;
  let time, day, shortDay;
  const instant = Date.parse(offer.scheduledAt);
  if (Number.isFinite(instant) && Number.isFinite(remaining)) {
    const timeZone = offer.timeZone || "Europe/Madrid";
    const clock = new Intl.DateTimeFormat("en-GB", {
      timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
      year: "numeric", month: "numeric", day: "numeric",
    });
    const parts = ms => Object.fromEntries(clock.formatToParts(ms).map(p => [p.type, p.value]));
    const date = p => Date.UTC(p.year, p.month - 1, p.day);
    const start = parts(instant);
    const days = (date(start) - date(parts(instant - remaining))) / 86400000;
    time = start.hour + ":" + start.minute;
    if (days === 1) day = shortDay = sfText("Mañana");
    if (days > 1) {
      const format = options => new Intl.DateTimeFormat(storefrontLocale, { timeZone, ...options }).format(instant);
      const label = format(days < 7 ? { weekday: "long" } : { weekday: "short", day: "numeric", month: "short" });
      day = label.charAt(0).toUpperCase() + label.slice(1);
      shortDay = days < 7 ? day : format({ day: "numeric", month: "short" });
    }
  } else {
    time = startTime(offer);
  }
  if (!time) return null;
  return {
    time, dateTime: offer.scheduledAt || time,
    title: day ? sfText("{} · Regalo a las {}", day, time) : sfText("Hoy, regalo a las {}", time),
    prefix: day ? sfText("{} · Regalo", day) : sfText("Hoy, regalo a las"),
    compact: day ? shortDay + " ·" : sfText("Hoy, regalo"),
    longLabel: day?.length > 9,
  };
}

function GiftHeadline({ schedule }) {
  const { time, dateTime, prefix, compact, longLabel } = schedule;
  const [hours, minutes] = time.split(":");
  const label = minutes === "00" ? sfText("{} h", hours) : time;
  return (
    <strong className="sf-giftHeadline" data-long={longLabel}>
      <span className="sf-giftShort">{compact} </span>
      <span className="sf-giftAt">{prefix} </span>
      <time dateTime={dateTime}>{label}</time>
    </strong>
  );
}

export function Gift({ inCart }) {
  return (
    <svg className="sf-giftArt" viewBox="0 0 64 64" aria-hidden="true">
      <path fill="#fff5a2" d="M7 9l2 5 5 2-5 2-2 5-2-5-5-2 5-2zm47-7 1.8 5L61 9l-5.2 1.7L54 16l-2-5.3L47 9l5-2zM5 42l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/>
      <g transform="rotate(-10 32 32)">
        <path d="M32 23C7 17 25-2 32 23c8-26 26-4 0 0Z" fill="none" stroke="#ff5970" strokeWidth="5" strokeLinejoin="round"/>
        <rect x="13" y="27" width="38" height="29" rx="4" fill="#ffb01c"/>
        <path fill="#ffda54" d="M13 34h27v22H17a4 4 0 0 1-4-4z"/>
        <path fill="#eb7117" d="M13 29h38v7H13z"/>
        <rect x="10" y="21" width="44" height="12" rx="3" fill="#ffdf53"/>
        <path d="M13 23h26" stroke="#fff5b0" strokeWidth="3" strokeLinecap="round"/>
        <path fill="#e62357" d="M27 33h10v23H27z"/>
        <path fill="#ff5464" d="M26 21h12v12H26z"/>
      </g>
      {inCart && <g>
        <circle cx="49" cy="47" r="13" fill="#c6ff8e" stroke="#075648" strokeWidth="2"/>
        <path d="m43 47 4 4 8-9" fill="none" stroke="#075648" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/>
      </g>}
    </svg>
  );
}

// Keep seconds local to this clock. Catalog prices refresh on their own cadence.
function IncentiveClock({ deadline }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  const digits = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(n => String(n).padStart(2, "0")).join(":");
  return (
    <span className="sf-giftClock" data-urgent={seconds <= 300} aria-live="off">
      <svg width="13" height="15" viewBox="0 0 16 20" aria-hidden="true">
        <path fill="#ff7944" d="M7 0c1 6-7 7-6 14 1 4 4 6 7 6s7-2 7-8c0-2-1-5-3-7 0 2-1 3-2 4 1-3 0-6-3-9Z"/>
        <path fill="#ffef80" d="M8 9c0 3-4 4-4 7 0 5 8 5 8-1 0-2-2-4-4-6Z"/>
      </svg>
      {sfText("Fin en {}", digits)}
    </span>
  );
}

export function GiftGuideButton({ placement, onOpen }) {
  return (
    <button type="button" className={"sf-giftBanner sf-catalogIncentive--" + placement}
      data-phase="guide" aria-haspopup="dialog" onClick={onOpen}>
      <Gift />
      <strong className="sf-giftQuestion">{sfText("¿Cómo funcionan los regalos?")}</strong>
      <svg className="sf-giftArrow" width="16" height="18" viewBox="0 0 16 18" aria-hidden="true">
        <path d="m5 3 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </button>
  );
}

export default function IncentiveBanner({
  placement, headline, product, threshold, detail, upcoming, countdown,
  deadline, progress, unlocked, inCart, onOpen, schedule = giftSchedule(upcoming),
}) {
  const percent = Math.min(99, Math.max(0, Math.floor(progress * 100)));
  const phase = upcoming ? "soon" : unlocked ? "won" : "active";
  const title = schedule?.title || headline;
  const compactHeadline = inCart ? sfText("¡En tu carrito!") : unlocked ? sfText("¡Ya es tuyo!") : headline;
  const clock = deadline != null && <IncentiveClock deadline={deadline} />;
  const track = phase === "active" && progress > 0 && (
    <span className="sf-giftTrack" aria-hidden="true">
      <span style={{width: percent + "%"}} />
    </span>
  );
  return (
    <button type="button" className={"sf-giftBanner sf-catalogIncentive--" + placement}
      aria-label={[title, !schedule && (upcoming || clock) && countdown, detail, track && percent + "%"].filter(Boolean).join(" · ")}
      data-phase={phase} aria-haspopup="dialog" onClick={onOpen}>
      <Gift inCart={inCart} />
      {placement === "mobile" ? (
        <span className="sf-giftCompact">
          {schedule ? <GiftHeadline schedule={schedule} /> : clock || <strong>{compactHeadline}</strong>}
          <span className="sf-giftProduct">{product}</span>
          {clock && (track || unlocked) ? <strong>{compactHeadline}</strong>
            : !track && !unlocked && <span>{sfText("Gratis desde {}", threshold)}</span>}
          {track}
        </span>
      ) : (
        <span className="sf-giftCopy">
          <span className="sf-giftLead">
            {schedule ? <GiftHeadline schedule={schedule} /> : <strong>{headline}</strong>}
            {upcoming && !schedule && <span className="sf-giftTime">
              <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
                <circle cx="8" cy="8" r="6.5"/><path d="M8 4v4l3 2"/>
              </svg>
              {countdown}
            </span>}
            {track && <span className="sf-giftPercent">{percent}%</span>}
            {clock}
          </span>
          <span className="sf-giftDetail">{detail}</span>
          {track}
        </span>
      )}
      <svg className="sf-giftArrow" width="16" height="18" viewBox="0 0 16 18" aria-hidden="true">
        <path d="m5 3 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </button>
  );
}
