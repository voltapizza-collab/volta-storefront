import { StrictMode } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import BackofficeNotifications from "./BackofficeNotifications";
import api from "../../../setupAxios";
import { NOTIFICATIONS_REFRESH_MS } from "./useBackofficeNotifications";
import { BACKOFFICE_LANGUAGES, createBackofficeTranslator } from "../../../constants/i18n";
import { NOTIFICATION_TRANSLATIONS } from "../../../constants/notificationTranslations";
import { notificationFromSmsBalance, localizeNotification } from "./notificationContent";

jest.mock("../../../setupAxios", () => ({ get: jest.fn() }));
const sms = (remaining = 10) => ({
  id: "sms-balance", revision: remaining === 0 ? "critical" : remaining <= 10 ? "urgent" : "warning",
  severity: remaining === 0 ? "critical" : remaining <= 10 ? "urgent" : "warning", category: "sms",
  requiresAction: true, remaining, title: remaining ? `Te quedan ${remaining} mensajes` : "Te has quedado sin mensajes",
  message: "Recarga para seguir enviando mensajes.", action: { label: "Recargar ahora", target: "sms-credits" },
});
const news = { id: "release-one", revision: 1, severity: "info", category: "improvement", requiresAction: false,
  title: "Una mejora de Volta", message: "Ahora tienes avisos al entrar.", publishedAt: "2026-09-12T00:00:00Z" };
const respond = (notifications) => api.get.mockResolvedValue({ data: { ok: true, notifications } });
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const tick = async () => { await act(async () => { jest.advanceTimersByTime(NOTIFICATIONS_REFRESH_MS); }); };
const dialog = () => screen.queryByRole("dialog");

beforeEach(() => {
  jest.useFakeTimers(); localStorage.clear(); api.get.mockReset();
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

test("opens centrally on entry, uses the existing SMS destination, and keeps the unresolved count", async () => {
  respond([sms(), news]);
  const onNavigate = jest.fn();
  render(<BackofficeNotifications partnerId={7} onNavigate={onNavigate} />);
  await flush();
  expect(dialog()).not.toBeNull();
  expect(within(dialog()).getByRole("heading").textContent).toBe("Te quedan 10 mensajes");
  const link = within(dialog()).getByRole("link", { name: /Recargar ahora/ });
  expect(link.getAttribute("href")).toBe("/Backoffice?section=sms-credits");
  fireEvent.click(link);
  expect(onNavigate).toHaveBeenCalledWith("sms-credits");
  expect(dialog()).toBeNull();
  expect(screen.getByRole("button", { name: "Avisos: 2 pendientes" })).not.toBeNull();
  expect(localStorage.getItem("volta_backoffice_notices_read_v1:7")).toBeNull();
});

test("dismissed operational alerts stay quiet during polling but return on the next opening", async () => {
  respond([sms()]);
  const first = render(<BackofficeNotifications partnerId={7} />); await flush();
  fireEvent.click(screen.getByRole("button", { name: "Recordármelo al volver" }));
  await tick(); expect(dialog()).toBeNull();
  first.unmount();
  render(<BackofficeNotifications partnerId={7} />); await flush();
  expect(dialog()).not.toBeNull();
});

test("unread notes survive closing; explicitly read notes stay in history and revisions reappear", async () => {
  respond([news]);
  const first = render(<BackofficeNotifications partnerId={7} />); await flush();
  fireEvent.click(screen.getByRole("button", { name: "Cerrar avisos" }));
  first.unmount();
  const second = render(<BackofficeNotifications partnerId={7} />); await flush();
  expect(dialog()).not.toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Marcar como leído" }));
  expect(within(dialog()).getByRole('heading').textContent).toBe('Estás al día');
  fireEvent.click(screen.getByRole('button', { name: 'Volver al backoffice' }));
  expect(dialog()).toBeNull(); second.unmount();
  render(<BackofficeNotifications partnerId={7} />); await flush();
  expect(dialog()).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Avisos" }));
  expect(within(dialog()).queryByText(news.title)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Historial 1' }));
  expect(within(dialog()).getByText(/Leído/)).not.toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Cerrar avisos" }));
  respond([{ ...news, revision: 2 }]); await tick();
  expect(dialog()).not.toBeNull();
});

test("escalation interrupts again, recovery removes the alert, and a later drop can alert again", async () => {
  respond([sms(50)]);
  render(<BackofficeNotifications partnerId={7} />); await flush();
  fireEvent.click(screen.getByRole("button", { name: "Cerrar avisos" }));
  respond([sms(10)]); await tick();
  expect(within(dialog()).getByRole("heading").textContent).toBe("Te quedan 10 mensajes");
  fireEvent.click(screen.getByRole("button", { name: "Cerrar avisos" }));
  respond([sms(0)]); await tick();
  expect(within(dialog()).getByRole("heading").textContent).toBe("¡Nos quedamos sin gasolina!");
  respond([]); await tick(); expect(dialog()).toBeNull();
  expect(screen.getByRole("button", { name: "Avisos" })).not.toBeNull();
  respond([sms()]); await tick(); expect(dialog()).not.toBeNull();
});

test("API errors are visible, preserve the last known alert, and recover with retry", async () => {
  api.get.mockRejectedValue(new Error("offline"));
  render(<BackofficeNotifications partnerId={7} />); await flush();
  expect(dialog()).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /No se pudieron comprobar/ }));
  expect(within(dialog()).getByRole("heading").textContent).toBe("No pudimos comprobar tus avisos");
  respond([sms()]); fireEvent.click(screen.getByRole("button", { name: "Reintentar" })); await flush();
  expect(within(dialog()).getByRole("heading").textContent).toBe("Te quedan 10 mensajes");
  api.get.mockRejectedValue(new Error("offline")); await tick();
  expect(within(dialog()).getByText(/El saldo mostrado puede haber cambiado/)).not.toBeNull();
  expect(within(dialog()).getByRole("heading").textContent).toBe("Te quedan 10 mensajes");
});

