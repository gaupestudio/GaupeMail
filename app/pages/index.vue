<script setup lang="ts">
import { mailPath, type MailDetail, type MailFilter, type MailRow } from '~/composables/useMail';

// Folder and open mail live in the URL so Back/Forward and reload work:
// / (inbox), /starred, /sent, /spam, /trash, and /<folder>/<id> for a mail.
// All of them share this page instance (same key), so nothing remounts.
// (Must be a literal: Nuxt reads it at build time. Keep in sync with MAIL_FILTERS.)
definePageMeta({ path: '/:folder(inbox|starred|sent|spam|trash)?/:id(\\d+)?', key: 'mail' });

const { filter, activeMailboxId, refreshTick, loadMailboxes } = useMail();
const { t } = useI18n();
const route = useRoute();
const router = useRouter();

// The URL is the source of truth for the folder.
watch(
  () => route.params.folder,
  (f) => (filter.value = (f as MailFilter) || 'inbox'),
  { immediate: true },
);

const { data: mails, pending, refresh } = useAsyncData<MailRow[]>(
  'mails',
  () =>
    activeMailboxId.value
      ? $fetch('/api/mails', { query: { mailboxId: activeMailboxId.value, filter: filter.value } })
      : Promise.resolve([]),
  { watch: [activeMailboxId, filter, refreshTick], default: () => [], lazy: true, deep: true },
);

const selectedId = computed(() => {
  const id = Number(route.params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
});

function openMail(id: number) {
  // Mail -> mail replaces the entry, so Back always returns to the list.
  navigateTo(mailPath(filter.value, id), { replace: !!selectedId.value });
}

function closeMail() {
  if (!selectedId.value) return;
  const list = mailPath(filter.value);
  // Came here from the list: step back in history; otherwise (direct link,
  // other page before it) replace, so Back does not leave the app oddly.
  if (router.options.history.state.back === list) router.back();
  else navigateTo(list, { replace: true });
}

// Switching mailbox closes the open mail (but not the first mailbox load,
// which would otherwise close a mail opened by direct link).
watch(activeMailboxId, (_, oldBox) => {
  if (oldBox != null && selectedId.value) navigateTo(mailPath(filter.value), { replace: true });
});

const { data: open, pending: openPending } = useAsyncData<MailDetail | null>(
  'open-mail',
  () => (selectedId.value ? $fetch<MailDetail>(`/api/mails/${selectedId.value}`) : Promise.resolve(null)),
  { watch: [selectedId], default: () => null, lazy: true, deep: true },
);

// suppress list transitions when the whole list is swapped (category / mailbox)
const listAnim = ref(false);
watch([activeMailboxId, filter], () => (listAnim.value = false));
watch(mails, async () => {
  await nextTick();
  listAnim.value = true;
});

function select(id: number) {
  openMail(id);
  const row = mails.value.find((m) => m.id === id);
  if (row && !row.read) {
    row.read = true;
    setTimeout(() => loadMailboxes(true), 300);
  }
}

const actionError = ref<string | null>(null);

function dropRow(id: number) {
  mails.value = mails.value.filter((x) => x.id !== id);
  if (selectedId.value === id) closeMail();
}

const starBusy = ref(false);
async function setStar(id: number, starred: boolean) {
  actionError.value = null;
  starBusy.value = true;
  try {
    const res: any = await $fetch(`/api/mails/${id}`, { method: 'PATCH', body: { starred } });
    // reassign (don't mutate) so the change always renders
    if (open.value && open.value.id === id) open.value = { ...open.value, starred: res.starred };
    mails.value = mails.value
      .map((m) => (m.id === id ? { ...m, starred: res.starred } : m))
      .filter((m) => !(filter.value === 'starred' && m.id === id && !res.starred));
  } catch (e) {
    actionError.value = t('errors.star', { msg: errMsg(e) });
  } finally {
    starBusy.value = false;
  }
}

async function trash(id: number) {
  actionError.value = null;
  try {
    await $fetch(`/api/mails/${id}`, { method: 'DELETE' });
    dropRow(id);
    loadMailboxes(true);
  } catch (e) {
    actionError.value = t('errors.trash', { msg: errMsg(e) });
  }
}
async function setSpam(id: number, spam: boolean) {
  actionError.value = null;
  try {
    await $fetch(`/api/mails/${id}`, { method: 'PATCH', body: { spam } });
    if (filter.value === 'inbox' || filter.value === 'spam') dropRow(id);
    else if (open.value && open.value.id === id) open.value = { ...open.value, spam };
    loadMailboxes(true);
  } catch (e) {
    actionError.value = t(spam ? 'errors.markSpam' : 'errors.notSpam', { msg: errMsg(e) });
  }
}
async function restore(id: number) {
  actionError.value = null;
  try {
    await $fetch(`/api/mails/${id}`, { method: 'PATCH', body: { deleted: false } });
    dropRow(id);
  } catch (e) {
    actionError.value = t('errors.restore', { msg: errMsg(e) });
  }
}
async function destroy(id: number) {
  if (!confirm(t('actions.confirmDeleteForever'))) return;
  actionError.value = null;
  try {
    await $fetch(`/api/mails/${id}?hard=1`, { method: 'DELETE' });
    dropRow(id);
  } catch (e) {
    actionError.value = t('errors.delete', { msg: errMsg(e) });
  }
}
</script>

<template>
  <div class="flex h-full flex-col">
    <header class="flex items-center justify-between gap-3 border-b border-neutral-200 bg-white px-4 py-3.5 sm:px-5">
      <h1 class="truncate text-lg font-bold tracking-tight">{{ t(`nav.${filter}`) }}</h1>
      <button
        class="flex items-center gap-1.5 border border-neutral-300 px-3 py-1.5 text-sm text-neutral-600 transition hover:bg-neutral-50 active:scale-95"
        :disabled="pending"
        @click="refresh()"
      >
        <Icon name="refresh" :size="16" :class="{ 'animate-spin': pending }" />
        <span class="hidden sm:inline">{{ t('mail.refresh') }}</span>
      </button>
    </header>

    <Transition name="fade">
      <div
        v-if="actionError"
        class="flex items-center justify-between gap-3 border-b border-brand-200 bg-brand-50 px-5 py-2 text-sm text-brand-700"
      >
        <span>{{ actionError }}</span>
        <button class="text-brand-400 hover:text-brand-700" @click="actionError = null">
          <Icon name="close" :size="16" />
        </button>
      </div>
    </Transition>

    <div class="flex min-h-0 flex-1">
      <MailList :mails="mails" :selected-id="selectedId" :pending="pending" :animate="listAnim" @select="select" />
      <MailReader
        :selected-id="selectedId"
        :mail="open"
        :pending="openPending"
        :star-busy="starBusy"
        @star="setStar"
        @trash="trash"
        @spam="setSpam"
        @restore="restore"
        @destroy="destroy"
        @close="closeMail"
      />
    </div>
  </div>
</template>
