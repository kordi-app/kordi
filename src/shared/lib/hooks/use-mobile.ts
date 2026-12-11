import * as React from "react"

const NARROW_SCREEN = "(max-width: 767px)"
const TOUCH_SCREEN = "(pointer: coarse)"

export function useIsMobile(includeTouchScreens = false) {
  const [isMobile, setIsMobile] = React.useState<boolean | undefined>(undefined)

  React.useEffect(() => {
    const mql = window.matchMedia(includeTouchScreens ? `${NARROW_SCREEN}, ${TOUCH_SCREEN}` : NARROW_SCREEN)
    const onChange = () => {
      setIsMobile(mql.matches)
    }
    mql.addEventListener("change", onChange)
    setIsMobile(mql.matches)
    return () => mql.removeEventListener("change", onChange)
  }, [includeTouchScreens])

  return !!isMobile
}
