<script setup lang="ts">
const { locale } = useI18n();
useHead({ htmlAttrs: { lang: locale } });
</script>

<template>
  <BootLoader />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
