/**
 * Runs the "Connection details" pop-up drawn by SheetConnection.astro.
 * The app opens it from #sheet-connection-toggle, which can also mean "Choose a Sheet".
 */
export function sheetDetails(root = document) {
  const $ = id => root.getElementById(id), dialog = $('sheet-about'), leave = $('disconnect-google');
  $('sheet-about-close').addEventListener('click', () => dialog.close());
  // A press that starts and ends on the backdrop closes it. Selecting text and letting go outside does not.
  let outside = false;
  dialog.addEventListener('pointerdown', event => { outside = event.target === dialog; });
  dialog.addEventListener('click', event => { if (outside && event.target === dialog) dialog.close(); });
  // The app handles every Disconnect through #disconnect-google.
  $('sheet-about-disconnect').addEventListener('click', () => { dialog.close(); leave.click(); });
  return {
    open() {
      $('sheet-about-disconnect').hidden = leave.hidden; $('sheet-about-disconnect').disabled = leave.disabled;
      if (!dialog.open) dialog.showModal();
    },
  };
}
