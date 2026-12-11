<script setup lang="ts" generic="T extends string | number">
// Styled replacement for <select>. The list is teleported to <body> so it is
// never clipped by scrolling/overflow-hidden parents, and opens upwards when
// there is not enough room below.
export interface DropdownOption<V> {
  value: V;
  label: string;
  disabled?: boolean;
}

const props = withDefaults(
  defineProps<{
    options: DropdownOption<T>[];
    placeholder?: string;
    size?: 'sm' | 'md';
  }>(),
  { placeholder: '', size: 'md' },
);
const model = defineModel<T | null>();
// class/width etc. go on the trigger button, not on the teleported list
defineOptions({ inheritAttrs: false });

const id = useId();
const trigger = ref<HTMLButtonElement>();
const menu = ref<HTMLUListElement>();
const open = ref(false);
const active = ref(-1); // keyboard-highlighted option
const pos = ref({ top: 0, bottom: 0, left: 0, width: 0, up: false });

const selected = computed(() => props.options.find((o) => o.value === model.value));

function place() {
  const r = trigger.value!.getBoundingClientRect();
  const below = window.innerHeight - r.bottom;
  const up = below < 260 && r.top > below;
  pos.value = { top: r.bottom + 4, bottom: window.innerHeight - r.top + 4, left: r.left, width: r.width, up };
}

function show() {
  if (open.value) return;
  place();
  active.value = Math.max(0, props.options.findIndex((o) => o.value === model.value));
  open.value = true;
  nextTick(scrollActive);
}

function hide() {
  open.value = false;
}

function pick(o: DropdownOption<T>) {
  if (o.disabled) return;
  model.value = o.value;
  hide();
  trigger.value?.focus();
}

function move(step: number) {
  const n = props.options.length;
  for (let k = 1; k <= n; k++) {
    const i = (active.value + step * k + n * n) % n;
    if (!props.options[i]!.disabled) {
      active.value = i;
      break;
    }
  }
  nextTick(scrollActive);
}

function scrollActive() {
  menu.value?.querySelector<HTMLElement>(`[data-i="${active.value}"]`)?.scrollIntoView({ block: 'nearest' });
}

function onKey(e: KeyboardEvent) {
  if (!open.value) {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault();
      show();
    }
    return;
  }
  switch (e.key) {
    case 'ArrowDown': e.preventDefault(); move(1); break;
    case 'ArrowUp': e.preventDefault(); move(-1); break;
    case 'Home': e.preventDefault(); active.value = -1; move(1); break;
    case 'End': e.preventDefault(); active.value = 0; move(-1); break;
    case 'Enter':
    case ' ': {
      e.preventDefault();
      const o = props.options[active.value];
      if (o) pick(o);
      break;
    }
    case 'Escape': e.preventDefault(); hide(); break;
    case 'Tab': hide(); break;
    default: {
      // type-ahead: jump to the next option starting with the typed letter
      if (e.key.length !== 1) return;
      const k = e.key.toLowerCase();
      const n = props.options.length;
      for (let s = 1; s <= n; s++) {
        const i = (active.value + s) % n;
        const o = props.options[i]!;
        if (!o.disabled && o.label.toLowerCase().startsWith(k)) {
          active.value = i;
          nextTick(scrollActive);
          break;
        }
      }
    }
  }
}

// Close on outside click; follow the trigger when the page scrolls or resizes.
function onPointerDown(e: PointerEvent) {
  const t = e.target as Node;
  if (!trigger.value?.contains(t) && !menu.value?.contains(t)) hide();
}
function onScroll(e: Event) {
  if (menu.value?.contains(e.target as Node)) return;
  place();
}
watch(open, (o) => {
  const fn = o ? 'addEventListener' : 'removeEventListener';
  document[fn]('pointerdown', onPointerDown, true);
  window[fn]('scroll', onScroll, true);
  window[fn]('resize', place);
});
onBeforeUnmount(() => (open.value = false));
</script>

<template>
  <button
    ref="trigger"
    v-bind="$attrs"
    type="button"
    class="flex min-w-0 items-center gap-2 border bg-white text-left text-sm text-neutral-800 outline-none transition focus-visible:border-brand-500 focus-visible:ring-2 focus-visible:ring-brand-100"
    :class="[
      size === 'sm' ? 'px-2 py-1' : 'px-3 py-1.5',
      open ? 'border-brand-500 ring-2 ring-brand-100' : 'border-neutral-300 hover:border-neutral-400',
    ]"
    role="combobox"
    aria-haspopup="listbox"
    :aria-expanded="open"
    :aria-controls="`${id}-list`"
    :aria-activedescendant="open && active >= 0 ? `${id}-opt-${active}` : undefined"
    @click="open ? hide() : show()"
    @keydown="onKey"
  >
    <span class="min-w-0 flex-1 truncate" :class="{ 'text-neutral-400': !selected }">
      {{ selected?.label ?? placeholder }}
    </span>
    <Icon name="expand_more" :size="18" class="shrink-0 text-neutral-400 transition-transform" :class="{ 'rotate-180': open }" />
  </button>

  <Teleport to="body">
    <Transition name="pop">
      <ul
        v-if="open"
        :id="`${id}-list`"
        ref="menu"
        role="listbox"
        class="fixed z-[1000] max-h-64 overflow-y-auto border border-neutral-200 bg-white py-1 shadow-xl"
        :style="{
          left: `${pos.left}px`,
          minWidth: `${pos.width}px`,
          ...(pos.up ? { bottom: `${pos.bottom}px` } : { top: `${pos.top}px` }),
        }"
      >
        <li
          v-for="(o, i) in options"
          :id="`${id}-opt-${i}`"
          :key="String(o.value)"
          :data-i="i"
          role="option"
          :aria-selected="o.value === model"
          :aria-disabled="o.disabled || undefined"
          class="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm"
          :class="[
            o.disabled ? 'cursor-default text-neutral-300' : i === active ? 'bg-neutral-100' : '',
            o.value === model ? 'font-medium text-brand-700' : !o.disabled && 'text-neutral-700',
          ]"
          @pointerenter="!o.disabled && (active = i)"
          @click="pick(o)"
        >
          <span class="flex-1 whitespace-nowrap">{{ o.label }}</span>
          <Icon v-if="o.value === model" name="check" :size="16" class="shrink-0" />
        </li>
      </ul>
    </Transition>
  </Teleport>
</template>
