# Adult Arterial Blood Gas with Anion Gap — Clinical Review

- Calculator ID: adult-abg
- Calculator version: 1.0.0
- Reviewer name: Dr. Mehrab Hossain Khan
- Review date: 2026-12-20
- Status: Approved for enablement after this fix is merged

## Clinical scope

- Adult arterial blood gas only.
- No pediatric, venous, or fetal blood gas support.
- No PaO2, base excess, delta ratio, cause list, or treatment advice.

## Inputs

- pH
- PaCO2 in mmHg
- HCO3 in mmol/L
- Optional sodium in mmol/L
- Optional chloride in mmol/L
- Optional albumin in g/dL

## Reference ranges

- pH: 7.35-7.45
- PaCO2: 35-45 mmHg
- HCO3: 22-26 mmol/L

## Formulas and anion-gap reference range

- Winter's expected PaCO2 = (1.5 x HCO3) + 8; expected range +/- 2 mmHg.
- Anion gap = sodium - (chloride + bicarbonate).
- Albumin-corrected anion gap = anion gap + 2.5 x (4.0 - albumin in g/dL).
- Anion-gap reference range: 8-12 mEq/L when potassium is excluded.
- The reporting laboratory's reference range takes precedence.

## Sources

- ABG reference ranges: pH 7.35-7.45, PaCO2 35-45 mmHg, HCO3 22-26 mmol/L.
- Winter's formula: Albert MS, Dell RB, Winters RW. Quantitative displacement
  of acid-base equilibrium in metabolic acidosis. Ann Intern Med.
  1967;66(2):312-322.
- Anion gap: sodium - (chloride + bicarbonate); normal 8-12 mEq/L when potassium
  is excluded.
- Albumin correction: corrected anion gap = anion gap + 2.5 x (4.0 - albumin
  in g/dL).

## Safety requirements

- Clinical inputs are temporary and not persisted.
- Anion gap is not interpreted outside metabolic acidosis.
- Albumin correction states which value was used for classification.
- The anion-gap safety sentence is displayed only when an anion-gap result is
  displayed.

This review uses the existing reviewer name and date recorded in the repository.
ABG remains disabled until a separate production enablement change.
