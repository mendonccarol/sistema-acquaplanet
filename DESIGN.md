# Acqua Planet Design Notes

## 1. Product truth
- **Users:** Administrators of an aquatic academy, using the system on desktop and mobile.
- **Purpose:** Manage the academy's daily operation in one place.
- **Constraints:** Portuguese interface, administrator-only access, existing Supabase authentication and Acqua blue palette.
- **Success means:** An administrator can identify the sign-in task immediately and complete it without visual friction.
- **Real content available:** Product name and wave icon in `frontend/src/components/icons`; no approved photography supplied.

## 2. Design Read and surface types
The login is an administrative operate surface with a calm aquatic language, built in React and Tailwind.

| Surface | Type | V | M | D |
|---|---|---:|---:|---:|
| Login | operate | 4 | 2 | 5 |
| Admin app | operate | 3 | 2 | 7 |

## 3. Visual direction and project bans
- Use the existing Acqua blue palette and Plus Jakarta Sans font.
- The login pairs a dark pool-blue brand panel with a pale neutral form surface.
- Admin pages use a compact sidebar, a solid page header, and low-elevation data cards inspired by Tabler's dashboard patterns.
- Keep Tabler's layout ideas, but implement them with the existing Tailwind components and Acqua colors.
- Use pool-specific imagery only when it helps identify the product; no generic SaaS illustrations or fake metrics.
- Keep authentication controls familiar, clear, and accessible.

## 4. Color tokens

```design-tokens
fonts: Plus Jakarta Sans, system-ui
colors: #f0f9ff, #e0f2fe, #bae6fd, #7dd3fc, #38bdf8, #0ea5e9, #0284c7, #0369a1, #075985, #0c4a6e, #0f172a, #64748b, #e2e8f0, #f8fafc, #ffffff, #34d399
radii: 0, 0.5rem, 0.75rem, 1rem, 9999px
```

| Token | Value | Job |
|---|---|---|
| `--color-bg` | `#f8fafc` | Main login surface |
| `--color-surface` | `#ffffff` | Form container and controls |
| `--color-fg` | `#0f172a` | Primary text |
| `--color-muted` | `#64748b` | Supporting text |
| `--color-border` | `#e2e8f0` | Form container and control edges |
| `--color-accent` | `#0369a1` | Primary action and focus state |
| `--color-accent-fg` | `#ffffff` | Text on primary action |

## 5. Typography
- Display and text: Plus Jakarta Sans, 400–800; use the existing single-family system for a cohesive admin tool.
- Scale: 12 / 14 / 16 / 20 / 24 / 32 / 40 / 56px.
- Body: 14–16px with 1.5–1.7 leading.

## 6. Spacing and layout
- Scale: 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 96px.
- Login: asymmetric desktop split, centered single-column form on mobile; keep the primary action in the first viewport.
- Forms: 8–12px control radii and consistent 16–24px group spacing.

## 7. Components
- Controls use 8px radius; form containers use 16px radius.
- Use borders for grouping; reserve elevation for overlays.
- One filled blue primary action per view; secondary actions remain text links.

## 8. Motion
Use short color transitions for hover and focus. No entrance animation. Preserve visible keyboard focus.

## 9. Imagery and content
- Use product-owned iconography or a restrained pool-lane illustration.
- Do not use stock photos or invented customer claims.
- Copy should describe the actual administration task in plain Portuguese.

## 10. Do / Don't
| Do | Don't |
|---|---|
| Keep access and recovery flows familiar. | Add public registration or teacher profiles. |
| Use Acqua blue for the primary action and focus. | Add decorative glows, generic SaaS badges, or fabricated metrics. |
| Keep the responsive layout readable at mobile widths. | Hide key actions below the fold. |

## 11. Decision log
- 2026-12-17: Reworked login hierarchy around a product-specific pool-lane illustration and a defined form surface, keeping the existing authentication flows.
- 2026-12-17: Applied a Tabler-inspired treatment to dashboard metric cards and the page header while retaining the app's Tailwind and Acqua palette.

## 12. References
- Product color palette: `frontend/tailwind.config.cjs`.
- Login implementation: `frontend/src/pages/Login.tsx`.
- Visual reference: [Tabler repository](https://github.com/tabler/tabler) and [live demo](https://preview.tabler.io/).
