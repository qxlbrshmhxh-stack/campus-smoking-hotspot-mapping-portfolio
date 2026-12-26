import { getDemoReports } from '../mock/demo-reports'
import { getReportLocationOptions } from '../mock/locations'
import { getHotspots } from '../mock/hotspots'
import { DEMO_MODE, SUPABASE_ANON_KEY, SUPABASE_URL } from '../config/backend'
import { CampusLocation } from '../mock/locations'
import { HotspotSummary, RecentReport, SubmitReportInput } from '../mock/hotspots'

type HttpMethod = 'GET' | 'POST'
const REPORT_IMAGE_BUCKET = 'smoke-report-images'
const LOCATION_MERGE_GRID_SIZE = 0.0005

interface DbCampusLocation {
  id?: string | number
  location_key: string
  location_name: string
  building_name: string
  area_type: string
  lat?: number | string | null
  lng?: number | string | null
  latitude?: number | string | null
  longitude?: number | string | null
}

interface DbSmokeHotspot {
  id?: string | number
  location_key: string
  location_name: string
  report_count_total?: number
  report_count_7d?: number
  report_count_30d?: number
  severity_level?: string
  last_reported_at?: string
  updated_at?: string
  lat?: number | string | null
  lng?: number | string | null
  latitude?: number | string | null
  longitude?: number | string | null
}

interface DbSmokeReport {
  id?: string | number
  location_key: string
  location_name: string
  building_name?: string
  area_type?: string
  report_type: string
  time_period?: string
  specific_location?: string
  is_indoor: boolean
  note?: string
  photo_url?: string
  reported_at?: string
  picked_lat?: number | string | null
  picked_lng?: number | string | null
  status?: string
  created_at?: string
}

interface DbHotspotReportHint {
  location_key: string
  specific_location?: string
  picked_lat?: number | string | null
  picked_lng?: number | string | null
  reported_at?: string
  time_period?: string
  created_at?: string
}

const reportTypeValueByLabel: Record<string, string> = {
  有人吸烟: 'public_area_smoking',
  烟味很重: 'indoor_smoke_smell',
  地上有烟头: 'other',
  厕所吸烟: 'smoking_in_restroom',
  '楼梯间/走廊吸烟': 'smoking_in_hallway',
  室内烟味明显: 'indoor_smoke_smell',
  公共区域吸烟: 'public_area_smoking',
  其他: 'other',
}

const reportTypeLabelByValue: Record<string, string> = {
  smoking_in_restroom: '厕所吸烟',
  smoking_in_hallway: '楼梯间/走廊吸烟',
  indoor_smoke_smell: '室内烟味明显',
  public_area_smoking: '公共区域吸烟',
  other: '其他',
}

interface RequestOptions {
  method?: HttpMethod
  data?: Record<string, unknown>
  prefer?: string
  debugName?: string
}

export interface CreateSmokeReportInput extends SubmitReportInput {
  reportedAt?: string
}

export type OverviewRange = '7d' | '30d' | 'all'

export interface OverviewRankingItem {
  key: string
  title: string
  subtitle: string
  count: number
  latestTime: string
}

export interface MonitoringOverview {
  buildingRanking: OverviewRankingItem[]
  specificLocationRanking: OverviewRankingItem[]
  recentReports: RecentReport[]
}

function buildUrl(path: string): string {
  return `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/${path}`
}

function buildStorageUrl(path: string): string {
  return `${SUPABASE_URL.replace(/\/$/, '')}/storage/v1/${path}`
}

function ensureHttpsUrl(url: string): string {
  const trimmedUrl = url.trim()

  if (trimmedUrl.indexOf('https://') === 0) {
    return trimmedUrl
  }

  if (trimmedUrl.indexOf('//') === 0) {
    return `https:${trimmedUrl}`
  }

  if (trimmedUrl.indexOf('http://') === 0) {
    return `https://${trimmedUrl.slice('http://'.length)}`
  }

  if (/^[a-z0-9.-]+\//i.test(trimmedUrl)) {
    return `https://${trimmedUrl}`
  }

  return trimmedUrl
}

