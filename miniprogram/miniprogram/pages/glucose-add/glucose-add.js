const { callApi, ensureLogin, getPatientId } = require('../../utils/api');
const { today, nowTime } = require('../../utils/format');

Page({
  data: {
    date: today(),
    time: nowTime(),
    value: '',
    note: '',
    loading: false,
    error: '',
  },

  onLoad() {
    ensureLogin();
  },

  onDate(event) {
    this.setData({ date: event.detail.value, error: '' });
  },

  onTime(event) {
    this.setData({ time: event.detail.value, error: '' });
  },

  onValue(event) {
    this.setData({ value: event.detail.value, error: '' });
  },

  onNote(event) {
    this.setData({ note: event.detail.value });
  },

  async submit() {
    if (this.data.loading) return;
    const patientId = getPatientId();
    if (!patientId) {
      wx.reLaunch({ url: '/pages/login/login' });
      return;
    }

    const value = Number(this.data.value);
    if (!this.data.value || Number.isNaN(value) || value < 1 || value > 40) {
      this.setData({ error: '请输入 1–40 之间的血糖值' });
      return;
    }

    this.setData({ loading: true, error: '' });
    try {
      await callApi(`/api/patients/${patientId}/readings`, {
        method: 'POST',
        body: {
          reading_datetime: `${this.data.date}T${this.data.time}:00`,
          value_mmol: value,
          note: this.data.note.trim(),
        },
      });
      wx.showToast({ title: '已记录', icon: 'success' });
      setTimeout(() => wx.navigateBack(), 600);
    } catch (error) {
      this.setData({ error: error.message || '保存失败' });
    } finally {
      this.setData({ loading: false });
    }
  },
});
