export const WIB_TIMEZONE = "Asia/Jakarta";
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Returns YYYY-MM-DD string in Asia/Jakarta (WIB)
 */
export function getWibDateString(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: WIB_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

/**
 * Returns HH:mm:ss string in Asia/Jakarta (WIB)
 */
export function getWibTimeString(date = new Date()) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: WIB_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
}

/**
 * Returns HH:mm string in Asia/Jakarta (WIB)
 */
export function getWibShortTime(date = new Date()) {
  if (!date) return "-";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: WIB_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(date));
}

/**
 * Returns Indonesian formatted date e.g. "Jumat, 27 November 2026"
 */
export function getWibFormattedDate(date = new Date()) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: WIB_TIMEZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(date));
}

/**
 * Returns compact Indonesian date e.g. "27 Nov 2026"
 */
export function getWibCompactDate(dateInput) {
  if (!dateInput) return "-";
  const date = typeof dateInput === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)
    ? new Date(`${dateInput}T05:00:00Z`)
    : new Date(dateInput);

  return new Intl.DateTimeFormat("id-ID", {
    timeZone: WIB_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

/**
 * Returns full WIB date & time e.g. "27 Nov 2026, 14:30:12 WIB"
 */
export function getWibFormattedDateTime(dateInput) {
  if (!dateInput) return "-";
  const date = new Date(dateInput);
  const datePart = new Intl.DateTimeFormat("id-ID", {
    timeZone: WIB_TIMEZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
  const timePart = getWibTimeString(date);
  return `${datePart}, ${timePart} WIB`;
}

/**
 * Returns 1 (Monday) through 7 (Sunday) in WIB
 */
export function getWibDayOfWeek(date = new Date()) {
  const shifted = new Date(date.getTime() + WIB_OFFSET_MS);
  const day = shifted.getUTCDay(); // 0=Sun..6=Sat
  return day === 0 ? 7 : day;
}

/**
 * Returns minutes from midnight in WIB (0..1439)
 */
export function getWibMinutesFromMidnight(date = new Date()) {
  const shifted = new Date(date.getTime() + WIB_OFFSET_MS);
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
}

/**
 * Parses "HH:mm" string to minutes from midnight
 */
export function parseTimeToMinutes(timeStr = "08:00") {
  const [h, m] = String(timeStr).split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 480;
  return h * 60 + m;
}

export function getAttendanceShift(date = new Date()) {
  const dayOfWeek = getWibDayOfWeek(date);
  const minutes = getWibMinutesFromMidnight(date);

  if (dayOfWeek === 6 || dayOfWeek === 7) {
    return {
      shiftType: "SHIFT_AKHIR_PEKAN",
      label: "Shift Akhir Pekan",
      checkInStart: "06:30",
      checkInDeadline: "06:30",
      checkOutTime: "17:30",
    };
  }

  if (minutes <= 6 * 60 + 30) {
    return {
      shiftType: "SHIFT_PAGI",
      label: "Shift Pagi",
      checkInStart: "06:30",
      checkInDeadline: "06:30",
      checkOutTime: "13:30",
    };
  }

  return {
    shiftType: "SHIFT_SIANG",
    label: "Shift Siang",
    checkInStart: "11:00",
    checkInDeadline: "11:00",
    checkOutTime: "18:00",
  };
}

/**
 * Converts a WIB date ("YYYY-MM-DD") and time ("HH:mm") to a JS UTC Date object
 */
export function wibDateTimeToUtc(dateStr, timeStr = "08:00") {
  const [year, month, day] = dateStr.split("-").map(Number);
  const [hour, minute] = timeStr.split(":").map(Number);
  const utcMs = Date.UTC(year, month - 1, day, hour - 7, minute, 0, 0);
  return new Date(utcMs);
}

/**
 * Returns array of YYYY-MM-DD strings ending at endDateStr (default today WIB)
 */
export function getWibDateSequence(days = 7, endDateStr = null) {
  const baseStr = endDateStr || getWibDateString();
  const [y, m, d] = baseStr.split("-").map(Number);
  const result = [];
  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date(Date.UTC(y, m - 1, d - i, 12, 0, 0));
    result.push(getWibDateString(dt));
  }
  return result;
}
