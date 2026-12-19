'use strict';

// ---------------------------------------------------------------------
// Element references
// ---------------------------------------------------------------------

var brandLabel = document.getElementById('brand-label');
var adminBadge = document.getElementById('admin-badge');
var breadcrumbEl = document.getElementById('breadcrumb');
var qrBtn = document.getElementById('qr-btn');
var adminLoginBtn = document.getElementById('admin-login-btn');
var adminPanelBtn = document.getElementById('admin-panel-btn');
var logoutBtn = document.getElementById('logout-btn');
var readonlyBanner = document.getElementById('readonly-banner');

var uploadPhotosFolderBtn = document.getElementById('upload-photos-folder-btn');
var uploadFolderBtn = document.getElementById('upload-folder-btn');
var uploadFilesBtn = document.getElementById('upload-files-btn');
var newFolderBtn = document.getElementById('new-folder-btn');
var downloadZipBtn = document.getElementById('download-zip-btn');
var fileInput = document.getElementById('file-input');
var folderInput = document.getElementById('folder-input');

var searchInput = document.getElementById('search-input');
var sortSelect = document.getElementById('sort-select');
var viewListBtn = document.getElementById('view-list-btn');
var viewGridBtn = document.getElementById('view-grid-btn');
var statusText = document.getElementById('status-text');

var adminSelectionBar = document.getElementById('admin-selection-bar');
var selectionCountEl = document.getElementById('selection-count');
var selectAllBtn = document.getElementById('select-all-btn');
var selectNoneBtn = document.getElementById('select-none-btn');
var bulkDeleteBtn = document.getElementById('bulk-delete-btn');

var notificationArea = document.getElementById('notification-area');
var fileListEl = document.getElementById('file-grid');
var emptyState = document.getElementById('empty-state');
var dropOverlay = document.getElementById('drop-overlay');
var uploadTray = document.getElementById('upload-tray');

// Photo folder modal
var photoModal = document.getElementById('photo-modal');
var photoModalClose = document.getElementById('photo-modal-close');
var photoFolderNameInput = document.getElementById('photo-folder-name');
var photoDuplicateSelect = document.getElementById('photo-duplicate-select');
var pickGalleryBtn = document.getElementById('pick-gallery-btn');
var pickAnyFilesBtn = document.getElementById('pick-any-files-btn');
var pickNativeFolderBtn = document.getElementById('pick-native-folder-btn');
var photoGalleryInput = document.getElementById('photo-gallery-input');
var photoAnyInput = document.getElementById('photo-any-input');
var photoDirInput = document.getElementById('photo-dir-input');
var photoSelectionSummary = document.getElementById('photo-selection-summary');
var photoClearBtn = document.getElementById('photo-clear-btn');
var photoCancelBtn = document.getElementById('photo-cancel-btn');
var photoStartBtn = document.getElementById('photo-start-btn');

// Admin login modal
var adminLoginDialog = document.getElementById('admin-login-dialog');
var adminLoginClose = document.getElementById('admin-login-close');
var adminLoginCancel = document.getElementById('admin-login-cancel');
var loginForm = document.getElementById('login-form');
var passwordInput = document.getElementById('password-input');
var loginError = document.getElementById('login-error');

// Text prompt modal (New Folder / Rename)
var promptDialog = document.getElementById('prompt-dialog');
var promptForm = document.getElementById('prompt-form');
var promptTitle = document.getElementById('prompt-title');
var promptLabel = document.getElementById('prompt-label');
var promptInput = document.getElementById('prompt-input');
var promptClose = document.getElementById('prompt-close');
var promptCancel = document.getElementById('prompt-cancel');

// Confirm dialog
var confirmDialog = document.getElementById('confirm-dialog');
var confirmText = document.getElementById('confirm-text');
var confirmOk = document.getElementById('confirm-ok');
var confirmCancel = document.getElementById('confirm-cancel');

// QR modal
var qrDialog = document.getElementById('qr-dialog');
var qrClose = document.getElementById('qr-close');
var qrDoneBtn = document.getElementById('qr-done-btn');
var qrContainer = document.getElementById('qr-container');
var qrUrlInput = document.getElementById('qr-url-input');
var qrLocalhostHint = document.getElementById('qr-localhost-hint');
var qrCopyBtn = document.getElementById('qr-copy-btn');

// Lightbox
var lightbox = document.getElementById('lightbox');
var lightboxName = document.getElementById('lightbox-name');
var lightboxMeta = document.getElementById('lightbox-meta');
var lightboxDownload = document.getElementById('lightbox-download');
var lightboxOpenTab = document.getElementById('lightbox-open-tab');
var lightboxClose = document.getElementById('lightbox-close');
var lightboxStage = document.getElementById('lightbox-stage');
var lightboxMedia = document.getElementById('lightbox-media');
var lightboxPrev = document.getElementById('lightbox-prev');
var lightboxNext = document.getElementById('lightbox-next');

// Admin dashboard modal
var adminDialog = document.getElementById('admin-dialog');
var adminCloseBtn = document.getElementById('admin-close-btn');
var adminSettingsForm = document.getElementById('admin-settings-form');
var settingsResetBtn = document.getElementById('settings-reset-btn');
var settingsSaveBtn = document.getElementById('settings-save-btn');
var settingsFeedback = document.getElementById('settings-feedback');
var adminStatusContent = document.getElementById('admin-status-content');
var statusRefreshBtn = document.getElementById('status-refresh-btn');
var revokeSessionsBtn = document.getElementById('revoke-sessions-btn');
var clearLockoutsBtn = document.getElementById('clear-lockouts-btn');
var logFilterChips = document.getElementById('log-filter-chips');
var logSearchInput = document.getElementById('log-search-input');
var logsRefreshBtn = document.getElementById('logs-refresh-btn');
var logsClearBtn = document.getElementById('logs-clear-btn');
var logsMeta = document.getElementById('logs-meta');
var logsList = document.getElementById('logs-list');

// ---------------------------------------------------------------------
// State
// ---------------------------------------------------------------------

var IMAGE_EXT = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'avif'];
var ALL_IMAGE_EXT = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'heic', 'heif', 'avif'];
var VIDEO_EXT = ['mp4', 'mkv', 'mov', 'avi', 'webm', 'm4v'];
var AUDIO_EXT = ['mp3', 'wav', 'flac', 'ogg', 'm4a', 'aac'];
var SYSTEM_JUNK = ['.ds_store', 'thumbs.db', 'desktop.ini', '.spotlight-v100', '.trashes'];

var config = {
  is_admin: false,
  server_name: 'Domowy serwer plików',
  lan_url: '',
  max_upload_mb: 20480,
  max_zip_mb: 4096,
  duplicate_policy: 'rename',
  upload_concurrency: 2,
  upload_retries: 3,
  ignore_system_files: true,
  sanitize_windows_names: true,
  allow_guest_upload: true,
  allow_guest_mkdir: true,
  allow_zip_download: true,
  allowed_extensions: [],
  blocked_extensions: [],
  default_sort: 'name_asc',
  default_view: 'list',
  verbose_errors: true,
};

var state = {
  path: '',
  entries: [],
  filter: '',
  sort: 'name_asc',
  view: 'list',
  selected: {},
  userChoseSort: false,
  userChoseView: false,
};

var pendingConfirmAction = null;
var pendingPromptCallback = null;
var dragCounter = 0;
var photoModalItems = []; // Array of { file, relPath }
var currentLogFilter = 'all';
var lightboxItems = [];
var lightboxIndex = 0;
var activeWakeLock = null;
var activeUploadBatches = 0;

// ---------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------

function fmtSize(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  var units = ['B', 'KB', 'MB', 'GB', 'TB'];
  var i = 0;
  var val = bytes;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i += 1;
  }
  var digits = val >= 10 || i === 0 ? 0 : 1;
  return val.toFixed(digits) + ' ' + units[i];
}

function fmtDate(epochSeconds) {
  if (!epochSeconds) return '';
  return new Date(epochSeconds * 1000).toLocaleString();
}

function fmtDuration(seconds) {
  if (!isFinite(seconds) || seconds < 0) return '—';
  seconds = Math.round(seconds);
  if (seconds < 60) return seconds + ' s';
  var mins = Math.floor(seconds / 60);
  var remS = seconds % 60;
  if (mins < 60) return mins + ' min ' + remS + ' s';
  var hrs = Math.floor(mins / 60);
  var remM = mins % 60;
  return hrs + ' h ' + remM + ' min';
}

function todayFolderName() {
  var d = new Date();
  var yyyy = d.getFullYear();
  var mm = String(d.getMonth() + 1).padStart(2, '0');
  var dd = String(d.getDate()).padStart(2, '0');
  return 'Zdjecia_' + yyyy + '-' + mm + '-' + dd;
}

function extOf(name) {
  var idx = name.lastIndexOf('.');
  if (idx <= 0) return '';
  return name.slice(idx + 1).toLowerCase();
}

function baseNameOf(relPath) {
  var norm = String(relPath || '').replace(/\\/g, '/');
  var idx = norm.lastIndexOf('/');
  return idx >= 0 ? norm.slice(idx + 1) : norm;
}

function isPreviewableImage(name) {
  return IMAGE_EXT.indexOf(extOf(name)) !== -1;
}

function isAnyImage(name) {
  return ALL_IMAGE_EXT.indexOf(extOf(name)) !== -1;
}

function isVideo(name) {
  return VIDEO_EXT.indexOf(extOf(name)) !== -1;
}

function isMedia(name) {
  var ext = extOf(name);
  return ALL_IMAGE_EXT.indexOf(ext) !== -1 || VIDEO_EXT.indexOf(ext) !== -1 || AUDIO_EXT.indexOf(ext) !== -1;
}

function isSystemJunkName(name) {
  var base = baseNameOf(name).toLowerCase();
  return base.indexOf('._') === 0 || SYSTEM_JUNK.indexOf(base) !== -1;
}

function joinPath(base, name) {
  return base ? base + '/' + name : name;
}

function pluralizeElements(n) {
  if (n === 1) return 'element';
  var mod10 = n % 10;
  var mod100 = n % 100;
  if (mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14)) return 'elementy';
  return 'elementów';
}

function pluralizeFiles(n) {
  if (n === 1) return 'plik';
  var mod10 = n % 10;
  var mod100 = n % 100;
  if (mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14)) return 'pliki';
  return 'plików';
}

function isTouchDevice() {
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

function copyToClipboard(text, okMessage) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(
      function () {
        if (okMessage) showNotice('ok', okMessage);
      },
      function () {
        fallbackCopy(text, okMessage);
      }
    );
  } else {
    fallbackCopy(text, okMessage);
  }
}

function fallbackCopy(text, okMessage) {
  var ta = document.createElement('textarea');
  ta.value = text;
  ta.className = 'visually-hidden';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    if (okMessage) showNotice('ok', okMessage);
  } catch (e) {
    showVerboseError({
      error: 'Nie udało się skopiować tekstu do schowka.',
      details: String(e),
      hint: 'Zaznacz i skopiuj tekst ręcznie.',
    });
  } finally {
    ta.remove();
  }
}