test("a new release cannot displace an unresolved urgent alert; advancing reaches the release", async () => {
  respond([sms()]);
  render(<BackofficeNotifications partnerId={7} />); await flush();
  respond([sms(), news]); await tick();
  expect(within(dialog()).getByRole("heading").textContent).toBe("Te quedan 10 mensajes");
  fireEvent.click(screen.getByRole("button", { name: "Recordármelo al volver" }));
  expect(within(dialog()).getByRole("heading").textContent).toBe("Una mejora de Volta");
  fireEvent.click(screen.getByRole("button", { name: "Marcar como leído" }));
  expect(within(dialog()).getByText('Pendiente hasta que recargues')).not.toBeNull();
  expect(within(dialog()).getByRole('button', { name: 'Historial 1' })).not.toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Volver al backoffice' }));
  expect(dialog()).toBeNull();
  expect(screen.getByRole("button", { name: "Avisos: 1 pendientes" })).not.toBeNull();
});

test("partner changes isolate receipts and ignore stale responses after unmount", async () => {
  let resolveOld;
  api.get.mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve; }));
  const view = render(<BackofficeNotifications key={7} partnerId={7} />);
  respond([news]);
  view.rerender(<BackofficeNotifications key={8} partnerId={8} />); await flush();
  fireEvent.click(screen.getByRole("button", { name: "Marcar como leído" }));
  await act(async () => { resolveOld({ data: { ok: true, notifications: [sms()] } }); });
  expect(within(dialog()).getByRole('heading').textContent).toBe('Estás al día');
  expect(localStorage.getItem("volta_backoffice_notices_read_v1:7")).toBeNull();
  expect(JSON.parse(localStorage.getItem("volta_backoffice_notices_read_v1:8"))).toEqual(["release-one:1"]);
  view.rerender(<BackofficeNotifications key={7} partnerId={7} />); await flush();
  expect(dialog()).not.toBeNull();
});

test("visibility, focus and credit events refresh; polling pauses in hidden tabs and stops after unmount", async () => {
  respond([]);
  const view = render(<BackofficeNotifications partnerId={7} />); await flush();
  expect(api.get).toHaveBeenCalledTimes(1);
  const visibility = jest.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  await tick(); expect(api.get).toHaveBeenCalledTimes(1);
  visibility.mockReturnValue("visible");
  fireEvent(document, new Event("visibilitychange")); await flush();
  fireEvent(window, new Event("focus")); await flush();
  fireEvent(window, new Event("volta:sms-balance-changed")); await flush();
  expect(api.get).toHaveBeenCalledTimes(4);
  view.unmount(); await tick();
  fireEvent(window, new Event("focus"));
  expect(api.get).toHaveBeenCalledTimes(4);
});