function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (DEMO_MODE) {
    return Promise.reject(new Error('演示模式不会连接 Supabase'))
  }

  return new Promise((resolve, reject) => {
    const url = buildUrl(path)

    wx.request({
      url,
      method: (options.method || 'GET') as WechatMiniprogram.RequestOption['method'],
      data: options.data,
      header: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
        Prefer: options.prefer || 'return=representation',
      },
      success: (response) => {
        const statusCode = response.statusCode

        if (statusCode >= 200 && statusCode < 300) {
          resolve(response.data as T)
          return
        }

        reject(new Error(getSupabaseErrorMessage(response.data, statusCode)))
      },
      fail: (error) => {
        reject(new Error(error.errMsg || 'Supabase request failed'))
      },
    })
  })
}

function readFileAsArrayBuffer(filePath: string): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    wx.getFileSystemManager().readFile({
      filePath,
      success: (result) => {
        resolve(result.data as ArrayBuffer)
      },
      fail: (error) => {
        reject(new Error(error.errMsg || '读取图片失败'))
      },
    })
  })
}

function getImageExtension(filePath: string): string {
  const extensionParts = filePath.split('?')[0].split('.')
  const rawExtension = extensionParts.pop()
  const extension = rawExtension ? rawExtension.toLowerCase() : ''

  if (extension === 'png' || extension === 'webp') {
    return extension
  }

  return 'jpg'
}

function getImageContentType(extension: string): string {
  if (extension === 'png') {
    return 'image/png'
  }

  if (extension === 'webp') {
    return 'image/webp'
  }

  return 'image/jpeg'
}

function buildPublicStorageUrl(bucket: string, objectPath: string): string {
  const encodedPath = objectPath.split('/').map(encodeURIComponent).join('/')
  return buildStorageUrl(`object/public/${bucket}/${encodedPath}`)
}

function normalizeCoordinate(value: number | string | null | undefined): number | undefined {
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

function getSupabaseErrorMessage(responseBody: unknown, statusCode: number): string {
  if (typeof responseBody === 'string' && responseBody.trim()) {
    return responseBody
  }

  if (responseBody && typeof responseBody === 'object') {
    const body = responseBody as Record<string, unknown>
    const message = [body.message, body.details, body.hint, body.code]
      .filter((item) => typeof item === 'string' && item)
      .join('；')

    if (message) {
      return message
    }

    return JSON.stringify(responseBody)
  }

  return `Supabase request failed: ${statusCode}`
}

function toIsoTimestamp(value?: string): string {
  const parsed = value ? new Date(value) : new Date()

  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString()
  }

  return new Date().toISOString()
}

function isLegacyOtherLocationKey(locationKey: string): boolean {
  return locationKey.trim() === 'other'
}

export function normalizePickedLocationName(value?: string): string {
  const normalized = (value || '')
    .trim()
    .replace(/^南京财经大学仙林校区[-－—\s]*/g, '')
    .replace(/^南京财经大学[-－—\s]*/g, '')
    .replace(/校园区域/g, '')
    .replace(/附近/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[-－—\s]+|[-－—\s]+$/g, '')
    .trim()

  return normalized || '地图选点'
}

const genericLocationNames = [
  '江苏省南京市',
  '南京市',
  '栖霞区',
  '仙林街道',
  '南京财经大学仙林校区',
  '校园区域',
  '附近',
  '地图选点',
  '当前位置',
]
const interactionOnlyLocationNames = ['当前位置']
const interactionOnlyLocationKeys = ['current_location']
const weakSpecificLocationValues = ['厕所', '男厕', '女厕', '楼道', '门口', '走廊', '二楼男厕']
const specificLocationAnchorTerms = [
  '楼',
  '馆',
  '食堂',
  '宿舍',
  '栋',
  '站',
  '门',
  '厕',
  '厕所',
  '楼道',
  '走廊',
  '连廊',
  '入口',
  '楼梯间',
  '湖',
  '座椅',
  '长椅',
  '台阶',
  '广场',
  '桥',
  '花坛',
  '路口',
  '树下',
  '围栏',
  '操场',
  '通道',
  '垃圾桶',
  '底下',
  '旁',
  '侧',
]

