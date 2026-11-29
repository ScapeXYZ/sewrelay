# UI foundation verification

Verified on November 29, 2026 in Chrome 157.0.8103.51 against the loopback Next.js production build, using a synthetic owner and synthetic orders and quotations.

The workspace uses the approved palette, typography, spacing and radii in CSS variables, CSS Modules for shared components and the shell, and centralized SewRelay branding. The self-hosted Source Sans 3 variable font is Adobe release 3.052R. The bundled upright WOFF2 has SHA-256 `f9e4eac0e8f8ffdae91cf6eff3962b96e81417cba5c728bc1c89efe9510e7653`. [Adobe release](https://github.com/adobe-fonts/source-sans/releases/tag/3.052R), [bundled license](../app/fonts/OFL.md), [Next.js local fonts](https://nextjs.org/docs/app/getting-started/fonts).

The browser run signed in, checked the empty workspace, used Tab and Enter on the visible skip link and New order link, created and confirmed an order, saved two quotations, saved a synthetic recipient revision and policy, verified the Eligible and Ineligible labels, and signed out. The layout check found no horizontal page overflow at the tested widths. [Keyboard focus](evidence/ui-foundation/00-keyboard-focus.png).

| Viewport | Sourcing | Comparison |
| --- | --- | --- |
| 360 px | [Sourcing](evidence/ui-foundation/sourcing-360.png) | [Comparison](evidence/ui-foundation/comparison-360.png) |
| 768 px | [Sourcing](evidence/ui-foundation/sourcing-768.png) | [Comparison](evidence/ui-foundation/comparison-768.png) |
| 1280 px | [Sourcing](evidence/ui-foundation/sourcing-1280.png) | [Comparison](evidence/ui-foundation/comparison-1280.png) |

Calculated contrast from Chrome’s loaded tokens. Tested text pairs met 4.5:1 and the form-control boundary met 3:1. [WCAG contrast minimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html).

| Pair | Ratio |
| --- | ---: |
| Ink / canvas | 15.00:1 |
| Ink / surface | 15.91:1 |
| Muted / surface | 5.98:1 |
| Muted / canvas | 5.64:1 |
| Surface / primary | 9.63:1 |
| Danger / surface | 5.69:1 |
| Primary / success surface | 8.52:1 |
| Warning ink / warning surface | 7.47:1 |
| Accent / surface | 6.26:1 |
| Control border / surface | 4.19:1 |

Verification covered the named workflow and color pairs. The Lighthouse score and full WCAG conformance remain unmeasured.
