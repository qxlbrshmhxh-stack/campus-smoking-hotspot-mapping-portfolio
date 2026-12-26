import { DEMO_MODE } from '../../config/backend'
import { getDemoHeatmapReports } from '../../mock/demo-reports'
import { getHotspots, getRecentReports } from '../../mock/hotspots'

const { SMOKE_API_BASE } = require('../../utils/smokeAuth')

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

interface DetailSummaryItem {
  id: string
  type: string
  time: string
  displayLocation: string
  summary: string
}

interface SpecificLocationStat {
  name: string
  count: number
  latestTime: string
}

interface DetailHotspot {
  id: string
  groupKey: string
  locationKey: string
  title: string
  cleanTitle: string
  subtitle: string
  severity: '高' | '中' | '低'
  severityClass: 'high' | 'medium' | 'low'
  totalCount: number
  count7d: number
  count30d: number
  latestReportAt: string
  latestReportTimeValue: string
  reports: RawHeatmapReport[]
}

const cachedDetailHotspotKey = 'current_hotspot_detail'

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

function isValidReport(report: RawHeatmapReport): boolean {
  const status = readString(report.status).toLowerCase()
  return status !== 'hidden' && status !== 'removed'
}

function getReportTypeLabel(report: RawHeatmapReport): string {
  const value = readString(report.problem_type, report.problemType, report.report_type, report.reportType)

  const labelMap: Record<string, string> = {
    smoking_in_restroom: '厕所吸烟',
    smoking_in_hallway: '楼梯间/走廊吸烟',
    indoor_smoke_smell: '室内烟味明显',
    public_area_smoking: '公共区域吸烟',
    other: '其他',
  }

  return labelMap[value] || value || '其他'
}

function buildSummaryText(report: RawHeatmapReport): string {
  return readString(report.description) || `${getReportTypeLabel(report)}线索已记录`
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

function aggregateHeatmapReports(rawReports: RawHeatmapReport[]): DetailHotspot[] {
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

  return Object.keys(grouped).map((groupKey) => {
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
    const latestReportTimeValue = latestReport ? getReportTimeValue(latestReport) || '' : ''
    const title = pickDisplayTitle(representative)

    return {
      id: groupKey,
      groupKey,
      locationKey: groupKey,
      title,
      cleanTitle: title,
      subtitle: pickSubtitle(representative, title),
      severity: getSeverityLabel(totalCount),
      severityClass: getSeverityClass(totalCount),
      totalCount,
      count7d,
      count30d,
      latestReportAt: latestReportTimeValue ? formatDateWithPeriod(latestReportTimeValue, latestReport) : '暂无',
      latestReportTimeValue,
      reports: validReports,
    }
  })
}

function buildSpecificLocationStats(summaries: DetailSummaryItem[]): SpecificLocationStat[] {
  const statMap = summaries.reduce<Record<string, SpecificLocationStat>>((stats, item) => {
    const name = item.displayLocation

    if (!name || name === '未知点位') {
      return stats
    }

    if (!stats[name]) {
      stats[name] = {
        name,
        count: 0,
        latestTime: item.time,
      }
    }

    stats[name].count += 1
    return stats
  }, {})

  return Object.values(statMap).sort((left, right) => {
    if (right.count !== left.count) {
      return right.count - left.count
    }

    return left.name.localeCompare(right.name)
  })
}

function buildDetailSummaries(reports: RawHeatmapReport[]): DetailSummaryItem[] {
  return reports
    .slice()
    .sort((left, right) => {
      const rightTime = parseReportTime(right)
      const leftTime = parseReportTime(left)
      return (rightTime ? rightTime.getTime() : 0) - (leftTime ? leftTime.getTime() : 0)
    })
    .map((report, index) => ({
      id: readString(report.id, report.uuid) || `report-${index + 1}`,
      type: getReportTypeLabel(report),
      time: formatDateWithPeriod(getReportTimeValue(report) || '', report),
      displayLocation: pickDisplayTitle(report),
      summary: buildSummaryText(report),
    }))
}

function buildMockHotspot(): DetailHotspot {
  const hotspot = getHotspots()[0]

  return {
    id: hotspot.id,
    groupKey: hotspot.locationKey,
    locationKey: hotspot.locationKey,
    title: hotspot.displayTitle || hotspot.locationName || '未知点位',
    cleanTitle: hotspot.displayTitle || hotspot.locationName || '未知点位',
    subtitle: hotspot.displaySubtitle || hotspot.area || '校园区域',
    severity: hotspot.severity,
    severityClass: hotspot.severityClass,
    totalCount: hotspot.totalCount,
    count7d: hotspot.sevenDayCount,
    count30d: hotspot.totalCount,
    latestReportAt: formatDateOnly(hotspot.lastReportedAt),
    latestReportTimeValue: hotspot.lastReportedAt,
    reports: [],
  }
}

function buildMockSummaries(): DetailSummaryItem[] {
  const hotspot = getHotspots()[0]
  const reports = getRecentReports(hotspot.id)

  return reports.map((item) => ({
    id: item.id,
    type: item.type || '其他',
    time: item.time || '暂无',
    displayLocation: item.specificLocation || item.locationName || '未知点位',
    summary: item.summary || '线索已记录',
  }))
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
        reject(new Error(readString(body.message, body.error) || '热点详情加载失败'))
      },
      fail: (error) => {
        reject(new Error(error.errMsg || '热点详情加载失败'))
      },
    })
  })
}