function getComparableLocationName(value?: string): string {
  return (value || '').trim().replace(/\s+/g, '').replace(/[-－—]/g, '')
}

function isGenericPickedLocationName(value?: string): boolean {
  const rawName = getComparableLocationName(value)
  const normalizedName = getComparableLocationName(normalizePickedLocationName(value))

  if (!rawName) {
    return true
  }

  return genericLocationNames.some((name) => {
    const genericName = getComparableLocationName(name)
    const canMatchInsideName = name === '附近' || name === '校园区域'

    return (
      rawName === genericName ||
      normalizedName === genericName ||
      (canMatchInsideName && rawName.includes(genericName))
    )
  })
}

function getDisplayLocationMetadata(value?: string): string {
  const rawName = (value || '').trim()

  if (!rawName || isGenericPickedLocationName(rawName)) {
    return '校园区域'
  }

  return normalizePickedLocationName(rawName)
}

function getDisplayLocationTitle(value: string | undefined, specificLocation?: string, fallback = '校园区域'): string {
  const trimmedSpecificLocation = specificLocation ? specificLocation.trim() : ''

  if (isGenericPickedLocationName(value)) {
    return trimmedSpecificLocation || fallback
  }

  return normalizePickedLocationName(value) || fallback
}

function getSpecificLocationLength(value?: string): number {
  return Array.from((value || '').trim().replace(/\s+/g, '')).length
}

function isMeaningfulSpecificLocation(value?: string): boolean {
  const comparableValue = getComparableLocationName(value)

  if (getSpecificLocationLength(value) < 6) {
    return false
  }

  if (weakSpecificLocationValues.some((item) => comparableValue === getComparableLocationName(item))) {
    return false
  }

  return specificLocationAnchorTerms.some((term) => comparableValue.includes(getComparableLocationName(term)))
}

function hashLocationText(value: string): string {
  let hash = 2166136261

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }

  return (hash >>> 0).toString(36)
}

function createSpecificLocationKey(specificLocation: string): string {
  const normalizedSpecificLocation = getComparableLocationName(specificLocation)
  return `specific_location_${hashLocationText(normalizedSpecificLocation)}`
}

function getStorageLocationName(value: string, pickedLat: number | null, pickedLng: number | null): string {
  const rawName = value.trim()
  const isInteractionOnlyName = interactionOnlyLocationNames.some((name) => {
    return getComparableLocationName(rawName) === getComparableLocationName(name)
  })

  if (!isInteractionOnlyName) {
    return rawName
  }

  if (pickedLat !== null && pickedLng !== null) {
    return '地图选点'
  }

  return '校园区域'
}

function isMapPickedLocationKey(locationKey: string): boolean {
  return (
    locationKey.startsWith('custom_point_') ||
    locationKey.startsWith('map_point_') ||
    locationKey.startsWith('map_grid_') ||
    locationKey.startsWith('specific_location_') ||
    interactionOnlyLocationKeys.includes(locationKey)
  )
}

function isMapPickedReport(
  input: Pick<CreateSmokeReportInput, 'areaType' | 'locationKey' | 'pickedLat' | 'pickedLng'>,
): boolean {
  return (
    input.areaType === '地图选点' ||
    isMapPickedLocationKey(input.locationKey)
  )
}

function normalizeCoordinateForGrid(value: number): number {
  return Math.round(value / LOCATION_MERGE_GRID_SIZE) * LOCATION_MERGE_GRID_SIZE
}

function formatGridCoordinate(value: number): string {
  return value.toFixed(4).replace('-', 'm').replace('.', 'p')
}

function createMergedLocationKey(lat: number, lng: number): string {
  return `map_grid_${formatGridCoordinate(normalizeCoordinateForGrid(lat))}_${formatGridCoordinate(
    normalizeCoordinateForGrid(lng),
  )}`
}

function isCustomLocation(row: Pick<DbSmokeHotspot, 'location_key' | 'location_name'>): boolean {
  return isMapPickedLocationKey(row.location_key) || row.location_name.trim() === '其他'
}

