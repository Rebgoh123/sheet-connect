import { MESSAGES, SheetsError } from './messages.mjs';

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
export const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const ORIGINS = ['https://sheets.googleapis.com', 'https://www.googleapis.com', 'https://openidconnect.googleapis.com'];
const SHEET_TYPE = 'application/vnd.google-apps.spreadsheet';

export const isSheetId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{10,200}$/.test(value);

/** Accept only an editable Sheet shared with named people, never a public, group or published one. */
export function requirePrivateFile(file, permissions, messages = MESSAGES) {
  if (file.mimeType !== SHEET_TYPE || file.trashed) throw new SheetsError('Choose a Google Sheet.', 'file');
  if (!file.capabilities?.canEdit) throw new SheetsError('This Google account needs Editor access to the Sheet.', 'permission');
  if (!Array.isArray(permissions) || !permissions.length) throw new SheetsError('Google could not verify the Sheet’s sharing settings. Ask its owner to check sharing.', 'privacy');
  if (permissions.some(permission => permission.view === 'published' || permission.role === 'publishedReader')) throw new SheetsError(messages.published, 'privacy');
  if (permissions.some(permission => permission.type !== 'user')) {
    throw new SheetsError('Keep this Sheet restricted to individual people. Remove public links, domain or group access in Google Sheets, then try again.', 'privacy');
  }
  return file;
}

/** One signed-in connection. Extend it with an app's own reading and saving, and set `static messages` to change wording. */
export class GoogleSheets {
  constructor({ token, expiresAt, fetcher = globalThis.fetch }) {
    this.token = token; this.expiresAt = expiresAt; this.fetcher = fetcher.bind(globalThis); this.controller = new AbortController();
    this.messages = { ...MESSAGES, ...this.constructor.messages };
  }
  disconnect() { this.token = null; this.controller.abort(); }
  async request(url, options) {
    const response = await this.send(url, options);
    return response.status === 204 ? {} : response.json();
  }
  /** Send the token to Google only, and return the raw response. */
  async send(url, options = {}) {
    const { messages } = this;
    if (!this.token || Date.now() >= this.expiresAt) throw new SheetsError(messages.expired, 'expired');
    const target = new URL(url);
    if (!ORIGINS.includes(target.origin)) throw new SheetsError('Invalid Google API address.', 'validation');
    let response;
    try {
      response = await this.fetcher(target.href, { ...options, signal: AbortSignal.any([this.controller.signal, AbortSignal.timeout(25000)]), cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers, Authorization: `Bearer ${this.token}` } });
    } catch {
      if (this.controller.signal.aborted) throw new SheetsError('Google disconnected.', 'disconnected');
      throw new SheetsError(messages.network, 'network');
    }
    if (!response.ok) {
      if (response.status === 401) { this.token = null; throw new SheetsError(messages.rejected, 'expired'); }
      if ([403, 404].includes(response.status)) throw new SheetsError('This account cannot access that Sheet. Check its sharing permissions and choose it through Google again.', 'permission');
      if (response.status === 429) throw new SheetsError(messages.busy, 'busy');
      throw new SheetsError(messages.failed, 'google');
    }
    return response;
  }
  async user() {
    const user = await this.request('https://openidconnect.googleapis.com/v1/userinfo');
    if (!user.sub || user.email_verified !== true) throw new SheetsError('Google could not verify this account.', 'permission');
    return { id: user.sub, email: user.email };
  }
  async privateFile(id) {
    if (!isSheetId(id)) throw new SheetsError('Invalid Sheet ID.', 'validation');
    const [file, permissions] = await Promise.all([this.request(`${DRIVE}/${id}?fields=id,name,mimeType,trashed,capabilities(canEdit)`), this.sharing(id)]);
    return requirePrivateFile(file, permissions, this.messages);
  }
  async sharing(id) {
    const permissions = [];
    let pageToken;
    do {
      const query = new URLSearchParams({ fields: 'permissions(type,role,view),nextPageToken', includePermissionsForView: 'published', pageSize: '100', ...(pageToken ? { pageToken } : {}) });
      const page = await this.request(`${DRIVE}/${id}/permissions?${query}`);
      permissions.push(...(page.permissions || [])); pageToken = page.nextPageToken;
    } while (pageToken);
    return permissions;
  }
  /** Sheets carrying any of these marks, e.g. `marked({ myApp: 'v1' })`. Names and values come from the app, never from a person. */
  async marked(marks) {
    const any = Object.entries(marks).map(([key, value]) => `appProperties has { key='${key}' and value='${value}' }`).join(' or ');
    const query = new URLSearchParams({ q: `trashed = false and mimeType = '${SHEET_TYPE}' and (${any})`, fields: 'files(id,name),nextPageToken', pageSize: '100' });
    const files = [];
    let page;
    do {
      page = await this.request(`${DRIVE}?${query}`);
      files.push(...(page.files || []));
      if (page.nextPageToken) query.set('pageToken', page.nextPageToken);
    } while (page.nextPageToken);
    return files;
  }
}
