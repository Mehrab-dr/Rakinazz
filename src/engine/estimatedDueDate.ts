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

export type EddDatingMethod = "lmp" | "ivf-art";
export type EddEmbryoStage = "day-5" | "day-3";
export type EddTermCategory =
  | "preterm"
  | "early term"
  | "full term"
  | "late term"
  | "postterm";

export interface EstimatedDueDateInput {
  readonly datingMethod: string;
  readonly lmpDate?: string;
  readonly cycleLength?: string;
  readonly transferDate?: string;
  readonly embryoStage?: string;
  readonly today?: string;
}

export interface EstimatedDueDateResult {
  readonly datingMethod: EddDatingMethod;
  readonly eddISO: string;
  readonly eddWritten: string;
  readonly gestationalAgeDays: number;
  readonly gestationalAgeWeeks: number;
  readonly gestationalAgeRemainderDays: number;
  readonly termCategory: EddTermCategory;
  readonly lmpISO?: string;
  readonly cycleLengthUsed?: number;
  readonly assumed28DayCycle?: boolean;
  readonly adjustmentDays?: number;
  readonly transferDateISO?: string;
  readonly embryoStage?: EddEmbryoStage;
  readonly warning?: string;
}

export interface EddModeState {
  readonly datingMethod: EddDatingMethod;
  readonly values: Record<string, string>;
  readonly result: EstimatedDueDateResult | undefined;
  readonly error: string;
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

function daysInMonth(year: number, month: number): number {
  const nextMonth = month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
  return (
    daysFromCivil({ ...nextMonth, day: 1 }) -
    daysFromCivil({ year, month, day: 1 })
  );
}

function applyLmpMonthRule(date: CalendarDate): CalendarDate {
  const { year, month } =
    date.month <= 3
      ? { year: date.year, month: date.month + 9 }
      : { year: date.year + 1, month: date.month - 3 };
  return {
    year,
    month,
    day: Math.min(date.day, daysInMonth(year, month)),
  };
}

function parseDateOnly(value: string, label: string): CalendarDate {
  const trimmed = value.trim();
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (!match) {
    throw new RangeError("Enter a valid date in DD/MM/YYYY format.");
  }

  const [, dayText, monthText, yearText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  if (
    year < 1 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > daysInMonth(year, month)
  ) {
    throw new RangeError("Enter a valid date in DD/MM/YYYY format.");
  }

  const date = { year, month, day };
  if (daysFromCivil(date) < daysFromCivil({ year: 1900, month: 1, day: 1 })) {
    throw new RangeError(
      label === "LMP" ? "Enter a valid LMP date." : "Enter a valid transfer date.",
    );
  }
  return date;
}

function localToday(): CalendarDate {
  const today = new Date();
  return {
    year: today.getFullYear(),
    month: today.getMonth() + 1,
    day: today.getDate(),
  };
}

function isoDate(date: CalendarDate): string {
  return `${String(date.year).padStart(4, "0")}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
}

function writtenDate(date: CalendarDate): string {
  return `${date.day} ${monthNames[date.month - 1]} ${date.year}`;
}

export function classifyEddTermCategory(
  gestationalAgeDays: number,
): EddTermCategory {
  if (gestationalAgeDays < 259) {
    return "preterm";
  }
  if (gestationalAgeDays < 273) {
    return "early term";
  }
  if (gestationalAgeDays < 287) {
    return "full term";
  }
  if (gestationalAgeDays < 294) {
    return "late term";
  }
  return "postterm";
}

function finishResult(
  datingMethod: EddDatingMethod,
  edd: CalendarDate,
  today: CalendarDate,
  details: Partial<EstimatedDueDateResult>,
): EstimatedDueDateResult {
  const gestationalAgeDays =
    280 - (daysFromCivil(edd) - daysFromCivil(today));
  return {
    datingMethod,
    eddISO: isoDate(edd),
    eddWritten: writtenDate(edd),
    gestationalAgeDays,
    gestationalAgeWeeks: Math.floor(gestationalAgeDays / 7),
    gestationalAgeRemainderDays: gestationalAgeDays % 7,
    termCategory: classifyEddTermCategory(gestationalAgeDays),
    ...details,
  };
}

export function calculateEstimatedDueDate(
  input: EstimatedDueDateInput,
): EstimatedDueDateResult {
  if (input.datingMethod !== "lmp" && input.datingMethod !== "ivf-art") {
    throw new RangeError("Select a valid dating method.");
  }
  const today = input.today === undefined
    ? localToday()
    : parseDateOnly(input.today, "Today's date");

  if (input.datingMethod === "lmp") {
    const rawLmp = input.lmpDate ?? "";
    if (rawLmp.trim().length === 0) {
      throw new RangeError("Enter the first day of the LMP.");
    }
    const lmp = parseDateOnly(rawLmp, "LMP");
    const lmpDayNumber = daysFromCivil(lmp);
    if (lmpDayNumber > daysFromCivil(today)) {
      throw new RangeError("The LMP cannot be in the future.");
    }

    const cycleLengthInput = (input.cycleLength ?? "").trim();
    const assumed28DayCycle = cycleLengthInput.length === 0;
    let cycleLength = 28;
    if (!assumed28DayCycle) {
      if (!/^\d+$/.test(cycleLengthInput)) {
        throw new RangeError(
          "Cycle length must be a whole number between 21 and 35 days.",
        );
      }
      cycleLength = Number(cycleLengthInput);
      if (cycleLength < 21 || cycleLength > 35) {
        throw new RangeError("Cycle length must be between 21 and 35 days.");
      }
    }

    const afterSevenDays = civilFromDays(lmpDayNumber + 7);
    const adjustedDate = applyLmpMonthRule(afterSevenDays);
    const adjustmentDays = cycleLength - 28;
    const edd = civilFromDays(
      daysFromCivil(adjustedDate) + adjustmentDays,
    );
    const warning =
      daysFromCivil(today) - lmpDayNumber > 294
        ? "This LMP gives a gestational age over 42 weeks. Check the date before relying on the result."
        : undefined;

    return finishResult("lmp", edd, today, {
      lmpISO: isoDate(lmp),
      cycleLengthUsed: cycleLength,
      assumed28DayCycle,
      adjustmentDays,
      warning,
    });
  }

  const rawTransferDate = input.transferDate ?? "";
  if (rawTransferDate.trim().length === 0) {
    throw new RangeError("Enter the embryo transfer date.");
  }
  const transferDate = parseDateOnly(rawTransferDate, "transfer date");
  if (daysFromCivil(transferDate) > daysFromCivil(today)) {
    throw new RangeError("The transfer date cannot be in the future.");
  }

  if (input.embryoStage !== "day-5" && input.embryoStage !== "day-3") {
    throw new RangeError("Select a valid embryo stage.");
  }
  const embryoStage: EddEmbryoStage = input.embryoStage;
  const daysToAdd = embryoStage === "day-5" ? 261 : 263;
  const edd = civilFromDays(daysFromCivil(transferDate) + daysToAdd);
  const warning =
    daysFromCivil(today) - daysFromCivil(transferDate) > 280
      ? "This transfer date gives a gestational age over 40 weeks. Check the transfer date and embryo stage."
      : undefined;

  return finishResult("ivf-art", edd, today, {
    transferDateISO: isoDate(transferDate),
    embryoStage,
    warning,
  });
}

export function resetEddModeState(
  previousState: EddModeState,
  datingMethod: EddDatingMethod,
): EddModeState {
  return {
    ...previousState,
    datingMethod,
    values: {},
    result: undefined,
    error: "",
  };
}

export function formatEddGestationalAge(
  result: Pick<
    EstimatedDueDateResult,
    "datingMethod" | "gestationalAgeWeeks" | "gestationalAgeRemainderDays"
  >,
): string {
  const label = result.datingMethod === "lmp" ? "Gestational age today" : "Gestational age";
  return `${label}: ${result.gestationalAgeWeeks} weeks ${result.gestationalAgeRemainderDays} days${result.datingMethod === "ivf-art" ? " (ART-derived)" : ""}`;
}
