import {ref,watch} from 'vue'
export interface Perm {id:string;label:string;children?:Perm[]}
// Mock permission identifiers, not live authorization grants.
export const permissions:Perm[]=[{id:'keys',label:'密钥管理',children:['分配密钥','检测密钥','编辑密钥','查看密钥详情'].map((label,i)=>({id:`mock.keys.action.${i+1}`,label}))},{id:'users',label:'用户管理',children:[{id:'mock.users.create',label:'新增用户'},{id:'mock.users.edit',label:'编辑用户'}]}]
export interface Role{id:string;name:string;grants:string[]}
export interface User{lastMockResetAt?:string;id:string;username:string;displayName:string;type:string;active:boolean;roleIds:string[]}
interface Db {version:1;users:User[];roles:Role[]}
const key='keyhub.vue.admin.v1'
const seed:Db={version:1,roles:[{id:'ops',name:'运营',grants:['mock.keys.action.4']},{id:'finance',name:'财务',grants:[]}],users:[{id:'demo',username:'demo.ops',displayName:'演示运营',type:'内部用户',active:true,roleIds:['ops']}]}
function load():Db{try{const d=JSON.parse(localStorage.getItem(key)||'null');if(d?.version===1&&Array.isArray(d.users)&&Array.isArray(d.roles))return d}catch{/* use isolated demo fixtures */}return seed}
export const db=ref<Db>(load());watch(db,v=>localStorage.setItem(key,JSON.stringify(v)),{deep:true,flush:'sync'})
export function saveUser(input:User){const u={...input,username:input.username.trim(),displayName:input.displayName.trim(),roleIds:[...new Set(input.roleIds)]};if(!u.username||!u.displayName)throw Error('请填写用户名和显示名');if(db.value.users.some(x=>x.id!==u.id&&x.username.toLowerCase()===u.username.toLowerCase()))throw Error('用户名已存在');if(u.roleIds.some(id=>!db.value.roles.some(r=>r.id===id)))throw Error('角色不存在');const i=db.value.users.findIndex(x=>x.id===u.id);if(i<0)db.value.users.push({...u,id:crypto.randomUUID()});else db.value.users[i]=u}

/** Status-only update: do not overwrite the profile or role assignments. */
// Offline audit marker only: no password, token or request is generated.
export function recordMockPasswordReset(id: string) {
  const user = db.value.users.find(record => record.id === id)
  if (!user) throw new Error('用户不存在')
  user.lastMockResetAt = new Date().toISOString()
}

export function setUserActive(id: string, active: boolean) {
  const user = db.value.users.find(record => record.id === id)
  if (!user) throw new Error('用户不存在')
  user.active = active
}