const initialHotspot = buildMockHotspot()
const initialSummaries = buildMockSummaries()

Component({
  data: {
    demoMode: DEMO_MODE,
    hotspot: initialHotspot,
    summaries: initialSummaries,
    specificLocationStats: buildSpecificLocationStats(initialSummaries),
    locationKey: '',
    days: 'all',
    loading: false,
    errorMessage: '',
    loaded: false,
  },
  methods: {
    onLoad(query: Record<string, string | undefined>) {
      const locationKey = decodeURIComponent(query.locationKey || query.id || initialHotspot.groupKey)
      const days = query.days === '7' || query.days === '30' ? query.days : 'all'
      const cachedHotspot = wx.getStorageSync(cachedDetailHotspotKey) as DetailHotspot | undefined

      if (cachedHotspot && cachedHotspot.groupKey === locationKey) {
        const cachedSummaries = buildDetailSummaries(cachedHotspot.reports || [])
        this.setData({
          hotspot: cachedHotspot,
          summaries: cachedSummaries,
          specificLocationStats: buildSpecificLocationStats(cachedSummaries),
        })
      }

      this.setData({
        locationKey,
        days,
      })

      this.refreshHotspot(locationKey, days)
    },
    onShow() {
      const locationKey = this.data.locationKey

      if (locationKey) {
        this.refreshHotspot(locationKey, this.data.days)
      }
    },
    async refreshHotspot(locationKey: string, days?: string) {
      this.setData({
        loading: true,
        errorMessage: '',
      })

      try {
        const fetchDays = days === '7' ? 7 : days === '30' ? 30 : undefined
        const rawReports = await fetchHeatmapReports(fetchDays)
        const hotspots = aggregateHeatmapReports(rawReports)
        const hotspot = hotspots.find((item) => item.groupKey === locationKey)

        if (!hotspot) {
          throw new Error('Hotspot not found')
        }

        const summaries = buildDetailSummaries(hotspot.reports)
        wx.setStorageSync(cachedDetailHotspotKey, hotspot)

        this.setData({
          hotspot,
          summaries,
          specificLocationStats: buildSpecificLocationStats(summaries),
          loading: false,
          loaded: true,
        })
      } catch (error) {
        const cachedHotspot = wx.getStorageSync(cachedDetailHotspotKey) as DetailHotspot | undefined
        const hotspot = cachedHotspot && cachedHotspot.groupKey === locationKey ? cachedHotspot : buildMockHotspot()
        const summaries = cachedHotspot && cachedHotspot.groupKey === locationKey
          ? buildDetailSummaries(cachedHotspot.reports || [])
          : buildMockSummaries()

        this.setData({
          hotspot,
          summaries,
          specificLocationStats: buildSpecificLocationStats(summaries),
          loading: false,
          loaded: true,
          errorMessage: '近期摘要加载失败，已显示本地示例数据。',
        })
      }
    },
    retryLoad() {
      const locationKey = this.data.locationKey

      if (locationKey) {
        this.refreshHotspot(locationKey, this.data.days)
      }
    },
  },
})
