import { createIcon } from "../create-icon"

/** Sparkles */
export const SparklesIcon = createIcon("SparklesIcon", () => (
  <>
    <path d="m9 3 1.2 4.8L15 9l-4.8 1.2L9 15l-1.2-4.8L3 9l4.8-1.2z" stroke="none" style={{ fill: "var(--acqua-duo-body, currentColor)", fillOpacity: "var(--acqua-duo-body-opacity, 0.4)" }} />
    <path d="m18 14 .8 2.2L21 17l-2.2.8L18 20l-.8-2.2L15 17l2.2-.8z" stroke="none" style={{ fill: "var(--acqua-duo-detail, currentColor)", fillOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
    <path d="m18 3 .5 1.5L20 5l-1.5.5L18 7l-.5-1.5L16 5l1.5-.5z" stroke="none" style={{ fill: "var(--acqua-duo-detail, currentColor)", fillOpacity: "var(--acqua-duo-detail-opacity, 1)" }} />
  </>
))

export default SparklesIcon
