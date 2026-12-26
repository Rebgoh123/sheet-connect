/**
 * Runs the menu drawn by SheetMenu.astro. Call `update` whenever the connection changes.
 * The app listens to #refresh-sheet, #change-sheet and #disconnect-google itself.
 */
export function sheetMenu(root = document) {
  const $ = id => root.getElementById(id), button = $('sheet-menu-button'), list = $('sheet-menu-list');
  const items = () => [...list.querySelectorAll('a[href],button')].filter(item => item.getClientRects().length && !item.disabled);
  const toggle = (open, focus = false) => {
    list.hidden = !open; button.setAttribute('aria-expanded', String(open));
    if (focus) (open ? items()[0] : button)?.focus({ preventScroll: true });
  };
  button.addEventListener('click', event => toggle(list.hidden, event.detail === 0));
  list.addEventListener('click', event => { if (event.target.closest('a,button')) toggle(false, true); });
  // One Disconnect in the menu and one in the panel, both handled by the app's single listener.
  $('sheet-menu-disconnect').addEventListener('click', () => $('disconnect-google').click());
  root.addEventListener('pointerdown', event => { if (!list.hidden && !$('sheet-menu').contains(event.target)) toggle(false); });
  $('sheet-menu').addEventListener('focusout', event => { if (event.relatedTarget && !$('sheet-menu').contains(event.relatedTarget)) toggle(false); });
  $('sheet-menu').addEventListener('keydown', event => {
    if (list.hidden) return;
    if (event.key === 'Escape') { event.preventDefault(); toggle(false, true); return; }
    const all = items(), at = all.indexOf(root.activeElement), next = { ArrowDown: at + 1, ArrowUp: at < 0 ? all.length - 1 : at - 1, Home: 0, End: all.length - 1 }[event.key];
    if (next !== undefined && all.length) { event.preventDefault(); all.at(next % all.length).focus(); }
  });
  return {
    close: () => toggle(false),
    /**
     * `sheet` is { id, name } once open, or null while a remembered Sheet is being reopened.
     * `choosing` is for someone signed in with no Sheet yet: the menu shows their account, and only Disconnect.
     */
    update({ shown, sheet = null, account = '', choosing = false, busy = false }) {
      const signedIn = choosing && !sheet;
      $('sheet-menu').hidden = !shown;
      if (!shown || (!sheet && !signedIn)) toggle(false);
      $('sheet-menu').dataset.choosing = String(signedIn);
      button.disabled = !sheet && !signedIn; button.dataset.live = String(!!sheet);
      $('sheet-menu-name').textContent = signedIn ? account : busy || !sheet ? 'Working…' : sheet.name;
      button.setAttribute('aria-label', signedIn ? `Signed in as ${account}. Show options` : busy || !sheet ? 'Working with Google Sheet' : `Google Sheet: ${sheet.name}. Show options`);
      $('sheet-account').textContent = account;
      if (sheet) $('open-sheet').href = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheet.id)}/edit`;
      else $('open-sheet').removeAttribute('href');
      for (const id of ['refresh-sheet', 'change-sheet', 'sheet-menu-disconnect']) $(id).disabled = busy || (!sheet && !signedIn);
    },
  };
}
