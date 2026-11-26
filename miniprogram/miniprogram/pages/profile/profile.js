const {
  callApi,
  ensureLogin,
  getUser,
  getPatientId,
  clearSession,
} = require('../../utils/api');
const { roleLabel } = require('../../utils/format');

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
    roleText: '',
    initial: '',
  },

  onShow() {
    if (!ensureLogin()) return;
    this.load();
  },

  async load() {
    const cached = getUser();
    const patientId = getPatientId();
    if (!patientId) {
      wx.reLaunch({ url: '/pages/login/login' });
      return;
    }
    this.setData({ loading: true, error: '' });
    try {
      const [me, detail] = await Promise.all([
        callApi('/api/me'),
        callApi(`/api/patients/${patientId}`),
      ]);
      const user = me.user || cached;
      const patient = detail.patient || {};
      patient.diabetes_typeLabel =
        DIABETES_LABELS[patient.diabetes_type] || patient.diabetes_type || '糖尿病';
      this.setData({
        loading: false,
        user,
        patient,
        roleText: roleLabel(user.role),
        initial: (user.display_name || '记').slice(0, 1),
      });
    } catch (error) {
      this.setData({ loading: false, error: error.message || '加载失败' });
    }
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

  goPrivacy() {
    wx.navigateTo({ url: '/pages/privacy/privacy' });
  },

  logout() {
    wx.showModal({
      title: '退出登录',
      content: '确定要退出当前患者账号吗？',
      success: async (result) => {
        if (!result.confirm) return;
        try {
          await callApi('/api/logout', { method: 'POST' });
        } catch (error) {
          /* 本地退出优先 */
        }
        clearSession();
        const app = getApp();
        app.globalData.user = null;
        app.globalData.patientId = null;
        wx.reLaunch({ url: '/pages/login/login' });
      },
    });
  },
});
