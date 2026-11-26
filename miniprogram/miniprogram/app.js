App({
  globalData: {
    user: null,
    patientId: null,
  },

  onLaunch() {
    if (!wx.cloud) {
      console.error('当前基础库不支持云开发，请使用 2.2.3 以上版本');
      return;
    }

    // 替换成你自己的云开发环境 ID，例如 clearbrook-8gxxxxxx
    wx.cloud.init({
      env: 'cloud1-d3g3s3p6z5d956fc5',
      traceUser: true,
    });

    const user = wx.getStorageSync('cb_user');
    if (user) {
      this.globalData.user = user;
      this.globalData.patientId = user.patient_id || null;
    }
  },
});
