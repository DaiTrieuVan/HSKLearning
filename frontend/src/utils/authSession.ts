export const AUTH_EXPIRED_EVENT = 'hsk:auth-expired'
export const AUTH_STORAGE_KEY = 'hsk_auth_session'

const PUBLIC_AUTH_PATHS = [
  '/api/v1/auth/login',
  '/api/v1/auth/register',
  '/api/v1/auth/forgot-password',
  '/api/v1/auth/reset-password',
  '/api/v1/auth/logout',
]

let interceptorInstalled = false
let lastExpiredDispatchAt = 0

/**
 * Kiểm tra xem JWT có hết hạn (hoặc sắp hết hạn trong 10 giây tới) hay không.
 * Decode phần payload bằng base64url an toàn phía client để tránh bắn hàng loạt 401 khi vừa tải trang.
 */
export function isJwtExpired(token?: string | null): boolean {
  if (!token || typeof token !== 'string') return true
  const parts = token.split('.')
  if (parts.length !== 3) return false

  try {
    const base64Url = parts[1]
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    const payload = JSON.parse(atob(padded)) as { exp?: number }
    if (typeof payload.exp !== 'number') return false
    const nowSeconds = Math.floor(Date.now() / 1000)
    return payload.exp <= nowSeconds + 10
  } catch {
    return false
  }
}

/**
 * Phát sự kiện hết hạn phiên đăng nhập (có chống trùng lặp khi nhiều request cùng trả về 401).
 */
export function dispatchAuthExpired(message?: string): void {
  const now = Date.now()
  if (now - lastExpiredDispatchAt < 1000) return
  lastExpiredDispatchAt = now

  try {
    localStorage.removeItem(AUTH_STORAGE_KEY)
  } catch {
    // ignore storage errors
  }

  window.dispatchEvent(
    new CustomEvent(AUTH_EXPIRED_EVENT, {
      detail: {
        message: message || 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.',
      },
    })
  )
}

function isProtectedApiUrl(input: RequestInfo | URL): boolean {
  const urlStr =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.pathname
        : input.url

  if (!urlStr.includes('/api/')) return false
  return !PUBLIC_AUTH_PATHS.some((path) => urlStr.includes(path))
}

/**
 * Bọc window.fetch một lần duy nhất để tự động phát hiện HTTP 401 Unauthorized
 * trên tất cả các endpoint có yêu cầu xác thực, ngăn tình trạng kẹt phiên và spam 401.
 */
export function installAuthFetchInterceptor(): void {
  if (interceptorInstalled || typeof window === 'undefined' || typeof window.fetch !== 'function') {
    return
  }
  interceptorInstalled = true

  const originalFetch = window.fetch.bind(window)
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const response = await originalFetch(input, init)
    if (response.status === 401 && isProtectedApiUrl(input)) {
      dispatchAuthExpired('Phiên đăng nhập đã hết hạn hoặc không hợp lệ, vui lòng đăng nhập lại.')
    }
    return response
  }
}

