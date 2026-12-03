# Scientific chart tokens — #276

The visual direction is unchanged: the dark monochrome observatory, existing neutral inks and muted yellow signal remain. This adds semantic styles for build-phase consumers; it does not reskin or import into the frozen prototype. [One-page chart samples](chart-tokens.html) show identical illustrative data on dark and light surfaces. They are not simulated observations.

| Role | Label (Russian / English) | Line pattern | Dark / light ink |
| --- | --- | --- | --- |
| `theory` | Теория / Theory | Dashed `7 5` | `#b3b3b3` / `#555555` |
| `empirical` | Эксперимент / Experiment | Solid | `#f4f4f2` / `#202020` |
| `approximation` | Приближение / Approximation | Dotted `2 4` | `#969696` / `#666666` |
| `miss` | Непопадание / Miss | Dash-dot `10 3 2 3` plus × | `#e8e485` / `#696600` |

Import `web/src/styles/chart-tokens.css` once in the consuming app. Put `class="chart-token" data-chart-token="theory" data-chart-mark` on an SVG path; omit `data-chart-mark` on its visible legend label. The role exposes `--chart-color` and `--chart-dash` for Canvas or other renderers. Use `chart-labels.json` for real text in the current language, including legends and accessible descriptions; CSS-generated content is not the label source. `data-chart-theme="light"` scopes a light chart without changing the surrounding scene.

Keep strokes at least 2 CSS px and opaque on the named backgrounds/surfaces. The colours are checked against `#080808` and `#101010` in dark mode and `#f4f4f2` and `#ffffff` in light mode. Every role meets 4.5:1 for ordinary text and 3:1 for meaningful lines. Do not fade scientific marks with opacity: overlapping marks need separation, a contrasting outline or a separate panel. The dark neutral palette would not distinguish series by hue alone, so keep patterns, direct labels and the × miss marker.

Checks: `node --test tests/acceptance/test_276_chart_tokens.test.mjs` covers role completeness, bilingual labels, distinct line patterns, contrast on all four surfaces and review-sheet coverage. The human explicitly authorized this additional acceptance path on 2026-12-03, so `crew check` runs the tests before #228 supplies the application runner. They do not require a framework or a runtime dependency. The new files are safe to merge independently.

Contrast references: [WCAG 2.2 text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), [WCAG 2.2 non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html). A passing palette is not a claim of whole-app WCAG conformance.