function isCustomReport(row: Pick<DbSmokeReport, 'location_key' | 'location_name'>): boolean {
  return isMapPickedLocationKey(row.location_key) || row.location_name.trim() === '其他' || isLegacyOtherLocationKey(row.location_key)
}

function getHotspotDisplay(
  row: DbSmokeHotspot,
  location: CampusLocation | undefined,
  reportHint: DbHotspotReportHint | undefined,
): Pick<HotspotSummary, 'displayTitle' | 'displaySubtitle'> {
  const specificLocation = reportHint && reportHint.specific_location ? reportHint.specific_location.trim() : ''
  const displayTitle = getDisplayLocationTitle(
    row.location_name,
    specificLocation,
    location ? location.buildingName : '校园区域',
  )
  const displayMetadata = getDisplayLocationMetadata(row.location_name)

  if (isCustomLocation(row)) {
    return {
      displayTitle,
      displaySubtitle: displayTitle === specificLocation ? displayMetadata : specificLocation || displayMetadata,
    }
  }

  return {
    displayTitle,
    displaySubtitle:
      displayTitle === specificLocation
        ? displayMetadata
        : specificLocation || (location ? `${location.buildingName} 路 ${location.areaType}` : '校园区域'),
  }
}

function getHotspotCoordinates(
  row: DbSmokeHotspot,
  location: CampusLocation | undefined,
  reportHint: DbHotspotReportHint | undefined,
): Pick<HotspotSummary, 'lat' | 'lng'> {
  const rowLat = normalizeCoordinate(typeof row.lat !== 'undefined' ? row.lat : row.latitude)
  const rowLng = normalizeCoordinate(typeof row.lng !== 'undefined' ? row.lng : row.longitude)
  const reportHintLat = reportHint ? normalizeCoordinate(reportHint.picked_lat) : undefined
  const reportHintLng = reportHint ? normalizeCoordinate(reportHint.picked_lng) : undefined
  const fallbackLat = isCustomLocation(row)
    ? reportHintLat
    : location && typeof location.lat !== 'undefined'
      ? location.lat
      : reportHintLat
  const fallbackLng = isCustomLocation(row)
    ? reportHintLng
    : location && typeof location.lng !== 'undefined'
      ? location.lng
      : reportHintLng

  return {
    lat: typeof rowLat !== 'undefined' ? rowLat : fallbackLat,
    lng: typeof rowLng !== 'undefined' ? rowLng : fallbackLng,
  }
}

function formatDateTime(value?: string): string {
  if (!value) {
    return '暂无'
  }

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }

  const month = date.getMonth() + 1
  const day = date.getDate()

  if (
    date.getHours() === 0 &&
    date.getMinutes() === 0 &&
    date.getSeconds() === 0 &&
    date.getMilliseconds() === 0
  ) {
    return `${month}月${day}日`
  }

  const hour = `${date.getHours()}`.padStart(2, '0')
  const minute = `${date.getMinutes()}`.padStart(2, '0')
  return `${month}月${day}日 ${hour}:${minute}`
}

function formatReportTime(value?: string, timePeriod?: string): string {
  const dateText = formatDateTime(value)
  const period = timePeriod ? timePeriod.trim() : ''

  if (!period || dateText === '暂无') {
    return dateText
  }

  return `${dateText} · ${period}`
}

function buildReportSummary(row: DbSmokeReport, reportTypeLabel: string): string {
  const note = row.note ? row.note.trim() : ''
  const summaryParts: string[] = []

  if (row.is_indoor) {
    summaryParts.push(`室内/半封闭区域出现${reportTypeLabel}情况。`)
  }

  if (note) {
    summaryParts.push(note)
  }

  if (summaryParts.length > 0) {
    return summaryParts.join(' ')
  }

  return `公共区域出现${reportTypeLabel}情况。`
}

function mapSeverity(level?: string): Pick<HotspotSummary, 'severity' | 'severityClass'> {
  if (level === '高' || level === 'high') {
    return { severity: '高', severityClass: 'high' }
  }

  if (level === '中' || level === 'medium') {
    return { severity: '中', severityClass: 'medium' }
  }

  return { severity: '低', severityClass: 'low' }
}

