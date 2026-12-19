import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from '@tanstack/react-router'
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eraser,
  Eye,
  EyeOff,
  ImagePlus,
  Layers,
  LayoutGrid,
  Loader2,
  SlidersHorizontal,
  Lock,
  LockOpen,
  Maximize2,
  Minimize2,
  Redo2,
  RotateCcw,
  Save,
  Search,
  Smile,
  Trash2,
  Type,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { Button } from '#/components/ui/button'
import { Input, Textarea } from '#/components/ui/input'
import { Logo } from '#/components/layout/AppLayout'
import { Avatar } from '#/components/ui/avatar'
import { listTemplates, recordTemplateUse } from '#/features/templates'
import { saveProject } from '#/features/projects'
import { useCurrentUser } from '#/hooks/use-current-user'
import { cn } from '#/lib/utils'
import type { TemplateOut } from '#/lib/server/templates.server'
import type { Canvas, FabricObject } from 'fabric'

type FModule = typeof import('fabric')
type FCanvas = Canvas
type FObject = FabricObject & Record<string, any>

const FONTS = [
  'Impact',
  'Anton',
  'Bebas Neue',
  'Oswald',
  'Archivo Black',
  'Arial Black',
  'Arial',
  'Verdana',
  'Comic Sans MS',
  'Courier New',
  'Georgia',
  'Times New Roman',
]

const STICKERS = ['😂', '🤣', '😎', '🔥', '💀', '👀', '❤️', '⭐', '💯', '🚀', '🍕', '🐸', '👻', '🎉', '🤯', '😍']

const TEMPLATE_BG_NAME = 'template-bg'

/** Attach the template image as a locked object at the back of the stack. */
function attachTemplateBg(canvas: FCanvas, img: FObject) {
  const existing = canvas.getObjects().find((o) => (o as FObject).name === TEMPLATE_BG_NAME)
  if (existing) canvas.remove(existing)
  img.set({
    name: TEMPLATE_BG_NAME,
    left: 0,
    top: 0,
    originX: 'left',
    originY: 'top',
    selectable: false,
    evented: false,
    lockMovementX: true,
    lockMovementY: true,
    lockRotation: true,
    lockScalingX: true,
    lockScalingY: true,
  })
  canvas.add(img)
  canvas.sendObjectToBack(img)
}

/** Load an image element directly (avoids FabricImage.fromURL quirks). */
function loadImageEl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('image-load-failed'))
    img.src = url
  })
}

/** After loadFromJSON, re-lock any restored template background object. */
function lockTemplateBg(canvas: FCanvas) {
  for (const obj of canvas.getObjects()) {
    if ((obj as FObject).name === TEMPLATE_BG_NAME) {
      obj.set({
        originX: 'left',
        originY: 'top',
        left: 0,
        top: 0,
        selectable: false,
        evented: false,
        lockMovementX: true,
        lockMovementY: true,
        lockRotation: true,
        lockScalingX: true,
        lockScalingY: true,
      })
      canvas.sendObjectToBack(obj)
    }
  }
}
const BG_SWATCHES = ['#ffffff', '#000000', '#7c3aed', '#f59e0b', '#ec4899', '#06b6d4', '#22c55e', '#ef4444', '#facc15', '#e2e8f0']

const MAX_DIM = 1000

function fitSize(w: number, h: number): { width: number; height: number } {
  const scale = Math.min(1, MAX_DIM / Math.max(w, h))
  return { width: Math.max(200, Math.round(w * scale)), height: Math.max(200, Math.round(h * scale)) }
}

interface MemeEditorProps {
  template: TemplateOut | null
  projectJson?: unknown | null
  projectTitle?: string
  projectId?: string
  /** Homepage mode: full-viewport app chrome (no site header above). */
  homeMode?: boolean
}

type RightTab = 'text' | 'images' | 'stickers' | 'layers'
type SideFilter = 'all' | 'trending' | 'classic' | 'reaction' | 'animals' | 'gaming' | 'movies'

const SIDE_FILTERS: { id: SideFilter; label: string; categorySlug?: string; sort?: 'popular' | 'trending' }[] = [
  { id: 'all', label: 'All' },
  { id: 'trending', label: 'Trending', sort: 'trending' },
  { id: 'classic', label: 'Classic', categorySlug: 'classic-memes' },
  { id: 'reaction', label: 'Reaction', categorySlug: 'reaction-memes' },
  { id: 'animals', label: 'Animals', categorySlug: 'animals' },
  { id: 'gaming', label: 'Gaming', categorySlug: 'gaming' },
  { id: 'movies', label: 'Movies', categorySlug: 'movies' },
]

const STICKER_KEYWORDS: Record<string, string> = {
  '😂': 'laugh joy tears happy',
  '🤣': 'rofl laughing rolling',
  '😎': 'cool sunglasses',
  '🔥': 'fire hot lit',
  '💀': 'skull dead',
  '👀': 'eyes look watching',
  '❤️': 'heart love red',
  '⭐': 'star favorite',
  '💯': 'hundred perfect score',
  '🚀': 'rocket launch space',
  '🍕': 'pizza food',
  '🐸': 'frog meme',
  '👻': 'ghost spooky',
  '🎉': 'party celebrate confetti',
  '🤯': 'mind blown exploding',
  '😍': 'love hearts eyes',
}

function parseColorAlpha(value: unknown): { hex: string; alpha: number } {
  if (typeof value !== 'string' || !value) return { hex: '#000000', alpha: 0 }
  const hexMatch = value.match(/^#([0-9a-f]{6})$/i)
  if (hexMatch) return { hex: value.toLowerCase(), alpha: 1 }
  const rgba = value.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/)
  if (rgba) {
    const toHex = (n: string) => Number(n).toString(16).padStart(2, '0')
    return { hex: `#${toHex(rgba[1]!)}${toHex(rgba[2]!)}${toHex(rgba[3]!)}`, alpha: rgba[4] !== undefined ? Number(rgba[4]) : 1 }
  }
  return { hex: '#000000', alpha: 0 }
}

function withAlpha(hex: string, alpha: number): string {
  const m = hex.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i)
  if (!m) return hex
  return `rgba(${parseInt(m[1]!, 16)}, ${parseInt(m[2]!, 16)}, ${parseInt(m[3]!, 16)}, ${alpha})`
}

