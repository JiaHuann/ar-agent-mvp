import type { ScheduleItem } from '../types'

export const exampleDay = [
  {icon: '10:00', title: '交互设计评审', subtitle: '会议室 A · 30 分钟'},
  {icon: '14:30', title: 'AR 扫码联调', subtitle: '实验室 · 45 分钟'},
  {icon: '16:00', title: '产品演示', subtitle: '线上会议 · 30 分钟'},
]

export function todayRows(items: ScheduleItem[], now = new Date()) {
  const start = new Date(now).setHours(0,0,0,0)
  const end = new Date(now).setHours(24,0,0,0)
  return items.filter(item => item.startTime >= start && item.startTime < end)
    .sort((a,b) => a.startTime - b.startTime)
    .map(item => {
      const minutes = Math.round((item.endTime - item.startTime) / 60000)
      return {
        icon: new Date(item.startTime).toTimeString().slice(0,5),
        title: item.title,
        subtitle: [item.location, minutes > 0 && minutes + ' 分钟'].filter(Boolean).join(' · '),
      }
    })
}

export function scheduleLookup(row: typeof exampleDay[number]) {
  const time = /^\d{2}:\d{2}$/.test(row.icon) ? row.icon : ''
  return {
    question: '「' + row.title + '」什么时候、在哪里？',
    answer: [time && time + ' 开始', row.subtitle || '暂无地点和时长信息'].filter(Boolean).join(' · '),
  }
}