function toCampusLocation(row: DbCampusLocation): CampusLocation {
  return {
    id: row.id,
    locationKey: row.location_key,
    locationName: normalizePickedLocationName(row.location_name),
    buildingName: row.building_name,
    areaType: row.area_type,
    lat: normalizeCoordinate(typeof row.lat !== 'undefined' ? row.lat : row.latitude),
    lng: normalizeCoordinate(typeof row.lng !== 'undefined' ? row.lng : row.longitude),
  }
}

function toHotspot(
  row: DbSmokeHotspot,
  locations: CampusLocation[],
  reportHint?: DbHotspotReportHint,
): HotspotSummary {
  const location = locations.find((item) => item.locationKey === row.location_key)
  const totalCount = row.report_count_total || 0
  const severity = mapSeverity(row.severity_level)
  const display = getHotspotDisplay(row, location, reportHint)
  const coordinates = getHotspotCoordinates(row, location, reportHint)

  return {
    id: String(row.id || row.location_key),
    locationKey: row.location_key,
    locationName: normalizePickedLocationName(row.location_name),
    buildingName: location ? location.buildingName : '',
    areaType: location ? location.areaType : '',
    area: location ? `${location.buildingName} · ${location.areaType}` : '校园区域',
    displayTitle: display.displayTitle,
    displaySubtitle: display.displaySubtitle,
    totalCount,
    sevenDayCount: row.report_count_7d || 0,
    lastReportedAt: formatDateTime((reportHint && reportHint.reported_at) || row.last_reported_at),
    description: `近30天上报 ${row.report_count_30d || 0} 次。`,
    severity: severity.severity,
    severityClass: severity.severityClass,
    lat: coordinates.lat,
    lng: coordinates.lng,
  }
}

function toRecentReport(row: DbSmokeReport): RecentReport {
  const note = row.note || ''
  const reportTypeLabel = reportTypeLabelByValue[row.report_type] || row.report_type
  const specificLocation = row.specific_location || ''
  const locationName = getDisplayLocationTitle(row.location_name, specificLocation)
  const buildingName = getDisplayLocationMetadata(row.building_name || row.location_name)

  return {
    id: String(row.id || `${row.location_key}-${row.reported_at || row.created_at || Date.now()}`),
    hotspotId: row.location_key,
    locationKey: row.location_key,
    locationName,
    buildingName,
    areaType: row.area_type || '',
    time: formatReportTime(row.reported_at || row.created_at, row.time_period),
    timePeriod: row.time_period || '',
    type: reportTypeLabel,
    specificLocation,
    summary: buildReportSummary(row, reportTypeLabel),
    indoor: row.is_indoor,
    note,
    photoUrl: row.photo_url,
    pickedLat: normalizeCoordinate(row.picked_lat),
    pickedLng: normalizeCoordinate(row.picked_lng),
    status: row.status === 'resolved' ? '已记录' : '已记录',
  }
}

async function fetchHotspotReportHints(locationKeys: string[]): Promise<Record<string, DbHotspotReportHint>> {
  const uniqueKeys = Array.from(new Set(locationKeys.filter((key) => key && !isLegacyOtherLocationKey(key))))

  if (uniqueKeys.length === 0) {
    return {}
  }

  const keyFilter = uniqueKeys.map((key) => encodeURIComponent(key)).join(',')
  const rows = await request<DbHotspotReportHint[]>(
    `smoke_reports?select=location_key,specific_location,picked_lat,picked_lng,reported_at,time_period,created_at&location_key=in.(${keyFilter})&order=reported_at.desc`,
    {
      debugName: 'fetchHotspotReportHints',
    },
  )

  return rows.reduce<Record<string, DbHotspotReportHint>>((hints, row) => {
    if (
      !hints[row.location_key] &&
      ((row.specific_location ? row.specific_location.trim() : '') ||
        (typeof normalizeCoordinate(row.picked_lat) === 'number' && typeof normalizeCoordinate(row.picked_lng) === 'number'))
    ) {
      hints[row.location_key] = row
    }

    return hints
  }, {})
}