// Static, trusted SVG markup only (never interpolates user data).
function folderIconSvg() {
  return '<svg viewBox="0 0 24 24" class="icon" aria-hidden="true">' +
    '<path d="M3 7a2 2 0 0 1 2-2h4.17a2 2 0 0 1 1.41.59l1 1A2 2 0 0 0 12.99 7H19a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/>' +
    '</svg>';
}

function mediaIconSvg() {
  return '<svg viewBox="0 0 24 24" class="icon" aria-hidden="true">' +
    '<rect x="3.3" y="4.3" width="17.4" height="15.4" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
    '<path d="M10 9.3v5.9l5-2.95-5-2.95Z"/>' +
    '</svg>';
}

function fileIconSvg() {
  return '<svg viewBox="0 0 24 24" class="icon" aria-hidden="true">' +
    '<path fill-rule="evenodd" clip-rule="evenodd" d="M6 2.5h7.5L19 8v12.5A1.5 1.5 0 0 1 17.5 22h-11A1.5 1.5 0 0 1 5 20.5v-16A1.5 1.5 0 0 1 6 2.5Zm7.5 1.62V7a1 1 0 0 0 1 1h2.88L13.5 4.12Z"/>' +
    '</svg>';
}

function downloadIconSvg() {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v10.5M7.8 10.6 12 15l4.2-4.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 17v1.3A1.7 1.7 0 0 0 6.7 20h10.6a1.7 1.7 0 0 0 1.7-1.7V17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
}

function renameIconSvg() {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l10.5-10.5a2 2 0 0 0-4-4L4 16v4Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>';
}

function deleteIconSvg() {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 7h13M9.5 7V5.2A1.2 1.2 0 0 1 10.7 4h2.6a1.2 1.2 0 0 1 1.2 1.2V7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M7 7.5 7.7 19a1.5 1.5 0 0 0 1.5 1.4h5.6a1.5 1.5 0 0 0 1.5-1.4L17 7.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}

// ---------------------------------------------------------------------
// Verbose Notification & Error Center (replaces window.alert)
// ---------------------------------------------------------------------

function showNotice(kind, title, opts) {
  opts = opts || {};
  var card = document.createElement('div');
  card.className = 'notice-card ' + (kind === 'error' ? 'notice-error' : kind === 'ok' ? 'notice-ok' : '');

  var head = document.createElement('div');
  head.className = 'notice-head';

  var titleEl = document.createElement('div');
  titleEl.className = 'notice-title';
  titleEl.textContent = title;
  head.appendChild(titleEl);

  var closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'icon-btn';
  closeBtn.setAttribute('aria-label', 'Zamknij komunikat');
  closeBtn.textContent = '×';
  closeBtn.addEventListener('click', function () {
    card.remove();
  });
  head.appendChild(closeBtn);
  card.appendChild(head);

  if (opts.hint) {
    var hintEl = document.createElement('p');
    hintEl.className = 'notice-hint';
    hintEl.textContent = 'Wskazówka: ' + opts.hint;
    card.appendChild(hintEl);
  }

  var techParts = [];
  if (opts.code) techParts.push('Kod: ' + opts.code);
  if (opts.status) techParts.push('HTTP: ' + opts.status);
  if (opts.endpoint) techParts.push('Żądanie: ' + opts.endpoint);
  if (opts.details) techParts.push('Szczegóły: ' + opts.details);
  if (kind === 'error') techParts.push('Czas: ' + new Date().toLocaleTimeString());

  if (techParts.length > 0 && (config.verbose_errors || kind === 'error')) {
    var detailsEl = document.createElement('div');
    detailsEl.className = 'notice-details';
    detailsEl.textContent = techParts.join('\n');
    if (!config.verbose_errors) detailsEl.hidden = true;
    card.appendChild(detailsEl);

    var actions = document.createElement('div');
    actions.className = 'notice-actions';

    if (!config.verbose_errors) {
      var toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'btn btn-ghost btn-sm';
      toggleBtn.textContent = 'Pokaż szczegóły techniczne';
      toggleBtn.addEventListener('click', function () {
        detailsEl.hidden = !detailsEl.hidden;
        toggleBtn.textContent = detailsEl.hidden ? 'Pokaż szczegóły techniczne' : 'Ukryj szczegóły';
      });
      actions.appendChild(toggleBtn);
    }

    var copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn btn-ghost btn-sm';
    copyBtn.textContent = 'Kopiuj szczegóły błędu';
    copyBtn.addEventListener('click', function () {
      var fullReport = title + (opts.hint ? '\nWskazówka: ' + opts.hint : '') + '\n' + techParts.join('\n');
      copyToClipboard(fullReport, 'Skopiowano raport błędu do schowka.');
    });
    actions.appendChild(copyBtn);

    if (opts.actionLabel && opts.onAction) {
      var extraBtn = document.createElement('button');
      extraBtn.type = 'button';
      extraBtn.className = 'btn btn-primary btn-sm';
      extraBtn.textContent = opts.actionLabel;
      extraBtn.addEventListener('click', function () {
        card.remove();
        opts.onAction();
      });
      actions.appendChild(extraBtn);
    }

    card.appendChild(actions);
  } else if (opts.actionLabel && opts.onAction) {
    var actWrap = document.createElement('div');
    actWrap.className = 'notice-actions';
    var actBtn = document.createElement('button');
    actBtn.type = 'button';
    actBtn.className = 'btn btn-primary btn-sm';
    actBtn.textContent = opts.actionLabel;
    actBtn.addEventListener('click', function () {
      card.remove();
      opts.onAction();
    });
    actWrap.appendChild(actBtn);
    card.appendChild(actWrap);
  }

  notificationArea.prepend(card);

  // Auto-dismiss only non-error notices
  if (kind === 'ok') {
    window.setTimeout(function () {
      if (card.parentNode) card.remove();
    }, 5000);
  }
}

function showVerboseError(errObj, endpoint) {
  errObj = errObj || {};
  showNotice('error', errObj.error || 'Wystąpił nieoczekiwany błąd.', {
    code: errObj.code,
    status: errObj.status,
    details: errObj.details,
    hint: errObj.hint,
    endpoint: endpoint,
  });
}

// ---------------------------------------------------------------------
// API fetch helper with rich error parsing
// ---------------------------------------------------------------------

function apiRequest(url, options) {
  var opts = options || {};
  opts.credentials = 'same-origin';
  var method = opts.method || 'GET';

  return fetch(url, opts)
    .then(function (res) {
      return res.text().then(function (raw) {
        var parsed = null;
        try {
          parsed = raw ? JSON.parse(raw) : null;
        } catch (e) {
          parsed = null;
        }

        if (res.ok) {
          return { ok: true, status: res.status, data: parsed || {} };
        }

        var errObj = {
          status: res.status,
          code: (parsed && parsed.code) || 'HTTP_' + res.status,
          error:
            (parsed && parsed.error) ||
            'Serwer zwrócił błąd HTTP ' + res.status + ' (' + (res.statusText || 'nieznany błąd') + ').',
          details:
            (parsed && parsed.details) ||
            (raw && !parsed ? 'Odpowiedź serwera (fragment): ' + raw.slice(0, 280) : null),
          hint: parsed && parsed.hint,
        };

        if (res.status === 401 && config.is_admin) {
          config.is_admin = false;
          applyConfigToUi();
          renderEntries();
        }

        return { ok: false, status: res.status, error: errObj, endpoint: method + ' ' + url };
      });
    })
    .catch(function (networkErr) {
      var offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      return {
        ok: false,
        status: 0,
        endpoint: method + ' ' + url,
        error: {
          status: 0,
          code: offline ? 'OFFLINE' : 'NETWORK_ERROR',
          error: offline
            ? 'Brak połączenia z siecią Wi-Fi / LAN.'
            : 'Nie udało się połączyć z serwerem plików.',
          details: 'Wyjątek przeglądarki: ' + (networkErr && networkErr.message ? networkErr.message : String(networkErr)),
          hint: offline
            ? 'Sprawdź czy telefon ma włączone Wi-Fi i jest połączony z domową siecią.'
            : 'Sprawdź czy serwer (Docker) działa, czy nie zmienił się jego adres IP oraz czy zapora nie blokuje portu.',
        },
      };
    });
}

// ---------------------------------------------------------------------
// Config & Admin Auth flow (Regular access requires NO password!)
// ---------------------------------------------------------------------

function applyConfigToUi() {
  var title = config.server_name || 'Domowy serwer plików';
  brandLabel.textContent = title;
  document.title = title;

  var isAdmin = !!config.is_admin;
  adminBadge.hidden = !isAdmin;
  adminLoginBtn.hidden = isAdmin;
  adminPanelBtn.hidden = !isAdmin;
  logoutBtn.hidden = !isAdmin;

  var canUpload = isAdmin || !!config.allow_guest_upload;
  var canMkdir = isAdmin || !!config.allow_guest_mkdir;
  var canZip = isAdmin || !!config.allow_zip_download;

  uploadPhotosFolderBtn.hidden = !canUpload;
  uploadFolderBtn.hidden = !canUpload;
  uploadFilesBtn.hidden = !canUpload;
  newFolderBtn.hidden = !canMkdir;
  downloadZipBtn.hidden = !canZip;
  readonlyBanner.hidden = canUpload;

  if (!isAdmin) {
    state.selected = {};
    updateSelectionBar();
  }
}

function loadConfig(applyDefaults) {
  return apiRequest('/api/config').then(function (res) {
    if (!res.ok) {
      showVerboseError(res.error, res.endpoint);
      return false;
    }
    config = Object.assign({}, config, res.data);
    if (applyDefaults) {
      if (!state.userChoseSort && config.default_sort) {
        state.sort = config.default_sort;
        sortSelect.value = state.sort;
      }
      if (!state.userChoseView && config.default_view) {
        setViewMode(config.default_view, false);
      }
    }
    applyConfigToUi();
    return true;
  });
}

function openAdminLogin() {
  loginError.hidden = true;
  passwordInput.value = '';
  adminLoginDialog.hidden = false;
  window.setTimeout(function () {
    passwordInput.focus();
  }, 20);
}

function closeAdminLogin() {
  adminLoginDialog.hidden = true;
  passwordInput.value = '';
}

adminLoginBtn.addEventListener('click', openAdminLogin);
adminLoginClose.addEventListener('click', closeAdminLogin);
adminLoginCancel.addEventListener('click', closeAdminLogin);
adminLoginDialog.addEventListener('click', function (e) {
  if (e.target === adminLoginDialog) closeAdminLogin();
});

