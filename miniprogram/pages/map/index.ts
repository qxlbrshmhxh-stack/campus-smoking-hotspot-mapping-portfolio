import { DEMO_MODE } from '../../config/backend'
import { getDemoHeatmapReports } from '../../mock/demo-reports'
import { getHotspots, HotspotSummary } from '../../mock/hotspots'

const { SMOKE_API_BASE } = require('../../utils/smokeAuth')

interface HotspotMarker {
  id: number
  locationKey: string
  latitude: number
  longitude: number
  title: string
  iconPath: string
  width: number
  height: number
  zIndex: number
  anchor: {
    x: number
    y: number
  }
  callout: {
    content: string
    color: string
    fontSize: number
    borderRadius: number
    bgColor: string
    padding: number
    display: 'BYCLICK'
  }
}

interface RawHeatmapReport {
  id?: string | number
  uuid?: string
  location_key?: string
  locationKey?: string
  groupKey?: string
  location_name?: string
  locationName?: string
  building_name?: string
  buildingName?: string
  specific_location?: string
  specificLocation?: string
  detail_location?: string
  detailLocation?: string
  description?: string
  latitude?: string | number
  longitude?: string | number
  lat?: string | number
  lng?: string | number
  status?: string
  report_type?: string
  reportType?: string
  problem_type?: string
  problemType?: string
  time_period?: string
  timePeriod?: string
  period?: string
  day_period?: string
  dayPeriod?: string
  reported_at?: string
  reportedAt?: string
  created_at?: string
  createdAt?: string
  updated_at?: string
  updatedAt?: string
}

interface MapHotspot extends HotspotSummary {
  groupKey: string
  title: string
  cleanTitle: string
  subtitle: string
  count7d: number
  count30d: number
  latestReportAt: string
  latestReportTimeValue: string
  reports: RawHeatmapReport[]
}

interface MapState {
  mapMarkers: HotspotMarker[]
  mapLatitude: number
  mapLongitude: number
}

const defaultLatitude = 32.1086
const defaultLongitude = 118.9283
const mapShareTitle = '校园热力地图｜查看近期热点分布'
const mapSharePath = '/pages/map/index'
const cachedDetailHotspotKey = 'current_hotspot_detail'
const initialHotspots = getHotspots().map(mapMockHotspot)
const initialMapState = buildMapState(initialHotspots)

function readString(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) {
      return value.trim()
    }
  }

  for (const value of values) {
    if (typeof value === 'number' && !Number.isNaN(value)) {
      return String(value)
    }
  }

  return ''
}

function readArrayPayload(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload as Record<string, unknown>[]
  }

  if (!payload || typeof payload !== 'object') {
    return []
  }

  const container = payload as Record<string, unknown>
  const keys = ['data', 'list', 'items', 'rows', 'reports', 'records']

  for (const key of keys) {
    if (Array.isArray(container[key])) {
      return container[key] as Record<string, unknown>[]
    }
  }

  return []
}

function normalizeCoordinate(value: unknown): number | undefined {
  if (typeof value === 'number') {
    return Number.isNaN(value) ? undefined : value
  }

  if (typeof value === 'string') {
    const trimmed = value.trim()
    const parsed = Number(trimmed)
    return trimmed && !Number.isNaN(parsed) ? parsed : undefined
  }

  return undefined
}

function isBadDisplayName(value: unknown): boolean {
  if (!value) {
    return true
  }

  const s = String(value).trim()

  if (!s) {
    return true
  }

  if (s === '地图选点') {
    return true
  }

  if (s === '未知点位') {
    return true
  }

  if (s.indexOf('specific_location_') === 0) {
    return true
  }

  if (s.indexOf('custom_point_') === 0) {
    return true
  }

  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/i.test(s)) {
    return true
  }

  return false
}

