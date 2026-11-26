const { callApi, ensureLogin, getUser, getPatientId } = require('../../utils/api');
const { formatDateTime, readingStatus, appointmentStatus } = require('../../utils/format');

const DIABETES_LABELS = {
  type1: '1 型糖尿病',
  type2: '2 型糖尿病',
  gestational: '妊娠期糖尿病',
  prediabetes: '糖尿病前期',
};

Page({
  data: {
    loading: true,
    error: '',
    user: null,
    patient: null,
    kpis: {
      target_rate: 0,
      avg_value: 0,
      abnormal: 0,
      total_readings: 0,
    },
    rangeItems: [],
    readings: [],
    appointments: [],
    dateRange: '',
    greeting: '',
  },

  onShow() {
    if (!ensureLogin()) return;
    this.load();
  },

  onPullDownRefresh() {
    this.load().finally(() => wx.stopPullDownRefresh());
  },

  async load() {
    const user = getUser();
    const patientId = getPatientId();
    if (!user || !patientId) {
      wx.reLaunch({ url: '/pages/login/login' });
      return;
    }

    const hour = new Date().getHours();
    const greeting = hour < 12 ? '早上好' : hour < 18 ? '下午好' : '晚上好';
    this.setData({ loading: true, error: '', user, greeting });

    try {
      const [detail, dashboard] = await Promise.all([
        callApi(`/api/patients/${patientId}`),
        callApi('/api/dashboard?days=30'),
      ]);

      const range = dashboard.range_breakdown || {};
      const total = (range.low || 0) + (range.target || 0) + (range.high || 0);
      const percent = (value) => (total ? Math.round((value / total) * 100) : 0);

      const patient = detail.patient || {};
      patient.diabetes_typeLabel = DIABETES_LABELS[patient.diabetes_type] || patient.diabetes_type || '糖尿病';

      const readings = (detail.latest_readings || []).slice(0, 3).map((item) => {
        const status = readingStatus(item.status);
        return {
          ...item,
          value: Number(item.value_mmol).toFixed(1),
          time: formatDateTime(item.reading_datetime),
          label: status.label,
          tone: status.tone,
        };
      });

      const appointments = (dashboard.recent_appointments || []).slice(0, 3).map((item) => {
        const status = appointmentStatus(item.status);
        return {
          ...item,
          label: status.label,
          tone: status.tone,
        };
      });

      this.setData({
        loading: false,
        patient,
        kpis: dashboard.kpis || this.data.kpis,
        rangeItems: [
          { label: '偏低', count: range.low || 0, percent: percent(range.low || 0), color: '#c07a1a' },
          { label: '达标', count: range.target || 0, percent: percent(range.target || 0), color: '#0f6b5c' },
          { label: '偏高', count: range.high || 0, percent: percent(range.high || 0), color: '#b7422f' },
        ],
        readings,
        appointments,
        dateRange: `${dashboard.start} 至 ${dashboard.end}`,
      });
    } catch (error) {
      this.setData({ loading: false, error: error.message || '加载失败' });
    }
  },

  goAddGlucose() {
    wx.navigateTo({ url: '/pages/glucose-add/glucose-add' });
  },

  goAnalysis() {
    wx.navigateTo({ url: '/pages/analysis/analysis' });
  },

  goNutrition() {
    wx.navigateTo({ url: '/pages/nutrition/nutrition' });
  },

  goInsulin() {
    wx.navigateTo({ url: '/pages/insulin/insulin' });
  },

  goGlucose() {
    wx.switchTab({ url: '/pages/glucose/glucose' });
  },

  goAppointments() {
    wx.switchTab({ url: '/pages/appointments/appointments' });
  },
});
