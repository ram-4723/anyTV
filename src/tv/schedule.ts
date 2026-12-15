import seed from "../data/demo-schedule.json";
import aliases from "../data/live-channel-aliases.json";

export const GUIDE_TIMEZONE = "Asia/Kolkata";
export const SCHEDULE_STORAGE_KEY = "anytv:channel-schedules:v1";

export type ProgrammeSlot = {
  id: string;
  title: string;
  weekdays: number[];
  startLocal: string;
  durationMinutes: number;
  mediaId: string;
};

export type ProgrammeChannel = {
  id: string;
  name: string;
  cover: string;
  description: string;
  slots: ProgrammeSlot[];
};

type ScheduleSeed = {
  version: number;
  timezone: string;
  previewAt: string;
  channels: Array<Omit<ProgrammeChannel, "cover" | "slots"> & {
    cover: string;
    slots: ProgrammeSlot[];
  }>;
  media: Array<{ id: string; kind: string; catalogueId?: string }>;
};

const seedData = seed as ScheduleSeed;
const seedMedia = new Map(seedData.media.map((media) => [media.id, media]));
const directAliases = aliases as Record<string, string>;
const canonicalMediaId = (id: string) => directAliases[id] || id;
const coverPath = (cover: string) => `/art/posters/${cover.split("/").at(-1) || "demo-channel.svg"}`;

export const DEMO_PREVIEW_AT = new Date(seedData.previewAt);
export const DEMO_CHANNELS: ProgrammeChannel[] = seedData.channels.map((channel) => ({
  ...channel,
  cover: coverPath(channel.cover),
  slots: channel.slots.map((slot) => {
    const media = seedMedia.get(slot.mediaId);
    const mediaId = media?.kind === "catalogue-link" ? media.catalogueId || "" : slot.mediaId;
    return { ...slot, mediaId: canonicalMediaId(mediaId) };
  }),
}));

const coverChoices = new Set([
  "/art/posters/demo-channel.svg",
  "/art/posters/tamil-family.svg",
  "/art/posters/match-day.svg",
  "/art/posters/science-night.svg",
]);

export function safeText(value: unknown, maxLength = 90): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, maxLength);
}

export function isValidTime(value: string): boolean {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  return Boolean(match && Number(match[1]) < 24 && Number(match[2]) < 60);
}

export function validateSlot(slot: ProgrammeSlot, existing: ProgrammeSlot[] = [], ignoreId?: string): string | null {
  const title = safeText(slot.title, 100);
  const time = isValidTime(slot.startLocal) ? slot.startLocal : "";
  const duration = Number(slot.durationMinutes);
  const days = Array.isArray(slot.weekdays) ? [...new Set(slot.weekdays)] : [];
  if (!title) return "Add a programme title.";
  if (!time) return "Enter a valid start time.";
  if (!days.length || days.some((day) => !Number.isInteger(day) || day < 1 || day > 7)) return "Choose at least one weekday.";
  if (!Number.isInteger(duration) || duration < 1 || duration > 1440) return "Choose a duration from 1 to 1440 minutes.";
  const [hour, minute] = time.split(":").map(Number);
  const start = hour * 60 + minute;
  const end = start + duration;
  if (end > 1440) return "This slot crosses midnight. Split it into separate entries.";
  const collision = existing.find((other) => {
    if (other.id === ignoreId || !other.weekdays.some((day) => days.includes(day))) return false;
    const [otherHour, otherMinute] = other.startLocal.split(":").map(Number);
    const otherStart = otherHour * 60 + otherMinute;
    const otherEnd = otherStart + other.durationMinutes;
    return start < otherEnd && otherStart < end;
  });
  if (collision) return `Overlaps “${safeText(collision.title)}” on ${daysLabel(collision.weekdays)}.`;
  return null;
}

export function daysLabel(days: number[]): string {
  return [...days].sort((a, b) => a - b).map((day) => ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][day]).join(", ");
}

function validStoredSlot(value: unknown): value is ProgrammeSlot {
  if (!value || typeof value !== "object") return false;
  const slot = value as ProgrammeSlot;
  return typeof slot.id === "string" && typeof slot.title === "string" && isValidTime(slot.startLocal) &&
    Number.isInteger(slot.durationMinutes) && Array.isArray(slot.weekdays) && typeof slot.mediaId === "string";
}