export async function fetchCampusLocations(): Promise<CampusLocation[]> {
  if (DEMO_MODE) {
    return getReportLocationOptions()
  }

  const rows = await request<DbCampusLocation[]>(
    'campus_locations?select=id,location_key,location_name,building_name,area_type,lat,lng&order=location_name.asc',
  )
  return rows.map(toCampusLocation)
}

export async function fetchHotspots(): Promise<HotspotSummary[]> {
  if (DEMO_MODE) {
    return getHotspots()
  }

  const [rows, locations] = await Promise.all([
    request<DbSmokeHotspot[]>(
      'smoke_hotspots?select=id,location_key,location_name,report_count_total,report_count_7d,report_count_30d,severity_level,last_reported_at,updated_at,lat,lng&order=report_count_total.desc',
    ),
    fetchCampusLocations(),
  ])
  const activeRows = rows.filter((row) => !isLegacyOtherLocationKey(row.location_key))
  let reportHints: Record<string, DbHotspotReportHint> = {}

  try {
    reportHints = await fetchHotspotReportHints(activeRows.map((row) => row.location_key))
  } catch (error) {
  }

  const hotspots = activeRows.map((row) => toHotspot(row, locations, reportHints[row.location_key]))

  return hotspots
}

export async function uploadReportImage(filePath: string, preferredExtension?: 'jpg' | 'png' | 'webp'): Promise<string> {
  if (DEMO_MODE) {
    throw new Error('演示模式不会上传图片')
  }

  const extension = preferredExtension || getImageExtension(filePath)
  const objectPath = `reports/${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`
  const fileData = await readFileAsArrayBuffer(filePath)
  const uploadUrl = ensureHttpsUrl(buildStorageUrl(`object/${REPORT_IMAGE_BUCKET}/${objectPath}`))


  await new Promise<void>((resolve, reject) => {
    wx.request({
      url: uploadUrl,
      method: 'POST',
      data: fileData,
      header: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': getImageContentType(extension),
        'x-upsert': 'false',
      },
      success: (response) => {
        if (response.statusCode >= 200 && response.statusCode < 300) {
          resolve()
          return
        }

        reject(new Error(getSupabaseErrorMessage(response.data, response.statusCode)))
      },
      fail: (error) => {
        reject(new Error(error.errMsg || '图片上传失败'))
      },
    })
  })

  return buildPublicStorageUrl(REPORT_IMAGE_BUCKET, objectPath)
}

export async function createSmokeReport(input: CreateSmokeReportInput): Promise<RecentReport> {
  const reportedAt = toIsoTimestamp(input.reportedAt)
  const reportTypeValue = reportTypeValueByLabel[input.type.trim()] || 'other'
  const rawLocationKey = input.locationKey.trim()
  const pickedLat = typeof input.pickedLat === 'number' ? input.pickedLat : null
  const pickedLng = typeof input.pickedLng === 'number' ? input.pickedLng : null
  const specificLocation = input.specificLocation ? input.specificLocation.trim() || null : null
  const rawLocationName = input.locationName.trim()

  if (isLegacyOtherLocationKey(rawLocationKey)) {
    throw new Error('其他位置必须使用地图选点生成的自定义位置标识')
  }

  const locationKey =
    isGenericPickedLocationName(rawLocationName) && specificLocation && isMeaningfulSpecificLocation(specificLocation)
      ? createSpecificLocationKey(specificLocation)
      : pickedLat !== null && pickedLng !== null && isMapPickedReport(input)
        ? createMergedLocationKey(pickedLat, pickedLng)
        : rawLocationKey
  const locationName = getStorageLocationName(input.locationName, pickedLat, pickedLng)
  const buildingName = getStorageLocationName(input.buildingName || locationName, pickedLat, pickedLng)

  const payload = {
    location_key: locationKey,
    location_name: locationName,
    building_name: buildingName,
    area_type: input.areaType.trim(),
    report_type: reportTypeValue,
    time_period: input.timePeriod ? input.timePeriod.trim() || null : null,
    specific_location: specificLocation,
    is_indoor: input.indoor,
    note: input.note.trim(),
    photo_url: input.photoUrl ? input.photoUrl.trim() || null : null,
    reported_at: reportedAt,
    picked_lat: pickedLat,
    picked_lng: pickedLng,
  }


  const rows = await request<DbSmokeReport[]>('smoke_reports', {
    method: 'POST',
    data: payload,
    debugName: 'createSmokeReport',
  })

  return toRecentReport(rows[0])
}

