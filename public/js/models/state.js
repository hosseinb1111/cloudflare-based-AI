// ---------- AUTH SETUP ---------- const authScreen = document.getElementById('authScreen'); const appContainer = document.getElementById('appContainer'); const authUsername = document.getElementById('authUsername'); const authPassword = document.getElementById('authPassword'); const authError = document.getElementById('authError'); const authSubmit = document.getElementById('authSubmit'); const usernameDisplay = document.getElementById('usernameDisplay'); const logoutBtn = document.getElementById('logoutBtn');

const translations = {
  en: {
    authTitle: "System Authentication", tabLogin: "Log in", tabSignup: "Sign up", subLogin: "Welcome back. Log in to pick up your chats.", subSignup: "Create an account to save your chats and memory.", btnLogin: "Log in", btnSignup: "Create account", busyLogin: "Logging in...", busySignup: "Creating account...", confirmLabel: "Confirm password", confirmPlaceholder: "Re-enter your password", switchToSignupText: "New here?", switchToSignupBtn: "Create an account", switchToLoginText: "Already have an account?", switchToLoginBtn: "Log in", hintUser: "3-32 characters: letters, numbers, . _ -", hintPass: "At least 6 characters. Longer is stronger.", pwWeak: "Weak", pwOk: "Good", pwStrong: "Strong", errUserEmpty: "Enter your username", errUserFormat: "Use 3-32 letters, numbers, . _ or -", errPassEmpty: "Enter your password", errPassShort: "Use at least 6 characters", errMatch: "Passwords don't match", errTaken: "That username is taken. Try another, or log in.", errBadCreds: "Wrong username or password. New here? Choose Sign up.", errRate: "Too many attempts. Wait a bit and try again.", showPw: "Show password", hidePw: "Hide password", footCreated: "Created with", footBy: "by", authSubtitle: "Welcome back", usernameLabel: "Username", usernamePlaceholder: "Enter your username",
    passwordLabel: "Password", passwordPlaceholder: "Enter your password", continueBtn: "Continue", errFillFields: "Please fill in all fields",
    errAuthFailed: "Authentication failed", errNetwork: "Network error. Please try again.", brandName: "System_AI", sessions: "Sessions",
    newChat: "Initialize", logout: "Logout", send: "Send", uploadImage: "Upload image", copy: "Copy", retry: "Retry", delete: "Delete",
    emptyTitle: "Awaiting Input", emptyBody: "System is ready. Enter query below to begin.", inputPlaceholder: "Execute query... (Shift+Enter for new line)",
    languageLabel: "Language", themeLabel: "Theme", themeDark: "Dark", themeLight: "Light", noSessions: "No active sessions",
    confirmDeleteConv: "Terminate session permanently?", confirmRetry: "Re-execute query? Previous output will be lost.",
    confirmDelete: "Drop this output and restore origin query to input?", edit: "Edit", save: "Save", cancel: "Cancel", close: "Close",
    memoryLabel: "AI Memory", manageMemory: "Manage memory", memoryManagerTitle: "Memory Manager", memoryManagerSubtitle: "What the AI remembers about you",
    autoMemoryLabel: "Automatic memory", memoryAddPlaceholder: "Add a memory manually...", memoryEmpty: "No memories saved yet.",
    memoryDeleteConfirm: "Delete this memory?", searchPlaceholder: "Search conversations...", searchNoResults: "No matching conversations.",
    export: "Export", stopGenerating: "Stop generating", continueGenerating: "Continue generating",
    dropImagesHere: "Drop images to attach",
    memorySearchPlaceholder: "Search memories...", memorySortNewest: "Newest", memorySortOldest: "Oldest",
    memorySortManual: "Manual first", memorySortAuto: "Auto first", memorySortFavorite: "Favorites first",
    memorySelected: "selected", memorySelectAll: "Select all", memoryDeleteSelected: "Delete selected",
    memoryAdded: "Memory added", memoryUpdated: "Memory updated", memoryDeleted: "Memory deleted",
    memoryRestored: "Memory restored", memoryDeletedCount: "memories deleted", memoryConfirmBulkDelete: "Delete selected memories?",
    memoryEmptySearch: "No memories match your search", memoryEmptyState: "The AI has no memories about you yet. Start chatting or add a memory manually below.",
    webSearchToggle: "Web search", searchingWeb: "Searching the web", reconnecting: "Reconnecting… finishing your last answer",
  },
  fa: {
    authTitle: "احراز هویت سیستم", tabLogin: "ورود", tabSignup: "ثبت‌نام", subLogin: "خوش آمدید. وارد شوید تا گفتگوهایتان را ادامه دهید.", subSignup: "حساب بسازید تا گفتگوها و حافظه‌تان ذخیره شود.", btnLogin: "ورود", btnSignup: "ساخت حساب", busyLogin: "در حال ورود...", busySignup: "در حال ساخت حساب...", confirmLabel: "تکرار رمز عبور", confirmPlaceholder: "رمز عبور را دوباره وارد کنید", switchToSignupText: "تازه آمده‌اید؟", switchToSignupBtn: "ساخت حساب", switchToLoginText: "حساب دارید؟", switchToLoginBtn: "ورود", hintUser: "۳ تا ۳۲ نویسه: حروف انگلیسی، عدد، . _ -", hintPass: "حداقل ۶ نویسه. هرچه بلندتر، امن‌تر.", pwWeak: "ضعیف", pwOk: "خوب", pwStrong: "قوی", errUserEmpty: "نام کاربری را وارد کنید", errUserFormat: "۳ تا ۳۲ نویسه از حروف انگلیسی، عدد، . _ یا - استفاده کنید", errPassEmpty: "رمز عبور را وارد کنید", errPassShort: "حداقل ۶ نویسه وارد کنید", errMatch: "رمزها یکسان نیستند", errTaken: "این نام کاربری گرفته شده است. نام دیگری انتخاب کنید یا وارد شوید.", errBadCreds: "نام کاربری یا رمز عبور اشتباه است. تازه آمده‌اید؟ ثبت‌نام را بزنید.", errRate: "تلاش‌های زیاد. کمی صبر کنید و دوباره امتحان کنید.", showPw: "نمایش رمز عبور", hidePw: "پنهان کردن رمز", footCreated: "ساخته شده با", footBy: "توسط", authSubtitle: "خوش برگشتید", usernameLabel: "نام کاربری", usernamePlaceholder: "نام کاربری خود را وارد کنید",
    passwordLabel: "رمز عبور", passwordPlaceholder: "رمز عبور خود را وارد کنید", continueBtn: "ادامه", errFillFields: "لطفاً همه فیلدها را پر کنید",
    errAuthFailed: "احراز هویت ناموفق بود", errNetwork: "خطای شبکه. لطفاً دوباره تلاش کنید.", brandName: "System_AI", sessions: "نشست‌ها",
    newChat: "گفتگوی جدید", logout: "خروج", send: "ارسال", uploadImage: "بارگذاری تصویر", copy: "کپی", retry: "تلاش مجدد", delete: "حذف",
    emptyTitle: "در انتظار ورودی", emptyBody: "سیستم آماده است. عبارت خود را در پایین وارد کنید.", inputPlaceholder: "پیام خود را بنویسید... (Shift+Enter برای خط جدید)",
    languageLabel: "زبان", themeLabel: "پوسته", themeDark: "تیره", themeLight: "روشن", noSessions: "نشست فعالی وجود ندارد",
    confirmDeleteConv: "این نشست برای همیشه حذف شود؟", confirmRetry: "پرسش دوباره اجرا شود؟ پاسخ قبلی از بین می‌رود.",
    confirmDelete: "این پاسخ حذف و پرسش اصلی به ورودی بازگردانده شود؟", edit: "ویرایش", save: "ذخیره", cancel: "لغو", close: "بستن",
    memoryLabel: "حافظه هوش مصنوعی", manageMemory: "مدیریت حافظه", memoryManagerTitle: "مدیریت حافظه", memoryManagerSubtitle: "آنچه هوش مصنوعی درباره شما به خاطر می‌سپارد",
    autoMemoryLabel: "حافظه خودکار", memoryAddPlaceholder: "یک حافظه به‌صورت دستی اضافه کنید...", memoryEmpty: "هنوز حافظه‌ای ذخیره نشده است.",
    memoryDeleteConfirm: "این حافظه حذف شود؟", searchPlaceholder: "جستجوی گفتگوها...", searchNoResults: "گفتگوی مطابقی یافت نشد.",
    export: "خروجی", stopGenerating: "توقف تولید", continueGenerating: "ادامه تولید",
    dropImagesHere: "تصاویر را برای پیوست رها کنید",
    memorySearchPlaceholder: "جستجوی حافظه‌ها...", memorySortNewest: "جدیدترین", memorySortOldest: "قدیمی‌ترین",
    memorySortManual: "دستی اول", memorySortAuto: "خودکار اول", memorySortFavorite: "علاقه‌مندی‌ها اول",
    memorySelected: "انتخاب شده", memorySelectAll: "انتخاب همه", memoryDeleteSelected: "حذف انتخاب شده‌ها",
    memoryAdded: "حافظه اضافه شد", memoryUpdated: "حافظه به‌روزرسانی شد", memoryDeleted: "حافظه حذف شد",
    memoryRestored: "حافظه بازیابی شد", memoryDeletedCount: "حافظه حذف شد", memoryConfirmBulkDelete: "حافظه‌های انتخاب شده حذف شوند؟",
    memoryEmptySearch: "حافظه‌ای مطابق جستجوی شما یافت نشد", memoryEmptyState: "هوش مصنوعی هنوز حافظه‌ای از شما ندارد. شروع به چت کنید یا یک حافظه به‌صورت دستی اضافه کنید.",
    webSearchToggle: "جستجوی وب", searchingWeb: "در حال جستجوی وب", reconnecting: "در حال اتصال مجدد… تکمیل آخرین پاسخ",
  }
};

