const { DEMO_MODE, SMOKE_API_BASE } = require('../config/backend')

function getSmokeToken() {
  return wx.getStorageSync('smoke_token') || ''
}

function clearSmokeLogin() {
  wx.removeStorageSync('smoke_token')
  wx.removeStorageSync('smoke_user')
}

function requestWechatLogin(code) {
  return new Promise((resolve, reject) => {
    wx.request({
      url: `${SMOKE_API_BASE}/auth/wechat-login`,
      method: 'POST',
      data: { code },
      header: {
        'Content-Type': 'application/json',
      },
      success(res) {
        if (res.statusCode >= 200 && res.statusCode < 300 && res.data && res.data.success && res.data.token) {
          resolve(res.data)
          return
        }

        const payload = res.data || {}
        reject(new Error(payload.message || payload.error || '微信登录失败'))
      },
      fail(error) {
        reject(new Error(error.errMsg || '微信登录失败'))
      },
    })
  })
}

function smokeWechatLogin(force) {
  if (DEMO_MODE) {
    return Promise.reject(new Error('演示模式不会连接业务后台'))
  }
  if (!force && getSmokeToken()) {
    return Promise.resolve({
      token: getSmokeToken(),
      user: wx.getStorageSync('smoke_user') || null,
    })
  }

  return new Promise((resolve, reject) => {
    wx.login({
      success(loginRes) {
        if (!loginRes.code) {
          reject(new Error('未获取到微信登录 code'))
          return
        }

        requestWechatLogin(loginRes.code)
          .then((result) => {
            wx.setStorageSync('smoke_token', result.token)
            wx.setStorageSync('smoke_user', result.user || null)
            resolve(result)
          })
          .catch((error) => {
            clearSmokeLogin()
            reject(error)
          })
      },
      fail(error) {
        clearSmokeLogin()
        reject(new Error(error.errMsg || '微信登录失败'))
      },
    })
  })
}

module.exports = {
  SMOKE_API_BASE,
  smokeWechatLogin,
  getSmokeToken,
  clearSmokeLogin,
}
