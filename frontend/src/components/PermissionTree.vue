<script setup lang="ts">
import {ref,watch,nextTick} from 'vue'
import {ElTree} from 'element-plus'
import {permissions} from '../services/admin'
const props=defineProps<{editable?:boolean;checked?:string[]}>();const emit=defineEmits<{change:[ids:string[]]}>();const tree=ref<InstanceType<typeof ElTree>>(),query=ref(''),revision=ref(0),expanded=ref(true)
const filter=(v:string,n:Record<string,unknown>)=>!v||`${n.label} ${n.id}`.toLowerCase().includes(v.trim().toLowerCase())
watch(query,v=>tree.value?.filter(v));watch(()=>props.checked,async ids=>{await nextTick();tree.value?.setCheckedKeys(ids||[])},{immediate:true})
async function rebuild(open:boolean){expanded.value=open;revision.value++;await nextTick();tree.value?.setCheckedKeys(props.checked||[]);tree.value?.filter(query.value)}
function changed(){emit('change',(tree.value?.getCheckedKeys(true)||[]).map(String))}
</script>
<template><section class="panel treepanel"><h2>菜单与功能权限</h2><p>按导航层级展示，按钮权限归属于对应页面</p><div class="tools"><el-input v-model="query" clearable aria-label="权限搜索" placeholder="搜索菜单、按钮或权限标识"/><el-button size="small" @click="rebuild(true)">全部展开</el-button><el-button size="small" @click="rebuild(false)">全部收起</el-button></div><div class="columns"><span>菜单 / 功能名称</span><span>权限类型</span></div><div class="tree-scroll"><el-tree :key="revision" ref="tree" :data="permissions" node-key="id" :default-expand-all="expanded" :show-checkbox="editable" :filter-node-method="filter" @check="changed"><template #default="{data}"><span class="node"><b>{{data.label}}</b><small>{{data.id}}</small><el-tag size="small">{{data.children?'菜单':'按钮'}}</el-tag></span></template></el-tree></div><footer>菜单层级与左侧导航一致，展开菜单可查看对应功能权限。</footer></section></template>
