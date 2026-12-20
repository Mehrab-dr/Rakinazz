export const adultAbgMessages = {
  safetyNotes: [
    "This tool supports interpretation of arterial blood gas values. It does not establish a diagnosis or guide treatment.",
    "A normal pH does not exclude a mixed acid-base disorder.",
    "Not validated for venous blood gases, pediatric patients, or fetal blood.",
  ],
  anionGapSafetyNote:
    "Anion gap interpretation depends on the laboratory's reference range and the patient's albumin. It does not identify the cause of a metabolic acidosis or guide treatment.",
  anionGapLaboratoryNote:
    "The normal range varies with the laboratory method; the reporting laboratory's range should take precedence.",
  anionGapNotInterpreted:
    "Anion gap is not interpreted outside metabolic acidosis.",
  uncorrectedAlbuminNote:
    "This value is uncorrected and may underestimate a high anion gap when albumin is low.",
  correctedClassificationNote:
    "The albumin-corrected value was used for classification.",
  mixedDisorderWarning:
    "Possible mixed disorder: the measured pattern may include an additional acid-base disorder.",
  compensatedDisorderWarning:
    "Mixed or compensated disorder — interpret with caution.",
} as const;