loginForm.addEventListener('submit', function (e) {
  e.preventDefault();
  loginError.hidden = true;
  var submitBtn = loginForm.querySelector('button[type="submit"]');
  submitBtn.disabled = true;

  apiRequest('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: passwordInput.value }),
  })
    .then(function (res) {
      if (res.ok) {
        closeAdminLogin();
        return loadConfig(false).then(function () {
          renderEntries();
          showNotice('ok', 'Zalogowano w trybie Administratora. Możesz usuwać pliki i zmieniać ustawienia.');
        });
      } else {
        var msg = res.error.error;
        if (config.verbose_errors && res.error.hint) {
          msg += '\nWskazówka: ' + res.error.hint;
        }
        loginError.textContent = msg;
        loginError.hidden = false;
        passwordInput.select();
      }
    })
    .finally(function () {
      submitBtn.disabled = false;
    });
});

logoutBtn.addEventListener('click', function () {
  apiRequest('/api/logout', { method: 'POST' }).then(function () {
    config.is_admin = false;
    adminDialog.hidden = true;
    applyConfigToUi();
    renderEntries();
    showNotice('ok', 'Wylogowano z trybu Administratora. Wrócono do zwykłego widoku bez hasła.');
  });
});

// ---------------------------------------------------------------------
// Directory listing, sorting, view modes, selection
// ---------------------------------------------------------------------

function loadDir(path) {
  statusText.textContent = 'Ładowanie…';
  apiRequest('/api/list?path=' + encodeURIComponent(path)).then(function (res) {
    if (!res.ok) {
      statusText.textContent = 'Błąd ładowania';
      showVerboseError(res.error, res.endpoint);
      return;
    }
    state.path = path;
    state.entries = res.data.entries || [];
    state.filter = '';
    state.selected = {};
    searchInput.value = '';
    renderBreadcrumb();
    renderEntries();
    updateSelectionBar();
  });
}

function renderBreadcrumb() {
  breadcrumbEl.innerHTML = '';

  var rootBtn = document.createElement('button');
  rootBtn.type = 'button';
  rootBtn.className = 'crumb';
  if (!state.path) rootBtn.classList.add('crumb-current');
  rootBtn.textContent = 'Start';
  rootBtn.addEventListener('click', function () {
    loadDir('');
  });
  breadcrumbEl.appendChild(rootBtn);

  if (!state.path) return;

  var parts = state.path.split('/').filter(Boolean);
  var acc = '';
  parts.forEach(function (part, idx) {
    var sep = document.createElement('span');
    sep.className = 'crumb-sep';
    sep.textContent = '/';
    sep.setAttribute('aria-hidden', 'true');
    breadcrumbEl.appendChild(sep);

    acc = acc ? acc + '/' + part : part;
    var target = acc;

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'crumb';
    btn.textContent = part;
    if (idx === parts.length - 1) btn.classList.add('crumb-current');
    btn.addEventListener('click', function () {
      loadDir(target);
    });
    breadcrumbEl.appendChild(btn);
  });
}

function getVisibleEntries() {
  var q = state.filter.trim().toLowerCase();
  var filtered = q
    ? state.entries.filter(function (e) {
        return e.name.toLowerCase().indexOf(q) !== -1;
      })
    : state.entries.slice();

  filtered.sort(function (a, b) {
    if (a.is_dir !== b.is_dir) return a.is_dir ? -1 : 1;
    switch (state.sort) {
      case 'name_desc':
        return b.name.toLowerCase().localeCompare(a.name.toLowerCase());
      case 'date_desc':
        return (b.modified || 0) - (a.modified || 0) || a.name.toLowerCase().localeCompare(b.name.toLowerCase());
      case 'date_asc':
        return (a.modified || 0) - (b.modified || 0) || a.name.toLowerCase().localeCompare(b.name.toLowerCase());
      case 'size_desc':
        return (b.size || 0) - (a.size || 0) || a.name.toLowerCase().localeCompare(b.name.toLowerCase());
      case 'size_asc':
        return (a.size || 0) - (b.size || 0) || a.name.toLowerCase().localeCompare(b.name.toLowerCase());
      case 'name_asc':
      default:
        return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
    }
  });
  return filtered;
}

function renderEntries() {
  fileListEl.innerHTML = '';
  fileListEl.classList.toggle('grid-view', state.view === 'grid');

  var visible = getVisibleEntries();
  var totalCount = state.entries.length;
  statusText.textContent =
    visible.length === totalCount
      ? totalCount + ' ' + pluralizeElements(totalCount)
      : visible.length + ' z ' + totalCount + ' ' + pluralizeElements(totalCount);

  if (visible.length === 0) {
    emptyState.hidden = false;
    emptyState.textContent = state.filter.trim()
      ? 'Brak plików pasujących do filtra.'
      : 'Ten folder jest pusty. Użyj przycisku „Zdjęcia do folderu”, „Prześlij folder” albo przeciągnij tu pliki.';
    return;
  }

  emptyState.hidden = true;
  visible.forEach(function (entry) {
    fileListEl.appendChild(buildEntryRow(entry));
  });
}

function buildEntryRow(entry) {
  var kind = entry.is_dir ? 'is-dir' : isMedia(entry.name) ? 'is-media' : 'is-file';
  var fullPath = joinPath(state.path, entry.name);

  var row = document.createElement('div');
  row.className = 'entry-card ' + kind;
  row.tabIndex = 0;
  row.setAttribute('role', 'button');

  if (config.is_admin) {
    var cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'entry-checkbox';
    cb.checked = !!state.selected[fullPath];
    cb.setAttribute('aria-label', 'Zaznacz ' + entry.name);
    cb.addEventListener('click', function (e) {
      e.stopPropagation();
    });
    cb.addEventListener('change', function () {
      if (cb.checked) state.selected[fullPath] = entry;
      else delete state.selected[fullPath];
      updateSelectionBar();
    });
    row.appendChild(cb);
  }

  var iconWrap = document.createElement('div');
  iconWrap.className = 'icon-wrap';
  if (!entry.is_dir && isPreviewableImage(entry.name)) {
    var img = document.createElement('img');
    img.className = 'thumb-img';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.alt = '';
    img.src = '/api/download?path=' + encodeURIComponent(fullPath);
    img.addEventListener('error', function () {
      iconWrap.innerHTML = mediaIconSvg();
    });
    iconWrap.appendChild(img);
  } else {
    iconWrap.innerHTML = entry.is_dir ? folderIconSvg() : isMedia(entry.name) ? mediaIconSvg() : fileIconSvg();
  }
  row.appendChild(iconWrap);

  var info = document.createElement('div');
  info.className = 'entry-info';

  var nameEl = document.createElement('div');
  nameEl.className = 'entry-name';
  nameEl.textContent = entry.name;
  nameEl.title = entry.name;
  info.appendChild(nameEl);

  var metaEl = document.createElement('div');
  metaEl.className = 'entry-meta';
  metaEl.textContent = entry.is_dir ? fmtDate(entry.modified) : fmtSize(entry.size) + ' · ' + fmtDate(entry.modified);
  info.appendChild(metaEl);

  row.appendChild(info);

  var actions = document.createElement('div');
  actions.className = 'entry-actions';

  if (!entry.is_dir) {
    var dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.className = 'icon-btn';
    dlBtn.setAttribute('aria-label', 'Pobierz ' + entry.name);
    dlBtn.title = 'Pobierz plik';
    dlBtn.innerHTML = downloadIconSvg();
    dlBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      window.location.href = '/api/download?path=' + encodeURIComponent(fullPath) + '&download=1';
    });
    actions.appendChild(dlBtn);
  } else if (config.is_admin || config.allow_zip_download) {
    var zipBtn = document.createElement('button');
    zipBtn.type = 'button';
    zipBtn.className = 'icon-btn';
    zipBtn.setAttribute('aria-label', 'Pobierz folder ' + entry.name + ' jako ZIP');
    zipBtn.title = 'Pobierz folder jako ZIP';
    zipBtn.innerHTML = downloadIconSvg();
    zipBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      startZipDownload(fullPath);
    });
    actions.appendChild(zipBtn);
  }

  if (config.is_admin) {
    var renBtn = document.createElement('button');
    renBtn.type = 'button';
    renBtn.className = 'icon-btn';
    renBtn.setAttribute('aria-label', 'Zmień nazwę ' + entry.name);
    renBtn.title = 'Zmień nazwę (Administrator)';
    renBtn.innerHTML = renameIconSvg();
    renBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      askRename(entry);
    });
    actions.appendChild(renBtn);

    var delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'icon-btn danger';
    delBtn.setAttribute('aria-label', 'Usuń ' + entry.name);
    delBtn.title = 'Usuń (Administrator)';
    delBtn.innerHTML = deleteIconSvg();
    delBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      askDeleteSingle(entry);
    });
    actions.appendChild(delBtn);
  }

  row.appendChild(actions);

  row.addEventListener('click', function () {
    openEntry(entry);
  });
  row.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openEntry(entry);
    }
  });

  return row;
}

function openEntry(entry) {
  var full = joinPath(state.path, entry.name);
  if (entry.is_dir) {
    loadDir(full);
    return;
  }
  if (isPreviewableImage(entry.name) || isVideo(entry.name)) {
    openLightboxFor(entry);
    return;
  }
  window.open('/api/download?path=' + encodeURIComponent(full), '_blank', 'noopener');
}

function setViewMode(mode, userInitiated) {
  state.view = mode === 'grid' ? 'grid' : 'list';
  if (userInitiated) state.userChoseView = true;
  viewListBtn.classList.toggle('active', state.view === 'list');
  viewGridBtn.classList.toggle('active', state.view === 'grid');
  renderEntries();
}

viewListBtn.addEventListener('click', function () {
  setViewMode('list', true);
});

viewGridBtn.addEventListener('click', function () {
  setViewMode('grid', true);
});

sortSelect.addEventListener('change', function () {
  state.sort = sortSelect.value;
  state.userChoseSort = true;
  renderEntries();
});

searchInput.addEventListener('input', function () {
  state.filter = searchInput.value;
  renderEntries();
});

// ---------------------------------------------------------------------
// Lightbox (Images & Videos with keyboard + phone swipe support)
// ---------------------------------------------------------------------

function openLightboxFor(targetEntry) {
  var visible = getVisibleEntries();
  lightboxItems = visible.filter(function (e) {
    return !e.is_dir && (isPreviewableImage(e.name) || isVideo(e.name));
  });
  lightboxIndex = lightboxItems.findIndex(function (e) {
    return e.name === targetEntry.name;
  });
  if (lightboxIndex < 0) lightboxIndex = 0;
  renderLightboxItem();
  lightbox.hidden = false;
}