function cleanLocationName(value: unknown): string {
  if (!value) {
    return ''
  }

  return String(value)
    .trim()
    .replace(/\s+/g, '')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/[－—–]/g, '-')
    .replace(/^南京财经大学\(仙林校区\)-?/, '')
    .replace(/^南京财经大学（仙林校区）-?/, '')
    .replace(/^\(仙林校区\)-?/, '')
    .replace(/^仙林校区-?/, '')
}

function pickDisplayTitle(report: RawHeatmapReport): string {
  const candidates = [
    report.specific_location,
    report.specificLocation,
    report.detail_location,
    report.detailLocation,
    report.building_name,
    report.buildingName,
    report.location_name,
    report.locationName,
  ]

  for (const candidate of candidates) {
    const cleaned = cleanLocationName(candidate)
    if (!isBadDisplayName(cleaned)) {
      return cleaned
    }
  }

  return '未知点位'
}

function pickSubtitle(report: RawHeatmapReport, title: string): string {
  const candidates = [
    report.building_name,
    report.buildingName,
    report.location_name,
    report.locationName,
  ]

  for (const candidate of candidates) {
    const cleaned = cleanLocationName(candidate)

    if (!cleaned || isBadDisplayName(cleaned)) {
      continue
    }

    if (cleaned !== title) {
      return cleaned
    }
  }

  return '校园区域'
}

function pickGroupKey(report: RawHeatmapReport): string {
  const title = pickDisplayTitle(report)

  if (title && title !== '未知点位') {
    return cleanLocationName(title)
  }

  const key = report.location_key || report.locationKey
  if (key) {
    return String(key)
  }

  const lat = normalizeCoordinate(report.latitude !== undefined ? report.latitude : report.lat)
  const lng = normalizeCoordinate(report.longitude !== undefined ? report.longitude : report.lng)

  if (typeof lat === 'number' && typeof lng === 'number') {
    return `${lat.toFixed(5)},${lng.toFixed(5)}`
  }

  return readString(report.id, report.uuid) || 'unknown'
}

function getReportTimeValue(report: RawHeatmapReport): string | null {
  return (
    readString(
      report.reported_at,
      report.reportedAt,
      report.created_at,
      report.createdAt,
      report.updated_at,
      report.updatedAt
    ) || null
  )
}

function getReportTimePeriod(report: RawHeatmapReport): string {
  return readString(
    report.time_period,
    report.timePeriod,
    report.period,
    report.day_period,
    report.dayPeriod
  )
}

function parseReportTime(report: RawHeatmapReport): Date | null {
  const value = getReportTimeValue(report)
  if (!value) {
    return null
  }

  const d = new Date(value)
  if (Number.isNaN(d.getTime())) {
    return null
  }

  return d
}

function isValidReport(report: RawHeatmapReport): boolean {
  const status = readString(report.status).toLowerCase()
  return status !== 'hidden' && status !== 'removed'
}

function formatDateOnly(value?: string): string {
  if (!value) {
    return '暂无'
  }

  const d = new Date(value)
  if (Number.isNaN(d.getTime())) {
    return '暂无'
  }

  return `${d.getMonth() + 1}月${d.getDate()}日`
}

function formatDateWithPeriod(value: string | null | undefined, report?: RawHeatmapReport): string {
  if (!value) {
    return '暂无'
  }

  const d = new Date(value)
  if (Number.isNaN(d.getTime())) {
    return '暂无'
  }

  const dateText = `${d.getMonth() + 1}月${d.getDate()}日`
  const period = report ? getReportTimePeriod(report) : ''

  return period ? `${dateText} ${period}` : dateText
}

function getSeverityClass(totalCount: number): 'high' | 'medium' | 'low' {
  if (totalCount >= 20) {
    return 'high'
  }

  if (totalCount >= 10) {
    return 'medium'
  }

  return 'low'
}

