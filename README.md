# sheet-connect

Connects a browser app to the user's own private Google Sheet. Used by [sheetinvoice](https://github.com/Rebgoh123/sheetinvoice) and [ChaseCard](https://github.com/Rebgoh123/chasecard).

It holds no keys. Each app passes in its own Google settings.

## What it does

- Loads Google sign-in and the Sheet chooser.
- Sends requests to Google, with a clear error and code when one fails.
- Refuses Sheets that are public, published, or shared with a group.
- Remembers a sign-in for the current browser tab, for up to an hour.
- Draws the screens for connecting and choosing a Sheet, and a menu for the connected one, in [Astro](https://astro.build) apps.

Each app keeps its own name, colours, wording, Sheet layout, saving rules and other screens.

## Use it

```js
import { GoogleSheets, chooseSheet, prepareGoogle, preparePicker, sessionStore } from 'sheet-connect';

class MySheets extends GoogleSheets {
  static messages = { busy: 'Google is busy. Your draft is safe.' }; // Optional wording
  list() { return this.marked({ myApp: 'v1' }); }
}

const config = { clientId, apiKey, appId };
const client = await prepareGoogle(config, token => { sheets = new MySheets(token); }, showError);
```

Call `client.requestAccessToken()` from a click. See [`src/messages.mjs`](src/messages.mjs) for the wording an app can change.

For the screens:

- Put `sheet-connect/SheetMenu.astro` at the end of the app's header. Run it with `sheetMenu()`, and call its `update()` whenever the connection changes. Pass `choosing: true` while someone is signed in with no Sheet yet: it then shows their account and Disconnect.
- Put `sheet-connect/SheetConnection.astro` below the header with the app's wording. Fill it with `showSheetChoices()`, and hide it once a Sheet is open.
- Open its “Connection details” pop-up with `sheetDetails().open()`. Put short news, such as “Disconnected”, in `#google-status`.

The app listens for clicks by ID. Set the colours listed at the top of [`src/ui/connection.css`](src/ui/connection.css).

## Change it

Requires Node.js 24+. Run `npm test`, raise the version, then tag it. Apps stay on the version they name until they are moved to the new one.

[MIT license](LICENSE)
