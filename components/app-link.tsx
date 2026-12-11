'use client'
// Links that preload a page when a visitor is about to open it, not when the
// link scrolls into view.
//
// next/link preloads every link on screen: the home page and /india preloaded
// 30–50 state and city pages in the background on every view, and each request
// carries a code that depends on the page the visitor is on, so Cloudflare
// rarely reuses them (Cloudflare and server review, 11 Dec 2026).
//
// - Default: no preload on sight; the page preloads when a pointer is over the
//   link, a finger touches it or it gets keyboard focus, once per link. Every
//   Centers page is built ahead or kept after its first visit, so the preload
//   brings the whole page and it opens as fast as before.
// - `prefetch={false}`: no preload at all, as before.
import NextLink from 'next/link'
import { useRouter } from 'next/navigation'
import { type ComponentProps, forwardRef, useRef } from 'react'

type Props = ComponentProps<typeof NextLink>

const AppLink = forwardRef<HTMLAnchorElement, Props>(function AppLink(
  { href, prefetch, onMouseEnter, onTouchStart, onFocus, ...rest },
  ref,
) {
  const router = useRouter()
  const done = useRef(false)
  const warm = () => {
    // once per link; only this app's own pages (a path, not another site)
    if (done.current || prefetch === false) return
    if (typeof href !== 'string' || !href.startsWith('/') || href.startsWith('//')) return
    done.current = true
    router.prefetch(href)
  }
  return (
    <NextLink
      ref={ref}
      href={href}
      {...rest}
      prefetch={false}
      onMouseEnter={(e) => {
        warm()
        onMouseEnter?.(e)
      }}
      onTouchStart={(e) => {
        warm()
        onTouchStart?.(e)
      }}
      onFocus={(e) => {
        warm()
        onFocus?.(e)
      }}
    />
  )
})

export default AppLink
