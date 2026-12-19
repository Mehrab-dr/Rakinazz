# Remote branch audit

Audited on 2026-12-19 against `main` at `872a14af0aba5d9f8889f11fb670587df991e695`.
GitHub comparisons show every listed branch is behind `main` and has zero
commits ahead of it. Consequently, no branch has files or BMI, deployment, or
registry work that remains unmerged relative to `main`.

| Remote branch | Last commit (ISO 8601) | Merged PR | Files changed vs. `main` | Unmerged BMI/deploy/registry work |
| --- | --- | --- | --- | --- |
| `Mehrab-dr-patch-1` | `2026-12-19T01:58:01+06:00` | #19, merged | None; 0 ahead, 20 behind | None |
| `copilot/adult-bmi-remaining` | `2026-12-19T14:03:20Z` | #18, merged | None; 0 ahead, 9 behind | None |
| `copilot/deploy-workflow-condition` | `2026-12-19T13:31:06Z` | #16, merged | None; 0 ahead, 13 behind | None |
| `copilot/fix-pages-deploy-gating` | `2026-12-19T13:42:39Z` | #17, merged | None; 0 ahead, 11 behind | None |
| `enable-adult-bmi` | `2026-12-19T20:34:09+06:00` | #15 and #21, merged | None; 0 ahead, 5 behind | None |

No code commits were cherry-picked: all candidate changes were already merged
into `main`. No conflicts were encountered. Adult BMI remains disabled in the
audited `main` revision.
