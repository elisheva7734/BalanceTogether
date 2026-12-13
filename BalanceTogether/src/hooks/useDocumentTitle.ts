import { useEffect } from 'react'

const APP_NAME = 'ביחד באיזון'

/** Sets the browser tab title for the current page. */
export function useDocumentTitle(title?: string): void {
  useEffect(() => {
    document.title = title ? `${title} | ${APP_NAME}` : `${APP_NAME} | Together in Balance`
  }, [title])
}