test("strict effects, blocked storage and Escape keep the backoffice usable", async () => {
  jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
  jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
  respond([news]);
  render(<StrictMode><BackofficeNotifications partnerId={107} /></StrictMode>); await flush();
  expect(dialog()).not.toBeNull();
  fireEvent(dialog(), new Event("cancel", { cancelable: true }));
  expect(dialog()).toBeNull();
  expect(document.body.style.overflow).toBe("");
  fireEvent.click(screen.getByRole("button", { name: "Avisos: 1 pendientes" }));
  fireEvent.click(screen.getByRole("button", { name: "Marcar como leído" }));
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar avisos' }));
  await tick(); expect(dialog()).toBeNull();
});

test('reading in another tab removes an already queued release without hiding operational alerts', async () => {
  respond([news, sms()]);
  render(<BackofficeNotifications partnerId={37} />); await flush();
  localStorage.setItem('volta_backoffice_notices_read_v1:37', JSON.stringify(['release-one:1']));
  fireEvent(window, new StorageEvent('storage', { key: 'volta_backoffice_notices_read_v1:37' }));
  expect(within(dialog()).getByRole('heading').textContent).toBe('Te quedan 10 mensajes');
  fireEvent.click(screen.getByRole('button', { name: 'Recordármelo al volver' }));
  expect(dialog()).toBeNull();
  await tick(); expect(dialog()).toBeNull();
});

test('history preserves read content after it expires from the feed and survives reopening the page', async () => {
  respond([news]);
  const first = render(<BackofficeNotifications partnerId={47} />); await flush();
  fireEvent.click(screen.getByRole('button', { name: 'Marcar como leído' }));
  first.unmount();
  respond([]);
  render(<BackofficeNotifications partnerId={47} />); await flush();
  expect(dialog()).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Avisos' }));
  fireEvent.click(screen.getByRole('button', { name: 'Historial 1' }));
  fireEvent.click(screen.getByRole('button', { name: 'Una mejora de Volta Leído' }));
  expect(screen.getByText(news.message)).not.toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Volver a la lista' }));
  expect(screen.getByRole('heading').textContent).toBe('Historial');
});