function getOverviewRangeStart(range: OverviewRange): string | undefined {
  if (range === 'all') {
    return undefined
  }

  const days = range === '7d' ? 7 : 30
  const start = new Date()
  start.setDate(start.getDate() - days)
  return start.toISOString()
}

function buildOverviewReportPath(range: OverviewRange): string {
  const select =
    'id,location_key,location_name,building_name,area_type,report_type,time_period,specific_location,is_indoor,note,photo_url,reported_at,picked_lat,picked_lng,status,created_at'
  const filters = [`select=${select}`, 'order=reported_at.desc', 'limit=300']
  const start = getOverviewRangeStart(range)

  if (start) {
    filters.push(`reported_at=gte.${encodeURIComponent(start)}`)
  }

  return `smoke_reports?${filters.join('&')}`
}

function addRankingItem(
  rankingMap: Record<string, OverviewRankingItem>,
  key: string,
  title: string,
  subtitle: string,
  latestTime: string,
) {
  if (!rankingMap[key]) {
    rankingMap[key] = {
      key,
      title,
      subtitle,
      count: 0,
      latestTime,
    }
  }

  rankingMap[key].count += 1
}

function sortRanking(rankingMap: Record<string, OverviewRankingItem>): OverviewRankingItem[] {
  return Object.values(rankingMap).sort((left, right) => {
    if (right.count !== left.count) {
      return right.count - left.count
    }

    return left.title.localeCompare(right.title)
  })
}

export async function fetchMonitoringOverview(range: OverviewRange): Promise<MonitoringOverview> {
  const rows = DEMO_MODE
    ? getDemoReports(getOverviewRangeStart(range))
    : await request<DbSmokeReport[]>(buildOverviewReportPath(range))
  const buildingMap: Record<string, OverviewRankingItem> = {}
  const specificMap: Record<string, OverviewRankingItem> = {}

  rows.forEach((row) => {
    const latestTime = formatDateTime(row.reported_at || row.created_at)
    const specificLocation = row.specific_location ? row.specific_location.trim() : ''
    const buildingTitle = getDisplayLocationTitle(row.building_name || row.location_name, specificLocation)
    const buildingSubtitle = row.area_type ? row.area_type.trim() || getDisplayLocationMetadata(row.location_name) : getDisplayLocationMetadata(row.location_name)

    if (!isCustomReport(row)) {
      addRankingItem(buildingMap, row.location_key, buildingTitle, buildingSubtitle, latestTime)
    }

    if (specificLocation) {
      addRankingItem(
        specificMap,
        `${row.location_key}:${specificLocation}`,
        specificLocation,
        isCustomReport(row) ? '校园区域' : buildingTitle,
        latestTime,
      )
    }
  })

  return {
    buildingRanking: sortRanking(buildingMap),
    specificLocationRanking: sortRanking(specificMap),
    recentReports: rows.slice(0, 30).map(toRecentReport),
  }
}

export async function fetchRecentReportsByLocationKey(locationKey: string): Promise<RecentReport[]> {
  if (isLegacyOtherLocationKey(locationKey)) {
    throw new Error('旧的其他热点已停用，请查看新的自定义点位热点')
  }

  const rows = await request<DbSmokeReport[]>(
    `smoke_reports?location_key=eq.${encodeURIComponent(locationKey)}&select=id,location_key,location_name,building_name,area_type,report_type,time_period,specific_location,is_indoor,note,photo_url,reported_at,picked_lat,picked_lng,status,created_at&order=reported_at.desc&limit=20`,
  )
  return rows.map(toRecentReport)
}
