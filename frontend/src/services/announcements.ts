import {ref, watch} from 'vue'

export interface Announcement {
  id: string
  title: string
  body: string
  titleEn?: string
  bodyEn?: string
  status: '草稿' | '已发布'
  scope: string
  effectiveAt: string
  expireAt: string
  updatedAt: string
}
export interface AnnouncementInput { title: string; body: string; titleEn?: string; bodyEn?: string; scope: string; effectiveAt: string; expireAt: string }
export const announcementScopes = ['全部客户', '供应商', '内部']

const storageKey = 'keyhub.vue.announcements.v1'
function seed(): Announcement[] {
  return [
    {id: 'A-1001', title: '演示公告：维护通知', body: '这是一条本地演示公告，用于展示公告列表与详情。', status: '已发布', scope: '全部客户', effectiveAt: '2026-07-01', expireAt: '2026-12-31', updatedAt: '2026-07-01 10:00'},
    {id: 'A-1002', title: '演示公告：草稿样本', body: '本地演示草稿，尚未发布。', status: '草稿', scope: '内部', effectiveAt: '2026-07-02', expireAt: '', updatedAt: '2026-07-02 09:00'},
  ]
}
function load(): Announcement[] {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.every(a => a && typeof a === 'object' && typeof (a as Announcement).id === 'string')) return parsed as Announcement[]
      throw Error('invalid announcement store')
    }
  } catch { /* keep seed */ }
  return seed()
}
export const announcements = ref<Announcement[]>(load())
watch(announcements, rows => { try { localStorage.setItem(storageKey, JSON.stringify(rows)) } catch { /* in memory */ } }, {deep: true, flush: 'sync'})

export function validateAnnouncement(input: AnnouncementInput) {
  const title = input.title.trim(), body = input.body.trim()
  if (!title) throw Error('请填写中文标题')
  if (title.length > 120) throw Error('中文标题不能超过 120 字')
  if (!body) throw Error('请填写正文')
  if (!announcementScopes.includes(input.scope)) throw Error('请选择有效的发布范围')
  if (input.effectiveAt && input.expireAt && input.effectiveAt > input.expireAt) throw Error('生效时间不能晚于失效时间')
  return {...input, title, body, titleEn: (input.titleEn ?? '').trim(), bodyEn: (input.bodyEn ?? '').trim(), effectiveAt: input.effectiveAt.trim(), expireAt: input.expireAt.trim()}
}
export function saveAnnouncement(input: AnnouncementInput, editingId?: string, status?: '草稿' | '已发布') {
  const next = validateAnnouncement(input)
  if (editingId) {
    const row = announcements.value.find(a => a.id === editingId)
    if (!row) throw Error('公告不存在')
    Object.assign(row, next, {status: status ?? row.status, updatedAt: '2026-07-02 10:00'})
    return row
  }
  const max = Math.max(1000, ...announcements.value.map(a => Number.parseInt(a.id.replace(/\D/g, ''), 10)).filter(Number.isFinite))
  const row: Announcement = {...next, id: `A-${max + 1}`, status: status ?? '草稿', updatedAt: '2026-07-02 10:00'}
  announcements.value.unshift(row)
  return row
}
export function publishAnnouncement(id: string) {
  const row = announcements.value.find(a => a.id === id)
  if (!row) throw Error('公告不存在')
  if (row.status === '已发布') throw Error('公告已发布')
  row.status = '已发布'
  row.updatedAt = '2026-07-02 10:00'
}
export function deleteAnnouncement(id: string) {
  announcements.value = announcements.value.filter(a => a.id !== id)
}
