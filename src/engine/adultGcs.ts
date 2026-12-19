export interface AdultGcsInput {
  readonly eyeOpening: string;
  readonly verbalResponse: string;
  readonly motorResponse: string;
}

export interface AdultGcsResult {
  readonly eyeOpening: number;
  readonly verbalResponse: number;
  readonly motorResponse: number;
  readonly total: number;
}

const eyeOpeningScores: Readonly<Record<string, number>> = {
  "4": 4,
  "3": 3,
  "2": 2,
  "1": 1,
};

const verbalResponseScores: Readonly<Record<string, number>> = {
  "5": 5,
  "4": 4,
  "3": 3,
  "2": 2,
  "1": 1,
};

const motorResponseScores: Readonly<Record<string, number>> = {
  "6": 6,
  "5": 5,
  "4": 4,
  "3": 3,
  "2": 2,
  "1": 1,
};

function selectedScore(
  value: string,
  scores: Readonly<Record<string, number>>,
  label: string,
): number {
  const score = Object.hasOwn(scores, value) ? scores[value] : undefined;
  if (score === undefined) {
    throw new RangeError(`Select a valid ${label} option.`);
  }
  return score;
}

export function calculateAdultGcs(
  input: AdultGcsInput,
): AdultGcsResult | undefined {
  if (
    input.eyeOpening.length === 0 ||
    input.verbalResponse.length === 0 ||
    input.motorResponse.length === 0
  ) {
    return undefined;
  }

  const eyeOpening = selectedScore(
    input.eyeOpening,
    eyeOpeningScores,
    "eye opening",
  );
  const verbalResponse = selectedScore(
    input.verbalResponse,
    verbalResponseScores,
    "verbal response",
  );
  const motorResponse = selectedScore(
    input.motorResponse,
    motorResponseScores,
    "motor response",
  );

  return {
    eyeOpening,
    verbalResponse,
    motorResponse,
    total: eyeOpening + verbalResponse + motorResponse,
  };
}
