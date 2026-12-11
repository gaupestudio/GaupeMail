<script setup lang="ts">
// Full-screen logo shown once on first load: the triangles fly in and
// assemble, then the overlay fades away. Not shown again on navigation.
const STAGGER_MS = 35;
const ASSEMBLE_MS = 600;
const HOLD_MS = 250;
const LETTER_MS = 40; // stagger between letters of the name
const JUMP_MS = 500;

// x/y/r: where each triangle flies in from. i: order of arrival.
const triangles = [
  { points: '10.9,9.2 46.4,9.2 26.1,24.4', fill: '#f87171', i: 0, x: -35, y: -55, r: -40 },
  { points: '55.8,9.2 90.8,9.2 90.8,24.2', fill: '#dc2626', i: 3, x: 40, y: -55, r: 35 },
  { points: '50.2,9.4 86.2,24.8 29.6,24.8', fill: '#ef4444', i: 1, x: 10, y: -60, r: 20 },
  { points: '9.2,10.9 24.5,26.2 9.2,55.2', fill: '#e11d2e', i: 2, x: -60, y: -30, r: -30 },
  { points: '24.8,30.8 24.8,71.5 9.5,59.7', fill: '#f87171', i: 4, x: -65, y: 5, r: 45 },
  { points: '9.2,62.5 24.2,74.1 9.2,89.1', fill: '#dc2626', i: 6, x: -55, y: 40, r: -25 },
  { points: '10.9,90.8 26.2,75.5 55.2,90.8', fill: '#b91c1c', i: 5, x: -30, y: 60, r: 30 },
  { points: '30.8,75.2 71.5,75.2 59.7,90.5', fill: '#e11d2e', i: 8, x: 5, y: 65, r: -35 },
  { points: '62.5,90.8 74.1,75.8 89.1,90.8', fill: '#991b1b', i: 7, x: 40, y: 55, r: 25 },
  { points: '75.5,73.8 90.8,50.1 90.8,89.1', fill: '#7f1d1d', i: 10, x: 60, y: 35, r: -45 },
  { points: '75.2,69.9 75.2,47.2 89.8,47.2', fill: '#b91c1c', i: 9, x: 65, y: 10, r: 30 },
  { points: '51.2,47.2 70.4,47.2 51.2,61.6', fill: '#dc2626', i: 11, x: 25, y: -25, r: 60 },
  { points: '72.8,48.4 72.8,62.8 53.6,62.8', fill: '#991b1b', i: 12, x: 30, y: 30, r: -60 },
];

// The name jumps in, letter by letter, as the last triangles land.
const lastTriangle = Math.max(...triangles.map((t) => t.i));
const textStart = lastTriangle * STAGGER_MS + ASSEMBLE_MS * 0.6;
const letters = [...'Gaupe Mail'];

const visible = ref(true);
onMounted(() => {
  const textDone = textStart + (letters.length - 1) * LETTER_MS + JUMP_MS;
  setTimeout(() => (visible.value = false), textDone + HOLD_MS);
});
</script>

<template>
  <Transition name="boot">
    <div v-if="visible" class="boot fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-5 bg-neutral-50">
      <svg viewBox="0 0 100 100" class="h-32 w-32 overflow-visible" aria-hidden="true">
        <polygon
          v-for="t in triangles"
          :key="t.points"
          :points="t.points"
          :fill="t.fill"
          :style="{
            '--x': `${t.x}px`,
            '--y': `${t.y}px`,
            '--r': `${t.r}deg`,
            animationDelay: `${t.i * STAGGER_MS}ms`,
            animationDuration: `${ASSEMBLE_MS}ms`,
          }"
        />
      </svg>
      <div class="text-3xl font-bold tracking-tight text-neutral-900" role="img" aria-label="Gaupe Mail">
        <span
          v-for="(ch, n) in letters"
          :key="n"
          class="letter"
          :style="{ animationDelay: `${textStart + n * LETTER_MS}ms`, animationDuration: `${JUMP_MS}ms` }"
        >{{ ch === ' ' ? '\u00a0' : ch }}</span>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
polygon {
  transform-box: fill-box;
  transform-origin: center;
  opacity: 0;
  animation: boot-in cubic-bezier(0.2, 0.8, 0.2, 1) forwards;
}

@keyframes boot-in {
  from { opacity: 0; transform: translate(var(--x), var(--y)) rotate(var(--r)) scale(0.5); }
  to { opacity: 1; transform: none; }
}

.letter {
  display: inline-block;
  opacity: 0;
  animation: boot-jump cubic-bezier(0.3, 1.5, 0.5, 1) forwards;
}

@keyframes boot-jump {
  from { opacity: 0; transform: translateY(18px) scale(0.8); }
  60% { opacity: 1; }
  to { opacity: 1; transform: none; }
}

.boot-leave-active,
.boot-leave-active svg { transition: opacity 0.45s ease, transform 0.45s ease; }
.boot-leave-to { opacity: 0; }
.boot-leave-to svg { transform: scale(1.15); }

@media (prefers-reduced-motion: reduce) {
  polygon,
  .letter { animation: none; opacity: 1; }
}
</style>
