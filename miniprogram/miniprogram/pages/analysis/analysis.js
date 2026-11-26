const { callApi, ensureLogin } = require('../../utils/api');

Page({
  data: {
    days: 30,
    loading: true,
    error: '',
    kpis: {},
    rangeItems: [],
    bars: [],
    thresholds: { low: 3.9, high: 10.0 },
    start: '',
    end: '',
  },

  onShow() {
    if (!ensureLogin()) return;
    this.load();
  },

  setDays(event) {
    const days = Number(event.currentTarget.dataset.days);
    if (days === this.data.days) return;
    this.setData({ days });
    this.load();
  },

  async load() {
    this.setData({ loading: true, error: '' });
    try {
      const data = await callApi(`/api/dashboard?days=${this.data.days}`);
      const thresholds = data.thresholds || { low: 3.9, high: 10.0 };
      const range = data.range_breakdown || {};
      const total = (range.low || 0) + (range.target || 0) + (range.high || 0);
      const percent = (value) => (total ? Math.round((value / total) * 100) : 0);
      const trend = (data.glucose_trend || []).filter(
        (item) => item.avg_value !== null && item.avg_value !== undefined && item.count > 0
      );
      const labelStep = Math.max(1, Math.ceil(trend.length / 6));

      const bars = trend.map((item, index) => {
        const avg = Number(item.avg_value);
        const rounded = Math.round((avg / 15) * 170);
        return {
          date: item.date,
          label: item.date.slice(5),
          height: Math.max(4, Math.min(170, rounded)),
          tone: avg < thresholds.low ? 'low' : avg > thresholds.high ? 'high' : 'target',
          showLabel: index % labelStep === 0 || index === trend.length - 1,
        };
      });

      this.setData({
        loading: false,
        kpis: data.kpis || {},
        thresholds,
        start: data.start,
        end: data.end,
        rangeItems: [
          { label: '偏低', count: range.low || 0, percent: percent(range.low || 0), color: '#c07a1a' },
          { label: '达标', count: range.target || 0, percent: percent(range.target || 0), color: '#0f6b5c' },
          { label: '偏高', count: range.high || 0, percent: percent(range.high || 0), color: '#b7422f' },
        ],
        bars,
      });
    } catch (error) {
      this.setData({ loading: false, error: error.message || '加载失败' });
    }
  },
});