function getSeverityLabel(totalCount: number): '高' | '中' | '低' {
  const severityClass = getSeverityClass(totalCount)

  if (severityClass === 'high') {
    return '高'
  }

  if (severityClass === 'medium') {
    return '中'
  }

  return '低'
}

function getMarkerColor(hotspot: MapHotspot): string {
  if (hotspot.totalCount >= 30) {
    return '#be4b49'
  }

  if (hotspot.totalCount >= 20 || hotspot.severityClass === 'high') {
    return '#d9822b'
  }

  if (hotspot.totalCount >= 10 || hotspot.severityClass === 'medium') {
    return '#d2a63c'
  }

  return '#4f8d66'
}

function getMarkerIconPath(hotspot: MapHotspot): string {
  if (hotspot.totalCount >= 30) {
    return '/assets/map-dot-very-high.png'
  }

  if (hotspot.totalCount >= 20 || hotspot.severityClass === 'high') {
    return '/assets/map-dot-high.png'
  }

  if (hotspot.totalCount >= 10 || hotspot.severityClass === 'medium') {
    return '/assets/map-dot-medium.png'
  }

  return '/assets/map-dot-low.png'
}

function getMarkerSize(hotspot: MapHotspot): number {
  return hotspot.severityClass === 'low' ? 24 : 22
}

function hasValidCoordinates(hotspot: MapHotspot): boolean {
  return (
    typeof normalizeCoordinate(hotspot.lat) === 'number' &&
    typeof normalizeCoordinate(hotspot.lng) === 'number'
  )
}

function buildMapState(hotspots: MapHotspot[]): MapState {
  const hotspotsWithCoordinates = hotspots.filter(hasValidCoordinates)
  const mapMarkers = hotspotsWithCoordinates.map((item, index) => {
    const latitude = normalizeCoordinate(item.lat) as number
    const longitude = normalizeCoordinate(item.lng) as number
    const markerSize = getMarkerSize(item)

    return {
      id: index + 1,
      locationKey: item.groupKey,
      latitude,
      longitude,
      title: item.cleanTitle,
      iconPath: getMarkerIconPath(item),
      width: markerSize,
      height: markerSize,
      zIndex: 20,
      anchor: {
        x: 0.5,
        y: 0.5,
      },
      callout: {
        content: item.cleanTitle,
        color: getMarkerColor(item),
        fontSize: 12,
        borderRadius: 6,
        bgColor: '#ffffff',
        padding: 8,
        display: 'BYCLICK' as const,
      },
    }
  })

  return {
    mapMarkers,
    mapLatitude: mapMarkers[0] ? mapMarkers[0].latitude : defaultLatitude,
    mapLongitude: mapMarkers[0] ? mapMarkers[0].longitude : defaultLongitude,
  }
}

function chooseRepresentativeReport(reports: RawHeatmapReport[]): RawHeatmapReport {
  const sortedReports = reports.slice().sort((left, right) => {
    const leftTitle = pickDisplayTitle(left)
    const rightTitle = pickDisplayTitle(right)
    const leftBad = leftTitle === '未知点位' ? 1 : 0
    const rightBad = rightTitle === '未知点位' ? 1 : 0

    if (leftBad !== rightBad) {
      return leftBad - rightBad
    }

    const rightTime = parseReportTime(right)
    const leftTime = parseReportTime(left)
    return (rightTime ? rightTime.getTime() : 0) - (leftTime ? leftTime.getTime() : 0)
  })

  return sortedReports[0]
}