test('notices appear alone and history is offered only after the last unread release', async () => {
  const secondNews = { ...news, id: 'release-two', title: 'Segunda mejora' };
  localStorage.setItem('volta_backoffice_notices_history_v1:57', JSON.stringify([{ ...news, id: 'older-release' }]));
  respond([news, secondNews]);
  render(<BackofficeNotifications partnerId={57} />); await flush();
  expect(within(dialog()).getByRole('heading').textContent).toBe(news.title);
  expect(within(dialog()).queryByRole('navigation')).toBeNull();
  expect(within(dialog()).queryByRole('button', { name: /Historial|Pendientes/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Marcar como leído' }));
  expect(within(dialog()).getByRole('heading').textContent).toBe(secondNews.title);
  expect(within(dialog()).queryByRole('button', { name: /Historial|Pendientes/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar avisos' }));
  fireEvent.click(screen.getByRole('button', { name: 'Avisos: 1 pendientes' }));
  expect(within(dialog()).getByRole('heading').textContent).toBe(secondNews.title);
  fireEvent.click(screen.getByRole('button', { name: 'Marcar como leído' }));
  expect(within(dialog()).getByRole('heading').textContent).toBe('Estás al día');
  expect(within(dialog()).getByRole('button', { name: 'Historial 3' })).not.toBeNull();
  expect(screen.getByText('No tienes avisos pendientes.')).not.toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar avisos' }));
  await tick(); expect(dialog()).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Avisos' }));
  expect(screen.queryByText(news.title)).toBeNull();
  expect(screen.getByRole('button', { name: 'Historial 3' })).not.toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Historial 3' }));
  respond([news, secondNews, { ...news, id: 'release-three', title: 'Tercera mejora' }]); await tick();
  expect(within(dialog()).getByRole('heading').textContent).toBe('Tercera mejora');
  expect(within(dialog()).queryByRole('button', { name: /Historial|Pendientes/ })).toBeNull();
});

test('failed storage writes retain reads across remounts in this page session', async () => {
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
  respond([news]);
  const first = render(<BackofficeNotifications partnerId={67} />); await flush();
  fireEvent.click(screen.getByRole('button', { name: 'Marcar como leído' }));
  first.unmount();
  render(<BackofficeNotifications partnerId={67} />); await flush();
  expect(dialog()).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Avisos' }));
  expect(screen.getByRole('button', { name: 'Historial 1' })).not.toBeNull();
});

test('existing read receipts migrate into history without replaying the announcement', async () => {
  localStorage.setItem('volta_backoffice_notices_read_v1:77', JSON.stringify(['release-one:1']));
  respond([news]);
  render(<BackofficeNotifications partnerId={77} />); await flush();
  expect(dialog()).toBeNull();
  expect(JSON.parse(localStorage.getItem('volta_backoffice_notices_history_v1:77'))[0].title).toBe(news.title);
  fireEvent.click(screen.getByRole('button', { name: 'Avisos' }));
  expect(screen.queryByText(news.title)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Historial 1' }));
  expect(screen.getByText(news.title)).not.toBeNull();
});

test('a saved history entry itself prevents replay if the separate receipt is missing', async () => {
  localStorage.setItem('volta_backoffice_notices_history_v1:97', JSON.stringify([news]));
  respond([news]);
  render(<BackofficeNotifications partnerId={97} />); await flush();
  expect(dialog()).toBeNull();
  expect(JSON.parse(localStorage.getItem('volta_backoffice_notices_read_v1:97'))).toContain('release-one:1');
});

test('history stores original content so reading in English does not overwrite Spanish', async () => {
  const translated = { ...news, translations: { en: { title: 'English update', message: 'English message' } } };
  respond([translated]);
  const view = render(<BackofficeNotifications partnerId={87} language="en" />); await flush();
  fireEvent.click(screen.getByRole('button', { name: 'Mark as read' }));
  view.unmount(); respond([]);
  render(<BackofficeNotifications partnerId={87} language="es" />); await flush();
  fireEvent.click(screen.getByRole('button', { name: 'Avisos' }));
  fireEvent.click(screen.getByRole('button', { name: 'Historial 1' }));
  fireEvent.click(screen.getByRole('button', { name: `${news.title} Leído` }));
  expect(screen.getByRole('heading').textContent).toBe(news.title);
  expect(screen.getByText(news.message)).not.toBeNull();
});

test('history retains only the ten newest releases while older receipts prevent replay after reload', async () => {
  const releases = Array.from({ length: 12 }, (_, index) => ({ ...news, id: `old-${index}`, title: `Aviso ${index}`,
    publishedAt: new Date(Date.UTC(2026, 8, index + 1)).toISOString() }));
  const savedHistoryKey = 'volta_backoffice_notices_history_v1:117';
  const receiptsKey = 'volta_backoffice_notices_read_v1:117';
  // Migrate an oversized history even when no separate receipts were saved.
  localStorage.setItem(savedHistoryKey, JSON.stringify(releases));
  respond(releases);
  const first = render(<BackofficeNotifications partnerId={117} />); await flush();
  expect(dialog()).toBeNull();
  expect(JSON.parse(localStorage.getItem(receiptsKey))).toHaveLength(12);
  expect(JSON.parse(localStorage.getItem(savedHistoryKey)).map(item => item.id)).toEqual(releases.slice(2).reverse().map(item => item.id));
  fireEvent.click(screen.getByRole('button', { name: 'Avisos' }));
  fireEvent.click(screen.getByRole('button', { name: 'Historial 10' }));
  expect(within(dialog()).getAllByRole('listitem')).toHaveLength(10);
  expect(within(dialog()).queryByText('Aviso 0')).toBeNull();
  expect(within(dialog()).getAllByRole('listitem')[0].textContent).toContain('Aviso 11');
  const latest = { ...news, id: 'newest', title: 'Aviso más reciente', publishedAt: '2026-09-17T12:00:00Z' };
  respond([...releases, latest]); await tick();
  fireEvent.click(screen.getByRole('button', { name: 'Marcar como leído' }));
  expect(screen.getByRole('button', { name: 'Historial 10' })).not.toBeNull();
  expect(JSON.parse(localStorage.getItem(savedHistoryKey)).map(item => item.id)).toEqual([latest, ...releases.slice(3).reverse()].map(item => item.id));
  expect(JSON.parse(localStorage.getItem(receiptsKey))).toHaveLength(13);
  first.unmount();
  render(<BackofficeNotifications partnerId={117} />); await flush();
  await tick();
  expect(dialog()).toBeNull();
  expect(JSON.parse(localStorage.getItem(savedHistoryKey))).toHaveLength(10);
});

test("all selector languages translate the whole notification UI and SMS singular/plural", () => {
  const keys = Object.keys(NOTIFICATION_TRANSLATIONS.es).sort();
  for (const { code } of BACKOFFICE_LANGUAGES) {
    expect(Object.keys(NOTIFICATION_TRANSLATIONS[code]).sort()).toEqual(keys);
    const t = createBackofficeTranslator(code);
    expect(localizeNotification(sms(1), code, t).title).toBe(t("notices.smsOne"));
    expect(localizeNotification(sms(10), code, t).title).toBe(t("notices.smsMany", { count: 10 }));
    expect(localizeNotification(sms(0), code, t).title).toBe(t("notices.smsZero"));
    expect(t("notices.moreMany", { count: 3 })).toContain("3");
    expect(t("notices.moreMany", { count: 3 })).not.toContain("{count}");
  }
});

test("changing the selected language translates live without refetching, dismissing, or resetting read state", async () => {
  respond([sms(0)]);
  const view = render(<BackofficeNotifications partnerId={7} language="en" />); await flush();
  expect(screen.getByRole("button", { name: "Notifications: 1 pending. 0 SMS available" })).not.toBeNull();
  expect(within(dialog()).getByRole("heading").textContent).toBe("We’re out of fuel!");
  expect(within(dialog()).getByRole("link", { name: /Top up now/ })).not.toBeNull();
  expect(dialog().getAttribute("lang")).toBe("en");
  for (const { code } of BACKOFFICE_LANGUAGES) {
    view.rerender(<BackofficeNotifications partnerId={7} language={code} />);
    expect(within(dialog()).getByRole("heading").textContent).toBe(createBackofficeTranslator(code)("notices.smsZero"));
    expect(dialog().getAttribute("lang")).toBe(code);
  }
  expect(api.get).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Fechar notificações" }));
  view.rerender(<BackofficeNotifications partnerId={7} language="en" />);
  expect(dialog()).toBeNull();
});

test("release text, action labels and dates use translations while read receipts keep the same ID", async () => {
  const localized = { ...news, action: { target: "settings", label: "Ver ajustes" }, translations: {
    en: { title: "A Volta improvement", message: "Updates when you sign in.", detail: "All in one place.", actionLabel: "View settings" },
    fr: { title: "Une nouveauté Volta", message: "Les nouveautés à la connexion.", detail: "Tout au même endroit.", actionLabel: "Voir les réglages" },
  } };
  respond([localized]);
  const view = render(<BackofficeNotifications partnerId={7} language="en" />); await flush();
  expect(within(dialog()).getByRole("heading").textContent).toBe("A Volta improvement");
  expect(within(dialog()).getByRole("link", { name: /View settings/ })).not.toBeNull();
  expect(within(dialog()).getByText(/September/)).not.toBeNull();
  view.rerender(<BackofficeNotifications partnerId={7} language="fr" />);
  expect(within(dialog()).getByRole("heading").textContent).toBe("Une nouveauté Volta");
  expect(within(dialog()).getByText(/septembre/)).not.toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Marquer comme lu" }));
  view.rerender(<BackofficeNotifications partnerId={7} language="en" />);
  expect(within(dialog()).getByRole('heading').textContent).toBe("You're up to date");
  fireEvent.click(screen.getByRole('button', { name: 'Close notifications' }));
  expect(dialog()).toBeNull();
  expect(JSON.parse(localStorage.getItem("volta_backoffice_notices_read_v1:7"))).toEqual(["release-one:1"]);
});

test("a missing feed still shows the live exhausted SMS balance and recovers when the feed returns", async () => {
  api.get.mockImplementation((url) => url.includes("backoffice-notifications")
    ? Promise.reject({ response: { status: 404, data: "Cannot GET /api/backoffice-notifications/7" } })
    : Promise.resolve({ data: { ok: true, balance: { smsCredits: 0, smsLowBalanceThreshold: 50 } } }));
  render(<BackofficeNotifications partnerId={7} language="en" />); await flush();
  expect(within(dialog()).getByRole("heading").textContent).toBe("We’re out of fuel!");
  expect(within(dialog()).getByRole("link", { name: /Top up now/ })).not.toBeNull();
  expect(within(dialog()).getByText(/Balance updated/)).not.toBeNull();
  expect(api.get).toHaveBeenCalledWith("/api/sms-credits/7", expect.any(Object));
  expect(screen.getByRole("button", { name: "Notifications: 1 pending. 0 SMS available" })).not.toBeNull();
  api.get.mockImplementation((url) => url.includes("backoffice-notifications")
    ? Promise.reject({ response: { status: 404 } })
    : Promise.resolve({ data: { ok: true, balance: { smsCredits: 150, smsLowBalanceThreshold: 50 } } }));
  await tick(); expect(dialog()).toBeNull();
  expect(screen.queryByText("You're up to date")).toBeNull();
  respond([news]); await tick();
  expect(within(dialog()).getByRole("heading").textContent).toBe(news.title);
  expect(within(dialog()).queryByText(/temporarily unavailable/)).toBeNull();
});

test("wallet fallback does not fabricate zero credits or bypass authentication/partner errors", async () => {
  api.get.mockImplementation((url) => url.includes("backoffice-notifications")
    ? Promise.reject({ response: { status: 404 } })
    : Promise.resolve({ data: { ok: true, balance: { smsCredits: null } } }));
  const view = render(<BackofficeNotifications partnerId={7} language="en" />); await flush();
  expect(dialog()).toBeNull();
  expect(screen.getByRole("button", { name: /Could not check notifications/ })).not.toBeNull();
  view.unmount();
  for (const response of [{ status: 401 }, { status: 403 }, { status: 404, data: { error: "partner_not_found" } }]) {
    api.get.mockReset().mockRejectedValue({ response });
    const instance = render(<BackofficeNotifications partnerId={8} />); await flush();
    expect(api.get).toHaveBeenCalledTimes(1);
    instance.unmount();
  }
});

test("wallet fallback honors the same warning and urgent boundaries as the backend", () => {
  for (const [smsCredits, revision] of [[51, undefined], [50, "warning"], [11, "warning"], [10, "urgent"], [0, "critical"]]) {
    expect(notificationFromSmsBalance({ smsCredits, smsLowBalanceThreshold: 50 })?.revision).toBe(revision);
  }
  expect(notificationFromSmsBalance({ smsCredits: 10, smsLowBalanceThreshold: 0 }).revision).toBe("urgent");
  expect(notificationFromSmsBalance({ smsCredits: 75, smsLowBalanceThreshold: 80 }).revision).toBe("warning");
  expect(() => notificationFromSmsBalance({})).toThrow();
});

test("empty SMS credits have a distinct alert until recharged and leave other notices unchanged", async () => {
  const onNavigate = jest.fn();
  respond([sms(1), news]);
  render(<BackofficeNotifications partnerId={7} onNavigate={onNavigate} />);
  await flush();
  expect(dialog().querySelector(".bo-empty-pump")).toBeNull();
  expect(within(dialog()).getByRole("heading").textContent).toBe("Te queda 1 mensaje");
  respond([sms(0), news]);
  await tick();
  expect(dialog().classList.contains("is-sms-empty")).toBe(true);
  expect(within(dialog()).getByRole("alert").textContent).toBe("0 SMS disponibles");
  expect(dialog().querySelector(".bo-empty-pump")).not.toBeNull();
  expect(within(dialog()).getByText(/Tus tiendas no pueden enviar SMS/)).not.toBeNull();
  fireEvent.click(within(dialog()).getByRole("button", {name:"Recordármelo al volver"}));
  expect(within(dialog()).getByRole("heading").textContent).toBe(news.title);
  expect(dialog().classList.contains("is-sms-empty")).toBe(false);
  fireEvent.click(screen.getByRole("button", {name:"Cerrar avisos"}));
  const trigger = screen.getByRole("button", {name:/Avisos: 2 pendientes. 0 SMS disponibles/});
  expect(trigger.classList.contains("is-sms-empty")).toBe(true);
  fireEvent.click(trigger);
  fireEvent.click(within(dialog()).getByRole("link",{name:/Recargar ahora/}));
  expect(onNavigate).toHaveBeenCalledWith("sms-credits");
  expect(localStorage.getItem("volta_backoffice_notices_read_v1:7")).toBeNull();
  respond([news]);
  fireEvent(window, new Event("volta:sms-balance-changed")); await flush();
  expect(trigger.classList.contains("is-sms-empty")).toBe(false);
  expect(trigger.textContent).not.toContain("0 SMS");
});

test("critical announcements unrelated to SMS keep the usual design", async () => {
  respond([{...news, severity:"critical", remaining:0}]);
  render(<BackofficeNotifications partnerId={7} />);
  await flush();
  expect(dialog().querySelector(".bo-empty-pump")).toBeNull();
  expect(within(dialog()).getByRole("heading").textContent).toBe(news.title);
});

const gift = { ...news, id: "first-gift", category: "notice", title: "¡Dale chispa a tu motor!",
  action: { target: "first-gift", label: "Configurar mi primer regalo" } };

test("the first gift notice opens the form once and respects the read receipt", async () => {
  respond([gift]);
  const onNavigate = jest.fn();
  const first = render(<BackofficeNotifications partnerId={7} onNavigate={onNavigate} />);
  await flush();
  expect(dialog().querySelector(".bo-gift-engine")).not.toBeNull();
  const action = within(dialog()).getByRole("link", { name: /Configurar mi primer regalo/ });
  expect(action.getAttribute("href")).toBe("/Backoffice?section=first-gift");
  fireEvent.click(action);
  expect(onNavigate).toHaveBeenCalledWith("first-gift");
  expect(dialog()).toBeNull();
  first.unmount();
  render(<BackofficeNotifications partnerId={7} onNavigate={onNavigate} />);
  await flush();
  expect(dialog()).toBeNull();
});

test("the reminder stays out of the creation form and disappears on creation", async () => {
  respond([gift]);
  const view = render(<BackofficeNotifications partnerId={9} editingOffer />);
  await flush();
  expect(dialog()).toBeNull();
  respond([]);
  act(() => window.dispatchEvent(new Event("volta:offer-created")));
  await flush();
  view.rerender(<BackofficeNotifications partnerId={9} />);
  await flush();
  expect(dialog()).toBeNull();
});

test("one setup suggestion opens on arrival and all pending suggestions are available manually", async () => {
  const others = ["first-coupon", "first-qr", "public-gallery", "first-promo", "first-deal"]
    .map(id => ({ ...gift, id, title: id, action: { target: id, label: id } }));
  respond([gift, ...others]);
  const onNavigate = jest.fn();
  render(<BackofficeNotifications partnerId={28} onNavigate={onNavigate} />);
  await flush();
  fireEvent.click(within(dialog()).getByText("Marcar como leído"));
  await tick();
  expect(dialog()).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Avisos: 5/ }));
  for (const { id } of others) {
    const link = within(dialog()).getByRole("link");
    expect(link.getAttribute("href")).toBe("/Backoffice?section=" + id);
    expect(dialog().querySelector(".bo-gift-engine")).not.toBeNull();
    fireEvent.click(within(dialog()).getByText("Marcar como leído"));
  }
});

test("expiry notification links to one gift and a new expiry is not silenced by an earlier one", async()=>{
  const expired={...gift,id:"renew-gift",revision:"9-1000",title:"Regalo vencido",
    action:{target:"renew-gift",label:"Renovar regalo",incentiveId:9}};
  respond([expired]);
  const onNavigate=jest.fn();
  const view=render(<BackofficeNotifications partnerId={45} onNavigate={onNavigate}/>);
  await flush();
  const link=within(dialog()).getByRole("link");
  expect(link.getAttribute("href")).toBe("/Backoffice?section=renew-gift&incentiveId=9");
  fireEvent.click(link);
  expect(onNavigate).toHaveBeenCalledWith("renew-gift",9);
  expect(dialog()).toBeNull();
  view.unmount();
  respond([{...expired,revision:"9-2000"}]);
  render(<BackofficeNotifications partnerId={45} onNavigate={onNavigate}/>);
  await flush();
  expect(within(dialog()).getByRole("heading").textContent).toBe("Regalo vencido");
});