function renderLightboxItem() {
  var entry = lightboxItems[lightboxIndex];
  if (!entry) return;
  var full = joinPath(state.path, entry.name);
  var url = '/api/download?path=' + encodeURIComponent(full);

  lightboxName.textContent = entry.name;
  lightboxMeta.textContent =
    (lightboxIndex + 1) + ' / ' + lightboxItems.length + ' · ' + fmtSize(entry.size) + ' · ' + fmtDate(entry.modified);
  lightboxDownload.href = url + '&download=1';
  lightboxOpenTab.href = url;

  lightboxPrev.hidden = lightboxItems.length <= 1;
  lightboxNext.hidden = lightboxItems.length <= 1;

  lightboxMedia.innerHTML = '';
  if (isVideo(entry.name)) {
    var vid = document.createElement('video');
    vid.controls = true;
    vid.playsInline = true;
    vid.src = url;
    lightboxMedia.appendChild(vid);
  } else {
    var img = document.createElement('img');
    img.src = url;
    img.alt = entry.name;
    lightboxMedia.appendChild(img);
  }
}

function closeLightbox() {
  lightbox.hidden = true;
  lightboxMedia.innerHTML = '';
}

function stepLightbox(delta) {
  if (lightboxItems.length <= 1) return;
  lightboxIndex = (lightboxIndex + delta + lightboxItems.length) % lightboxItems.length;
  renderLightboxItem();
}

lightboxClose.addEventListener('click', closeLightbox);
lightboxPrev.addEventListener('click', function () { stepLightbox(-1); });
lightboxNext.addEventListener('click', function () { stepLightbox(1); });

var touchStartX = null;
lightboxStage.addEventListener('touchstart', function (e) {
  if (e.touches && e.touches.length === 1) touchStartX = e.touches[0].clientX;
});
lightboxStage.addEventListener('touchend', function (e) {
  if (touchStartX === null || !e.changedTouches || !e.changedTouches.length) return;
  var dx = e.changedTouches[0].clientX - touchStartX;
  touchStartX = null;
  if (Math.abs(dx) > 50) stepLightbox(dx < 0 ? 1 : -1);
});

// ---------------------------------------------------------------------
// ZIP Download
// ---------------------------------------------------------------------

function startZipDownload(path) {
  showNotice('info', 'Rozpoczęto przygotowywanie archiwum ZIP…', {
    hint: 'Dla folderów z wieloma zdjęciami pakowanie po stronie serwera może potrwać kilkanaście sekund.',
  });
  window.location.href = '/api/download-zip?path=' + encodeURIComponent(path);
}

downloadZipBtn.addEventListener('click', function () {
  startZipDownload(state.path);
});

// ---------------------------------------------------------------------
// Text Prompt Modal (New Folder & Rename)
// ---------------------------------------------------------------------

function openPrompt(title, label, initialValue, onSubmit) {
  promptTitle.textContent = title;
  promptLabel.textContent = label;
  promptInput.value = initialValue || '';
  pendingPromptCallback = onSubmit;
  promptDialog.hidden = false;
  window.setTimeout(function () {
    promptInput.focus();
    promptInput.select();
  }, 20);
}

function closePrompt() {
  promptDialog.hidden = true;
  pendingPromptCallback = null;
}

promptClose.addEventListener('click', closePrompt);
promptCancel.addEventListener('click', closePrompt);
promptDialog.addEventListener('click', function (e) {
  if (e.target === promptDialog) closePrompt();
});

promptForm.addEventListener('submit', function (e) {
  e.preventDefault();
  var val = promptInput.value.trim();
  var cb = pendingPromptCallback;
  closePrompt();
  if (val && cb) cb(val);
});

newFolderBtn.addEventListener('click', function () {
  openPrompt('Nowy folder', 'Nazwa nowego folderu', '', function (name) {
    apiRequest('/api/mkdir', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: state.path, name: name }),
    }).then(function (res) {
      if (res.ok) {
        loadDir(state.path);
      } else {
        showVerboseError(res.error, res.endpoint);
      }
    });
  });
});

function askRename(entry) {
  var full = joinPath(state.path, entry.name);
  openPrompt('Zmień nazwę', 'Nowa nazwa dla „' + entry.name + '”', entry.name, function (newName) {
    apiRequest('/api/rename', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: full, new_name: newName }),
    }).then(function (res) {
      if (res.ok) {
        loadDir(state.path);
      } else {
        showVerboseError(res.error, res.endpoint);
      }
    });
  });
}

// ---------------------------------------------------------------------
// Admin Delete (Single & Bulk)
// ---------------------------------------------------------------------

function openConfirm(text, onConfirm) {
  confirmText.textContent = text;
  pendingConfirmAction = onConfirm;
  confirmDialog.hidden = false;
  confirmOk.focus();
}

function closeConfirm() {
  confirmDialog.hidden = true;
  pendingConfirmAction = null;
}

confirmCancel.addEventListener('click', closeConfirm);
confirmDialog.addEventListener('click', function (e) {
  if (e.target === confirmDialog) closeConfirm();
});
confirmOk.addEventListener('click', function () {
  var fn = pendingConfirmAction;
  closeConfirm();
  if (fn) fn();
});

function askDeleteSingle(entry) {
  var full = joinPath(state.path, entry.name);
  var msg = entry.is_dir
    ? 'Usunąć folder „' + entry.name + '” wraz z całą zawartością? Tej operacji nie można cofnąć.'
    : 'Usunąć plik „' + entry.name + '”? Tej operacji nie można cofnąć.';

  openConfirm(msg, function () {
    apiRequest('/api/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: full }),
    }).then(function (res) {
      if (res.ok) {
        loadDir(state.path);
      } else {
        showVerboseError(res.error, res.endpoint);
      }
    });
  });
}

function updateSelectionBar() {
  var keys = Object.keys(state.selected);
  if (!config.is_admin || keys.length === 0) {
    adminSelectionBar.hidden = true;
    return;
  }
  adminSelectionBar.hidden = false;
  selectionCountEl.textContent = 'Zaznaczono: ' + keys.length + ' ' + pluralizeElements(keys.length);
}

selectAllBtn.addEventListener('click', function () {
  var visible = getVisibleEntries();
  visible.forEach(function (entry) {
    state.selected[joinPath(state.path, entry.name)] = entry;
  });
  renderEntries();
  updateSelectionBar();
});

selectNoneBtn.addEventListener('click', function () {
  state.selected = {};
  renderEntries();
  updateSelectionBar();
});

bulkDeleteBtn.addEventListener('click', function () {
  var paths = Object.keys(state.selected);
  if (paths.length === 0) return;

  openConfirm(
    'Usunąć trwale ' + paths.length + ' zaznaczonych ' + pluralizeElements(paths.length) + '? Tej operacji nie można cofnąć.',
    function () {
      apiRequest('/api/delete-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paths: paths }),
      }).then(function (res) {
        if (!res.ok) {
          showVerboseError(res.error, res.endpoint);
          return;
        }
        var deletedCount = (res.data.deleted || []).length;
        var failed = res.data.failed || [];
        if (failed.length > 0) {
          var detailText = failed
            .map(function (f) {
              return f.path + ': ' + f.error + (f.details ? ' (' + f.details + ')' : '');
            })
            .join('\n');
          showNotice(
            'error',
            'Usunięto ' + deletedCount + ' ' + pluralizeElements(deletedCount) + ', nie udało się usunąć: ' + failed.length + '.',
            { details: detailText }
          );
        } else {
          showNotice('ok', 'Usunięto ' + deletedCount + ' ' + pluralizeElements(deletedCount) + '.');
        }
        loadDir(state.path);
      });
    }
  );
});

// ---------------------------------------------------------------------
// Mobile Photo Folder Upload Modal
// ---------------------------------------------------------------------

function openPhotoModal() {
  photoModalItems = [];
  photoFolderNameInput.value = todayFolderName();
  photoDuplicateSelect.value = '';
  renderPhotoModalSummary();
  photoModal.hidden = false;
}

function closePhotoModal() {
  photoModal.hidden = true;
  photoModalItems = [];
}

function addFilesToPhotoModal(fileList) {
  var list = Array.prototype.slice.call(fileList || []);
  list.forEach(function (f) {
    if (!f) return;
    var rel = f.webkitRelativePath && f.webkitRelativePath.length > 0 ? f.webkitRelativePath : f.name;
    photoModalItems.push({ file: f, relPath: rel });
  });
  renderPhotoModalSummary();
}

function preflightCheckItem(item) {
  var name = item.relPath || item.file.name;
  if (config.ignore_system_files && isSystemJunkName(name)) {
    return { status: 'skip_junk', reason: 'plik systemowy' };
  }
  var maxBytes = (config.max_upload_mb || 20480) * 1024 * 1024;
  if (item.file.size > maxBytes) {
    return {
      status: 'invalid',
      code: 'FILE_TOO_LARGE',
      error: 'Plik przekracza limit serwera (' + fmtSize(item.file.size) + ' > ' + config.max_upload_mb + ' MB).',
      hint: 'Administrator może zwiększyć limit rozmiaru pliku w Panelu Administratora.',
    };
  }
  var ext = extOf(baseNameOf(name));
  if (config.allowed_extensions && config.allowed_extensions.length > 0) {
    if (config.allowed_extensions.indexOf(ext) === -1) {
      return {
        status: 'invalid',
        code: 'EXTENSION_NOT_ALLOWED',
        error: 'Rozszerzenie „.' + (ext || 'brak') + '” nie jest na liście dozwolonych (' + config.allowed_extensions.join(', ') + ').',
        hint: 'Administrator może zaktualizować dozwolone rozszerzenia w ustawieniach.',
      };
    }
  }
  if (ext && config.blocked_extensions && config.blocked_extensions.indexOf(ext) !== -1) {
    return {
      status: 'invalid',
      code: 'EXTENSION_BLOCKED',
      error: 'Rozszerzenie „.' + ext + '” jest zablokowane przez ustawienia serwera.',
      hint: 'Administrator może odblokować to rozszerzenie w Panelu Administratora.',
    };
  }
  return { status: 'ok' };
}

function renderPhotoModalSummary() {
  if (photoModalItems.length === 0) {
    photoSelectionSummary.hidden = true;
    photoClearBtn.hidden = true;
    photoStartBtn.disabled = true;
    photoStartBtn.textContent = 'Rozpocznij wysyłanie';
    return;
  }

  var totalBytes = 0;
  var junkCount = 0;
  var invalidCount = 0;
  var firstInvalidReason = '';

  photoModalItems.forEach(function (it) {
    totalBytes += it.file.size || 0;
    var check = preflightCheckItem(it);
    if (check.status === 'skip_junk') junkCount += 1;
    else if (check.status === 'invalid') {
      invalidCount += 1;
      if (!firstInvalidReason) firstInvalidReason = it.relPath + ': ' + check.error;
    }
  });

  var readyCount = photoModalItems.length - junkCount;
  photoSelectionSummary.innerHTML = '';

  var line1 = document.createElement('div');
  line1.textContent =
    'Wybrano: ' + photoModalItems.length + ' ' + pluralizeFiles(photoModalItems.length) + ' (łącznie ' + fmtSize(totalBytes) + ')';
  photoSelectionSummary.appendChild(line1);

  if (junkCount > 0) {
    var junkLine = document.createElement('div');
    junkLine.className = 'field-hint';
    junkLine.textContent = 'Pliki systemowe do automatycznego pominięcia: ' + junkCount;
    photoSelectionSummary.appendChild(junkLine);
  }
  if (invalidCount > 0) {
    var invLine = document.createElement('div');
    invLine.className = 'warn-text';
    invLine.textContent = 'Uwaga — pliki niezgodne z limitami serwera (' + invalidCount + '): ' + firstInvalidReason;
    photoSelectionSummary.appendChild(invLine);
  }

  photoSelectionSummary.hidden = false;
  photoClearBtn.hidden = false;
  photoStartBtn.disabled = readyCount === 0;
  photoStartBtn.textContent =
    'Rozpocznij wysyłanie (' + readyCount + ' ' + pluralizeFiles(readyCount) + ' · ' + fmtSize(totalBytes) + ')';
}

