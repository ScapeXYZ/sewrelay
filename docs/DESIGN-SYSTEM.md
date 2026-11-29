# SewRelay design system

Approved by Claude. SewRelay is the provisional brand.

**Tagline:** Quotes you can compare. Payments you approve.

## Palette

| Token | Value |
| --- | --- |
| Canvas | `#FAF8F4` |
| Surface | `#FFFFFF` |
| Ink | `#1B2420` |
| Muted | `#5B665F` |
| Border | `#E3DFD6` |
| Primary | `#1F4D3A` |
| Accent | `#1F6B67` |
| Success | `#2F7D4F` |
| Warning | `#B7791F` |
| Danger | `#B3402F` |

## Typography and layout

- One self-hosted humanist sans.
- Tabular monetary numerals and system monospace for addresses and fingerprints.
- Type sizes of 14, 16, 20, 24, 32 and 44 px.
- Four-pixel spacing scale and eight- or twelve-pixel corner radii.
- Light mode only.

## Architecture and shared components

Use the existing Next.js App Router, Server Components by default, existing authenticated Server Actions, CSS variables and CSS Modules. The architecture excludes third-party UI frameworks, analytics and browser-automation frameworks.

Shared components are Button, Field, Chip, Card, Table, Banner, Stepper and Receipt.

## Approved screens

1. Public landing page.
2. Invite-only sign-in and onboarding checklist.
3. Orders workspace.
4. Order details with Quotes, Policy, Confirmation and Evidence tabs.
5. AI extraction review following 8A.2 authorization.
6. Supplier comparison.
7. Margin and spending-policy visualization.
8. Sourcing confirmation.
9. Wallet and payment screens as design specifications only.
10. Evidence and agent page shells with honest empty states.

Sourcing confirmation displays “This does not move money.” Every displayed recipient carries “Wallet control not verified.”

## Accessibility

- Mobile-first at 360 px with minimum 44 px touch targets.
- WCAG 2.2 AA target and at least 4.5:1 body text contrast.
- Visible keyboard focus, proper field labels, inline errors and an error summary.
- Statuses identifiable without color and reduced-motion support.
- `en-NG` monetary formatting and WAT display with UTC available.
- Sanitized error messages with a request ID.

## Verification targets

- Actual Chrome checks at 360, 768 and 1280 px and a keyboard walkthrough.
- Lighthouse accessibility target of at least 95 on main pages.
- Landing page JavaScript target around 150 KB or less.

These are design and verification targets for later increments. Report only observed measurements and genuine receipts, integrations or participant statements.

## Official references

- [Next.js CSS and CSS Modules](https://nextjs.org/docs/app/getting-started/css)
- [Next.js font optimization and self-hosting](https://nextjs.org/docs/app/getting-started/fonts)
- [WCAG 2.2 Contrast (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
