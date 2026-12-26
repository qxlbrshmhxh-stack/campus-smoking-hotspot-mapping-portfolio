import { DEMO_MODE } from '../../config/backend'
import {
  MonitoringOverview,
  OverviewRange,
  fetchMonitoringOverview,
} from '../../services/supabase'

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

Component({
  data: {
    demoMode: DEMO_MODE,
    ranges: rangeOptions,
    activeRange: '7d' as OverviewRange,
    overview: emptyOverview,
    loading: false,
    loaded: false,
    errorMessage: '',
  },
  methods: {
    onLoad() {
      this.loadOverview()
    },
    onRangeTap(event: WechatMiniprogram.TouchEvent) {
      const activeRange = event.currentTarget.dataset.range as OverviewRange

      if (!activeRange || activeRange === this.data.activeRange) {
        return
      }

      this.setData({ activeRange })
      this.loadOverview(activeRange)
    },
    async loadOverview(range?: OverviewRange) {
      const selectedRange = range || this.data.activeRange
      this.setData({ loading: true, errorMessage: '' })

      try {
        const overview = await fetchMonitoringOverview(selectedRange)
        this.setData({
          overview,
          loading: false,
          loaded: true,
        })
      } catch (error) {
        const message = error instanceof Error ? error.message : '监测数据加载失败，请稍后再试'
        this.setData({
          loading: false,
          loaded: true,
          errorMessage: message,
        })
      }
    },
    retryLoad() {
      this.loadOverview()
    },
  },
})
