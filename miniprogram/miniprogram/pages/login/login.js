const { callApi, getToken, saveSession } = require('../../utils/api');

Page({
  data: {
    username: 'patient01',
    password: 'demo1234',
    loading: false,
    error: '',
    agreed: false,
  },

  onLoad() {
    if (getToken()) {
      wx.switchTab({ url: '/pages/overview/overview' });
    }
  },

  onInput(event) {
    const field = event.currentTarget.dataset.field;
    this.setData({ [field]: event.detail.value, error: '' });
  },

  fillDemo() {
    this.setData({ username: 'patient01', password: 'demo1234', error: '' });
  },

  toggleAgree() {
    this.setData({ agreed: !this.data.agreed, error: '' });
  },

  goPrivacy() {
    wx.navigateTo({ url: '/pages/privacy/privacy' });
  },

  async submit() {
    if (this.data.loading) return;
    const username = this.data.username.trim();
    const password = this.data.password;
    if (!username || !password) {
      this.setData({ error: '请输入用户名和密码' });
      return;
    }
    if (!this.data.agreed) {
      this.setData({ error: '请先阅读并同意隐私与免责声明' });
      return;
    }

    this.setData({ loading: true, error: '' });
    try {
      const data = await callApi('/api/login', {
        method: 'POST',
        body: { username, password },
      });
      if (data.user.role !== 'patient' || !data.user.patient_id) {
        throw new Error('小程序当前只支持患者账号');
      }
      saveSession(data.user, data.token);
      const app = getApp();
      app.globalData.user = data.user;
      app.globalData.patientId = data.user.patient_id;
      wx.switchTab({ url: '/pages/overview/overview' });
    } catch (error) {
      this.setData({ error: error.message || '登录失败，请重试' });
    } finally {
      this.setData({ loading: false });
    }
  },
});
