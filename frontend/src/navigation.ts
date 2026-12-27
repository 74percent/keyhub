export interface MenuPage { title: string; path: string }
export interface MenuBranch { title: string; pages: MenuPage[] }
export interface MenuGroup { title: string; branches: MenuBranch[] }
const page=(title:string,path:string):MenuPage=>({title,path})
const branch=(title:string,...pages:MenuPage[]):MenuBranch=>({title,pages})
const group=(title:string,...branches:MenuBranch[]):MenuGroup=>({title,branches})
// An unnamed branch keeps leaves directly under their section in the prototype order.
export const menuGroups = [
  group('业务',branch('',page('密钥管理','/keys')),branch('独立预检',page('预检工作台','/prechecks'),page('检测配置','/prechecks/settings')),branch('',page('客户密钥管理','/customer-keys'),page('客户管理','/customers'),page('销售/供给线索池','/leads'),page('客户查看','/purchaser-customers'))),
  group('资源',branch('供应商管理',page('供应商管理','/suppliers'),page('供应商成员','/members'),page('采购批次管理','/account-purchases')),branch('密钥自动分配',page('分配规则','/auto-assign/rules'),page('自动分配任务','/auto-assign/tasks'),page('分配设置','/auto-assign/settings')),branch('',page('模型缺口','/model-gaps'))),
  group('报表',branch('数据统计',page('客户统计','/stats/customer'),page('供应商管理统计','/stats/supplier'),page('供应商成员统计','/stats/member'),page('跑量日志','/stats/usage-logs')),branch('结算记录',page('客户结算','/settlements/customer'),page('供应商结算','/settlements/supplier'),page('成员结算','/settlements/member'))),
  group('设置',branch('用户管理',page('菜单管理','/user-management/menus'),page('角色管理','/user-management/roles'),page('用户管理','/user-management/users')),branch('系统设置',page('代理配置','/settings/proxy'),page('密钥类型配置','/settings/model'),page('客户API配置','/settings/customer-api'),page('跑量同步配置','/settings/usage-sync'),page('公告管理','/settings/announcements'),page('通知设置','/settings/notifications'),page('OpenAPI密钥','/settings/api-keys')),branch('',page('个人设置','/account'))),
]
export const menuPages=menuGroups.flatMap(g=>g.branches.flatMap(b=>b.pages.map(p=>({...p,trail:[g.title,b.title,p.title].filter(Boolean)}))))
const quickPaths=['/keys','/prechecks','/customer-keys','/customers','/suppliers','/auto-assign/rules','/auto-assign/tasks','/auto-assign/settings','/settings/proxy','/settings/model','/settings/customer-api']
export const quickPages=quickPaths.map(path=>menuPages.find(p=>p.path===path)!)
