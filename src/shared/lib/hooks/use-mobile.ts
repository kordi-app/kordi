import * as React from "react"

const NARROW_SCREEN = "(max-width: 767px)"
const HANDHELD_LANDSCAPE = "(pointer: coarse) and (orientation: landscape) and (max-height: 500px)"

export function useIsMobile(includeHandheldLandscape = false) {
  const [isMobile, setIsMobile] = React.useState<boolean | undefined>(undefined)

  React.useEffect(() => {
    const mql = window.matchMedia(includeHandheldLandscape ? `${NARROW_SCREEN}, ${HANDHELD_LANDSCAPE}` : NARROW_SCREEN)
    const onChange = () => {
      setIsMobile(mql.matches)
    }
    mql.addEventListener("change", onChange)
    setIsMobile(mql.matches)
    return () => mql.removeEventListener("change", onChange)
  }, [includeHandheldLandscape])

  return !!isMobile
}