let currentLang = localStorage.getItem('language') || detectBrowserLanguage();

let currentConversationId = localStorage.getItem('currentConversationId') || null;

let conversationsCache = [];

let currentMessages = [];

let isGenerating = false;

let token = localStorage.getItem('token');

let username = localStorage.getItem('username');

let userNearBottom = true;

let isStreamingActive = false;

let jumpBottomBtn = null;

const attachmentObjectUrlCache = new Map();

let authMode = 'login', authBusy = false;

const USER_RE = /^[a-zA-Z0-9_.-]{3,32}$/;

const $a = (id) => document.getElementById(id);

const authForm = $a('authForm'), authConfirm = $a('authConfirm'), pwToggle = $a('pwToggle'), pwMeter = $a('pwMeter');

const fields = { user: [$a('fieldUser'), $a('hintUser'), authUsername], pass: [$a('fieldPass'), $a('hintPass'), authPassword], confirm: [$a('fieldConfirm'), $a('hintConfirm'), authConfirm] };

const touched = { user: false, pass: false, confirm: false };

const _applyTranslationsBase = applyTranslations;

const html = document.documentElement;

const storedTheme = localStorage.getItem('theme');

const themeDarkBtn = document.getElementById('themeDarkBtn');

const themeLightBtn = document.getElementById('themeLightBtn');