function aggregateHeatmapReports(rawReports: RawHeatmapReport[]): MapHotspot[] {
  const now = Date.now()
  const dayMs = 24 * 60 * 60 * 1000
  const sevenDaysAgo = now - 7 * dayMs
  const thirtyDaysAgo = now - 30 * dayMs
  const grouped: Record<string, RawHeatmapReport[]> = {}

  rawReports.forEach((report) => {
    if (!isValidReport(report)) {
      return
    }

    const groupKey = pickGroupKey(report)

    if (!grouped[groupKey]) {
      grouped[groupKey] = []
    }

    grouped[groupKey].push(report)
  })

  const hotspots = Object.keys(grouped).map((groupKey) => {
    const reports = grouped[groupKey]
    const representative = chooseRepresentativeReport(reports)
    const validReports = reports.filter(isValidReport)
    const totalCount = validReports.length
    const count7d = validReports.filter((report) => {
      const time = parseReportTime(report)
      return Boolean(time && time.getTime() >= sevenDaysAgo)
    }).length
    const count30d = validReports.filter((report) => {
      const time = parseReportTime(report)
      return Boolean(time && time.getTime() >= thirtyDaysAgo)
    }).length

    const sortedByTime = validReports.slice().sort((left, right) => {
      const rightTime = parseReportTime(right)
      const leftTime = parseReportTime(left)
      return (rightTime ? rightTime.getTime() : 0) - (leftTime ? leftTime.getTime() : 0)
    })

    const latestReport = sortedByTime[0]
    const latestReportAtValue = latestReport ? getReportTimeValue(latestReport) || '' : ''
    const lat = normalizeCoordinate(
      representative.latitude !== undefined ? representative.latitude : representative.lat
    )
    const lng = normalizeCoordinate(
      representative.longitude !== undefined ? representative.longitude : representative.lng
    )
    const title = pickDisplayTitle(representative)
    const subtitle = pickSubtitle(representative, title)

    return {
      id: groupKey,
      groupKey,
      locationKey: groupKey,
      locationName: title,
      buildingName: subtitle,
      areaType: '',
      area: subtitle,
      displayTitle: title,
      displaySubtitle: subtitle,
      title,
      cleanTitle: title,
      subtitle,
      severity: getSeverityLabel(totalCount),
      severityClass: getSeverityClass(totalCount),
      totalCount,
      sevenDayCount: count7d,
      count7d,
      count30d,
      lastReportedAt: latestReportAtValue ? formatDateWithPeriod(latestReportAtValue, latestReport) : '暂无',
      latestReportAt: latestReportAtValue ? formatDateWithPeriod(latestReportAtValue, latestReport) : '暂无',
      latestReportTimeValue: latestReportAtValue,
      description: `近30天上报 ${count30d} 次`,
      lat,
      lng,
      reports: validReports,
    } as MapHotspot
  })

  hotspots.sort((left, right) => {
    if (right.count7d !== left.count7d) {
      return right.count7d - left.count7d
    }

    if (right.totalCount !== left.totalCount) {
      return right.totalCount - left.totalCount
    }

    return left.cleanTitle.localeCompare(right.cleanTitle)
  })


  return hotspots
}

function mapMockHotspot(item: HotspotSummary): MapHotspot {
  return {
    ...item,
    groupKey: item.locationKey,
    title: item.displayTitle || item.locationName || '未知点位',
    cleanTitle: item.displayTitle || item.locationName || '未知点位',
    subtitle: item.displaySubtitle || item.area || '校园区域',
    count7d: item.sevenDayCount,
    count30d: item.totalCount,
    latestReportAt: formatDateOnly(item.lastReportedAt),
    latestReportTimeValue: item.lastReportedAt,
    reports: [],
  }
}

function fetchHeatmapReports(days?: number): Promise<RawHeatmapReport[]> {
  if (DEMO_MODE) {
    return Promise.resolve(getDemoHeatmapReports(days))
  }

  return new Promise((resolve, reject) => {
    const query = typeof days === 'number' ? `?days=${days}` : ''

    wx.request({
      url: `${SMOKE_API_BASE}/smoke/heatmap${query}`,
      method: 'GET',
      success: (res) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(readArrayPayload(res.data) as RawHeatmapReport[])
          return
        }

        const body = res.data as Record<string, unknown>
        reject(new Error(readString(body.message, body.error) || '热点数据加载失败'))
      },
      fail: (error) => {
        reject(new Error(error.errMsg || '热点数据加载失败'))
      },
    })
  })
}

