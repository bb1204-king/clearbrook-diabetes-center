const { callApi, ensureLogin, getPatientId } = require('../../utils/api');
const { formatDateTime, readingStatus } = require('../../utils/format');

Page({
  data: {
    loading: true,
    error: '',
    days: 30,
    readings: [],
    summary: { total: 0, target: 0, abnormal: 0 },
  },

  onShow() {
    if (!ensureLogin()) return;
    this.load();
  },

  onPullDownRefresh() {
    this.load().finally(() => wx.stopPullDownRefresh());
  },

  setDays(event) {
    const days = Number(event.currentTarget.dataset.days);
    if (days === this.data.days) return;
    this.setData({ days });
    this.load();
  },

  async load() {
    const patientId = getPatientId();
    if (!patientId) {
      wx.reLaunch({ url: '/pages/login/login' });
      return;
    }
    this.setData({ loading: true, error: '' });
    try {
      const data = await callApi(`/api/patients/${patientId}/readings?days=${this.data.days}`);
      const readings = (data.readings || []).map((item) => {
        const status = readingStatus(item.status);
        return {
          ...item,
          value: Number(item.value_mmol).toFixed(1),
          time: formatDateTime(item.reading_datetime),
          label: status.label,
          tone: status.tone,
        };
      });
      const target = readings.filter((item) => item.status === 'target').length;
      this.setData({
        loading: false,
        readings,
        summary: {
          total: readings.length,
          target,
          abnormal: readings.length - target,
        },
      });
    } catch (error) {
      this.setData({ loading: false, error: error.message || '加载失败' });
    }
  },

  goAdd() {
    wx.navigateTo({ url: '/pages/glucose-add/glucose-add' });
  },

  goAnalysis() {
    wx.navigateTo({ url: '/pages/analysis/analysis' });
  },
});
