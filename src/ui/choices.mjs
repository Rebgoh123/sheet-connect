/**
 * Fills the "where should we keep it" question drawn by SheetConnection.astro.
 * Someone new gets one button that creates a Sheet. Someone with Sheets picks one, and can still create another.
 * Pass `current` (the open Sheet's ID) when changing Sheet, so only the others are offered.
 */
export function showSheetChoices({ files, account, current = null }, root = document) {
  const $ = id => root.getElementById(id), select = $('existing-sheet');
  const others = files.filter(file => file.id !== current), has = others.length > 0, named = has || !!current;
  select.replaceChildren(select.options[0], ...others.map(file => new Option(file.name, file.id)));
  // With a single Sheet there is nothing to choose, so it is ready to use.
  select.selectedIndex = others.length === 1 ? 1 : 0;
  $('known-sheet-options').hidden = $('new-sheet-toggle').hidden = !has;
  $('new-sheet-options').open = !has;
  // A first Sheet gets the usual name. Another one needs a name to tell them apart.
  $('new-sheet-name').hidden = !named;
  if (!named) $('sheet-name').value = $('sheet-name').defaultValue;
  $('create-sheet').classList.toggle($('create-sheet').dataset.primary, !has);
  $('choose-sheet-hint').hidden = has;
  $('sheet-setup-status').textContent = `Signed in as ${account}`;
  $('sheet-setup').hidden = false;
}