export function MemeEditor({ template, projectJson, projectTitle, homeMode = false }: MemeEditorProps) {
  const navigate = useNavigate()
  const pathname = useLocation({ select: (l) => l.pathname })
  const queryClient = useQueryClient()
  const { data: me } = useCurrentUser()
  const canvasElRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const fabricRef = useRef<FModule | null>(null)
  const canvasRef = useRef<FCanvas | null>(null)
  const historyRef = useRef<string[]>([])
  const redoRef = useRef<string[]>([])
  const historyTimerRef = useRef<number | null>(null)
  const loadingRef = useRef(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const [ready, setReady] = useState(false)
  const [selTick, setSelTick] = useState(0)
  const [canUndo, setCanUndo] = useState(false)
  const [canRedo, setCanRedo] = useState(false)
  const [zoomPct, setZoomPct] = useState(100)
  const [size, setSize] = useState<{ width: number; height: number }>({ width: 800, height: 600 })
  const [rightTab, setRightTab] = useState<RightTab>('text')
  const [dirty, setDirty] = useState(false)
  const [showGrid, setShowGrid] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [stickerQuery, setStickerQuery] = useState('')
  const [sideFilter, setSideFilter] = useState<SideFilter>('all')
  const [mobilePanel, setMobilePanel] = useState<'templates' | 'edit' | null>(null)
  const [currentTemplate, setCurrentTemplate] = useState<TemplateOut | null>(template)
  const editorRootRef = useRef<HTMLDivElement>(null)
  const sidebarScrollRef = useRef<HTMLDivElement>(null)
  const sidebarSentinelRef = useRef<HTMLDivElement>(null)
  const [bgColor, setBgColor] = useState('#ffffff')
  const [exportFormat, setExportFormat] = useState<'png' | 'jpeg'>('png')
  const [exportScale, setExportScale] = useState(2)
  const [exporting, setExporting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [title, setTitle] = useState(projectTitle || (template ? `${template.name} meme` : 'My meme'))
  const [templateQuery, setTemplateQuery] = useState('')
  const [copied, setCopied] = useState(false)
  const initKeyRef = useRef<string | null>(null)

  const sideFilterDef = SIDE_FILTERS.find((f) => f.id === sideFilter) ?? SIDE_FILTERS[0]
  const sidebarQuery = useInfiniteQuery({
    queryKey: ['editor-templates', templateQuery, sideFilter],
    queryFn: ({ pageParam }) =>
      listTemplates({
        data: {
          q: templateQuery || undefined,
          categorySlug: sideFilterDef.categorySlug,
          sort: sideFilterDef.sort ?? 'popular',
          limit: 24,
          offset: pageParam,
        },
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.reduce((n, p) => n + p.items.length, 0)
      return lastPage.hasMore ? loaded : undefined
    },
    staleTime: 60_000,
  })

  const bumpHistoryFlags = useCallback(() => {
    setCanUndo(historyRef.current.length > 1)
    setCanRedo(redoRef.current.length > 0)
    setDirty(historyRef.current.length > 1)
  }, [])

  const pushHistory = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas || loadingRef.current) return
    if (historyTimerRef.current) window.clearTimeout(historyTimerRef.current)
    historyTimerRef.current = window.setTimeout(() => {
      const snap = JSON.stringify(canvas.toObject(['crossOrigin', 'name', 'layerName']))
      const stack = historyRef.current
      if (stack[stack.length - 1] !== snap) {
        stack.push(snap)
        if (stack.length > 60) stack.shift()
        redoRef.current = []
      }
      bumpHistoryFlags()
    }, 250)
  }, [bumpHistoryFlags])

  const loadSnapshot = useCallback(async (json: string) => {
    const canvas = canvasRef.current
    if (!canvas) return
    loadingRef.current = true
    try {
      await canvas.loadFromJSON(JSON.parse(json))
      lockTemplateBg(canvas)
      canvas.requestRenderAll()
      // Re-apply CSS fill sizing after load (loadFromJSON keeps logical size)
      canvas.setDimensions({ width: '100%', height: '100%' }, { cssOnly: true })
    } finally {
      loadingRef.current = false
    }
    bumpHistoryFlags()
  }, [bumpHistoryFlags])

  const makeText = useCallback((fabric: FModule, canvas: FCanvas, text: string, topY: number, opts?: Partial<any>) => {
    const fontSize = Math.round(Math.max(20, canvas.width * 0.075))
    const box = new fabric.Textbox(text, {
      left: canvas.width / 2,
      top: topY,
      width: canvas.width * 0.9,
      originX: 'center',
      originY: 'top',
      fontFamily: 'Impact',
      fontSize,
      fill: '#ffffff',
      stroke: '#000000',
      strokeWidth: Math.max(1, Math.round(fontSize / 9)),
      textAlign: 'center',
      fontWeight: 'bold',
      ...opts,
    })
    return box
  }, [])

  const setBackgroundImage = useCallback(async (url: string, naturalW?: number | null, naturalH?: number | null) => {
    const fabric = fabricRef.current
    const canvas = canvasRef.current
    if (!fabric || !canvas) return
    const el = await loadImageEl(url)
    const img = new fabric.FabricImage(el)
    const iw = naturalW || el.naturalWidth || 800
    const ih = naturalH || el.naturalHeight || 600
    const { width, height } = fitSize(iw, ih)
    const oldW = canvas.width
    const oldH = canvas.height
    // Scale existing objects proportionally to the new canvas size
    if (oldW && oldH && (oldW !== width || oldH !== height)) {
      const rx = width / oldW
      const ry = height / oldH
      for (const obj of canvas.getObjects()) {
        const o = obj as FObject
        if (o.name === TEMPLATE_BG_NAME) continue
        o.set({
          left: (o.left ?? 0) * rx,
          top: (o.top ?? 0) * ry,
        })
        if (typeof o.fontSize === 'number') o.set('fontSize', Math.max(8, o.fontSize * ((rx + ry) / 2)))
        if (typeof o.scaleX === 'number') o.set('scaleX', (o.scaleX as number) * rx)
        if (typeof o.scaleY === 'number') o.set('scaleY', (o.scaleY as number) * ry)
        o.setCoords()
      }
    }
    img.set({ scaleX: width / iw, scaleY: height / ih })
    canvas.setDimensions({ width, height })
    canvas.setDimensions({ width: '100%', height: '100%' }, { cssOnly: true })
    attachTemplateBg(canvas, img)
    canvas.backgroundColor = '#ffffff'
    setBgColor('#ffffff')
    setSize({ width, height })
    canvas.requestRenderAll()
  }, [])

  // --- Init (once per mount) -------------------------------------------------
  useEffect(() => {
    let disposed = false
    const init = async () => {
      const fabric = await import('fabric')
      if (disposed || !canvasElRef.current) return
      fabricRef.current = fabric

      const initialW = template?.width || 800
      const initialH = template?.height || 600
      const { width, height } = fitSize(initialW, initialH)

      const canvas = new fabric.Canvas(canvasElRef.current, {
        width,
        height,
        backgroundColor: '#ffffff',
        preserveObjectStacking: true,
        stopContextMenu: true,
      })
      canvasRef.current = canvas
      setSize({ width, height })

      canvas.on('object:added', () => {
        pushHistory()
        setSelTick((t) => t + 1)
      })
      canvas.on('object:modified', () => {
        pushHistory()
        setSelTick((t) => t + 1)
      })
      canvas.on('object:removed', () => {
        pushHistory()
        setSelTick((t) => t + 1)
      })
      canvas.on('selection:created', () => setSelTick((t) => t + 1))
      canvas.on('selection:updated', () => setSelTick((t) => t + 1))
      canvas.on('selection:cleared', () => setSelTick((t) => t + 1))

      loadingRef.current = true
      if (projectJson) {
        try {
          await canvas.loadFromJSON(projectJson as any)
          lockTemplateBg(canvas)
        } catch {
          setError('Could not load the saved project canvas.')
        }
      } else {
        if (template?.imageUrl) {
          try {
            const el = await loadImageEl(template.imageUrl)
            const img = new fabric.FabricImage(el)
            img.set({ scaleX: width / (template.width || el.naturalWidth), scaleY: height / (template.height || el.naturalHeight) })
            attachTemplateBg(canvas, img)
          } catch {
            setError('Could not load the template image (it may block hotlinking).')
          }
        } else {
          canvas.backgroundColor = '#ffffff'
        }
        const top = makeText(fabric, canvas, 'TOP TEXT', Math.round(height * 0.04))
        const bottom = makeText(fabric, canvas, 'BOTTOM TEXT', Math.round(height * 0.88))
        canvas.add(top, bottom)
      }
      loadingRef.current = false
      initKeyRef.current = projectJson ? 'project' : template?.slug ?? 'blank'
      canvas.setDimensions({ width: '100%', height: '100%' }, { cssOnly: true })
      canvas.requestRenderAll()
      historyRef.current = [JSON.stringify(canvas.toObject(['crossOrigin', 'name', 'layerName']))]
      redoRef.current = []
      bumpHistoryFlags()
      setReady(true)
    }
    void init()
    return () => {
      disposed = true
      canvasRef.current?.dispose()
      canvasRef.current = null
      fabricRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // If the template/project arrived after first mount (client-side loader
  // resolution), apply it now (objects rescale proportionally for templates).
  useEffect(() => {
    const canvas = canvasRef.current
    if (!ready || !canvas || initKeyRef.current !== 'blank') return
    if (projectJson) {
      initKeyRef.current = 'project'
      void (async () => {
        loadingRef.current = true
        try {
          await canvas.loadFromJSON(projectJson as any)
          lockTemplateBg(canvas)
          canvas.setDimensions({ width: '100%', height: '100%' }, { cssOnly: true })
          canvas.requestRenderAll()
          historyRef.current = [JSON.stringify(canvas.toObject(['crossOrigin', 'name', 'layerName']))]
          redoRef.current = []
          bumpHistoryFlags()
        } catch {
          setError('Could not load the saved project canvas.')
        } finally {
          loadingRef.current = false
        }
      })()
      return
    }
    if (template) {
      initKeyRef.current = template.slug
      setCurrentTemplate(template)
      void setBackgroundImage(template.imageUrl, template.width, template.height)
      if (!projectTitle) setTitle(`${template.name} meme`)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, template?.slug, projectJson])

  const selected: FObject | null = useMemo(() => {
    void selTick
    const canvas = canvasRef.current
    if (!canvas) return null
    const active = canvas.getActiveObject()
    return (active as FObject | undefined) ?? null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selTick, ready])

  const patchSelected = useCallback((patch: Record<string, unknown>) => {
    const canvas = canvasRef.current
    const obj = canvas?.getActiveObject() as FObject | undefined
    if (!canvas || !obj) return
    obj.set(patch as any)
    if (typeof (obj as any).initDimensions === 'function') (obj as any).initDimensions()
    obj.setCoords()
    canvas.requestRenderAll()
    pushHistory()
    setSelTick((t) => t + 1)
  }, [pushHistory])

  const addText = useCallback((preset?: string) => {
    const fabric = fabricRef.current
    const canvas = canvasRef.current
    if (!fabric || !canvas) return
    const y = canvas.height / 2 + (canvas.getObjects().length % 3) * 28 - 40
    const box = makeText(fabric, canvas, preset ?? 'YOUR TEXT', y)
    canvas.add(box); canvas.setActiveObject(box)
    canvas.requestRenderAll()
    setSelTick((t) => t + 1)
  }, [makeText])

  const addEmoji = useCallback((emoji: string) => {
    const fabric = fabricRef.current
    const canvas = canvasRef.current
    if (!fabric || !canvas) return
    const box = new fabric.Textbox(emoji, {
      left: canvas.width / 2,
      top: canvas.height / 2,
      width: 120,
      originX: 'center',
      originY: 'center',
      fontFamily: "'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif",
      fontSize: 72,
      textAlign: 'center',
    })
    canvas.add(box); canvas.setActiveObject(box)
    canvas.requestRenderAll()
    setSelTick((t) => t + 1)
  }, [])

  const uploadAndAddImage = useCallback(async (file: File | null) => {
    const fabric = fabricRef.current
    const canvas = canvasRef.current
    if (!fabric || !canvas || !file) return
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('Only JPG, PNG, WebP or GIF images are supported.')
      return
    }
    if (file.size > 15 * 1024 * 1024) {
      setError('Image is too large (max 15 MB).')
      return
    }
    setError(null)
    let src = URL.createObjectURL(file)
    // Logged-in users: persist to object storage first so saved projects stay valid.
    if (me) {
      try {
        const fd = new FormData()
        fd.append('file', file)
        fd.append('purpose', 'project')
        const res = await fetch('/api/upload', { method: 'POST', body: fd, credentials: 'include' })
        const json = await res.json().catch(() => ({}))
        if (res.ok && json.url) src = json.url
      } catch {
        /* fall back to local object URL */
      }
    }
    try {
      const el = await loadImageEl(src)
      const img = new fabric.FabricImage(el)
      const targetW = Math.min(canvas.width * 0.5, el.naturalWidth || 300)
      if (img.width) img.scaleToWidth(targetW)
      img.set({ left: canvas.width / 2, top: canvas.height / 2, originX: 'center', originY: 'center' })
      canvas.add(img); canvas.setActiveObject(img)
      canvas.requestRenderAll()
      setSelTick((t) => t + 1)
    } catch {
      setError('Could not load that image into the editor.')
    }
  }, [me])

  const deleteSelected = useCallback(() => {
    const canvas = canvasRef.current
    const obj = canvas?.getActiveObject()
    if (!canvas || !obj) return
    canvas.remove(obj)
    canvas.discardActiveObject()
    canvas.requestRenderAll()
    setSelTick((t) => t + 1)
  }, [])

  const duplicateSelected = useCallback(async () => {
    const canvas = canvasRef.current
    const obj = canvas?.getActiveObject() as FObject | undefined
    if (!canvas || !obj) return
    const cloned = (await obj.clone()) as FObject
    cloned.set({ left: (cloned.left ?? 0) + 24, top: (cloned.top ?? 0) + 24 })
    canvas.add(cloned); canvas.setActiveObject(cloned)
    canvas.requestRenderAll()
    setSelTick((t) => t + 1)
  }, [])

  const undo = useCallback(async () => {
    const stack = historyRef.current
    if (stack.length < 2) return
    const current = stack.pop()!
    redoRef.current.push(current)
    await loadSnapshot(stack[stack.length - 1]!)
    bumpHistoryFlags()
  }, [loadSnapshot, bumpHistoryFlags])

  const redo = useCallback(async () => {
    const next = redoRef.current.pop()
    if (!next) return
    historyRef.current.push(next)
    await loadSnapshot(next)
    bumpHistoryFlags()
  }, [loadSnapshot, bumpHistoryFlags])

  const resetEditor = useCallback(async () => {
    const fabric = fabricRef.current
    const canvas = canvasRef.current
    if (!fabric || !canvas) return
    if (!window.confirm('Reset the editor? All current edits will be lost.')) return
    loadingRef.current = true
    canvas.clear()
    canvas.backgroundColor = '#ffffff'
    if (template?.imageUrl) {
      const { width, height } = fitSize(template.width || 800, template.height || 600)
      canvas.setDimensions({ width, height })
      
      setSize({ width, height })
      try {
        const el = await loadImageEl(template.imageUrl)
        const img = new fabric.FabricImage(el)
        img.set({ scaleX: width / (template.width || el.naturalWidth), scaleY: height / (template.height || el.naturalHeight) })
        attachTemplateBg(canvas, img)
      } catch { /* keep blank bg */ }
    }
    canvas.add(makeText(fabric, canvas, 'TOP TEXT', Math.round(canvas.height * 0.04)))
    canvas.add(makeText(fabric, canvas, 'BOTTOM TEXT', Math.round(canvas.height * 0.88)))
    loadingRef.current = false
    canvas.setDimensions({ width: '100%', height: '100%' }, { cssOnly: true })
    canvas.requestRenderAll()
    historyRef.current = [JSON.stringify(canvas.toObject(['crossOrigin', 'name', 'layerName']))]
    redoRef.current = []
    bumpHistoryFlags()
    setZoomPct(100)
    setSelTick((t) => t + 1)
    setNotice('Editor reset to the classic top/bottom layout.')
  }, [template, makeText, bumpHistoryFlags])

  const setZoom = useCallback((pct: number) => {
    const fabric = fabricRef.current
    const canvas = canvasRef.current
    if (!fabric || !canvas) return
    const clamped = Math.min(400, Math.max(25, pct))
    canvas.zoomToPoint(new fabric.Point(canvas.width / 2, canvas.height / 2), clamped / 100)
    setZoomPct(clamped)
  }, [])

  const fitToScreen = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.setViewportTransform([1, 0, 0, 1, 0, 0])
    setZoomPct(100)
  }, [])

  // Keyboard shortcuts (ignored while typing in inputs)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const tag = target?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) return
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key.toLowerCase() === 'z' && e.shiftKey) {
        e.preventDefault()
        void redo()
      } else if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        void undo()
      } else if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        void duplicateSelected()
      } else if ((e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault()
        deleteSelected()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [undo, redo, duplicateSelected, deleteSelected])

  const exportDataUrl = useCallback(async (format: 'png' | 'jpeg') => {
    const canvas = canvasRef.current
    if (!canvas) throw new Error('Editor not ready')
    try {
      await document.fonts.ready
    } catch { /* fonts API unavailable */ }
    const prevBg = canvas.backgroundColor
    if (format === 'jpeg' && !prevBg) canvas.backgroundColor = '#ffffff'
    const url = canvas.toDataURL({ format, quality: 0.92, multiplier: exportScale })
    if (format === 'jpeg' && !prevBg) {
      canvas.backgroundColor = prevBg
      canvas.requestRenderAll()
    }
    return url
  }, [exportScale])

  const download = useCallback(async () => {
    setExporting(true)
    setError(null)
    setNotice(null)
    try {
      const url = await exportDataUrl(exportFormat)
      const a = document.createElement('a')
      a.href = url
      a.download = `${(title || 'meme').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60) || 'meme'}.${exportFormat === 'jpeg' ? 'jpg' : 'png'}`
      a.click()
      setNotice('Meme downloaded.')
    } catch {
      setError('Export failed — your browser may have blocked the image (CORS). Try downloading again or use a different template.')
    } finally {
      setExporting(false)
    }
  }, [exportDataUrl, exportFormat, title])

  const copyToClipboard = useCallback(async () => {
    setError(null)
    try {
      const url = await exportDataUrl('png')
      const blob = await (await fetch(url)).blob()
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Copying to clipboard is not supported in this browser — download instead.')
    }
  }, [exportDataUrl])

  const saveMutation = useMutation({
    mutationFn: async () => {
      const canvas = canvasRef.current
      if (!canvas) throw new Error('Editor not ready')
      const dataUrl = await exportDataUrl('png')
      const blob = await (await fetch(dataUrl)).blob()
      // Persist the rendered PNG to object storage first (no binaries in Postgres)
      const fd = new FormData()
      fd.append('file', new File([blob], 'meme.png', { type: 'image/png' }))
      fd.append('purpose', 'project')
      const up = await fetch('/api/upload', { method: 'POST', body: fd, credentials: 'include' })
      const upJson = await up.json().catch(() => ({}))
      if (!up.ok || !upJson.url) throw new Error(upJson.error || 'Image upload failed.')
      return saveProject({
        data: {
          title: title.trim() || 'Untitled meme',
          templateId: template?.id ?? null,
          imageUrl: upJson.url,
          canvasJson: canvas.toObject(['crossOrigin', 'name', 'layerName']) as unknown,
        },
      })
    },
    onSuccess: () => {
      setNotice('Project saved to My Memes.')
      // Saved state becomes the new baseline — no longer "unsaved".
      const canvas = canvasRef.current
      if (canvas) {
        historyRef.current = [JSON.stringify(canvas.toObject(['crossOrigin', 'name', 'layerName']))]
        redoRef.current = []
        bumpHistoryFlags()
      }
      void queryClient.invalidateQueries({ queryKey: ['projects'] })
    },
    onError: (e) => setError(e instanceof Error ? e.message : 'Could not save this project.'),
  })

  const handleSave = () => {
    if (!me) {
      void navigate({ to: '/login', search: { redirect: template ? `/create/${template.slug}` : '/create' } })
      return
    }
    setSaving(true)
    saveMutation.mutate(undefined, { onSettled: () => setSaving(false) })
  }

  const isTextObj = selected && ['textbox', 'i-text', 'text'].includes(selected.type || '')
  const isImage = selected && selected.type === 'image'

  // --- Workspace helpers -----------------------------------------------------

  const switchTemplate = useCallback(
    (t: TemplateOut) => {
      if (currentTemplate?.id === t.id) return
      const canvas = canvasRef.current
      const extraObjects = (canvas?.getObjects().length ?? 0) > 3
      if (
        dirty &&
        extraObjects &&
        !window.confirm(
          'Switch template? Your text and layers will be kept and rescaled to fit the new template.',
        )
      ) {
        return
      }
      setCurrentTemplate(t)
      initKeyRef.current = t.slug
      void setBackgroundImage(t.imageUrl, t.width, t.height)
      void recordTemplateUse({ data: { slug: t.slug } }).catch(() => {})
      setTitle(`${t.name} meme`)
      setNotice(`Template switched to ${t.name}.`)
    },
    [currentTemplate?.id, dirty, setBackgroundImage],
  )

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [])

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen()
      } else {
        await editorRootRef.current?.requestFullscreen()
      }
    } catch {
      /* fullscreen unavailable */
    }
  }, [])

  // Sidebar infinite scroll sentinel
  useEffect(() => {
    const node = sidebarSentinelRef.current
    if (!node) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && sidebarQuery.hasNextPage && !sidebarQuery.isFetchingNextPage) {
          void sidebarQuery.fetchNextPage()
        }
      },
      { root: sidebarScrollRef.current, rootMargin: '240px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sidebarQuery.hasNextPage, sidebarQuery.isFetchingNextPage, sideFilter, templateQuery])

  const layerLabel = useCallback((obj: FObject): string => {
    const named = (obj as FObject).layerName
    if (typeof named === 'string' && named.trim()) return named
    if (obj.name === TEMPLATE_BG_NAME) return 'Template background'
    if (typeof obj.text === 'string' && obj.text.trim()) return obj.text.trim().slice(0, 28)
    if (obj.type === 'image') return 'Image'
    return obj.type || 'Object'
  }, [])

  const setLayerName = useCallback(
    (obj: FObject, name: string) => {
      obj.set('layerName' as never, name as never)
      obj.dirty = true
      canvasRef.current?.requestRenderAll()
      pushHistory()
      setSelTick((t) => t + 1)
    },
    [pushHistory],
  )

  const toggleLayerVisible = useCallback(
    (obj: FObject) => {
      obj.set('visible', !obj.visible)
      obj.dirty = true
      canvasRef.current?.requestRenderAll()
      pushHistory()
      setSelTick((t) => t + 1)
    },
    [pushHistory],
  )

  const isLayerLocked = (obj: FObject): boolean =>
    Boolean(obj.lockMovementX && obj.lockMovementY) && obj.selectable === false

  const toggleLayerLock = useCallback(
    (obj: FObject) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const locked = isLayerLocked(obj)
      if (locked) {
        obj.set({ selectable: true, evented: true, lockMovementX: false, lockMovementY: false, lockRotation: false, lockScalingX: false, lockScalingY: false })
      } else {
        obj.set({ selectable: false, lockMovementX: true, lockMovementY: true, lockRotation: true, lockScalingX: true, lockScalingY: true })
        if (canvas.getActiveObject() === obj) canvas.discardActiveObject()
      }
      obj.dirty = true
      canvas.requestRenderAll()
      pushHistory()
      setSelTick((t) => t + 1)
    },
    [pushHistory],
  )

  const moveLayer = useCallback(
    (obj: FObject, dir: 'up' | 'down') => {
      const canvas = canvasRef.current
      if (!canvas) return
      if (dir === 'up') canvas.bringObjectForward(obj)
      else canvas.sendObjectBackwards(obj)
      canvas.requestRenderAll()
      pushHistory()
      setSelTick((t) => t + 1)
    },
    [pushHistory],
  )

  const layerButtons = (
    <>
      <Button variant="ghost" size="iconSm" aria-label="Bring forward" disabled={!selected} onClick={() => { const c = canvasRef.current; const o = c?.getActiveObject(); if (c && o) { c.bringObjectToFront(o); pushHistory() } }}>
        <ArrowUp aria-hidden />
      </Button>
      <Button variant="ghost" size="iconSm" aria-label="Send backward" disabled={!selected} onClick={() => { const c = canvasRef.current; const o = c?.getActiveObject(); if (c && o) { c.sendObjectToBack(o); pushHistory() } }}>
        <ArrowDown aria-hidden />
      </Button>
      <Button variant="ghost" size="iconSm" aria-label="Duplicate selected" disabled={!selected} onClick={() => void duplicateSelected()}>
        <Copy aria-hidden />
      </Button>
      <Button variant="ghost" size="iconSm" aria-label="Delete selected" disabled={!selected} onClick={deleteSelected} className="text-red-500 hover:text-red-600">
        <Trash2 aria-hidden />
      </Button>
    </>
  )

  const objects = useMemo(() => {
    void selTick
    const canvas = canvasRef.current
    return canvas ? [...canvas.getObjects()].reverse() : []
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selTick, ready])

  const sidebarItems = sidebarQuery.data?.pages.flatMap((p) => p.items) ?? []

  // Fit the canvas into the available workspace (width AND height) so the
  // whole template is visible without scrolling — preview size only;
  // export always uses the full logical resolution.
  const stageAreaRef = useRef<HTMLDivElement>(null)
  const [stageW, setStageW] = useState<number | null>(null)
  useEffect(() => {
    const el = stageAreaRef.current
    if (!el) return
    const update = () => {
      const availW = el.clientWidth - 24
      const availH = el.clientHeight - 16
      if (availW <= 0 || availH <= 0) return
      const aspect = size.width / Math.max(1, size.height)
      setStageW(Math.max(220, Math.min(availW, availH * aspect, 820)))
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [size.width, size.height])

  const selectLayerObject = (obj: FObject) => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.setActiveObject(obj as never)
    canvas.requestRenderAll()
    setSelTick((t) => t + 1)
  }

  const ORANGE = 'bg-[#FF6B35] text-white hover:bg-[#f55a24]'

  return (
    <div
      ref={editorRootRef}
      className={cn(
        'flex flex-col bg-[#F7F7F5] text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50',
        homeMode
          ? 'h-[100dvh] overflow-hidden'
          : 'min-h-[calc(100vh-4rem)] overflow-x-hidden lg:h-[calc(100vh-4rem)] lg:overflow-hidden',
      )}
    >
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        aria-label="Upload an image to add to the canvas"
        onChange={(e) => void uploadAndAddImage(e.target.files?.[0] ?? null)}
      />

      {/* ---------- Header toolbar ---------- */}
      <header
        className={cn(
          'sticky z-30 flex h-14 shrink-0 items-center gap-2 border-b border-[#E5E5E5] bg-white px-4 dark:border-zinc-800 dark:bg-zinc-900 sm:px-6',
          homeMode ? 'top-0' : 'top-16',
        )}
      >
        {homeMode ? (
          <>
            <Link to="/" className="flex shrink-0 items-center gap-2" aria-label="MemeCraft home">
              <Logo compact />
              <span className="hidden leading-none md:block">
                <span className="block text-[15px] font-black tracking-tight text-zinc-900 dark:text-white">
                  Meme<span className="text-brand-600 dark:text-brand-400">Craft</span>
                </span>
                <span className="mt-0.5 block text-[9px] font-bold uppercase tracking-[0.18em] text-zinc-400">Meme Maker</span>
              </span>
            </Link>
            <div className="mx-auto flex min-w-0 flex-1 items-center justify-center gap-3 px-2">
              <nav aria-label="Primary" className="hidden shrink-0 items-center gap-1 md:flex">
                {(
                  [
                    ['/templates', 'Templates', pathname.startsWith('/templates')],
                    ['/popular', 'Popular', pathname.startsWith('/popular')],
                    ['/categories', 'Categories', pathname.startsWith('/categories')],
                  ] as const
                ).map(([to, label, active]) => (
                  <Link
                    key={to}
                    to={to}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'rounded-full px-3 py-1.5 text-sm font-semibold transition-colors',
                      active
                        ? 'bg-[#FFF0E9] text-[#FF6B35] dark:bg-[#FF6B35]/15'
                        : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white',
                    )}
                  >
                    {label}
                  </Link>
                ))}
              </nav>
              <div className="relative min-w-0 flex-1 sm:max-w-md">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-zinc-400" aria-hidden />
                <Input
                  value={templateQuery}
                  onChange={(e) => setTemplateQuery(e.target.value)}
                  placeholder="Search templates…"
                  aria-label="Search templates"
                  className="h-9 rounded-full border-0 bg-zinc-100 pl-8 pr-8 text-sm dark:bg-zinc-800"
                />
                {templateQuery && (
                  <button
                    type="button"
                    aria-label="Clear template search"
                    onClick={() => setTemplateQuery('')}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700 dark:hover:bg-zinc-700"
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                )}
              </div>
            </div>
            <span className="hidden lg:block">
              <span className="flex items-center gap-0.5">
                <Button variant="ghost" size="iconSm" aria-label="Undo (Ctrl+Z)" disabled={!canUndo} onClick={() => void undo()}>
                  <Undo2 aria-hidden />
                </Button>
                <Button variant="ghost" size="iconSm" aria-label="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={() => void redo()}>
                  <Redo2 aria-hidden />
                </Button>
              </span>
            </span>
          </>
        ) : (
          <>
            <Logo compact />
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                if (dirty && !window.confirm('You have unsaved changes. Leave the editor anyway?')) return
                void navigate({ to: '/templates' })
              }}
            >
              <ArrowLeft aria-hidden /> <span className="hidden sm:inline">Templates</span>
            </Button>
            <div className="min-w-0 flex-1 px-2 text-center">
              <p className="truncate text-sm font-bold text-zinc-900 dark:text-zinc-50">
                {currentTemplate?.name ?? (projectTitle ? 'Saved project' : 'Blank canvas')}
              </p>
              {dirty ? (
                <p className="flex items-center justify-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden /> Unsaved changes
                </p>
              ) : (
                <p className="hidden text-[11px] text-zinc-400 sm:block">All changes saved</p>
              )}
            </div>
            <Button variant="ghost" size="iconSm" aria-label="Undo (Ctrl+Z)" disabled={!canUndo} onClick={() => void undo()}>
              <Undo2 aria-hidden />
            </Button>
            <Button variant="ghost" size="iconSm" aria-label="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={() => void redo()}>
              <Redo2 aria-hidden />
            </Button>
          </>
        )}
        <Button variant="ghost" size="iconSm" aria-label="Reset editor" onClick={() => void resetEditor()}>
          <RotateCcw aria-hidden />
        </Button>
        {homeMode &&
          (me ? (
            <Link
              to="/settings"
              aria-label="Your profile settings"
              className="ml-1 shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B35]"
            >
              <Avatar src={me.image} name={me.name} size="sm" />
            </Link>
          ) : (
            <Button variant="ghost" size="sm" className="ml-1 shrink-0" onClick={() => void navigate({ to: '/login' })}>
              Log in
            </Button>
          ))}
        <span className="mx-1 hidden h-5 w-px bg-zinc-200 dark:bg-zinc-800 sm:block" aria-hidden />
        <Button size="sm" className={cn('shrink-0 rounded-lg font-bold', ORANGE)} onClick={() => void download()} disabled={!ready || exporting}>
          {exporting ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />}
          <span className="hidden sm:inline">{exporting ? 'Exporting…' : 'Download Meme'}</span>
          <span className="sm:hidden">Download</span>
        </Button>
      </header>

      {mobilePanel && (
        <button
          type="button"
          aria-label="Close panel"
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setMobilePanel(null)}
        />
      )}

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* ---------- LEFT: Templates ---------- */}
        <aside
          className={cn(
            'fixed inset-y-0 left-0 z-50 flex w-[85vw] max-w-[300px] -translate-x-full flex-col border-r border-[#E5E5E5] bg-white shadow-2xl transition-transform duration-200 dark:border-zinc-800 dark:bg-zinc-900 lg:static lg:z-auto lg:w-[260px] lg:max-w-none lg:-translate-x-0 lg:shadow-none',
            mobilePanel === 'templates' && 'translate-x-0',
          )}
          aria-label="Meme templates"
        >
          <div className="border-b border-[#E5E5E5] p-3 dark:border-zinc-800">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">Templates</h2>
              <span className="flex items-center gap-1">
                <span className="text-[11px] font-medium text-zinc-400">
                  {sidebarQuery.data?.pages[0]?.total ?? sidebarItems.length} templates
                </span>
                <Button variant="ghost" size="iconSm" className="rounded-full lg:hidden" aria-label="Close templates panel" onClick={() => setMobilePanel(null)}>
                  <X aria-hidden />
                </Button>
              </span>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-zinc-400" aria-hidden />
              <Input
                value={templateQuery}
                onChange={(e) => setTemplateQuery(e.target.value)}
                placeholder="Search templates…"
                aria-label="Search templates"
                className="h-9 rounded-lg pl-8 pr-8 text-sm"
              />
              {templateQuery && (
                <button
                  type="button"
                  aria-label="Clear template search"
                  onClick={() => setTemplateQuery('')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              )}
            </div>
            <div className="scroll-thin -mx-1 mt-2.5 flex gap-1 overflow-x-auto px-1 pb-0.5" role="group" aria-label="Template categories">
              {SIDE_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={sideFilter === f.id}
                  onClick={() => setSideFilter(f.id)}
                  className={cn(
                    'shrink-0 rounded-full px-2.5 py-1 text-xs font-bold transition',
                    sideFilter === f.id
                      ? 'bg-[#FF6B35] text-white'
                      : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700',
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div ref={sidebarScrollRef} className="min-h-0 flex-1 overflow-y-auto p-2">
            {sidebarQuery.isPending ? (
              <div className="grid grid-cols-2 gap-2" aria-label="Loading templates">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="animate-pulse">
                    <div className="aspect-square rounded-lg bg-zinc-200/80 dark:bg-zinc-800/80" />
                    <div className="mt-1.5 h-3 w-2/3 rounded bg-zinc-200/80 dark:bg-zinc-800/80" />
                  </div>
                ))}
              </div>
            ) : sidebarQuery.isError ? (
              <div className="p-3 text-center" role="alert">
                <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">Templates unavailable</p>
                <p className="mt-1 text-xs text-zinc-400">The library could not be reached.</p>
                <Button size="sm" variant="secondary" className="mt-2.5" onClick={() => void sidebarQuery.refetch()}>
                  Try again
                </Button>
              </div>
            ) : !sidebarItems.length ? (
              <div className="p-4 text-center">
                <LayoutGrid className="mx-auto size-7 text-zinc-300 dark:text-zinc-600" aria-hidden />
                <p className="mt-2 text-sm font-semibold text-zinc-700 dark:text-zinc-200">No templates found</p>
                <p className="mt-0.5 text-xs text-zinc-400">
                  {templateQuery ? `Nothing matches “${templateQuery}”.` : 'Nothing in this category yet.'}
                </p>
                {templateQuery && (
                  <Button size="sm" variant="secondary" className="mt-2.5" onClick={() => setTemplateQuery('')}>
                    Clear search
                  </Button>
                )}
              </div>
            ) : (
              <>
                <div className="flex gap-2 overflow-x-auto pb-1 lg:grid lg:grid-cols-2 lg:overflow-visible">
                  {sidebarItems.map((t) => {
                    const isSelected = currentTemplate?.id === t.id
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => switchTemplate(t)}
                        aria-pressed={isSelected}
                        className="group w-24 shrink-0 text-left lg:w-auto"
                        title={t.name}
                      >
                        <span className="relative block overflow-hidden rounded-lg">
                          <img
                            src={t.imageUrl}
                            alt={t.name}
                            loading="lazy"
                            className={cn(
                              'aspect-square w-full object-cover transition group-hover:scale-105',
                              isSelected ? 'ring-2 ring-[#FF6B35] ring-offset-1 dark:ring-offset-zinc-900' : 'ring-1 ring-zinc-200 dark:ring-zinc-800',
                            )}
                          />
                          {isSelected && (
                            <span className="absolute right-1 top-1 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[#FF6B35] text-white shadow">
                              <Check className="size-3" aria-hidden />
                            </span>
                          )}
                        </span>
                        <span
                          className={cn(
                            'mt-1 block truncate text-[11px] font-semibold',
                            isSelected ? 'text-[#FF6B35]' : 'text-zinc-600 dark:text-zinc-300',
                          )}
                        >
                          {t.name}
                        </span>
                      </button>
                    )
                  })}
                </div>
                <div ref={sidebarSentinelRef} aria-hidden="true" />
                {sidebarQuery.isFetchingNextPage && (
                  <p className="flex items-center justify-center gap-1.5 py-2 text-[11px] font-medium text-zinc-400">
                    <Loader2 className="size-3.5 animate-spin" aria-hidden /> Loading more…
                  </p>
                )}
              </>
            )}
          </div>
        </aside>

        {/* ---------- CENTER: Workspace ---------- */}
        <main className="order-1 flex min-h-0 min-w-0 flex-1 flex-col lg:order-2 lg:overflow-y-auto" aria-label="Canvas workspace">
          <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 sm:px-4">
            <span className="flex items-center gap-1.5 lg:hidden">
              <Button variant="outline" size="sm" className="rounded-lg" onClick={() => setMobilePanel('templates')}>
                <LayoutGrid aria-hidden /> Templates
              </Button>
              <Button variant="outline" size="sm" className="rounded-lg" onClick={() => setMobilePanel('edit')}>
                <SlidersHorizontal aria-hidden /> Edit
              </Button>
            </span>
            <div className="min-w-0">
              <h2 className="max-w-56 truncate text-sm font-bold text-zinc-900 dark:text-zinc-50 sm:max-w-xs">
                {currentTemplate?.name ?? 'Blank canvas'}
              </h2>
              <p className="text-[11px] font-medium text-zinc-400">
                {size.width} × {size.height} px{currentTemplate ? ` · ${currentTemplate.source}` : ''}
              </p>
            </div>
            <div className="ml-auto flex items-center gap-0.5 rounded-lg border border-[#E5E5E5] bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-900" role="group" aria-label="Canvas view controls">
              <Button variant="ghost" size="iconSm" aria-label="Zoom out" onClick={() => setZoom(zoomPct - 25)}>
                <ZoomOut aria-hidden />
              </Button>
              <button
                type="button"
                onClick={() => setZoom(100)}
                className="w-12 text-center text-xs font-bold tabular-nums text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white"
                aria-label="Reset zoom to 100 percent"
              >
                {zoomPct}%
              </button>
              <Button variant="ghost" size="iconSm" aria-label="Zoom in" onClick={() => setZoom(zoomPct + 25)}>
                <ZoomIn aria-hidden />
              </Button>
              <span className="mx-0.5 h-4 w-px bg-zinc-200 dark:bg-zinc-800" aria-hidden />
              <Button variant="ghost" size="sm" onClick={fitToScreen}>
                <Maximize2 aria-hidden /> Fit
              </Button>
              <Button
                variant="ghost"
                size="iconSm"
                aria-label="Toggle grid"
                aria-pressed={showGrid}
                className={cn(showGrid && 'bg-[#FFF1E8] text-[#FF6B35] hover:text-[#FF6B35] dark:bg-[#FF6B35]/15')}
                onClick={() => setShowGrid((g) => !g)}
              >
                <LayoutGrid aria-hidden />
              </Button>
              <Button variant="ghost" size="iconSm" aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen editor'} onClick={() => void toggleFullscreen()}>
                {isFullscreen ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
              </Button>
            </div>
          </div>

          <div
            ref={stageAreaRef}
            className="flex min-h-0 flex-1 items-center justify-center overflow-hidden px-3 pb-4 pt-1 sm:px-4"
          >
            <div
              ref={stageRef}
              className="relative max-w-[820px] overflow-hidden rounded-lg bg-white shadow-md ring-1 ring-zinc-200 dark:ring-zinc-700"
              style={{
                width: stageW ? `${stageW}px` : '100%',
                aspectRatio: `${size.width} / ${size.height}`,
                backgroundImage: showGrid ? 'radial-gradient(circle, rgba(0,0,0,0.12) 1px, transparent 1px)' : undefined,
                backgroundSize: showGrid ? '20px 20px' : undefined,
              }}
              aria-label="Meme canvas"
            >
              <canvas ref={canvasElRef} aria-label="Editable meme canvas. Use the panels to add and edit text, images and stickers." />
              {!ready && (
                <div className="absolute inset-0 flex items-center justify-center gap-2 bg-white/70 text-sm font-semibold text-zinc-600 dark:bg-zinc-900/70 dark:text-zinc-300">
                  <Loader2 className="size-5 animate-spin" aria-hidden /> Loading editor…
                </div>
              )}
            </div>
          </div>

          {/* Export / save bar */}
          <div className="shrink-0 border-t border-[#E5E5E5] bg-white px-3 py-2.5 dark:border-zinc-800 dark:bg-zinc-900 sm:px-4">
            <div className="flex flex-wrap items-center gap-2">
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Meme title" aria-label="Meme title" className="h-9 w-full rounded-lg sm:w-48" maxLength={120} />
              <label className="flex items-center gap-1.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Format
                <select value={exportFormat} onChange={(e) => setExportFormat(e.target.value as 'png' | 'jpeg')} className="h-9 rounded-lg border border-zinc-300 bg-white px-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50" aria-label="Export format">
                  <option value="png">PNG</option>
                  <option value="jpeg">JPG</option>
                </select>
              </label>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Resolution
                <select value={exportScale} onChange={(e) => setExportScale(Number(e.target.value))} className="h-9 rounded-lg border border-zinc-300 bg-white px-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50" aria-label="Export resolution">
                  <option value={1}>1× standard</option>
                  <option value={2}>2× high-res</option>
                  <option value={3}>3× ultra</option>
                </select>
              </label>
              <span className="ml-auto flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => void copyToClipboard()} disabled={!ready}>
                  {copied ? <Check aria-hidden /> : <Copy aria-hidden />} {copied ? 'Copied!' : 'Copy image'}
                </Button>
                <Button variant="secondary" size="sm" onClick={handleSave} disabled={!ready || saving}>
                  {saving ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
                  {me ? 'Save project' : 'Save (log in)'}
                </Button>
                {me && (
                  <Link to="/my-memes" className="hidden text-sm font-semibold text-[#FF6B35] hover:underline lg:inline">
                    My memes
                  </Link>
                )}
              </span>
            </div>
            {notice && <p role="status" className="mt-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">{notice}</p>}
            {error && <p role="alert" className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}
          </div>
        </main>

        {/* ---------- RIGHT: Tools & properties ---------- */}
        <aside
          className={cn(
            'fixed inset-y-0 right-0 z-50 flex w-[85vw] max-w-[320px] translate-x-full flex-col border-l border-[#E5E5E5] bg-white shadow-2xl transition-transform duration-200 dark:border-zinc-800 dark:bg-zinc-900 lg:static lg:z-auto lg:w-[300px] lg:max-w-none lg:translate-x-0 lg:shadow-none',
            mobilePanel === 'edit' && 'translate-x-0',
          )}
          aria-label="Editor tools and properties"
        >
          <div className="flex shrink-0 border-b border-[#E5E5E5] dark:border-zinc-800" role="tablist" aria-label="Editor panels">
            {([
              ['text', 'Text', Type],
              ['images', 'Images', ImagePlus],
              ['stickers', 'Stickers', Smile],
              ['layers', 'Layers', Layers],
            ] as const).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={rightTab === id}
                onClick={() => setRightTab(id)}
                className={cn(
                  'flex flex-1 flex-col items-center gap-1 border-b-2 px-1 py-2.5 text-[11px] font-bold transition sm:flex-row sm:justify-center sm:gap-1.5 sm:text-xs',
                  rightTab === id
                    ? 'border-[#FF6B35] text-[#FF6B35]'
                    : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white',
                )}
              >
                <Icon className="size-4" aria-hidden /> {label}
              </button>
            ))}
            <button
              type="button"
              aria-label="Close edit panel"
              onClick={() => setMobilePanel(null)}
              className="flex shrink-0 items-center justify-center border-b-2 border-transparent px-2 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 lg:hidden"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
            {rightTab === 'text' && (
              <>
                <div className="space-y-2">
                  <Button
                    className={cn('w-full rounded-lg font-bold', ORANGE)}
                    onClick={() => {
                      addText()
                      setRightTab('text')
                    }}
                  >
                    <Type aria-hidden /> Add Text
                  </Button>
                  <div className="grid grid-cols-3 gap-1.5">
                    <Button variant="outline" size="sm" className="rounded-lg" onClick={() => { addText('HEADING'); patchSelected({ fontSize: Math.round((canvasRef.current?.width ?? 800) * 0.11) }) }}>
                      Heading
                    </Button>
                    <Button variant="outline" size="sm" className="rounded-lg" onClick={() => addText('TOP TEXT')}>Top Text</Button>
                    <Button variant="outline" size="sm" className="rounded-lg" onClick={() => addText('BOTTOM TEXT')}>Bottom</Button>
                  </div>
                </div>

                {isTextObj && selected ? (
                  <div className="space-y-3.5 border-t border-zinc-100 pt-3.5 dark:border-zinc-800">
                    <div>
                      <label htmlFor="prop-text" className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-zinc-400">Text content</label>
                      <Textarea
                        id="prop-text"
                        value={String(selected.text ?? '')}
                        onChange={(e) => patchSelected({ text: e.target.value })}
                        aria-label="Text content"
                        rows={2}
                        className="resize-none rounded-lg"
                      />
                      <div className="mt-1.5 flex gap-1.5">
                        <Button type="button" variant="secondary" size="sm" className="rounded-lg" onClick={() => patchSelected({ text: String(selected.text ?? '').toUpperCase() })}>
                          UPPERCASE
                        </Button>
                        <Button
                          type="button"
                          variant={selected.fontWeight === 'bold' ? 'default' : 'secondary'}
                          size="sm"
                          className="rounded-lg"
                          aria-pressed={selected.fontWeight === 'bold'}
                          onClick={() => patchSelected({ fontWeight: selected.fontWeight === 'bold' ? 'normal' : 'bold' })}
                        >
                          B
                        </Button>
                        <Button
                          type="button"
                          variant={selected.fontStyle === 'italic' ? 'default' : 'secondary'}
                          size="sm"
                          className="rounded-lg italic"
                          aria-pressed={selected.fontStyle === 'italic'}
                          onClick={() => patchSelected({ fontStyle: selected.fontStyle === 'italic' ? 'normal' : 'italic' })}
                        >
                          I
                        </Button>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="prop-font" className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-zinc-400">Font family</label>
                      <select
                        id="prop-font"
                        value={String(selected.fontFamily ?? 'Impact')}
                        onChange={(e) => patchSelected({ fontFamily: e.target.value })}
                        className="h-9 w-full rounded-lg border border-zinc-300 bg-white px-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
                      >
                        {FONTS.map((f) => (
                          <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="prop-size" className="mb-1 flex justify-between text-[11px] font-bold uppercase tracking-wide text-zinc-400">
                        <span>Font size</span><span>{Math.round(Number(selected.fontSize ?? 0))}px</span>
                      </label>
                      <input id="prop-size" type="range" min={8} max={220} value={Number(selected.fontSize ?? 40)} onChange={(e) => patchSelected({ fontSize: Number(e.target.value) })} className="w-full accent-[#FF6B35]" />
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <label className="text-[11px] font-bold uppercase tracking-wide text-zinc-400">
                        Text color
                        <input type="color" value={parseColorAlpha(selected.fill).hex} onChange={(e) => patchSelected({ fill: e.target.value })} className="mt-1 h-8 w-full cursor-pointer rounded-md border border-zinc-200 bg-transparent dark:border-zinc-700" aria-label="Text color" />
                      </label>
                      <label className="text-[11px] font-bold uppercase tracking-wide text-zinc-400">
                        Outline
                        <input type="color" value={parseColorAlpha(selected.stroke).hex} onChange={(e) => patchSelected({ stroke: e.target.value })} className="mt-1 h-8 w-full cursor-pointer rounded-md border border-zinc-200 bg-transparent dark:border-zinc-700" aria-label="Outline color" />
                      </label>
                      <label className="text-[11px] font-bold uppercase tracking-wide text-zinc-400">
                        Backdrop
                        <input
                          type="color"
                          value={parseColorAlpha(selected.backgroundColor).hex}
                          onChange={(e) => patchSelected({ backgroundColor: withAlpha(e.target.value, parseColorAlpha(selected.backgroundColor).alpha) })}
                          className="mt-1 h-8 w-full cursor-pointer rounded-md border border-zinc-200 bg-transparent dark:border-zinc-700"
                          aria-label="Text background color"
                        />
                      </label>
                    </div>

                    <div>
                      <label htmlFor="prop-stroke" className="mb-1 flex justify-between text-[11px] font-bold uppercase tracking-wide text-zinc-400">
                        <span>Outline thickness</span><span>{Number(selected.strokeWidth ?? 0).toFixed(1)}px</span>
                      </label>
                      <input id="prop-stroke" type="range" min={0} max={24} step={0.5} value={Number(selected.strokeWidth ?? 0)} onChange={(e) => patchSelected({ strokeWidth: Number(e.target.value) })} className="w-full accent-[#FF6B35]" />
                    </div>

                    <div>
                      <label htmlFor="prop-bgalpha" className="mb-1 flex justify-between text-[11px] font-bold uppercase tracking-wide text-zinc-400">
                        <span>Background opacity</span><span>{Math.round(parseColorAlpha(selected.backgroundColor).alpha * 100)}%</span>
                      </label>
                      <input
                        id="prop-bgalpha"
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(parseColorAlpha(selected.backgroundColor).alpha * 100)}
                        onChange={(e) => patchSelected({ backgroundColor: withAlpha(parseColorAlpha(selected.backgroundColor).hex, Number(e.target.value) / 100) })}
                        className="w-full accent-[#FF6B35]"
                      />
                    </div>

                    <div>
                      <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-zinc-400">Alignment</span>
                      <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Text alignment">
                        {(['left', 'center', 'right'] as const).map((a) => (
                          <Button key={a} type="button" variant={selected.textAlign === a ? 'default' : 'secondary'} size="sm" className="rounded-lg" aria-pressed={selected.textAlign === a} onClick={() => patchSelected({ textAlign: a })}>
                            {a}
                          </Button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label htmlFor="prop-x" className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-zinc-400">X pos</label>
                        <Input id="prop-x" type="number" value={Math.round(Number(selected.left ?? 0))} onChange={(e) => patchSelected({ left: Number(e.target.value) })} className="h-8 rounded-lg" />
                      </div>
                      <div>
                        <label htmlFor="prop-y" className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-zinc-400">Y pos</label>
                        <Input id="prop-y" type="number" value={Math.round(Number(selected.top ?? 0))} onChange={(e) => patchSelected({ top: Number(e.target.value) })} className="h-8 rounded-lg" />
                      </div>
                      <div>
                        <label htmlFor="prop-angle" className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-zinc-400">Rotate°</label>
                        <Input id="prop-angle" type="number" value={Math.round(Number(selected.angle ?? 0))} onChange={(e) => patchSelected({ angle: Number(e.target.value) })} className="h-8 rounded-lg" />
                      </div>
                    </div>

                    <div className="flex items-center gap-1 border-t border-zinc-100 pt-3 dark:border-zinc-800">{layerButtons}</div>
                  </div>
                ) : (
                  <div className="rounded-lg bg-zinc-50 p-3 text-center dark:bg-zinc-800/60">
                    <Type className="mx-auto size-5 text-zinc-300 dark:text-zinc-600" aria-hidden />
                    <p className="mt-1.5 text-sm font-semibold text-zinc-700 dark:text-zinc-200">No text selected</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">Click any text on the canvas to edit it, or add a new text box above.</p>
                  </div>
                )}

                {/* Canvas background */}
                <div className="border-t border-zinc-100 pt-3.5 dark:border-zinc-800">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-zinc-400">Canvas background</p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {BG_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`Background ${c}`}
                        aria-pressed={bgColor === c}
                        onClick={() => {
                          const canvas = canvasRef.current
                          if (canvas) {
                            canvas.backgroundColor = c
                            canvas.requestRenderAll()
                            setBgColor(c)
                            pushHistory()
                          }
                        }}
                        className={cn('h-7 w-7 rounded-md ring-1 ring-zinc-300 transition hover:scale-110 dark:ring-zinc-700', bgColor === c && 'ring-2 ring-[#FF6B35]')}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                    <input
                      type="color"
                      value={bgColor}
                      aria-label="Custom canvas background color"
                      onChange={(e) => {
                        const canvas = canvasRef.current
                        if (canvas) {
                          canvas.backgroundColor = e.target.value
                          canvas.requestRenderAll()
                          setBgColor(e.target.value)
                        }
                      }}
                      className="h-7 w-9 cursor-pointer rounded-md border border-zinc-200 bg-transparent dark:border-zinc-700"
                    />
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="mt-2 rounded-lg text-zinc-500"
                    onClick={async () => {
                      const canvas = canvasRef.current
                      if (!canvas) return
                      const bgObj = canvas.getObjects().find((o) => (o as FObject).name === TEMPLATE_BG_NAME)
                      if (bgObj) canvas.remove(bgObj)
                      canvas.backgroundColor = '#ffffff'
                      setBgColor('#ffffff')
                      canvas.requestRenderAll()
                      pushHistory()
                    }}
                  >
                    <Eraser aria-hidden /> Remove template image
                  </Button>
                </div>
              </>
            )}

            {rightTab === 'images' && (
              <div className="space-y-3">
                <Button className={cn('w-full rounded-lg font-bold', ORANGE)} onClick={() => fileRef.current?.click()}>
                  <ImagePlus aria-hidden /> Upload Image
                </Button>
                <p className="text-xs leading-relaxed text-zinc-400">
                  JPG, PNG, WebP or GIF up to 15 MB. Uploaded images become movable layers you can resize and rotate.
                  {!me && ' Tip: log in and uploads are stored permanently with your saved projects.'}
                </p>
                {isImage && selected ? (
                  <div className="space-y-3 border-t border-zinc-100 pt-3.5 dark:border-zinc-800">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-zinc-400">Selected image</p>
                    <div>
                      <label htmlFor="img-opacity" className="mb-1 flex justify-between text-[11px] font-bold uppercase tracking-wide text-zinc-400">
                        <span>Opacity</span><span>{Math.round(Number(selected.opacity ?? 1) * 100)}%</span>
                      </label>
                      <input id="img-opacity" type="range" min={10} max={100} value={Math.round(Number(selected.opacity ?? 1) * 100)} onChange={(e) => patchSelected({ opacity: Number(e.target.value) / 100 })} className="w-full accent-[#FF6B35]" />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label htmlFor="img-x" className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-zinc-400">X pos</label>
                        <Input id="img-x" type="number" value={Math.round(Number(selected.left ?? 0))} onChange={(e) => patchSelected({ left: Number(e.target.value) })} className="h-8 rounded-lg" />
                      </div>
                      <div>
                        <label htmlFor="img-y" className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-zinc-400">Y pos</label>
                        <Input id="img-y" type="number" value={Math.round(Number(selected.top ?? 0))} onChange={(e) => patchSelected({ top: Number(e.target.value) })} className="h-8 rounded-lg" />
                      </div>
                      <div>
                        <label htmlFor="img-angle" className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-zinc-400">Rotate°</label>
                        <Input id="img-angle" type="number" value={Math.round(Number(selected.angle ?? 0))} onChange={(e) => patchSelected({ angle: Number(e.target.value) })} className="h-8 rounded-lg" />
                      </div>
                    </div>
                    <p className="text-xs text-zinc-400">Drag corners to resize, top handle to rotate.</p>
                    <div className="flex items-center gap-1 border-t border-zinc-100 pt-3 dark:border-zinc-800">{layerButtons}</div>
                  </div>
                ) : (
                  <div className="rounded-lg bg-zinc-50 p-3 text-center dark:bg-zinc-800/60">
                    <ImagePlus className="mx-auto size-5 text-zinc-300 dark:text-zinc-600" aria-hidden />
                    <p className="mt-1.5 text-sm font-semibold text-zinc-700 dark:text-zinc-200">No image selected</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">Upload an image above, or click an image on the canvas to resize, rotate and adjust it.</p>
                  </div>
                )}
                {selected && !isImage && !isTextObj && (
                  <div className="space-y-2 border-t border-zinc-100 pt-3.5 dark:border-zinc-800">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-zinc-400">Selected object</p>
                    <div>
                      <label htmlFor="obj-opacity" className="mb-1 flex justify-between text-[11px] font-bold uppercase tracking-wide text-zinc-400">
                        <span>Opacity</span><span>{Math.round(Number(selected.opacity ?? 1) * 100)}%</span>
                      </label>
                      <input id="obj-opacity" type="range" min={10} max={100} value={Math.round(Number(selected.opacity ?? 1) * 100)} onChange={(e) => patchSelected({ opacity: Number(e.target.value) / 100 })} className="w-full accent-[#FF6B35]" />
                    </div>
                    <div className="flex items-center gap-1">{layerButtons}</div>
                  </div>
                )}
              </div>
            )}

            {rightTab === 'stickers' && (
              <div className="space-y-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-zinc-400" aria-hidden />
                  <Input value={stickerQuery} onChange={(e) => setStickerQuery(e.target.value)} placeholder="Search stickers…" aria-label="Search stickers" className="h-9 rounded-lg pl-8 pr-8" />
                  {stickerQuery && (
                    <button type="button" aria-label="Clear sticker search" onClick={() => setStickerQuery('')} className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800">
                      <X className="size-3.5" aria-hidden />
                    </button>
                  )}
                </div>
                <p className="text-xs text-zinc-400">Tap a sticker to add it to the canvas, then drag, resize and rotate it.</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {STICKERS.filter((s) => {
                    const q = stickerQuery.trim().toLowerCase()
                    return !q || s.includes(q) || (STICKER_KEYWORDS[s] ?? '').includes(q)
                  }).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => addEmoji(s)}
                      className="flex h-12 items-center justify-center rounded-lg bg-zinc-50 text-2xl transition hover:scale-105 hover:bg-[#FFF1E8] dark:bg-zinc-800 dark:hover:bg-[#FF6B35]/15"
                      aria-label={`Add ${s} sticker`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                {STICKERS.filter((s) => {
                  const q = stickerQuery.trim().toLowerCase()
                  return !q || s.includes(q) || (STICKER_KEYWORDS[s] ?? '').includes(q)
                }).length === 0 && (
                  <p className="py-3 text-center text-sm text-zinc-400">No stickers match “{stickerQuery}”.</p>
                )}
              </div>
            )}

            {rightTab === 'layers' && (
              <div className="space-y-1.5">
                <p className="text-xs leading-relaxed text-zinc-400">
                  Topmost layer first. Click a layer to select it, rename it inline, or toggle visibility and locking.
                </p>
                {objects.length === 0 ? (
                  <p className="py-6 text-center text-sm text-zinc-400">No layers yet — add text or an image.</p>
                ) : (
                  objects.map((obj) => {
                    const o = obj as FObject
                    const isBg = o.name === TEMPLATE_BG_NAME
                    const isActive = selected === o
                    const locked = isLayerLocked(o)
                    const Icon = o.type === 'image' ? ImagePlus : o.type === 'textbox' || o.type === 'i-text' ? Type : Smile
                    return (
                      <div
                        key={o.__uid ?? Math.random()}
                        className={cn(
                          'flex items-center gap-1 rounded-lg px-1.5 py-1.5 ring-1 transition',
                          isActive
                            ? 'bg-[#FFF1E8] ring-[#FF6B35]/40 dark:bg-[#FF6B35]/10'
                            : 'ring-transparent hover:bg-zinc-50 dark:hover:bg-zinc-800/60',
                        )}
                      >
                        <button
                          type="button"
                          disabled={isBg}
                          aria-label={isBg ? 'Template background (locked)' : `Select layer ${layerLabel(o)}`}
                          onClick={() => selectLayerObject(o)}
                          className={cn(
                            'flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-500 dark:text-zinc-400',
                            !isBg && 'hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-white',
                            isActive && 'text-[#FF6B35]',
                          )}
                        >
                          <Icon className="size-4" aria-hidden />
                        </button>
                        <input
                          value={layerLabel(o)}
                          disabled={isBg}
                          onChange={(e) => setLayerName(o, e.target.value)}
                          aria-label={`Rename layer ${layerLabel(o)}`}
                          className="min-w-0 flex-1 bg-transparent text-xs font-semibold text-zinc-800 outline-none disabled:text-zinc-400 dark:text-zinc-100"
                        />
                        <button
                          type="button"
                          aria-label={o.visible === false ? `Show layer ${layerLabel(o)}` : `Hide layer ${layerLabel(o)}`}
                          aria-pressed={o.visible === false}
                          onClick={() => toggleLayerVisible(o)}
                          className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                        >
                          {o.visible === false ? <EyeOff className="size-3.5" aria-hidden /> : <Eye className="size-3.5" aria-hidden />}
                        </button>
                        <button
                          type="button"
                          disabled={isBg}
                          aria-label={locked ? `Unlock layer ${layerLabel(o)}` : `Lock layer ${layerLabel(o)}`}
                          aria-pressed={locked}
                          onClick={() => toggleLayerLock(o)}
                          className={cn(
                            'rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-40 dark:hover:bg-zinc-800 dark:hover:text-zinc-200',
                            locked && 'text-[#FF6B35] hover:text-[#FF6B35]',
                          )}
                        >
                          {locked || isBg ? <Lock className="size-3.5" aria-hidden /> : <LockOpen className="size-3.5" aria-hidden />}
                        </button>
                        <button
                          type="button"
                          disabled={isBg}
                          aria-label={`Move layer ${layerLabel(o)} up`}
                          onClick={() => moveLayer(o, 'up')}
                          className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-40 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                        >
                          <ChevronUp className="size-3.5" aria-hidden />
                        </button>
                        <button
                          type="button"
                          disabled={isBg}
                          aria-label={`Move layer ${layerLabel(o)} down`}
                          onClick={() => moveLayer(o, 'down')}
                          className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-40 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                        >
                          <ChevronDown className="size-3.5" aria-hidden />
                        </button>
                        <button
                          type="button"
                          disabled={isBg}
                          aria-label={`Delete layer ${layerLabel(o)}`}
                          onClick={() => {
                            const canvas = canvasRef.current
                            if (!canvas) return
                            canvas.remove(o as never)
                            if (canvas.getActiveObject() === o) canvas.discardActiveObject()
                            canvas.requestRenderAll()
                            setSelTick((t) => t + 1)
                            pushHistory()
                          }}
                          className="rounded-md p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-500 disabled:opacity-40 dark:hover:bg-red-500/10"
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </button>
                      </div>
                    )
                  })
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* ---------- Status bar ---------- */}
      <div className="hidden shrink-0 items-center gap-4 border-t border-[#E5E5E5] bg-white px-4 py-1.5 text-[11px] font-medium text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 sm:flex">
        <span>{size.width} × {size.height} px</span>
        <span aria-hidden>·</span>
        <span>{objects.length} objects</span>
        <span aria-hidden>·</span>
        <span>Zoom {zoomPct}%</span>
        {currentTemplate && (
          <>
            <span aria-hidden>·</span>
            <span>Template: {currentTemplate.name}</span>
          </>
        )}
        <span className="ml-auto flex items-center gap-1.5">
          {dirty ? (
            <>
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden /> Unsaved changes
            </>
          ) : (
            'All changes saved'
          )}
        </span>
      </div>
    </div>
  )
}
