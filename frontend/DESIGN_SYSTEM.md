# Design system

Tokens (Tailwind v4 `@theme` in `app/globals.css`): navy `#101828`/`#17243A`, brand `#315EFB`, canvas `#F6F7F9`, ok `#15966A`, warn `#D99A27`, bad `#D94F56`,
slate `#667085`, line `#E5E7EB`, ink `#182230`. Cards: white, 1px border, 14px radius, soft shadow. Font: Geist Sans / Geist Mono (IDs, hashes).
Semantics: green only for backend-VERIFIED states; amber = pending/uncertain; red = rejection/dispute. Every status has text + icon + tooltip (`components/shared/status.tsx`).
Wording is neutral: "Unconfirmed" never means "fake". Motion is subtle and respects `prefers-reduced-motion`. Logo: document + shield-check mark (`components/brand/logo.tsx`, `public/icon.svg`).
Accessibility: skip link, labelled forms, native `<dialog>` modals, aria-current/pressed/expanded, chart `<figcaption>` summaries.
