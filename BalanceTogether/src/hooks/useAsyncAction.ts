import { useCallback, useRef, useState } from 'react'

/**
 * Wraps an async action with a `pending` flag and blocks repeated calls while it runs,
 * so double clicks never send the same action twice. Errors are re-thrown to the caller.
 */
export function useAsyncAction<A extends unknown[], R>(action: (...args: A) => Promise<R>) {
  const [pending, setPending] = useState(false)
  const busy = useRef(false)

  const run = useCallback(
    async (...args: A): Promise<R | undefined> => {
      if (busy.current) return undefined
      busy.current = true
      setPending(true)
      try {
        return await action(...args)
      } finally {
        busy.current = false
        setPending(false)
      }
    },
    [action],
  )

  return { run, pending }
}