Component({
  data: {
    demoMode: DEMO_MODE,
    filters: ['最近7天', '最近30天', '全部'],
    activeFilter: '最近7天',
    hotspots: initialHotspots,
    mapMarkers: initialMapState.mapMarkers,
    mapLatitude: initialMapState.mapLatitude,
    mapLongitude: initialMapState.mapLongitude,
    mapScale: 16,
    loading: false,
    errorMessage: '',
    loaded: false,
    hotspotListExpanded: false,
  },
  methods: {
    onShow() {
      wx.showShareMenu({
        menus: ['shareAppMessage', 'shareTimeline'],
      })
      this.refreshHotspots()
    },
    onShareAppMessage() {
      return {
        title: mapShareTitle,
        path: mapSharePath,
      }
    },
    onShareTimeline() {
      return {
        title: mapShareTitle,
        query: '',
      }
    },
    async refreshHotspots() {
      this.setData({
        loading: true,
        errorMessage: '',
      })

      try {
        const days =
          this.data.activeFilter === '最近7天'
            ? 7
            : this.data.activeFilter === '最近30天'
              ? 30
              : undefined
        const rawReports = await fetchHeatmapReports(days)
        const hotspots = aggregateHeatmapReports(rawReports)
        const mapState = buildMapState(hotspots)

        this.setData({
          hotspots,
          ...mapState,
          loading: false,
          loaded: true,
        })
      } catch (error) {
        const hotspots = getHotspots().map(mapMockHotspot)
        const mapState = buildMapState(hotspots)

        this.setData({
          hotspots,
          ...mapState,
          loading: false,
          loaded: true,
          errorMessage: '热点数据加载失败，已显示本地示例数据。请稍后下拉刷新或重新进入页面。',
        })
      }
    },
    onFilterTap(event: WechatMiniprogram.TouchEvent) {
      const filter = event.currentTarget.dataset.filter as string
      this.setData({
        activeFilter: filter,
      })
      this.refreshHotspots()
    },
    goReport() {
      wx.switchTab({
        url: '/pages/report/index',
      })
    },
    retryLoad() {
      this.refreshHotspots()
    },
    toggleHotspotList() {
      this.setData({
        hotspotListExpanded: !this.data.hotspotListExpanded,
      })
    },
    onMarkerTap(event: WechatMiniprogram.CustomEvent<{ markerId: number }>) {
      const markerId = event.detail.markerId
      const marker = this.data.mapMarkers.find((item: HotspotMarker) => item.id === markerId)

      if (!marker) {
        return
      }

      const hotspot = this.data.hotspots.find((item: MapHotspot) => item.groupKey === marker.locationKey)

      if (hotspot) {
        wx.setStorageSync(cachedDetailHotspotKey, hotspot)
      }

      const days =
        this.data.activeFilter === '最近7天'
          ? '7'
          : this.data.activeFilter === '最近30天'
            ? '30'
            : 'all'

      wx.navigateTo({
        url: `/pages/hotspot-detail/index?locationKey=${encodeURIComponent(marker.locationKey)}&days=${days}`,
      })
    },
    openHotspot(event: WechatMiniprogram.TouchEvent) {
      const locationKey = event.currentTarget.dataset.locationKey as string
      const hotspot = this.data.hotspots.find((item: MapHotspot) => item.groupKey === locationKey)

      if (hotspot) {
        wx.setStorageSync(cachedDetailHotspotKey, hotspot)
      }

      const days =
        this.data.activeFilter === '最近7天'
          ? '7'
          : this.data.activeFilter === '最近30天'
            ? '30'
            : 'all'

      wx.navigateTo({
        url: `/pages/hotspot-detail/index?locationKey=${encodeURIComponent(locationKey)}&days=${days}`,
      })
    },
  },
})