uploadPhotosFolderBtn.addEventListener('click', openPhotoModal);
photoModalClose.addEventListener('click', closePhotoModal);
photoCancelBtn.addEventListener('click', closePhotoModal);
photoModal.addEventListener('click', function (e) {
  if (e.target === photoModal) closePhotoModal();
});
photoClearBtn.addEventListener('click', function () {
  photoModalItems = [];
  renderPhotoModalSummary();
});

pickGalleryBtn.addEventListener('click', function () { photoGalleryInput.click(); });
pickAnyFilesBtn.addEventListener('click', function () { photoAnyInput.click(); });
pickNativeFolderBtn.addEventListener('click', function () { photoDirInput.click(); });

photoGalleryInput.addEventListener('change', function () {
  addFilesToPhotoModal(photoGalleryInput.files);
  photoGalleryInput.value = '';
});
photoAnyInput.addEventListener('change', function () {
  addFilesToPhotoModal(photoAnyInput.files);
  photoAnyInput.value = '';
});
photoDirInput.addEventListener('change', function () {
  addFilesToPhotoModal(photoDirInput.files);
  photoDirInput.value = '';
});

photoStartBtn.addEventListener('click', function () {
  if (photoModalItems.length === 0) return;
  var folderPrefix = photoFolderNameInput.value.trim().replace(/^[\/\\]+|[\/\\]+$/g, '');
  if (folderPrefix.indexOf('..') !== -1) {
    showNotice('error', 'Nazwa folderu docelowego nie może zawierać sekwencji „..”.');
    return;
  }

  var items = photoModalItems.map(function (it) {
    var rel = it.relPath || it.file.name;
    var finalRel = folderPrefix ? folderPrefix + '/' + rel : rel;
    return { file: it.file, relPath: finalRel };
  });
  var dupOverride = photoDuplicateSelect.value || '';
  var batchLabel = folderPrefix ? 'Folder „' + folderPrefix + '”' : 'Paczka zdjęć';
  closePhotoModal();
  startUploadBatch(items, state.path, { label: batchLabel, duplicateOverride: dupOverride });
});

// ---------------------------------------------------------------------
// Direct File Picker, Native Folder Picker & Recursive Drag & Drop
// ---------------------------------------------------------------------

uploadFilesBtn.addEventListener('click', function () {
  fileInput.click();
});

uploadFolderBtn.addEventListener('click', function () {
  folderInput.click();
});

fileInput.addEventListener('change', function () {
  try {
    var items = Array.prototype.map.call(fileInput.files || [], function (f) {
      return { file: f, relPath: f.name };
    });
    if (items.length > 0) startUploadBatch(items, state.path, { label: 'Przesyłanie plików' });
  } catch (err) {
    showVerboseError({
      error: 'Nie udało się odczytać wybranych plików.',
      details: err && err.message ? err.message : String(err),
    });
  } finally {
    fileInput.value = '';
  }
});

folderInput.addEventListener('change', function () {
  try {
    var files = Array.prototype.filter.call(folderInput.files || [], Boolean);
    if (files.length === 0) {
      showNotice(
        'error',
        'Przeglądarka nie zwróciła żadnych plików z wybranego folderu.',
        {
          code: 'EMPTY_FOLDER_PICKER',
          hint:
            'Część przeglądarek mobilnych nie obsługuje natywnego wyboru folderów (webkitdirectory) lub folder jest pusty. Użyj przycisku „Zdjęcia do folderu”, aby podać nazwę folderu i wybrać zdjęcia bezpośrednio z galerii telefonu.',
          actionLabel: 'Otwórz „Zdjęcia do folderu”',
          onAction: openPhotoModal,
        }
      );
      return;
    }

    var firstRel = files[0].webkitRelativePath || '';
    var rootFolder = firstRel.indexOf('/') !== -1 ? firstRel.split('/')[0] : '';
    var items = files.map(function (f) {
      return { file: f, relPath: f.webkitRelativePath && f.webkitRelativePath.length > 0 ? f.webkitRelativePath : f.name };
    });

    startUploadBatch(items, state.path, {
      label: rootFolder ? 'Folder „' + rootFolder + '”' : 'Przesyłanie folderu',
    });
  } catch (err) {
    showVerboseError({
      error: 'Błąd podczas odczytu wybranego folderu.',
      details: err && err.message ? err.message : String(err),
      hint: 'Spróbuj użyć przycisku „Zdjęcia do folderu” — działa niezależnie od wsparcia folderów przez przeglądarkę.',
    });
  } finally {
    folderInput.value = '';
  }
});

// Recursive folder drag & drop support
function readAllDirectoryEntries(reader) {
  return new Promise(function (resolve) {
    var all = [];
    function nextBatch() {
      reader.readEntries(
        function (entries) {
          if (!entries || entries.length === 0) {
            resolve(all);
          } else {
            all = all.concat(Array.prototype.slice.call(entries));
            nextBatch();
          }
        },
        function () {
          resolve(all);
        }
      );
    }
    nextBatch();
  });
}

function traverseEntry(entry, prefix) {
  return new Promise(function (resolve) {
    if (entry.isFile) {
      entry.file(
        function (file) {
          resolve([{ file: file, relPath: prefix ? prefix + '/' + file.name : file.name }]);
        },
        function () {
          resolve([]);
        }
      );
    } else if (entry.isDirectory) {
      var nextPrefix = prefix ? prefix + '/' + entry.name : entry.name;
      var reader = entry.createReader();
      readAllDirectoryEntries(reader).then(function (children) {
        Promise.all(
          children.map(function (ch) {
            return traverseEntry(ch, nextPrefix);
          })
        ).then(function (nested) {
          var flat = [];
          nested.forEach(function (arr) {
            flat = flat.concat(arr);
          });
          resolve(flat);
        });
      });
    } else {
      resolve([]);
    }
  });
}

window.addEventListener('dragenter', function (e) {
  if (!config.is_admin && !config.allow_guest_upload) return;
  e.preventDefault();
  dragCounter += 1;
  dropOverlay.hidden = false;
});

window.addEventListener('dragover', function (e) {
  if (!config.is_admin && !config.allow_guest_upload) return;
  e.preventDefault();
});

window.addEventListener('dragleave', function () {
  dragCounter -= 1;
  if (dragCounter <= 0) {
    dragCounter = 0;
    dropOverlay.hidden = true;
  }
});

window.addEventListener('drop', function (e) {
  e.preventDefault();
  dragCounter = 0;
  dropOverlay.hidden = true;
  if (!config.is_admin && !config.allow_guest_upload) {
    showNotice('error', 'Przesyłanie plików jest wyłączone przez administratora.');
    return;
  }

  var dt = e.dataTransfer;
  if (!dt) return;

  if (dt.items && dt.items.length > 0 && typeof dt.items[0].webkitGetAsEntry === 'function') {
    var entries = [];
    for (var i = 0; i < dt.items.length; i++) {
      var entry = dt.items[i].webkitGetAsEntry();
      if (entry) entries.push(entry);
    }
    if (entries.length > 0) {
      Promise.all(
        entries.map(function (en) {
          return traverseEntry(en, '');
        })
      ).then(function (results) {
        var flat = [];
        results.forEach(function (arr) {
          flat = flat.concat(arr);
        });
        if (flat.length > 0) {
          startUploadBatch(flat, state.path, { label: 'Przeciągnięte pliki / foldery' });
        }
      });
      return;
    }
  }

  var fallbackFiles = Array.prototype.map.call(dt.files || [], function (f) {
    return { file: f, relPath: f.name };
  });
  if (fallbackFiles.length > 0) {
    startUploadBatch(fallbackFiles, state.path, { label: 'Przeciągnięte pliki' });
  }
});

// ---------------------------------------------------------------------
// Screen Wake Lock (keeps phone awake during large photo uploads)
// ---------------------------------------------------------------------

function acquireWakeLock() {
  activeUploadBatches += 1;
  if (activeWakeLock || !navigator.wakeLock || !navigator.wakeLock.request) return;
  navigator.wakeLock.request('screen').then(
    function (sentinel) {
      activeWakeLock = sentinel;
      sentinel.addEventListener('release', function () {
        activeWakeLock = null;
      });
    },
    function () {
      /* Wake Lock often requires HTTPS — silently ignore on plain LAN HTTP */
    }
  );
}

function releaseWakeLock() {
  activeUploadBatches = Math.max(0, activeUploadBatches - 1);
  if (activeUploadBatches === 0 && activeWakeLock) {
    activeWakeLock.release().catch(function () {});
    activeWakeLock = null;
  }
}

// ---------------------------------------------------------------------
// Bulletproof Upload Engine (Retries, Inactivity Watchdog, Verbose Errors)
// ---------------------------------------------------------------------

