const { callApi, ensureLogin } = require('../../utils/api');
const { today, appointmentStatus } = require('../../utils/format');

Page({
  data: {
    loading: true,
    error: '',
    upcoming: [],
    past: [],
  },

  onShow() {
    if (!ensureLogin()) return;
    this.load();
  },

  onPullDownRefresh() {
    this.load().finally(() => wx.stopPullDownRefresh());
  },

  async load() {
    this.setData({ loading: true, error: '' });
    try {
      const data = await callApi('/api/appointments');
      const current = today();
      const all = (data.appointments || []).map((item) => {
        const status = appointmentStatus(item.status);
        return {
          ...item,
          label: status.label,
          tone: status.tone,
        };
      });
      const upcoming = all.filter(
        (item) => item.appointment_date >= current && item.status !== 'cancelled'
      );
      const past = all.filter(
        (item) => item.appointment_date < current || item.status === 'cancelled'
      );
      this.setData({ loading: false, upcoming, past });
    } catch (error) {
      this.setData({ loading: false, error: error.message || '加载失败' });
    }
  },
});
