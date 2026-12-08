<script setup lang="ts">
import { NLayout } from "naive-ui";
</script>

<template>
  <NLayout class="blank-layout">
    <slot />
  </NLayout>
</template>

<style scoped>
.blank-layout {
  min-height: 100vh;
  min-height: 100dvh;
}
</style>
