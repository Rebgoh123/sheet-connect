/** An error that is safe to show. Apps decide what to do from its code. */
export class SheetsError extends Error {
  constructor(message, code = 'google') { super(message); this.name = 'SheetsError'; this.code = code; }
}

/** The wording an app can replace. */
export const MESSAGES = {
  expired: 'Your Google connection expired. Reconnect to continue.',
  rejected: 'Your Google connection expired. Reconnect to continue.',
  network: 'Google could not be reached. Check your connection and try again.',
  busy: 'Google is busy. Wait a moment, then try again.',
  failed: 'Google could not finish this action. Please try again.',
  published: 'This Sheet is published to the web. Stop publishing it in Google Sheets before using it here.',
  unavailable: 'Google Sheet connection is unavailable on this website.',
  popup: 'Google sign-in was closed or blocked. Try the connection button again and allow the sign-in popup.',
};
