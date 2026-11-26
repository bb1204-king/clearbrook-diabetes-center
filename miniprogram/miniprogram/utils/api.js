const TOKEN_KEY = 'cb_token';
const USER_KEY = 'cb_user';

function getToken() {
  return wx.getStorageSync(TOKEN_KEY) || '';
}

function getUser() {
  return wx.getStorageSync(USER_KEY) || null;
}

function saveSession(user, token) {
  wx.setStorageSync(USER_KEY, user);
  wx.setStorageSync(TOKEN_KEY, token);
}

function clearSession() {
  wx.removeStorageSync(USER_KEY);
  wx.removeStorageSync(TOKEN_KEY);
}

async function callApi(path, options = {}) {
  const method = options.method || 'GET';
  const token = getToken();

  let response;
  try {
    response = await wx.cloud.callFunction({
      name: 'api',
      data: {
        method,
        path,
        body: options.body || null,
        token,
      },
    });
  } catch (error) {
    console.error('[cloud.callFunction]', error);
    const detail = error && (error.errMsg || error.message);
    throw new Error(detail ? `无法连接服务器：${detail}` : '无法连接服务器，请确认云函数 api 已部署');
  }

  const result = response.result || {};
  const status = result.status || 0;
  const data = result.data;

  if (status === 401) {
    if (path === '/api/login') {
      const message = (data && data.error && data.error.message) || '用户名或密码不正确';
      throw new Error(message);
    }
    clearSession();
    wx.reLaunch({ url: '/pages/login/login' });
    throw new Error('登录状态已失效，请重新登录');
  }

  if (status < 200 || status >= 300) {
    const message = (data && data.error && data.error.message) || `请求失败（${status || '网络错误'}）`;
    throw new Error(message);
  }

  return data;
}

function ensureLogin() {
  if (!getToken()) {
    wx.reLaunch({ url: '/pages/login/login' });
    return false;
  }
  return true;
}

function getPatientId() {
  const user = getUser();
  return user && user.patient_id ? user.patient_id : null;
}

module.exports = {
  callApi,
  getToken,
  getUser,
  saveSession,
  clearSession,
  ensureLogin,
  getPatientId,
};
