function pad(value) {
  return value < 10 ? `0${value}` : `${value}`;
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function nowTime() {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatDate(value) {
  if (!value) return '';
  return String(value).slice(0, 10);
}

function formatDateTime(value) {
  if (!value) return '';
  return String(value).replace('T', ' ').slice(0, 16);
}

function readingStatus(status) {
  const map = {
    critical_low: { label: '过低', tone: 'tone-danger' },
    low: { label: '偏低', tone: 'tone-warn' },
    target: { label: '达标', tone: 'tone-good' },
    high: { label: '偏高', tone: 'tone-warn' },
    critical_high: { label: '过高', tone: 'tone-danger' },
  };
  return map[status] || { label: '未知', tone: 'tone-neutral' };
}

function appointmentStatus(status) {
  const map = {
    scheduled: { label: '已预约', tone: 'tone-good' },
    arrived: { label: '已到诊', tone: 'tone-good' },
    rescheduled: { label: '已改期', tone: 'tone-warn' },
    cancelled: { label: '已取消', tone: 'tone-neutral' },
  };
  return map[status] || { label: status || '未知', tone: 'tone-neutral' };
}

function roleLabel(role) {
  const map = {
    admin: '系统管理员',
    receptionist: '接待员',
    cde: '认证糖尿病教育师',
    patient: '健康记录用户',
  };
  return map[role] || role;
}

function insulinTypeLabel(type) {
  return type === 'basal' ? '基础 · 长效' : '餐时 · 速效';
}

module.exports = {
  pad,
  today,
  nowTime,
  formatDate,
  formatDateTime,
  readingStatus,
  appointmentStatus,
  roleLabel,
  insulinTypeLabel,
};
