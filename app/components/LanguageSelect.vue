<script setup lang="ts">
// Language picker; the choice is kept in the i18n cookie.
const { locale, locales, setLocale } = useI18n();
const options = computed(() => locales.value.map((l) => ({ value: l.code, label: l.name ?? l.code })));
</script>

<template>
  <Dropdown :model-value="locale" :options="options" size="sm" @update:model-value="(v) => v && setLocale(v)" />
</template>