function uploadSingleAttempt(item, targetPath, duplicateOverride, signal, onBytesProgress) {
  return new Promise(function (resolve) {
    if (signal.cancelled) {
      resolve({ ok: false, cancelled: true, retryable: false, error: 'Anulowano przez użytkownika.' });
      return;
    }

    var xhr = new XMLHttpRequest();
    var url =
      '/api/upload?path=' +
      encodeURIComponent(targetPath) +
      '&relpath=' +
      encodeURIComponent(item.relPath);
    if (duplicateOverride) {
      url += '&duplicate=' + encodeURIComponent(duplicateOverride);
    }

    var lastLoaded = 0;
    var timedOut = false;
    var INACTIVITY_MS = 90000;
    var watchdog = null;

    function resetWatchdog() {
      if (watchdog) window.clearTimeout(watchdog);
      watchdog = window.setTimeout(function () {
        timedOut = true;
        try {
          xhr.abort();
        } catch (e) {}
      }, INACTIVITY_MS);
    }

    function clearWatchdog() {
      if (watchdog) {
        window.clearTimeout(watchdog);
        watchdog = null;
      }
    }

    var onCancel = function () {
      clearWatchdog();
      try {
        xhr.abort();
      } catch (e) {}
    };
    signal.onCancelCallbacks.push(onCancel);

    xhr.open('POST', url, true);
    resetWatchdog();

    xhr.upload.addEventListener('progress', function (e) {
      if (e.lengthComputable) {
        if (e.loaded > lastLoaded) {
          lastLoaded = e.loaded;
          resetWatchdog();
        }
        onBytesProgress(Math.min(e.loaded, item.file.size));
      }
    });

    xhr.addEventListener('load', function () {
      clearWatchdog();
      var raw = xhr.responseText || '';
      var parsed = null;
      try {
        parsed = raw ? JSON.parse(raw) : null;
      } catch (e) {
        parsed = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        onBytesProgress(item.file.size);
        var wasSkipped = parsed && parsed.skipped && parsed.skipped.length > 0 && (!parsed.saved || parsed.saved.length === 0);
        resolve({
          ok: true,
          skipped: !!wasSkipped,
          skipReason: wasSkipped && parsed.skipped[0] ? parsed.skipped[0].reason : null,
        });
        return;
      }

      var code = (parsed && parsed.code) || 'HTTP_' + xhr.status;
      var retryable =
        xhr.status === 408 ||
        xhr.status === 429 ||
        xhr.status === 502 ||
        xhr.status === 503 ||
        xhr.status === 504 ||
        code === 'UPLOAD_STREAM_INTERRUPTED';

      resolve({
        ok: false,
        retryable: retryable,
        status: xhr.status,
        code: code,
        error:
          (parsed && parsed.error) ||
          'Serwer odrzucił plik (HTTP ' + xhr.status + ' ' + (xhr.statusText || '') + ').',
        details:
          (parsed && parsed.details) ||
          'HTTP ' + xhr.status + ' | wysłano ' + fmtSize(lastLoaded) + ' z ' + fmtSize(item.file.size) + (raw && !parsed ? ' | odpowiedź: ' + raw.slice(0, 200) : ''),
        hint: parsed && parsed.hint,
        bytesSent: lastLoaded,
      });
    });

    xhr.addEventListener('error', function () {
      clearWatchdog();
      var offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      resolve({
        ok: false,
        retryable: true,
        status: 0,
        code: offline ? 'OFFLINE' : 'NETWORK_INTERRUPTED',
        error: offline
          ? 'Telefon/przeglądarka straciła połączenie z siecią Wi-Fi.'
          : 'Połączenie sieciowe zostało zerwane w trakcie wysyłania pliku.',
        details:
          'Wysłano ' + fmtSize(lastLoaded) + ' z ' + fmtSize(item.file.size) + ' przed przerwaniem połączenia (status HTTP=0).',
        hint:
          'Sprawdź zasięg Wi-Fi i upewnij się, że ekran telefonu nie został wygaszony ani aplikacja nie została przełączona w tło.',
        bytesSent: lastLoaded,
      });
    });

    xhr.addEventListener('abort', function () {
      clearWatchdog();
      if (signal.cancelled) {
        resolve({ ok: false, cancelled: true, retryable: false, error: 'Anulowano przez użytkownika.' });
      } else if (timedOut) {
        resolve({
          ok: false,
          retryable: true,
          status: 0,
          code: 'UPLOAD_STALLED_TIMEOUT',
          error: 'Przesyłanie zawiesiło się — brak postępu przez 90 sekund.',
          details: 'Zatrzymano na ' + fmtSize(lastLoaded) + ' z ' + fmtSize(item.file.size) + '.',
          hint: 'Połączenie Wi-Fi mogło chwilowo zamarznąć. Zmniejszenie liczby równoległych przesyłań w ustawieniach może pomóc.',
          bytesSent: lastLoaded,
        });
      } else {
        resolve({
          ok: false,
          retryable: true,
          status: 0,
          code: 'BROWSER_ABORTED',
          error: 'Przeglądarka przerwała wysyłanie pliku.',
          details: 'Wysłano ' + fmtSize(lastLoaded) + ' z ' + fmtSize(item.file.size) + '.',
          hint: 'Częste na telefonach po uśpieniu ekranu lub przełączeniu aplikacji.',
          bytesSent: lastLoaded,
        });
      }
    });

    var form = new FormData();
    // Send full relative path in a plain UTF-8 field BEFORE the file part,
    // and send only the safe basename in Content-Disposition filename so
    // Safari / mobile browsers never mangle slashes or Polish characters.
    form.append('relative_path', item.relPath);
    form.append('file', item.file, baseNameOf(item.relPath));

    try {
      xhr.send(form);
    } catch (sendErr) {
      clearWatchdog();
      resolve({
        ok: false,
        retryable: false,
        status: 0,
        code: 'FILE_READ_ERROR',
        error: 'Przeglądarka nie mogła odczytać pliku z pamięci urządzenia.',
        details: sendErr && sendErr.message ? sendErr.message : String(sendErr),
        hint: 'Na telefonie plik mógł zostać usunięty, przeniesiony albo znajdować się wyłącznie w chmurze (iCloud/Google Photos) bez pobrania lokalnego.',
        bytesSent: 0,
      });
    }
  });
}

function uploadWithRetries(item, targetPath, duplicateOverride, signal, onBytesProgress, onStatusText) {
  var maxRetries = Math.max(0, Math.min(10, Number(config.upload_retries) || 0));
  var attempt = 0;

  function tryOnce() {
    attempt += 1;
    return uploadSingleAttempt(item, targetPath, duplicateOverride, signal, onBytesProgress).then(function (res) {
      if (res.ok || res.cancelled || !res.retryable || attempt > maxRetries) {
        res.attempts = attempt;
        return res;
      }
      var delayMs = Math.min(8000, 1500 * Math.pow(2, attempt - 1));
      if (onStatusText) {
        onStatusText(
          'Ponawianie (' + attempt + '/' + maxRetries + ') za ' + (delayMs / 1000).toFixed(1) + ' s: ' + item.relPath
        );
      }
      onBytesProgress(0);
      return new Promise(function (resolve) {
        window.setTimeout(function () {
          if (signal.cancelled) {
            resolve({ ok: false, cancelled: true, attempts: attempt, error: 'Anulowano przez użytkownika.' });
          } else {
            resolve(tryOnce());
          }
        }, delayMs);
      });
    });
  }

  return tryOnce();
}

