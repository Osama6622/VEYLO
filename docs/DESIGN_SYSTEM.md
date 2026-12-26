# VEYLO Design System

**Brand**: VEYLO — *Connect. Share. Belong.*

## 1. Color System

| Token | Light Theme | Dark Theme | Usage |
|---|---|---|---|
| `--veylo-primary` | `#4F46E5` (Indigo 600) | `#6366F1` (Indigo 500) | Primary CTAs, active nav, Human ID verified ring |
| `--veylo-violet` | `#7C3AED` (Violet 600) | `#8B5CF6` (Violet 500) | Gradients, creator highlights, Circles accents |
| `--veylo-blue` | `#2563EB` (Blue 600) | `#3B82F6` (Blue 500) | Links, info states, verified checkmarks |
| `--veylo-bg` | `#F8FAFC` | `#0B0E14` (Deep Charcoal) | Application canvas |
| `--veylo-surface` | `#FFFFFF` | `#131822` (Elevated Charcoal) | Cards, panels, modals |
| `--veylo-surface-2` | `#F1F5F9` | `#1A2130` | Inputs, secondary containers |
| `--veylo-border` | `#E2E8F0` | `#242E42` | Hairlines and dividers |
| `--veylo-text` | `#0F172A` | `#F1F5F9` | Primary copy |
| `--veylo-text-muted` | `#64748B` | `#94A3B8` | Secondary metadata |
| `--veylo-success` | `#10B981` | `#34D399` | Approved verification, positive actions |
| `--veylo-warning` | `#F59E0B` | `#FBBF24` | Pending review, context notes |
| `--veylo-danger` | `#EF4444` | `#F87171` | Destructive actions, reports |

## 2. Typography
- **Display (EN)**: `Plus Jakarta Sans`, sans-serif (700–800)
- **Body/UI (EN)**: `Inter`, system-ui, sans-serif (400–600)
- **Arabic (AR)**: `IBM Plex Sans Arabic`, sans-serif (400–700)
- **Scale**: `0.75rem`, `0.875rem`, `1rem`, `1.125rem`, `1.375rem`, `1.75rem`, `2.25rem`

## 3. Spacing, Radius & Elevation
- **Radius**: `--veylo-radius-sm: 8px`, `--veylo-radius-md: 14px`, `--veylo-radius-lg: 20px`, `--veylo-radius-pill: 9999px`
- **Motion**: `180ms cubic-bezier(0.2, 0.8, 0.2, 1)` for micro-interactions; `prefers-reduced-motion` respected.
- **RTL/LTR**: Full CSS logical properties (`margin-inline`, `padding-inline`, `inset-inline`) automatically flip for Arabic (`dir="rtl"`).

## 4. Signature UI Patterns
- **VEYLO Human ID Badge**: Indigo-to-blue gradient shield with crisp checkmark indicating one verified real-world person.
- **My Feed, My Rules Bar**: Floating pill switcher at the top of the feed allowing instant mode switching (`For You`, `Following`, `Friends`, `Latest`, `Trending`, `Interests`, `Communities`) and quick rule inspection.
- **Context Before Sharing Card**: Subtle amber-bordered provenance banner showing community context notes, sources, and edit history without partisan labels.
- **Digital Wellbeing Mode**: Optional toggle to hide engagement counters, pause infinite scroll, and activate quiet hours.