const settingsToggleBtn = document.getElementById('settingsToggleBtn');

const settingsMenu = document.getElementById('settingsMenu');

const settingsLogoutBtn = document.getElementById('settingsLogoutBtn');

const authLangToggleEl = document.getElementById('authLangToggle');

const settingsLangToggleEl = document.getElementById('settingsLangToggle');

const sidebar = document.getElementById('sidebar');

const sidebarToggle = document.getElementById('sidebarToggle');

const overlay = document.getElementById('overlay');

const messagesContainer = document.getElementById('messagesContainer');

const userInput = document.getElementById('userInput');

const sendBtn = document.getElementById('sendBtn');

const conversationListEl = document.getElementById('conversationList');

const newChatBtn = document.getElementById('newChatBtn');

const webSearchBtn = document.getElementById('webSearchBtn');

const webSearchToast = document.getElementById('webSearchToast');

const webSearchToastText = document.getElementById('webSearchToastText');

let webSearchEnabled = localStorage.getItem('webSearchEnabled') === 'true';

let webSearchToastTimer = null;

const uploadBtn = document.getElementById('uploadBtn');

const fileInput = document.getElementById('fileInput');

const imagePreviewContainer = document.getElementById('imagePreviewContainer');

let attachedImages = [];

const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp'];

const MAX_IMAGES_PER_MESSAGE_CLIENT = 6;

const MAX_IMAGE_BYTES_CLIENT = 5 * 1024 * 1024;

const dropOverlay = document.getElementById('dropOverlay');

let dragCounter = 0;

let activeAbortController = null;

let currentGenerationId = null;

let lastPartialReply = "";

let lastPartialAiIndex = null;

let lastPartialUserMessage = null;

let genControlsEl = null;

let reconnectAbortController = null;

const searchInput = document.getElementById('searchInput');

const searchClearBtn = document.getElementById('searchClearBtn');

const searchResultsPanel = document.getElementById('searchResultsPanel');

let searchDebounceTimer = null;

const memoryModal = document.getElementById('memoryModal');

const memoryList = document.getElementById('memoryList');

const autoMemoryToggle = document.getElementById('autoMemoryToggle');

const memoryAddInput = document.getElementById('memoryAddInput');

const openMemoryBtn = document.getElementById('openMemoryBtn');

const memorySearchInput = document.getElementById('memorySearchInput');

const memorySortSelect = document.getElementById('memorySortSelect');

const memoryCountBadge = document.getElementById('memoryCountBadge');

const memoryBulkBar = document.getElementById('memoryBulkBar');

const memoryBulkCount = document.getElementById('memoryBulkCount');

const memoryBulkSelectAll = document.getElementById('memoryBulkSelectAll');

const memoryBulkDelete = document.getElementById('memoryBulkDelete');

const memoryToast = document.getElementById('memoryToast');

const memoryToastText = document.getElementById('memoryToastText');

const memoryToastUndo = document.getElementById('memoryToastUndo');

let memoriesCache = [];

let memoryFavorites = JSON.parse(localStorage.getItem('memoryFavorites') || '{}');

let selectedMemoryIds = new Set();

let lastDeletedMemories = [];

let memoryUndoTimer = null;

const exportBtn = document.getElementById('exportBtn');

const exportMenu = document.getElementById('exportMenu');