function sanitizeStoredChannel(value: unknown): ProgrammeChannel | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as ProgrammeChannel;
  const id = safeText(raw.id, 64);
  const name = safeText(raw.name, 60);
  if (!/^user-[a-z0-9-]+$/.test(id) || !name || !Array.isArray(raw.slots)) return null;
  const slots: ProgrammeSlot[] = [];
  const slotIds = new Set<string>();
  for (const candidate of raw.slots) {
    if (!validStoredSlot(candidate)) continue;
    const slot: ProgrammeSlot = {
      ...candidate,
      id: safeText(candidate.id, 64),
      title: safeText(candidate.title, 100),
      weekdays: [...new Set(candidate.weekdays)].filter((day) => Number.isInteger(day) && day >= 1 && day <= 7),
      mediaId: canonicalMediaId(safeText(candidate.mediaId, 64)),
    };
    if (!slot.id || slotIds.has(slot.id) || validateSlot(slot, slots)) continue;
    slotIds.add(slot.id);
    slots.push(slot);
  }
  return {
    id,
    name,
    description: safeText(raw.description, 180),
    cover: coverChoices.has(raw.cover) ? raw.cover : "/art/posters/demo-channel.svg",
    slots,
  };
}

export function readCustomChannels(): ProgrammeChannel[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(SCHEDULE_STORAGE_KEY) || "null");
    if (!stored || typeof stored !== "object" || (stored as { version?: unknown }).version !== 1 || !Array.isArray((stored as { channels?: unknown }).channels)) return [];
    const ids = new Set<string>();
    return (stored as { channels: unknown[] }).channels.map(sanitizeStoredChannel).filter((channel): channel is ProgrammeChannel => {
      if (!channel || ids.has(channel.id)) return false;
      ids.add(channel.id);
      return true;
    });
  } catch {
    return [];
  }
}

export function writeCustomChannels(channels: ProgrammeChannel[]): void {
  try {
    localStorage.setItem(SCHEDULE_STORAGE_KEY, JSON.stringify({ version: 1, channels }));
  } catch {
    // The guide remains usable for this session when browser storage is disabled.
  }
}

export function createId(prefix: string): string {
  const random = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${random}`.toLowerCase();
}

type LocalParts = { year: number; month: number; day: number; hour: number; minute: number; second: number };

function localParts(date: Date, timeZone: string): LocalParts {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]));
  return { year: values.year, month: values.month, day: values.day, hour: values.hour, minute: values.minute, second: values.second };
}

function zonedLocalToDate(parts: LocalParts, timeZone: string): Date {
  const target = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  let guess = target;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const actual = localParts(new Date(guess), timeZone);
    const actualStamp = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute, actual.second);
    const correction = target - actualStamp;
    guess += correction;
    if (!correction) break;
  }
  return new Date(guess);
}

function isoWeekday(year: number, month: number, day: number): number {
  const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return dayOfWeek === 0 ? 7 : dayOfWeek;
}

function dateOffset(parts: LocalParts, offset: number): Pick<LocalParts, "year" | "month" | "day"> {
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + offset));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

export function nowAndNext(channel: ProgrammeChannel, at: Date, timeZone = GUIDE_TIMEZONE): { now: ProgrammeSlot | null; next: ProgrammeSlot | null; nextAt: Date | null } {
  const currentLocal = localParts(at, timeZone);
  const candidates: Array<{ slot: ProgrammeSlot; start: Date; end: Date }> = [];
  for (let offset = 0; offset <= 7; offset += 1) {
    const date = dateOffset(currentLocal, offset);
    const weekday = isoWeekday(date.year, date.month, date.day);
    for (const slot of channel.slots) {
      if (!slot.weekdays.includes(weekday)) continue;
      const [hour, minute] = slot.startLocal.split(":").map(Number);
      const start = zonedLocalToDate({ ...date, hour, minute, second: 0 }, timeZone);
      candidates.push({ slot, start, end: new Date(start.getTime() + slot.durationMinutes * 60_000) });
    }
  }
  candidates.sort((a, b) => a.start.getTime() - b.start.getTime());
  const active = candidates.find(({ start, end }) => start <= at && at < end);
  const upcoming = candidates.find(({ start }) => start > at);
  return { now: active?.slot ?? null, next: upcoming?.slot ?? null, nextAt: upcoming?.start ?? null };
}

export function formatGuideTime(date: Date, timeZone = GUIDE_TIMEZONE): string {
  return new Intl.DateTimeFormat("en-IN", { timeZone, hour: "numeric", minute: "2-digit" }).format(date);
}

export function formatGuideDate(date: Date, timeZone = GUIDE_TIMEZONE): string {
  return new Intl.DateTimeFormat("en-IN", { timeZone, weekday: "long", day: "numeric", month: "short" }).format(date);
}