function startUploadBatch(rawItems, targetPath, options) {
  options = options || {};
  var label = options.label || 'Przesyłanie';
  var duplicateOverride = options.duplicateOverride || '';

  // Pre-flight filter: skip OS junk, catch obvious client-side violations immediately
  var workItems = [];
  var preSkippedCount = 0;
  var failedItems = [];

  rawItems.forEach(function (it) {
    var check = preflightCheckItem(it);
    if (check.status === 'skip_junk') {
      preSkippedCount += 1;
    } else if (check.status === 'invalid') {
      failedItems.push({
        item: it,
        error: check.error,
        code: check.code,
        hint: check.hint,
        details: 'Wykryto przed wysłaniem (rozmiar pliku: ' + fmtSize(it.file.size) + ').',
        attempts: 0,
      });
    } else {
      workItems.push(it);
    }
  });

  if (workItems.length === 0 && failedItems.length === 0) {
    showNotice('ok', 'Pominięto ' + preSkippedCount + ' plików systemowych — brak plików do przesłania.');
    return;
  }

  var totalFiles = workItems.length + failedItems.length;
  var totalBytes = 0;
  workItems.forEach(function (it) {
    totalBytes += it.file.size || 0;
  });

  // Build upload card UI
  var card = document.createElement('div');
  card.className = 'upload-card';

  var head = document.createElement('div');
  head.className = 'upload-head';

  var titleWrap = document.createElement('div');
  var titleEl = document.createElement('div');
  titleEl.className = 'upload-title';
  var subEl = document.createElement('div');
  subEl.className = 'upload-sub';
  titleWrap.appendChild(titleEl);
  titleWrap.appendChild(subEl);
  head.appendChild(titleWrap);

  var closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'icon-btn';
  closeBtn.textContent = '×';
  closeBtn.title = 'Zamknij';
  closeBtn.hidden = true;
  closeBtn.addEventListener('click', function () {
    card.remove();
    if (!uploadTray.querySelector('.upload-card')) uploadTray.hidden = true;
  });
  head.appendChild(closeBtn);
  card.appendChild(head);

  var tipEl = document.createElement('div');
  tipEl.className = 'upload-tip';
  tipEl.textContent = 'Nie blokuj ekranu telefonu podczas wysyłania dużego folderu.';
  tipEl.hidden = !(isTouchDevice() && workItems.length >= 5);
  card.appendChild(tipEl);

  var track = document.createElement('div');
  track.className = 'upload-track';
  var bar = document.createElement('div');
  bar.className = 'upload-bar';
  track.appendChild(bar);
  card.appendChild(track);

  var activeFileEl = document.createElement('div');
  activeFileEl.className = 'upload-active-file';
  card.appendChild(activeFileEl);

  var actionsEl = document.createElement('div');
  actionsEl.className = 'upload-card-actions';

  var cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn btn-ghost btn-sm';
  cancelBtn.textContent = 'Anuluj';
  actionsEl.appendChild(cancelBtn);
  card.appendChild(actionsEl);

  var errorListEl = document.createElement('div');
  errorListEl.className = 'upload-error-list';
  errorListEl.hidden = true;
  card.appendChild(errorListEl);

  uploadTray.hidden = false;
  uploadTray.prepend(card);

  // Batch runtime state (O(1) progress updates)
  var signal = { cancelled: false, onCancelCallbacks: [] };
  cancelBtn.addEventListener('click', function () {
    signal.cancelled = true;
    cancelBtn.disabled = true;
    cancelBtn.textContent = 'Anulowanie…';
    signal.onCancelCallbacks.forEach(function (fn) {
      try { fn(); } catch (e) {}
    });
  });

  var loadedPerItem = new Array(workItems.length).fill(0);
  var loadedTotal = 0;
  var savedCount = 0;
  var skippedDupCount = 0;
  var doneWorkCount = 0;
  var activeNames = {};
  var startedMs = Date.now();
  var lastRenderMs = 0;

  function appendErrorDom(failRec) {
    errorListEl.hidden = false;
    var row = document.createElement('div');
    row.className = 'upload-error-item';

    var fName = document.createElement('div');
    fName.className = 'upload-error-file';
    fName.textContent = failRec.item.relPath + ' (' + fmtSize(failRec.item.file.size) + ')';
    row.appendChild(fName);

    var msg = document.createElement('div');
    msg.className = 'upload-error-msg';
    msg.textContent = failRec.error;
    row.appendChild(msg);

    if (failRec.hint) {
      var h = document.createElement('div');
      h.className = 'upload-error-hint';
      h.textContent = 'Wskazówka: ' + failRec.hint;
      row.appendChild(h);
    }

    if (config.verbose_errors) {
      var tech = document.createElement('div');
      tech.className = 'upload-error-tech';
      var parts = [];
      if (failRec.code) parts.push('Kod: ' + failRec.code);
      if (failRec.status) parts.push('HTTP: ' + failRec.status);
      if (failRec.attempts) parts.push('Prób: ' + failRec.attempts);
      if (failRec.details) parts.push(failRec.details);
      tech.textContent = parts.join(' · ');
      row.appendChild(tech);
    }

    errorListEl.appendChild(row);
  }

  failedItems.forEach(appendErrorDom);

  function renderProgress(force) {
    var now = Date.now();
    if (!force && now - lastRenderMs < 120) return;
    lastRenderMs = now;

    var pct = totalBytes > 0 ? Math.min(100, Math.round((loadedTotal / totalBytes) * 100)) : 100;
    bar.style.width = pct + '%';

    var elapsedSec = Math.max(0.2, (now - startedMs) / 1000);
    var speedBps = loadedTotal / elapsedSec;
    var remBytes = Math.max(0, totalBytes - loadedTotal);
    var etaSec = speedBps > 100 ? remBytes / speedBps : -1;

    titleEl.textContent =
      label +
      ': ' +
      (doneWorkCount + failedItems.length) +
      '/' +
      totalFiles +
      ' ' +
      pluralizeFiles(totalFiles) +
      (failedItems.length ? ' · błędów: ' + failedItems.length : '');

    var subParts = [pct + '%', fmtSize(loadedTotal) + ' / ' + fmtSize(totalBytes)];
    if (speedBps > 100 && doneWorkCount < workItems.length) {
      subParts.push(fmtSize(speedBps) + '/s');
      if (etaSec >= 0) subParts.push('~' + fmtDuration(etaSec));
    }
    if (skippedDupCount > 0) subParts.push('pominięto duplikatów: ' + skippedDupCount);
    subEl.textContent = subParts.join(' · ');

    var currentList = Object.keys(activeNames);
    if (currentList.length > 0) {
      activeFileEl.textContent = 'Wysyłanie: ' + currentList.slice(0, 2).join(', ');
    }
  }

  function finishBatch() {
    releaseWakeLock();
    tipEl.hidden = true;
    cancelBtn.hidden = true;
    closeBtn.hidden = false;
    activeFileEl.textContent = '';
    renderProgress(true);

    if (failedItems.length > 0 || signal.cancelled) {
      card.classList.add('upload-has-errors');
      titleEl.textContent = signal.cancelled
        ? label + ' — anulowano (wysłano ' + savedCount + '/' + totalFiles + ', błędów: ' + failedItems.length + ')'
        : label + ' — zakończono z błędami (' + savedCount + ' zapisano, ' + failedItems.length + ' błędów)';

      if (failedItems.length > 0) {
        var retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'btn btn-primary btn-sm';
        retryBtn.textContent = 'Ponów nieudane (' + failedItems.length + ')';
        retryBtn.addEventListener('click', function () {
          var toRetry = failedItems.map(function (f) {
            return f.item;
          });
          card.remove();
          startUploadBatch(toRetry, targetPath, {
            label: 'Ponowienie: ' + label,
            duplicateOverride: duplicateOverride,
          });
        });
        actionsEl.appendChild(retryBtn);

        var copyErrBtn = document.createElement('button');
        copyErrBtn.type = 'button';
        copyErrBtn.className = 'btn btn-secondary btn-sm';
        copyErrBtn.textContent = 'Kopiuj raport błędów';
        copyErrBtn.addEventListener('click', function () {
          var report =
            'Raport błędów wysyłania (' +
            label +
            ', ' +
            new Date().toLocaleString() +
            '):\n' +
            failedItems
              .map(function (f) {
                return (
                  '- ' +
                  f.item.relPath +
                  ' (' +
                  fmtSize(f.item.file.size) +
                  '): ' +
                  f.error +
                  (f.code ? ' [' + f.code + ']' : '') +
                  (f.details ? ' | ' + f.details : '')
                );
              })
              .join('\n');
          copyToClipboard(report, 'Skopiowano raport błędów do schowka.');
        });
        actionsEl.appendChild(copyErrBtn);
      }
    } else {
      card.classList.add('upload-done');
      var doneParts = ['Zapisano ' + savedCount + ' ' + pluralizeFiles(savedCount)];
      if (skippedDupCount > 0) doneParts.push('pominięto istniejących: ' + skippedDupCount);
      if (preSkippedCount > 0) doneParts.push('pominięto systemowych: ' + preSkippedCount);
      titleEl.textContent = label + ' — gotowe (' + doneParts.join(', ') + ').';
      bar.style.width = '100%';
      window.setTimeout(function () {
        if (card.parentNode) {
          card.remove();
          if (!uploadTray.querySelector('.upload-card')) uploadTray.hidden = true;
        }
      }, 6000);
    }

    if (savedCount > 0 && state.path === targetPath) {
      loadDir(state.path);
    }
  }

  if (workItems.length === 0) {
    finishBatch();
    return;
  }

  acquireWakeLock();
  renderProgress(true);

  var concurrency = Math.max(1, Math.min(6, Number(config.upload_concurrency) || 2));
  var nextIndex = 0;
  var running = 0;

  function pump() {
    while (running < concurrency && nextIndex < workItems.length && !signal.cancelled) {
      (function (idx) {
        var item = workItems[idx];
        running += 1;
        activeNames[item.relPath] = true;
        renderProgress(false);

        uploadWithRetries(
          item,
          targetPath,
          duplicateOverride,
          signal,
          function (bytesNow) {
            var delta = bytesNow - loadedPerItem[idx];
            loadedPerItem[idx] = bytesNow;
            loadedTotal += delta;
            renderProgress(false);
          },
          function (retryStatus) {
            activeFileEl.textContent = retryStatus;
          }
        ).then(function (res) {
          delete activeNames[item.relPath];
          running -= 1;
          doneWorkCount += 1;

          if (res.ok) {
            if (res.skipped) skippedDupCount += 1;
            else savedCount += 1;
          } else if (!res.cancelled) {
            var failRec = {
              item: item,
              error: res.error || 'Nieznany błąd przesyłania.',
              code: res.code,
              status: res.status,
              details: res.details,
              hint: res.hint,
              attempts: res.attempts,
            };
            failedItems.push(failRec);
            appendErrorDom(failRec);
          }

          renderProgress(true);

          if (signal.cancelled) {
            if (running === 0) finishBatch();
          } else if (nextIndex < workItems.length) {
            pump();
          } else if (running === 0) {
            finishBatch();
          }
        });
      })(nextIndex);
      nextIndex += 1;
    }
  }

  pump();
}

// ---------------------------------------------------------------------
// QR Code Modal (Connect phone in LAN)
// ---------------------------------------------------------------------

function renderQrForUrl(url) {
  qrContainer.innerHTML = '';
  var trimmed = (url || '').trim();
  var isLocalhost =
    /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(trimmed);
  qrLocalhostHint.hidden = !isLocalhost;

  if (!trimmed) {
    qrContainer.textContent = 'Wpisz adres serwera, aby wygenerować kod QR.';
    return;
  }
  if (window.HomeFSQR) {
    var svg = window.HomeFSQR.renderSvg(trimmed);
    if (svg) {
      qrContainer.appendChild(svg);
      return;
    }
  }
  qrContainer.textContent = 'Adres jest zbyt długi dla kodu QR (maks. ~100 znaków).';
}

function openQrModal() {
  var initialUrl =
    config.lan_url && config.lan_url.trim().length > 0
      ? config.lan_url.trim()
      : window.location.origin;
  qrUrlInput.value = initialUrl;
  renderQrForUrl(initialUrl);
  qrDialog.hidden = false;
}

function closeQrModal() {
  qrDialog.hidden = true;
}

qrBtn.addEventListener('click', openQrModal);
qrClose.addEventListener('click', closeQrModal);
qrDoneBtn.addEventListener('click', closeQrModal);
qrDialog.addEventListener('click', function (e) {
  if (e.target === qrDialog) closeQrModal();
});
qrUrlInput.addEventListener('input', function () {
  renderQrForUrl(qrUrlInput.value);
});
qrCopyBtn.addEventListener('click', function () {
  copyToClipboard(qrUrlInput.value.trim(), 'Skopiowano adres serwera do schowka.');
});

// ---------------------------------------------------------------------
// Administrator Dashboard (Settings, Server/Disk Status, Logs)
// ---------------------------------------------------------------------

function openAdminPanel(initialTab) {
  if (!config.is_admin) {
    openAdminLogin();
    return;
  }
  adminDialog.hidden = false;
  switchAdminTab(initialTab || 'settings');
}

function closeAdminPanel() {
  adminDialog.hidden = true;
}

adminPanelBtn.addEventListener('click', function () { openAdminPanel('settings'); });
adminCloseBtn.addEventListener('click', closeAdminPanel);
adminDialog.addEventListener('click', function (e) {
  if (e.target === adminDialog) closeAdminPanel();
});

var tabButtons = adminDialog.querySelectorAll('.tab-btn');
var tabPanels = adminDialog.querySelectorAll('.tab-panel');

