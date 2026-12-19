const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

interface CalendarDate {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

export interface EstimatedDueDateResult {
  readonly lmpISO: string;
  readonly cycleLengthUsed: number;
  readonly assumed28DayCycle: boolean;
  readonly adjustmentDays: number;
  readonly eddISO: string;
  readonly eddWritten: string;
}

function daysFromCivil({ year: inputYear, month, day }: CalendarDate): number {
  const year = inputYear - (month <= 2 ? 1 : 0);
  const era = Math.floor(year / 400);
  const yearOfEra = year - era * 400;
  const shiftedMonth = month + (month > 2 ? -3 : 9);
  const dayOfYear = Math.floor((153 * shiftedMonth + 2) / 5) + day - 1;
  const dayOfEra =
    yearOfEra * 365 +
    Math.floor(yearOfEra / 4) -
    Math.floor(yearOfEra / 100) +
    dayOfYear;
  return era * 146097 + dayOfEra;
}

function civilFromDays(days: number): CalendarDate {
  const era = Math.floor(days / 146097);
  const dayOfEra = days - era * 146097;
  const yearOfEra = Math.floor(
    (dayOfEra -
      Math.floor(dayOfEra / 1460) +
      Math.floor(dayOfEra / 36524) -
      Math.floor(dayOfEra / 146096)) /
      365,
  );
  let year = yearOfEra + era * 400;
  const dayOfYear =
    dayOfEra -
    (365 * yearOfEra +
      Math.floor(yearOfEra / 4) -
      Math.floor(yearOfEra / 100));
  const monthPrime = Math.floor((5 * dayOfYear + 2) / 153);
  const day = dayOfYear - Math.floor((153 * monthPrime + 2) / 5) + 1;
  const month = monthPrime + (monthPrime < 10 ? 3 : -9);
  year += month <= 2 ? 1 : 0;
  return { year, month, day };
}

function parseDateOnly(value: string, label: string): CalendarDate {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    throw new RangeError(`${label} must be a complete date in YYYY-MM-DD format.`);
  }

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  if (year < 1 || month < 1 || month > 12 || day < 1) {
    throw new RangeError(`${label} is not a valid calendar date.`);
  }
  const date = { year, month, day };
  const next = civilFromDays(daysFromCivil(date));
  if (next.year !== year || next.month !== month || next.day !== day) {
    throw new RangeError(`${label} is not a valid calendar date.`);
  }
  return date;
}

function isoDate(date: CalendarDate): string {
  return `${String(date.year).padStart(4, "0")}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
}

function currentLocalDate(): CalendarDate {
  const today = new Date();
  return {
    year: today.getFullYear(),
    month: today.getMonth() + 1,
    day: today.getDate(),
  };
}

export function calculateEstimatedDueDate(
  lmpISO: string,
  cycleLengthInput: string,
  todayISO = isoDate(currentLocalDate()),
): EstimatedDueDateResult {
  const lmp = parseDateOnly(lmpISO, "LMP");
  const today = parseDateOnly(todayISO, "Today's date");
  if (daysFromCivil(lmp) > daysFromCivil(today)) {
    throw new RangeError("LMP cannot be in the future.");
  }

  const assumed28DayCycle = cycleLengthInput.length === 0;
  let cycleLength = 28;
  if (!assumed28DayCycle) {
    if (!/^\d+$/.test(cycleLengthInput)) {
      throw new RangeError("Cycle length must be a whole number of days.");
    }
    cycleLength = Number(cycleLengthInput);
    if (cycleLength < 21 || cycleLength > 35) {
      throw new RangeError("Cycle length must be between 21 and 35 days, inclusive.");
    }
  }

  const adjustmentDays = cycleLength - 28;
  const edd = civilFromDays(
    daysFromCivil(lmp) + adjustmentDays + 280,
  );

  return {
    lmpISO,
    cycleLengthUsed: cycleLength,
    assumed28DayCycle,
    adjustmentDays,
    eddISO: isoDate(edd),
    eddWritten: `${edd.day} ${monthNames[edd.month - 1]} ${edd.year}`,
  };
}
