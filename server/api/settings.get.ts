export default defineEventHandler(async (event) => {
  await requireUser(event);
  return {
    orgName: (await getSetting('orgName')) || 'Gaupe Mail',
    orgFooterHtml: await getSetting('orgFooterHtml'),
  };
});