function switchAdminTab(tabName) {
  tabButtons.forEach(function (btn) {
    var active = btn.getAttribute('data-tab') === tabName;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  tabPanels.forEach(function (panel) {
    panel.hidden = panel.getAttribute('data-panel') !== tabName;
  });

  if (tabName === 'settings') loadAdminSettings();
  else if (tabName === 'status') loadAdminStatus();
  else if (tabName === 'logs') loadAdminLogs();
}

tabButtons.forEach(function (btn) {
  btn.addEventListener('click', function () {
    switchAdminTab(btn.getAttribute('data-tab'));
  });
});

function populateSettingsForm(s) {
  document.getElementById('set-server-name').value = s.server_name || '';
  document.getElementById('set-lan-url').value = s.lan_url || '';
  document.getElementById('set-default-view').value = s.default_view || 'list';
  document.getElementById('set-default-sort').value = s.default_sort || 'name_asc';
  document.getElementById('set-verbose-errors').checked = !!s.verbose_errors;

  document.getElementById('set-max-upload').value = s.max_upload_mb;
  document.getElementById('set-duplicate-policy').value = s.duplicate_policy || 'rename';
  document.getElementById('set-concurrency').value = s.upload_concurrency;
  document.getElementById('set-retries').value = s.upload_retries;
  document.getElementById('set-ignore-system').checked = !!s.ignore_system_files;
  document.getElementById('set-sanitize-win').checked = !!s.sanitize_windows_names;

  document.getElementById('set-guest-upload').checked = !!s.allow_guest_upload;
  document.getElementById('set-guest-mkdir').checked = !!s.allow_guest_mkdir;
  document.getElementById('set-allow-zip').checked = !!s.allow_zip_download;
  document.getElementById('set-show-hidden').checked = !!s.show_hidden_files;
  document.getElementById('set-max-zip').value = s.max_zip_mb;
  document.getElementById('set-session-ttl').value = s.session_ttl_hours;

  document.getElementById('set-allowed-ext').value = (s.allowed_extensions || []).join(', ');
  document.getElementById('set-blocked-ext').value = (s.blocked_extensions || []).join(', ');
}

function readSettingsForm() {
  function parseExt(val) {
    return val
      .split(/[,;\s]+/)
      .map(function (x) { return x.trim().replace(/^\./, '').toLowerCase(); })
      .filter(Boolean);
  }
  return {
    server_name: document.getElementById('set-server-name').value,
    lan_url: document.getElementById('set-lan-url').value,
    default_view: document.getElementById('set-default-view').value,
    default_sort: document.getElementById('set-default-sort').value,
    verbose_errors: document.getElementById('set-verbose-errors').checked,
    max_upload_mb: Number(document.getElementById('set-max-upload').value) || 20480,
    duplicate_policy: document.getElementById('set-duplicate-policy').value,
    upload_concurrency: Number(document.getElementById('set-concurrency').value) || 2,
    upload_retries: Number(document.getElementById('set-retries').value) || 0,
    ignore_system_files: document.getElementById('set-ignore-system').checked,
    sanitize_windows_names: document.getElementById('set-sanitize-win').checked,
    allow_guest_upload: document.getElementById('set-guest-upload').checked,
    allow_guest_mkdir: document.getElementById('set-guest-mkdir').checked,
    allow_zip_download: document.getElementById('set-allow-zip').checked,
    show_hidden_files: document.getElementById('set-show-hidden').checked,
    max_zip_mb: Number(document.getElementById('set-max-zip').value) || 4096,
    session_ttl_hours: Number(document.getElementById('set-session-ttl').value) || 24,
    allowed_extensions: parseExt(document.getElementById('set-allowed-ext').value),
    blocked_extensions: parseExt(document.getElementById('set-blocked-ext').value),
  };
}

function loadAdminSettings() {
  settingsFeedback.hidden = true;
  apiRequest('/api/admin/settings').then(function (res) {
    if (!res.ok) {
      showVerboseError(res.error, res.endpoint);
      return;
    }
    populateSettingsForm(res.data.settings || {});
  });
}

adminSettingsForm.addEventListener('submit', function (e) {
  e.preventDefault();
  settingsFeedback.hidden = true;
  settingsSaveBtn.disabled = true;

  apiRequest('/api/admin/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(readSettingsForm()),
  })
    .then(function (res) {
      if (!res.ok) {
        settingsFeedback.className = 'inline-error';
        settingsFeedback.textContent =
          res.error.error +
          (res.error.details ? '\n' + res.error.details : '') +
          (res.error.hint ? '\nWskazówka: ' + res.error.hint : '');
        settingsFeedback.hidden = false;
        return;
      }
      populateSettingsForm(res.data.settings || {});
      settingsFeedback.className = 'inline-info';
      settingsFeedback.textContent = res.data.warning
        ? 'Zapisano w pamięci. Ostrzeżenie: ' + res.data.warning
        : 'Ustawienia zostały zapisane i od razu obowiązują.';
      settingsFeedback.hidden = false;
      loadConfig(false).then(function () {
        loadDir(state.path);
      });
    })
    .finally(function () {
      settingsSaveBtn.disabled = false;
    });
});

settingsResetBtn.addEventListener('click', function () {
  openConfirm('Przywrócić wszystkie ustawienia aplikacji do wartości domyślnych?', function () {
    apiRequest('/api/admin/settings/reset', { method: 'POST' }).then(function (res) {
      if (!res.ok) {
        showVerboseError(res.error, res.endpoint);
        return;
      }
      populateSettingsForm(res.data.settings || {});
      settingsFeedback.className = 'inline-info';
      settingsFeedback.textContent = 'Przywrócono domyślne ustawienia.';
      settingsFeedback.hidden = false;
      loadConfig(false).then(function () {
        loadDir(state.path);
      });
    });
  });
});

// Status & Disk Tab
function loadAdminStatus() {
  adminStatusContent.innerHTML = '<p class="dim-text">Ładowanie stanu serwera…</p>';
  apiRequest('/api/admin/status').then(function (res) {
    if (!res.ok) {
      adminStatusContent.innerHTML = '';
      showVerboseError(res.error, res.endpoint);
      return;
    }
    var d = res.data;
    adminStatusContent.innerHTML = '';

    function addCard(label, value, sub, wide) {
      var c = document.createElement('div');
      c.className = 'stat-card' + (wide ? ' stat-card-wide' : '');
      var l = document.createElement('div');
      l.className = 'stat-label';
      l.textContent = label;
      var v = document.createElement('div');
      v.className = 'stat-value';
      v.textContent = value;
      c.appendChild(l);
      c.appendChild(v);
      if (sub) {
        var s = document.createElement('div');
        s.className = 'stat-sub';
        s.textContent = sub;
        c.appendChild(s);
      }
      adminStatusContent.appendChild(c);
      return c;
    }

    if (d.disk && d.disk.total_bytes > 0) {
      var usedPct = Math.round((d.disk.used_bytes / d.disk.total_bytes) * 100);
      var diskCard = addCard(
        'Miejsce na dysku (udostępniony folder)',
        fmtSize(d.disk.available_bytes) + ' wolne z ' + fmtSize(d.disk.total_bytes),
        'Zajęte: ' + fmtSize(d.disk.used_bytes) + ' (' + usedPct + '%)',
        true
      );
      var trackEl = document.createElement('div');
      trackEl.className = 'disk-bar-track';
      var fill = document.createElement('div');
      fill.className = 'disk-bar-fill' + (usedPct >= 92 ? ' crit' : usedPct >= 80 ? ' warn' : '');
      fill.style.width = usedPct + '%';
      trackEl.appendChild(fill);
      diskCard.insertBefore(trackEl, diskCard.lastChild);
    } else {
      addCard('Miejsce na dysku', 'Niedostępne na tym systemie', 'Podgląd wolnego miejsca działa automatycznie w kontenerze Linux/Docker.', true);
    }

    addCard('Czas pracy serwera', fmtDuration(d.uptime_secs), 'Wersja: ' + (d.version || '—'));
    addCard(
      'Aktywne sesje administratora',
      String((d.active_sessions || []).length),
      (d.active_sessions || [])
        .map(function (s) { return s.ip + ' (wygasa za ' + fmtDuration(s.expires_in_secs) + ')'; })
        .join(', ') || 'brak'
    );
    addCard(
      'Zablokowane IP (brute-force)',
      String((d.locked_ips || []).length),
      (d.locked_ips || [])
        .map(function (l) { return l.ip + ' (' + fmtDuration(l.remaining_secs) + ')'; })
        .join(', ') || 'brak blokad'
    );
    addCard('Rozmiar pliku logów', fmtSize(d.log_size_bytes), d.log_file || '');
    addCard('Udostępniony katalog (ROOT_DIR)', d.root_dir || '', 'Plik ustawień: ' + (d.settings_file || ''), true);
  });
}

statusRefreshBtn.addEventListener('click', loadAdminStatus);

revokeSessionsBtn.addEventListener('click', function () {
  apiRequest('/api/admin/sessions/revoke-all', { method: 'POST' }).then(function (res) {
    if (!res.ok) {
      showVerboseError(res.error, res.endpoint);
      return;
    }
    showNotice('ok', 'Wylogowano pozostałe sesje administratora (usunięto: ' + res.data.removed + ').');
    loadAdminStatus();
  });
});

clearLockoutsBtn.addEventListener('click', function () {
  apiRequest('/api/admin/lockouts/clear', { method: 'POST' }).then(function (res) {
    if (!res.ok) {
      showVerboseError(res.error, res.endpoint);
      return;
    }
    showNotice('ok', 'Wyczyszczono blokady IP (' + res.data.cleared + ').');
    loadAdminStatus();
  });
});

// Logs Tab
function loadAdminLogs() {
  logsList.innerHTML = '<div class="log-row dim-text">Ładowanie logów…</div>';
  var url =
    '/api/admin/logs?limit=250&filter=' +
    encodeURIComponent(currentLogFilter) +
    '&q=' +
    encodeURIComponent(logSearchInput.value.trim());

  apiRequest(url).then(function (res) {
    if (!res.ok) {
      logsList.innerHTML = '';
      showVerboseError(res.error, res.endpoint);
      return;
    }
    var lines = res.data.lines || [];
    logsMeta.textContent =
      'Wyświetlono ' + lines.length + ' najnowszych wpisów (łącznie w pliku: ' + res.data.total_lines + ') · ' + res.data.log_file;
    logsList.innerHTML = '';
    if (lines.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'log-row dim-text';
      empty.textContent = 'Brak wpisów pasujących do filtra.';
      logsList.appendChild(empty);
      return;
    }
    lines.forEach(function (line) {
      var row = document.createElement('div');
      var isOk = line.indexOf('status=ok') !== -1 || line.indexOf('status=skipped_duplicate') !== -1;
      row.className = 'log-row ' + (isOk ? 'log-ok' : 'log-err');
      row.textContent = line;
      logsList.appendChild(row);
    });
  });
}

logFilterChips.addEventListener('click', function (e) {
  var btn = e.target.closest('.chip');
  if (!btn) return;
  currentLogFilter = btn.getAttribute('data-filter') || 'all';
  logFilterChips.querySelectorAll('.chip').forEach(function (c) {
    c.classList.toggle('active', c === btn);
  });
  loadAdminLogs();
});

logsRefreshBtn.addEventListener('click', loadAdminLogs);
logSearchInput.addEventListener('input', loadAdminLogs);

logsClearBtn.addEventListener('click', function () {
  openConfirm('Wyczyścić całą zawartość pliku logów dostępu?', function () {
    apiRequest('/api/admin/logs/clear', { method: 'POST' }).then(function (res) {
      if (!res.ok) {
        showVerboseError(res.error, res.endpoint);
        return;
      }
      showNotice('ok', 'Logi zostały wyczyszczone.');
      loadAdminLogs();
    });
  });
});

// ---------------------------------------------------------------------
// Global Keyboard Shortcuts
// ---------------------------------------------------------------------

document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') {
    if (!confirmDialog.hidden) { closeConfirm(); return; }
    if (!promptDialog.hidden) { closePrompt(); return; }
    if (!lightbox.hidden) { closeLightbox(); return; }
    if (!photoModal.hidden) { closePhotoModal(); return; }
    if (!qrDialog.hidden) { closeQrModal(); return; }
    if (!adminLoginDialog.hidden) { closeAdminLogin(); return; }
    if (!adminDialog.hidden) { closeAdminPanel(); return; }
  }
  if (!lightbox.hidden) {
    if (e.key === 'ArrowLeft') stepLightbox(-1);
    else if (e.key === 'ArrowRight') stepLightbox(1);
  }
});

// ---------------------------------------------------------------------
// Init: immediately open file browser without requiring a login!
// ---------------------------------------------------------------------

function init() {
  loadConfig(true).then(function () {
    loadDir('');
  });
}

init();
