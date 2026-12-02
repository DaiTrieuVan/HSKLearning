import React, { useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { Loader2, AlertCircle } from 'lucide-react'
import { fetchProtectedPdfBytes } from '../../api/material'
import {
  getCachedPdfDocumentSync,
  getOrLoadPdfDocument,
} from '../../utils/materialCache'

interface ProtectedPdfViewerProps {
  token: string
  userId?: number | string
  materialId: number
  cacheVersion: string
  zoom: number
  currentPage: number
  initialScrollTop?: number
  onScrollTopChange?: (scrollTop: number) => void
  onTotalPages?: (total: number) => void
  onVisiblePageChange?: (page: number) => void
  protectFromDownload: boolean
  watermarkText?: string
  scrollRequestKey: number
}

const RENDER_WINDOW_RADIUS = 2

/**
 * Trình đọc & trình chiếu PDF trực tiếp trên Canvas bằng PDF.js:
 * - Tái sử dụng PDFDocumentProxy trong bộ nhớ + IndexedDB cache -> thoát ra vào lại tức thì không tải lại.
 * - Lazy / Windowed Canvas Rendering (IntersectionObserver + vùng đệm ±2 trang) giúp trang đầu hiện cực nhanh
 *   và tiết kiệm RAM cho tài liệu nhiều trang.
 * - Khi protectFromDownload=true, ẩn thanh tải/in mặc định và phủ watermark.
 */
export const ProtectedPdfViewer: React.FC<ProtectedPdfViewerProps> = ({
  token,
  userId,
  materialId,
  cacheVersion,
  zoom,
  currentPage,
  initialScrollTop = 0,
  onScrollTopChange,
  onTotalPages,
  onVisiblePageChange,
  protectFromDownload,
  watermarkText,
  scrollRequestKey,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({})
  const restoredInitialPositionRef = useRef<string | null>(null)
  const scrollSaveTimerRef = useRef<number | null>(null)

  const syncCachedDoc = getCachedPdfDocumentSync(userId, materialId, cacheVersion)
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(syncCachedDoc)
  const [numPages, setNumPages] = useState<number>(syncCachedDoc?.numPages ?? 0)
  const [defaultAspectRatio, setDefaultAspectRatio] = useState<number>(1.414)
  const [containerWidth, setContainerWidth] = useState(860)
  const [loading, setLoading] = useState(!syncCachedDoc)
  const [error, setError] = useState<string | null>(null)
  const [nearViewportPages, setNearViewportPages] = useState<Set<number>>(
    () => new Set([currentPage])
  )

  // Theo dõi chiều rộng khung chứa để tự co giãn responsive (Mobile / Tablet / Fullscreen)
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const updateWidth = () => {
      const w = el.clientWidth
      if (w > 0) setContainerWidth(w)
    }
    updateWidth()
    const observer = new ResizeObserver(updateWidth)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Nạp PDFDocumentProxy qua 2-tier cache (RAM LRU -> IndexedDB -> Network)
  useEffect(() => {
    let active = true
    const cached = getCachedPdfDocumentSync(userId, materialId, cacheVersion)
    if (cached) {
      setPdfDoc(cached)
      setNumPages(cached.numPages)
      onTotalPages?.(cached.numPages)
      setLoading(false)
      setError(null)
      return
    }

    setLoading(true)
    setError(null)

    getOrLoadPdfDocument(userId, materialId, cacheVersion, () =>
      fetchProtectedPdfBytes(token, materialId)
    )
      .then((doc) => {
        if (!active) return
        setPdfDoc(doc)
        setNumPages(doc.numPages)
        onTotalPages?.(doc.numPages)
      })
      .catch((err) => {
        if (!active) return
        setError(err instanceof Error ? err.message : 'Không thể hiển thị tệp PDF')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [token, userId, materialId, cacheVersion, onTotalPages])

  // Đo tỷ lệ khung hình từ trang 1 để giữ chiều cao chuẩn cho các trang placeholder chưa render
  useEffect(() => {
    if (!pdfDoc) return
    let cancelled = false
    pdfDoc
      .getPage(1)
      .then((page) => {
        if (cancelled) return
        const vp = page.getViewport({ scale: 1 })
        if (vp.width > 0 && vp.height > 0) {
          setDefaultAspectRatio(vp.width / vp.height)
        }
      })
      .catch(() => {
        // Giữ tỷ lệ mặc định
      })
    return () => {
      cancelled = true
    }
  }, [pdfDoc])

  // Khôi phục đúng vị trí cuộn hoặc trang đang xem dở ngay khi mở lại (1 lần cho mỗi tài liệu)
  useEffect(() => {
    const restoreKey = `${materialId}:${cacheVersion}`
    if (!pdfDoc || numPages === 0 || restoredInitialPositionRef.current === restoreKey) {
      return
    }
    restoredInitialPositionRef.current = restoreKey

    const frame = window.requestAnimationFrame(() => {
      const container = containerRef.current
      if (!container) return
      if (initialScrollTop > 0) {
        container.scrollTop = initialScrollTop
      } else if (currentPage > 1) {
        const target = pageRefs.current[currentPage]
        if (target) {
          target.scrollIntoView({ behavior: 'auto', block: 'start' })
        }
      }
    })
    return () => window.cancelAnimationFrame(frame)
  }, [pdfDoc, numPages, materialId, cacheVersion, initialScrollTop, currentPage])

  // Cuộn tới trang được chọn khi người dùng bấm Trước / Sau / Nhảy trang
  useEffect(() => {
    if (scrollRequestKey === 0) return
    const target = pageRefs.current[currentPage]
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [scrollRequestKey, currentPage])

  // Theo dõi các trang gần khung nhìn để chỉ render canvas cho vùng nhìn + đệm (±700px)
  useEffect(() => {
    const root = containerRef.current
    if (!root || numPages === 0) return

    const nearObserver = new IntersectionObserver(
      (entries) => {
        setNearViewportPages((prev) => {
          let changed = false
          const next = new Set(prev)
          for (const entry of entries) {
            const num = Number((entry.target as HTMLElement).dataset.pageNumber)
            if (Number.isNaN(num)) continue
            if (entry.isIntersecting) {
              if (!next.has(num)) {
                next.add(num)
                changed = true
              }
            } else if (next.has(num)) {
              next.delete(num)
              changed = true
            }
          }
          return changed ? next : prev
        })
      },
      { root, rootMargin: '700px 0px', threshold: 0.01 }
    )

    for (let i = 1; i <= numPages; i++) {
      const node = pageRefs.current[i]
      if (node) nearObserver.observe(node)
    }
    return () => nearObserver.disconnect()
  }, [numPages])

  // Cập nhật trang hiện tại theo vị trí cuộn tự nhiên
  useEffect(() => {
    const root = containerRef.current
    if (!root || numPages === 0 || !onVisiblePageChange) return

    const observer = new IntersectionObserver(
      (entries) => {
        let bestPage: number | null = null
        let bestRatio = 0
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= bestRatio) {
            bestRatio = entry.intersectionRatio
            const num = Number((entry.target as HTMLElement).dataset.pageNumber)
            if (!Number.isNaN(num)) bestPage = num
          }
        }
        if (bestPage != null) {
          onVisiblePageChange(bestPage)
        }
      },
      { root, threshold: [0.25, 0.5, 0.75] }
    )

    for (let i = 1; i <= numPages; i++) {
      const node = pageRefs.current[i]
      if (node) observer.observe(node)
    }
    return () => observer.disconnect()
  }, [numPages, onVisiblePageChange])

  // Lưu lại scrollTop (debounced) để khôi phục chính xác khi thoát ra vào lại
  useEffect(() => {
    return () => {
      if (scrollSaveTimerRef.current != null) {
        window.clearTimeout(scrollSaveTimerRef.current)
      }
    }
  }, [])

  const handleScroll = () => {
    if (!onScrollTopChange || !containerRef.current) return
    const top = containerRef.current.scrollTop
    if (scrollSaveTimerRef.current != null) {
      window.clearTimeout(scrollSaveTimerRef.current)
    }
    scrollSaveTimerRef.current = window.setTimeout(() => {
      onScrollTopChange(top)
    }, 180)
  }

  const baseTargetWidth = Math.max(260, Math.min(960, containerWidth - 24)) * zoom
  const estimatedPageHeight = Math.max(180, Math.round(baseTargetWidth / defaultAspectRatio))

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      className={`h-full w-full overflow-auto bg-slate-950 px-2 py-4 sm:px-6 ${
        protectFromDownload ? 'select-none print:hidden' : ''
      }`}
      onContextMenu={protectFromDownload ? (e) => e.preventDefault() : undefined}
      onDragStart={protectFromDownload ? (e) => e.preventDefault() : undefined}
    >
      {loading ? (
        <div className="flex h-full flex-col items-center justify-center gap-3 text-slate-300">
          <Loader2 size={32} className="animate-spin text-emerald-500" />
          <span className="text-sm font-medium">Đang tải tài liệu PDF...</span>
        </div>
      ) : error ? (
        <div className="mx-auto mt-10 flex max-w-md flex-col items-center gap-2 rounded-2xl border border-rose-500/30 bg-rose-950/50 px-6 py-8 text-center text-rose-200">
          <AlertCircle size={30} className="text-rose-400" />
          <p className="text-sm font-semibold">{error}</p>
        </div>
      ) : (
        <div className="mx-auto flex w-max min-w-full flex-col items-center gap-4">
          {pdfDoc &&
            Array.from({ length: numPages }, (_, idx) => idx + 1).map((pageNumber) => {
              const shouldRender =
                nearViewportPages.has(pageNumber) ||
                Math.abs(pageNumber - currentPage) <= RENDER_WINDOW_RADIUS
              return (
                <div
                  key={pageNumber}
                  ref={(el) => {
                    pageRefs.current[pageNumber] = el
                  }}
                  data-page-number={pageNumber}
                  className="flex flex-col items-center"
                >
                  <PdfPageCanvas
                    pdfDoc={pdfDoc}
                    pageNumber={pageNumber}
                    targetWidth={baseTargetWidth}
                    estimatedHeight={estimatedPageHeight}
                    shouldRender={shouldRender}
                    protectFromDownload={protectFromDownload}
                    watermarkText={watermarkText}
                  />
                </div>
              )
            })}
        </div>
      )}
    </div>
  )
}

interface PdfPageCanvasProps {
  pdfDoc: PDFDocumentProxy
  pageNumber: number
  targetWidth: number
  estimatedHeight: number
  shouldRender: boolean
  protectFromDownload: boolean
  watermarkText?: string
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  pdfDoc,
  pageNumber,
  targetWidth,
  estimatedHeight,
  shouldRender,
  protectFromDownload,
  watermarkText,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [renderedSize, setRenderedSize] = useState<{ width: number; height: number } | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!shouldRender) {
      // Giải phóng bộ nhớ GPU cho các trang nằm rất xa khung nhìn
      if (canvas && (canvas.width > 0 || canvas.height > 0)) {
        canvas.width = 0
        canvas.height = 0
      }
      return
    }

    let cancelled = false
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null

    const render = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber)
        if (cancelled) return

        const unscaledViewport = page.getViewport({ scale: 1 })
        const cssScale = targetWidth / unscaledViewport.width
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        const viewport = page.getViewport({ scale: cssScale * dpr })

        const targetCanvas = canvasRef.current
        if (!targetCanvas || cancelled) return

        const cssW = Math.floor(unscaledViewport.width * cssScale)
        const cssH = Math.floor(unscaledViewport.height * cssScale)

        targetCanvas.width = Math.floor(viewport.width)
        targetCanvas.height = Math.floor(viewport.height)
        targetCanvas.style.width = `${cssW}px`
        targetCanvas.style.height = `${cssH}px`
        setRenderedSize({ width: cssW, height: cssH })

        const ctx = targetCanvas.getContext('2d')
        if (!ctx) return

        renderTask = page.render({ canvas: targetCanvas, canvasContext: ctx, viewport })
        await renderTask.promise

        if (!cancelled && protectFromDownload && watermarkText && watermarkText.trim()) {
          drawWatermark(ctx, targetCanvas.width, targetCanvas.height, watermarkText.trim())
        }
      } catch {
        // Bỏ qua lỗi hủy task khi người dùng zoom hoặc cuộn nhanh
      }
    }

    void render()

    return () => {
      cancelled = true
      renderTask?.cancel()
    }
  }, [pdfDoc, pageNumber, targetWidth, shouldRender, protectFromDownload, watermarkText])

  const boxWidth = renderedSize ? renderedSize.width : Math.floor(targetWidth)
  const boxHeight = renderedSize ? renderedSize.height : estimatedHeight

  return (
    <div
      className="relative overflow-hidden rounded-lg bg-white shadow-xl"
      style={{ width: `${boxWidth}px`, minHeight: `${boxHeight}px` }}
    >
      <canvas ref={canvasRef} className="block" />
      <span className="pointer-events-none absolute bottom-2 right-2.5 rounded bg-slate-900/65 px-2 py-0.5 text-[10px] font-semibold text-white">
        Trang {pageNumber}
      </span>
    </div>
  )
}

function drawWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  text: string
) {
  ctx.save()
  const fontSize = Math.max(14, Math.round(width / 46))
  ctx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`
  ctx.fillStyle = 'rgba(15, 23, 42, 0.08)'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  const stepX = Math.max(320, Math.round(width / 2.4))
  const stepY = Math.max(220, Math.round(height / 2.6))

  ctx.translate(width / 2, height / 2)
  ctx.rotate((-24 * Math.PI) / 180)
  ctx.translate(-width / 2, -height / 2)

  for (let y = -height; y < height * 2; y += stepY) {
    for (let x = -width; x < width * 2; x += stepX) {
      ctx.fillText(text, x, y)
    }
  }
  ctx.restore()
}
