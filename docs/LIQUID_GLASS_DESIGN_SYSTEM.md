# StudyMate AI — Liquid Glass design system

## Research basis

This web implementation follows Apple's published Liquid Glass design guidance. It is an approximation for a browser-based React application; it does not use native SwiftUI/UIKit materials.

References:
- Apple Human Interface Guidelines — Materials: https://developer.apple.com/design/human-interface-guidelines/materials
- Apple Human Interface Guidelines — Color: https://developer.apple.com/design/human-interface-guidelines/color
- Apple Human Interface Guidelines — Layout: https://developer.apple.com/design/human-interface-guidelines/layout
- Apple Technology Overview — Liquid Glass: https://developer.apple.com/documentation/TechnologyOverviews/liquid-glass
- WWDC25 — Meet Liquid Glass: https://developer.apple.com/videos/play/wwdc2025/219/
- Apple Developer — iOS 27.3 release listing (14 December 2026): https://developer.apple.com/news/releases/release-20261214g/

Apple's guidance distinguishes the functional layer from the content layer. Liquid Glass is most appropriate for navigation and controls that float above content. Dense reading surfaces should use standard materials so the interface retains clear hierarchy and legibility. The official guidance also recommends restrained colour, adaptive material appearance, depth-aware separation, touch-responsive motion, and accessibility-aware fallbacks.

The iOS 27.3 release listing confirms the release date above. This document does not claim that each visual detail below is a 27.3-only feature; the implementation uses Apple's published Liquid Glass design principles as the reference.

## Visual hierarchy

### Functional layer — Liquid Glass
Use the regular glass treatment for:
- Global top toolbar and desktop sidebar.
- Mobile navigation dock and its selected-tab lens.
- Small icon controls, popovers, profile menus and transient actions.
- Chat header identity bar uses a crisp, specular opaque surface so it does not blur the solid transcript canvas; the minimise/clear buttons and composer controls retain restrained glass materials.
- Temporary toolbars attached to readers and previews.

Clear glass is not the default for text-heavy controls. Use an opaque fallback when transparency is reduced or the browser cannot render backdrop filters.

### Content layer — standard materials
Use crisp, readable surfaces for:
- Course, assignment and deadline cards.
- Lecture Library documents and folders.
- Academic Tools forms, quiz questions and generated explanations.
- Master Notes, study guides, long-form answers and document previews.
- Settings panels and other dense information.

These surfaces share the design system's radius, border, typography, tonal hierarchy and restrained edge highlight, but do not use large backdrop blurs. Avoid glass-on-glass stacking.

## Motion and interaction

- Keep resting controls visually quiet; use small lift, compression and highlight changes on hover/press.
- Reserve saturated blue glass for selected navigation and primary actions.
- Keep iconography monochromatic on neutral glass.
- Use short, spring-like transitions; respect `prefers-reduced-motion`.
- Track pointer position only on the dock where the interaction is useful; avoid continuous global animation.

## Accessibility and performance

- All important text and controls must remain legible over both light and dark content.
- Honour `prefers-reduced-transparency` by replacing translucent surfaces with opaque equivalents.
- Honour `prefers-reduced-motion` by removing nonessential transitions and animation.
- Use a solid fallback when `backdrop-filter` is unsupported.
- Concentrate blur on a small number of functional surfaces. Do not blur every card or scrollable reading surface.

## Implementation

- Global tokens and components live in `src/liquid-glass-system.css`.
- The design-system stylesheet is imported after `src/styles.css` from `src/main.tsx`, making it the final application-wide visual layer.
- Academic Tools component-specific layout remains in `src/AcademicTools.css`; the global system harmonises its content surfaces and controls.
- The AI chat sheet and mobile navigation dock are rendered with a React portal into `document.body`. Their functional-layer styles and accessibility fallbacks therefore use body-level selectors in `src/ios27-preferences.css`; do not scope these portal rules under `.app`.
- Keep the chat identity row non-shrinking and outside the scrolling transcript. WebKit acceptance checks measure its actual bounds and use text-appropriate dimensions rather than treating a text line as a 26px icon target.
- Add regression checks to `.github/workflows/ci.yml` whenever the material hierarchy, accessibility fallbacks or responsive behaviours change.

## Token guidance

Use the variables in `src/liquid-glass-system.css` rather than hard-coded colours in new components:

- `--sm-page`, `--sm-card`, `--sm-card-raised`, `--sm-card-muted`
- `--sm-text`, `--sm-text-secondary`, `--sm-text-muted`
- `--sm-border`, `--sm-border-strong`, `--sm-accent`, `--sm-accent-soft`
- `--sm-glass`, `--sm-glass-strong`, `--sm-glass-border`, `--sm-glass-shadow`
- `--sm-radius-card`, `--sm-radius-control`, `--sm-ease`

Do not add a new competing dark-mode palette or a second global Liquid Glass layer. Extend the shared tokens and update the CI checks instead.


## Circular AI launcher
- The global AI launcher is a true circle, not a rounded-square tile.
- Use a white-and-blue regular Liquid Glass treatment: a restrained specular highlight, a subtle darkened lower edge, a fine bright rim and a soft elevation shadow.
- Keep the StudyMate glyph in a circular white/blue inset; avoid purple neon glow, excessive breathing animation, or a second glass panel behind the glyph.
- Respect reduced-transparency and reduced-motion settings while preserving a visible, high-contrast launcher.
- The full-screen chat remains a solid reading canvas; Liquid Glass is reserved for the launcher, navigation dock and small interactive controls.


## Apple platform references
The StudyMate web implementation follows the current Apple Human Interface Guidelines as a visual reference, while using web-native CSS and accessibility media queries rather than claiming to use Apple's private/system rendering APIs.

- Materials: https://developer.apple.com/design/human-interface-guidelines/materials
- Adopting Liquid Glass: https://developer.apple.com/documentation/TechnologyOverviews/adopting-liquid-glass
- Layout: https://developer.apple.com/design/human-interface-guidelines/layout
- Color: https://developer.apple.com/design/human-interface-guidelines/color

Implementation rules derived from those guidelines:
1. Keep Liquid Glass on the functional layer: navigation dock, global launcher and small interactive controls.
2. Keep reading surfaces, notes, documents, slides, forms and chat transcript on stable standard/opaque surfaces.
3. Prefer the regular, legible material for text-bearing controls; reserve highly translucent/clear treatments for visually rich media backgrounds.
4. Use color as restrained emphasis, not as a tint on every control.
5. Respect safe areas, responsive layout, larger text, reduced motion, reduced transparency and increased contrast.
6. Avoid stacked glass surfaces and excessive glow; use a fine specular highlight, subtle edge shading and controlled depth instead.
