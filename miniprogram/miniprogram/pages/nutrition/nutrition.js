const { callApi, ensureLogin, getPatientId } = require('../../utils/api');
const { today, formatDate } = require('../../utils/format');

Page({
  data: {
    loading: true,
    saving: false,
    error: '',
    records: [],
    recordDate: today(),
    mealCount: '3',
    calories: '1800',
    fatRatio: '30',
    proteinRatio: '20',
    carbRatio: '50',
    ratioSum: 100,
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
      const data = await callApi(`/api/patients/${patientId}/nutrition`);
      const records = (data.records || []).map((item) => ({
        ...item,
        dateLabel: formatDate(item.record_date),
        caloriesLabel: Number(item.total_calories).toFixed(0),
      }));
      this.setData({ loading: false, records });
    } catch (error) {
      this.setData({ loading: false, error: error.message || '加载失败' });
    }
  },

  onDate(event) {
    this.setData({ recordDate: event.detail.value, error: '' });
  },

  onInput(event) {
    const field = event.currentTarget.dataset.field;
    const patch = { [field]: event.detail.value, error: '' };
    const next = { ...this.data, ...patch };
    const sum = Number(next.fatRatio || 0) + Number(next.proteinRatio || 0) + Number(next.carbRatio || 0);
    patch.ratioSum = Math.round(sum * 10) / 10;
    this.setData(patch);
  },

  async submit() {
    if (this.data.saving) return;
    const patientId = getPatientId();
    if (!patientId) {
      wx.reLaunch({ url: '/pages/login/login' });
      return;
    }

    const mealCount = Number(this.data.mealCount);
    const calories = Number(this.data.calories);
    const fat = Number(this.data.fatRatio);
    const protein = Number(this.data.proteinRatio);
    const carb = Number(this.data.carbRatio);
    const sum = fat + protein + carb;

    if (!Number.isInteger(mealCount) || mealCount < 1 || mealCount > 10) {
      this.setData({ error: '进餐次数请输入 1–10 的整数' });
      return;
    }
    if (Number.isNaN(calories) || calories <= 0 || calories > 10000) {
      this.setData({ error: '总热量请输入 1–10000 之间的数值' });
      return;
    }
    if ([fat, protein, carb].some((value) => Number.isNaN(value) || value < 0 || value > 100)) {
      this.setData({ error: '脂肪、蛋白质、碳水比例应在 0–100 之间' });
      return;
    }
    if (Math.abs(sum - 100) > 0.05) {
      this.setData({ error: `三项比例合计必须为 100%，当前为 ${Math.round(sum * 10) / 10}%` });
      return;
    }

    this.setData({ saving: true, error: '' });
    try {
      await callApi(`/api/patients/${patientId}/nutrition`, {
        method: 'POST',
        body: {
          record_date: this.data.recordDate,
          meal_count: mealCount,
          total_calories: calories,
          fat_ratio: fat,
          protein_ratio: protein,
          carb_ratio: carb,
        },
      });
      wx.showToast({ title: '已记录', icon: 'success' });
      this.setData({
        mealCount: '3',
        calories: '1800',
        fatRatio: '30',
        proteinRatio: '20',
        carbRatio: '50',
        ratioSum: 100,
      });
      this.load();
    } catch (error) {
      this.setData({ error: error.message || '保存失败' });
    } finally {
      this.setData({ saving: false });
    }
  },
});
