import { DEMO_MODE } from '../../config/backend'
import {
  MonitoringOverview,
  OverviewRange,
  OverviewRankingItem,
  fetchMonitoringOverview,
} from '../../services/supabase'
import { RecentReport } from '../../mock/hotspots'

const emptyOverview: MonitoringOverview = {
  buildingRanking: [],
  specificLocationRanking: [],
  recentReports: [],
}

const rangeOptions: Array<{ label: string; value: OverviewRange }> = [
  { label: '最近7天', value: '7d' },
  { label: '最近30天', value: '30d' },
  { label: '全部', value: 'all' },
]

const rangeLabelByValue: Record<OverviewRange, string> = {
  '7d': '最近7天',
  '30d': '最近30天',
  all: '全部',
}

function joinTopItems(items: Array<{ title: string; count: number }>, emptyText: string): string {
  const topItems = items.slice(0, 3)

  if (topItems.length === 0) {
    return emptyText
  }

  return topItems.map((item) => `${item.title}（${item.count}次）`).join('、')
}

function buildReadableSummary(overview: MonitoringOverview, range: OverviewRange): string {
  const rangeLabel = rangeLabelByValue[range]
  const reportCount = overview.recentReports.length

  if (reportCount === 0) {
    return `${rangeLabel}内暂无可汇总的控烟上报记录。`
  }

  const topBuildings = joinTopItems(overview.buildingRanking, '暂无建筑热点')
  const topSpecificLocations = joinTopItems(overview.specificLocationRanking, '暂无具体位置统计')
  const latestReport = overview.recentReports[0]
  const latestPlace = latestReport.specificLocation || latestReport.locationName

  return `${rangeLabel}内共汇总 ${reportCount} 条近期上报记录。建筑热点主要集中在 ${topBuildings}。高频具体位置包括 ${topSpecificLocations}。最新一条上报来自 ${latestPlace}，类型为${latestReport.type}。`
}

Component({
  data: {
    demoMode: DEMO_MODE,
    ranges: rangeOptions,
    activeRange: '7d' as OverviewRange,
    overview: emptyOverview,
    topBuildings: [] as OverviewRankingItem[],
    topSpecificLocations: [] as OverviewRankingItem[],
    posterBuildings: [] as OverviewRankingItem[],
    posterSpecificLocations: [] as OverviewRankingItem[],
    reportHighlights: [] as RecentReport[],
    activeRangeLabel: rangeLabelByValue['7d'],
    readableSummary: buildReadableSummary(emptyOverview, '7d'),
    loading: false,
    loaded: false,
    errorMessage: '',
  },
  methods: {
    onLoad() {
      this.loadSummary()
    },
    onRangeTap(event: WechatMiniprogram.TouchEvent) {
      const activeRange = event.currentTarget.dataset.range as OverviewRange

      if (!activeRange || activeRange === this.data.activeRange) {
        return
      }

      this.setData({ activeRange })
      this.loadSummary(activeRange)
    },
    async loadSummary(range?: OverviewRange) {
      const selectedRange = range || this.data.activeRange
      this.setData({ loading: true, errorMessage: '' })

      try {
        const overview = await fetchMonitoringOverview(selectedRange)
        this.setData({
          overview,
          topBuildings: overview.buildingRanking.slice(0, 5),
          topSpecificLocations: overview.specificLocationRanking.slice(0, 5),
          posterBuildings: overview.buildingRanking.slice(0, 3),
          posterSpecificLocations: overview.specificLocationRanking.slice(0, 3),
          reportHighlights: overview.recentReports.slice(0, 5),
          activeRangeLabel: rangeLabelByValue[selectedRange],
          readableSummary: buildReadableSummary(overview, selectedRange),
          loading: false,
          loaded: true,
        })
      } catch (error) {
        const message = error instanceof Error ? error.message : '汇总数据加载失败，请稍后再试'
        this.setData({
          loading: false,
          loaded: true,
          errorMessage: message,
        })
      }
    },
    retryLoad() {
      this.loadSummary()
    },
    copySummary() {
      wx.setClipboardData({
        data: this.data.readableSummary,
        success: () => {
          wx.showToast({
            title: '已复制摘要',
            icon: 'success',
          })
        },
      })
    },
  },
})
