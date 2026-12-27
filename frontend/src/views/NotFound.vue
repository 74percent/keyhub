<script setup lang="ts">
import {useRouter} from 'vue-router'
import PageHeader from '../components/PageHeader.vue'

const router = useRouter()
</script>

<template>
  <div class="work">
    <PageHeader title="页面不存在" />
    <section class="panel">
      <p>未找到对应的页面，可能是链接有误或页面已移动。</p>
      <el-button type="primary" @click="router.push('/keys')">返回密钥管理</el-button>
    </section>
  </div>
</template>
