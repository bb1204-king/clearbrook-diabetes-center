const { callApi, ensureLogin, getPatientId } = require('../../utils/api');
const { formatDateTime, insulinTypeLabel } = require('../../utils/format');

Page({
  data: {
    loading: true,
    saving: false,
    error: '',
    injections: [],
    readings: [],
    readingLabels: [],
    readingIndex: 0,
    typeIndex: 0,
    typeLabels: ['餐时 · 速效', '基础 · 长效'],
    typeValues: ['rapid', 'basal'],
    units: '',
  },

  onShow() {
    if (!ensureLogin()) return;
    this.load();
  },

  onPullDownRefresh() {
    this.load().finally(() => wx.stopPullDownRefresh());
  },

  async load() {
    const patientId = getPatientId();
    if (!patientId) {
      wx.reLaunch({ url: '/pages/login/login' });
      return;
    }
    this.setData({ loading: true, error: '' });
    try {
      const [insulin, glucose] = await Promise.all([
        callApi(`/api/patients/${patientId}/insulin`),
        callApi(`/api/patients/${patientId}/readings?days=7`),
      ]);
      const readings = glucose.readings || [];
      const injections = (insulin.injections || []).map((item) => ({
        ...item,
        timeLabel: formatDateTime(item.reading_datetime),
        typeLabel: insulinTypeLabel(item.injection_type),
        unitsLabel: Number(item.units).toFixed(1),
      }));
      this.setData({
        loading: false,
        readings,
        readingLabels: readings.map(
          (item) => `${formatDateTime(item.reading_datetime)} · ${Number(item.value_mmol).toFixed(1)} mmol/L`
        ),
        readingIndex: 0,
        injections,
      });
    } catch (error) {
      this.setData({ loading: false, error: error.message || '加载失败' });
    }
  },

  onReading(event) {
    this.setData({ readingIndex: Number(event.detail.value) });
  },

  onType(event) {
    this.setData({ typeIndex: Number(event.detail.value) });
  },

  onUnits(event) {
    this.setData({ units: event.detail.value, error: '' });
  },

  async submit() {
    if (this.data.saving) return;
    const patientId = getPatientId();
    if (!patientId) {
      wx.reLaunch({ url: '/pages/login/login' });
      return;
    }
    const reading = this.data.readings[this.data.readingIndex];
    if (!reading) {
      this.setData({ error: '请先到「血糖」页录入一条血糖读数' });
      return;
    }
    const units = Number(this.data.units);
    if (Number.isNaN(units) || units < 0.1 || units > 200) {
      this.setData({ error: '注射单位数请输入 0.1–200 之间的数值' });
      return;
    }

    this.setData({ saving: true, error: '' });
    try {
      await callApi(`/api/patients/${patientId}/insulin`, {
        method: 'POST',
        body: {
          reading_datetime: reading.reading_datetime,
          injection_type: this.data.typeValues[this.data.typeIndex],
          units,
        },
      });
      wx.showToast({ title: '已记录', icon: 'success' });
      this.setData({ units: '' });
      this.load();
    } catch (error) {
      this.setData({ error: error.message || '保存失败' });
    } finally {
      this.setData({ saving: false });
    }
  },
});
