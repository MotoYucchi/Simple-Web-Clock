const CONSENT_COOKIE = 'swc_cookie_consent';
const ALARMS_COOKIE = 'swc_alarms';
const SETTINGS_COOKIE = 'swc_settings';
const COOKIE_MAX_AGE_DAYS = 365;
const MAX_ALARMS = 20;

const DEFAULT_SETTINGS = {
	clockSize: 100,
	volume: 80,
	soundType: 'beep',
	strobeSpeed: 'normal',
	strobeTheme: 'neon-red',
	autoStopSec: 0,
	snoozeMin: 5,
	showDate: true
};

const clockEl = document.getElementById('clock');
const dateDisplayEl = document.getElementById('date-display');
const optionsModalEl = document.getElementById('options-modal');
const openOptionsBtnEl = document.getElementById('open-options-btn');
const closeOptionsBtnEl = document.getElementById('close-options-btn');
const closeOptionsFooterBtnEl = document.getElementById('close-options-footer-btn');
const cookieSetupBtnEl = document.getElementById('cookie-setup-btn');
const activeAlarmDotEl = document.getElementById('active-alarm-dot');
const alarmCountBadgeEl = document.getElementById('alarm-count-badge');
const alarmLockedEl = document.getElementById('alarm-locked');
const alarmPanelEl = document.getElementById('alarm-panel');

const alarmFormEl = document.getElementById('alarm-form');
const hourInputEl = document.getElementById('alarm-hour');
const minuteInputEl = document.getElementById('alarm-minute');
const secondInputEl = document.getElementById('alarm-second');
const labelInputEl = document.getElementById('alarm-label');
const soundCheckboxEl = document.getElementById('alarm-sound');
const flashCheckboxEl = document.getElementById('alarm-flash');
const formErrorEl = document.getElementById('form-error');
const setNowBtnEl = document.getElementById('set-now-btn');
const testAlarmBtnEl = document.getElementById('test-alarm-btn');

const toggleAdvancedBtnEl = document.getElementById('toggle-advanced-btn');
const advancedOptionsPanelEl = document.getElementById('advanced-options-panel');
const advClockSizeEl = document.getElementById('adv-clock-size');
const advClockSizeValueEl = document.getElementById('adv-clock-size-value');
const advVolumeEl = document.getElementById('adv-volume');
const advVolumeValueEl = document.getElementById('adv-volume-value');
const advSoundTypeEl = document.getElementById('adv-sound-type');
const advStrobeSpeedEl = document.getElementById('adv-strobe-speed');
const advStrobeThemeEl = document.getElementById('adv-strobe-theme');
const advAutoStopEl = document.getElementById('adv-auto-stop');
const advSnoozeMinEl = document.getElementById('adv-snooze-min');
const advShowDateEl = document.getElementById('adv-show-date');
const fullscreenBtnEl = document.getElementById('fullscreen-btn');

const alarmListEl = document.getElementById('alarm-list');
const alarmEmptyEl = document.getElementById('alarm-empty');

const ringingOverlayEl = document.getElementById('alarm-ringing-overlay');
const ringingTimeEl = document.getElementById('ringing-time');
const ringingLabelEl = document.getElementById('ringing-label');
const snoozeAlarmBtnEl = document.getElementById('snooze-alarm-btn');
const stopAlarmBtnEl = document.getElementById('stop-alarm-btn');

const cookieBannerEl = document.getElementById('cookie-banner');
const bannerAcceptBtnEl = document.getElementById('banner-accept-btn');
const bannerDeclineBtnEl = document.getElementById('banner-decline-btn');
const bannerPolicyBtnEl = document.getElementById('banner-policy-btn');

const cookieModalEl = document.getElementById('cookie-modal');
const modalCloseBtnEl = document.getElementById('modal-close-btn');
const modalAcceptBtnEl = document.getElementById('modal-accept-btn');
const modalDeclineBtnEl = document.getElementById('modal-decline-btn');
const cookieCurrentStatusEl = document.getElementById('cookie-current-status');

const openConsentBtnEl = document.getElementById('open-consent-btn');
const cookieSettingsBtnEl = document.getElementById('cookie-settings-btn');

let alarms = [];
let settings = { ...DEFAULT_SETTINGS };
let lastCheckedSecondKey = '';
let audioCtx = null;
let alarmSoundInterval = null;
let autoStopTimer = null;
let isRinging = false;
let currentRingingAlarm = null;

function pad2(num) {
	return String(num).padStart(2, '0');
}

function setCookie(name, value, days) {
	const maxAge = days * 24 * 60 * 60;
	document.cookie = `${name}=${encodeURIComponent(value)}; max-age=${maxAge}; path=/; SameSite=Lax`;
}

function getCookie(name) {
	const prefix = `${name}=`;
	const cookies = document.cookie ? document.cookie.split('; ') : [];
	for (const item of cookies) {
		if (item.startsWith(prefix)) {
			return decodeURIComponent(item.slice(prefix.length));
		}
	}
	return null;
}

function deleteCookie(name) {
	document.cookie = `${name}=; max-age=0; path=/; SameSite=Lax`;
}

function getConsentStatus() {
	return getCookie(CONSENT_COOKIE);
}

function isConsentAccepted() {
	return getConsentStatus() === 'accepted';
}

function ensureAudioContext() {
	const AudioContextClass = window.AudioContext || window.webkitAudioContext;
	if (!AudioContextClass) {
		return null;
	}
	if (!audioCtx) {
		audioCtx = new AudioContextClass();
	}
	if (audioCtx.state === 'suspended') {
		audioCtx.resume().catch(() => {});
	}
	return audioCtx;
}

function playBeepBurst() {
	const ctx = ensureAudioContext();
	if (!ctx) {
		return;
	}
	const now = ctx.currentTime;
	const maxGain = Math.max(0.02, Math.min(0.4, (settings.volume / 100) * 0.28));

	if (settings.soundType === 'alert') {
		const freqs = [1174.66, 1567.98, 1174.66, 1567.98];
		freqs.forEach((freq, idx) => {
			const start = now + idx * 0.14;
			const osc = ctx.createOscillator();
			const gain = ctx.createGain();
			osc.type = 'sawtooth';
			osc.frequency.setValueAtTime(freq, start);
			gain.gain.setValueAtTime(0.0001, start);
			gain.gain.exponentialRampToValueAtTime(maxGain, start + 0.01);
			gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.11);
			osc.connect(gain);
			gain.connect(ctx.destination);
			osc.start(start);
			osc.stop(start + 0.12);
		});
		return;
	}

	if (settings.soundType === 'chime') {
		const notes = [523.25, 659.25, 783.99];
		notes.forEach((freq, idx) => {
			const start = now + idx * 0.18;
			const osc = ctx.createOscillator();
			const gain = ctx.createGain();
			osc.type = 'sine';
			osc.frequency.setValueAtTime(freq, start);
			gain.gain.setValueAtTime(0.0001, start);
			gain.gain.exponentialRampToValueAtTime(maxGain, start + 0.02);
			gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
			osc.connect(gain);
			gain.connect(ctx.destination);
			osc.start(start);
			osc.stop(start + 0.36);
		});
		return;
	}

	// Default digital beep
	const beepOffsets = [0, 0.14, 0.28, 0.42];
	for (const offset of beepOffsets) {
		const osc = ctx.createOscillator();
		const gain = ctx.createGain();
		osc.type = 'square';
		osc.frequency.setValueAtTime(987.77, now + offset);

		gain.gain.setValueAtTime(0.0001, now + offset);
		gain.gain.exponentialRampToValueAtTime(maxGain, now + offset + 0.01);
		gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.1);

		osc.connect(gain);
		gain.connect(ctx.destination);

		osc.start(now + offset);
		osc.stop(now + offset + 0.11);
	}
}

function startAlarmSound() {
	stopAlarmSound();
	playBeepBurst();
	const intervalMs = settings.soundType === 'chime' ? 1400 : 1000;
	alarmSoundInterval = setInterval(playBeepBurst, intervalMs);
}

function stopAlarmSound() {
	if (alarmSoundInterval !== null) {
		clearInterval(alarmSoundInterval);
		alarmSoundInterval = null;
	}
}

function clearStrobeClasses() {
	ringingOverlayEl.classList.remove(
		'strobe-theme-neon-red',
		'strobe-theme-cyan',
		'strobe-theme-white'
	);
}

function triggerAlarm(alarm) {
	isRinging = true;
	currentRingingAlarm = alarm;

	if (autoStopTimer !== null) {
		clearTimeout(autoStopTimer);
		autoStopTimer = null;
	}

	const timeStr = `${pad2(alarm.hour)}:${pad2(alarm.minute)}:${pad2(alarm.second)}`;
	ringingTimeEl.textContent = timeStr;
	ringingLabelEl.textContent = alarm.label || 'アラーム';

	clearStrobeClasses();
	if (alarm.flash) {
		const durationMap = { fast: '0.18s', normal: '0.36s', slow: '0.70s' };
		ringingOverlayEl.style.setProperty('--strobe-duration', durationMap[settings.strobeSpeed] || '0.36s');
		ringingOverlayEl.classList.add(`strobe-theme-${settings.strobeTheme}`);
	}

	if (settings.snoozeMin > 0) {
		snoozeAlarmBtnEl.textContent = `スヌーズ (+${settings.snoozeMin}分)`;
		snoozeAlarmBtnEl.classList.remove('hidden');
	} else {
		snoozeAlarmBtnEl.classList.add('hidden');
	}

	ringingOverlayEl.classList.remove('hidden');

	if (alarm.sound) {
		startAlarmSound();
	} else {
		stopAlarmSound();
	}

	if (settings.autoStopSec > 0) {
		autoStopTimer = setTimeout(() => {
			stopRinging();
		}, settings.autoStopSec * 1000);
	}

	stopAlarmBtnEl.focus();
}

function stopRinging() {
	if (!isRinging) {
		return;
	}
	isRinging = false;
	currentRingingAlarm = null;
	if (autoStopTimer !== null) {
		clearTimeout(autoStopTimer);
		autoStopTimer = null;
	}
	stopAlarmSound();
	clearStrobeClasses();
	ringingOverlayEl.classList.add('hidden');
}

function snoozeCurrentAlarm() {
	if (!isRinging || !currentRingingAlarm || settings.snoozeMin <= 0) {
		stopRinging();
		return;
	}
	const baseLabel = currentRingingAlarm.label || 'アラーム';
	const snoozeSound = currentRingingAlarm.sound;
	const snoozeFlash = currentRingingAlarm.flash;
	const target = new Date(Date.now() + settings.snoozeMin * 60 * 1000);

	stopRinging();

	if (isConsentAccepted() && alarms.length < MAX_ALARMS) {
		alarms.push({
			id: `snooze-${Date.now()}`,
			hour: target.getHours(),
			minute: target.getMinutes(),
			second: target.getSeconds(),
			label: `${baseLabel} (スヌーズ)`.slice(0, 40),
			enabled: true,
			sound: snoozeSound,
			flash: snoozeFlash
		});
		saveAlarmsToCookie();
		renderAlarms();
	}
}

function saveSettingsToCookie() {
	if (!isConsentAccepted()) {
		return;
	}
	setCookie(SETTINGS_COOKIE, JSON.stringify(settings), COOKIE_MAX_AGE_DAYS);
}

function loadSettingsFromCookie() {
	if (!isConsentAccepted()) {
		settings = { ...DEFAULT_SETTINGS };
		applySettingsToUI();
		return;
	}
	const raw = getCookie(SETTINGS_COOKIE);
	if (!raw) {
		settings = { ...DEFAULT_SETTINGS };
		applySettingsToUI();
		return;
	}
	try {
		const parsed = JSON.parse(raw);
		settings = {
			clockSize: Number.isFinite(parsed.clockSize) ? Math.min(125, Math.max(50, parsed.clockSize)) : DEFAULT_SETTINGS.clockSize,
			volume: Number.isFinite(parsed.volume) ? Math.min(100, Math.max(10, parsed.volume)) : DEFAULT_SETTINGS.volume,
			soundType: ['beep', 'alert', 'chime'].includes(parsed.soundType) ? parsed.soundType : DEFAULT_SETTINGS.soundType,
			strobeSpeed: ['fast', 'normal', 'slow'].includes(parsed.strobeSpeed) ? parsed.strobeSpeed : DEFAULT_SETTINGS.strobeSpeed,
			strobeTheme: ['neon-red', 'cyan', 'white'].includes(parsed.strobeTheme) ? parsed.strobeTheme : DEFAULT_SETTINGS.strobeTheme,
			autoStopSec: [0, 30, 60, 180].includes(Number(parsed.autoStopSec)) ? Number(parsed.autoStopSec) : DEFAULT_SETTINGS.autoStopSec,
			snoozeMin: [0, 1, 3, 5, 10].includes(Number(parsed.snoozeMin)) ? Number(parsed.snoozeMin) : DEFAULT_SETTINGS.snoozeMin,
			showDate: typeof parsed.showDate === 'boolean' ? parsed.showDate : DEFAULT_SETTINGS.showDate
		};
	} catch {
		settings = { ...DEFAULT_SETTINGS };
	}
	applySettingsToUI();
}

function applySettingsToUI() {
	advClockSizeEl.value = String(settings.clockSize);
	advClockSizeValueEl.textContent = `${settings.clockSize}%`;
	document.documentElement.style.setProperty('--clock-scale', String(settings.clockSize / 100));

	advVolumeEl.value = String(settings.volume);
	advVolumeValueEl.textContent = `${settings.volume}%`;
	advSoundTypeEl.value = settings.soundType;
	advStrobeSpeedEl.value = settings.strobeSpeed;
	advStrobeThemeEl.value = settings.strobeTheme;
	advAutoStopEl.value = String(settings.autoStopSec);
	advSnoozeMinEl.value = String(settings.snoozeMin);
	advShowDateEl.checked = settings.showDate;

	if (settings.showDate) {
		dateDisplayEl.classList.remove('hidden');
	} else {
		dateDisplayEl.classList.add('hidden');
	}
}

function saveAlarmsToCookie() {
	if (!isConsentAccepted()) {
		return;
	}
	const compact = alarms.map((a) => ({
		i: a.id,
		h: a.hour,
		m: a.minute,
		s: a.second,
		l: a.label,
		e: a.enabled ? 1 : 0,
		a: a.sound ? 1 : 0,
		f: a.flash ? 1 : 0
	}));
	setCookie(ALARMS_COOKIE, JSON.stringify(compact), COOKIE_MAX_AGE_DAYS);
}

function loadAlarmsFromCookie() {
	if (!isConsentAccepted()) {
		alarms = [];
		return;
	}
	const raw = getCookie(ALARMS_COOKIE);
	if (!raw) {
		alarms = [];
		return;
	}
	try {
		const parsed = JSON.parse(raw);
		if (!Array.isArray(parsed)) {
			alarms = [];
			return;
		}
		alarms = parsed
			.filter((item) => item && Number.isInteger(item.h) && Number.isInteger(item.m) && Number.isInteger(item.s))
			.map((item) => ({
				id: String(item.i || `${Date.now()}-${Math.random()}`),
				hour: Math.min(23, Math.max(0, item.h)),
				minute: Math.min(59, Math.max(0, item.m)),
				second: Math.min(59, Math.max(0, item.s)),
				label: typeof item.l === 'string' ? item.l.slice(0, 40) : '',
				enabled: item.e !== 0,
				sound: item.a !== 0,
				flash: item.f !== 0
			}));
	} catch {
		alarms = [];
	}
}

function updateAlarmBadge() {
	const enabledCount = alarms.filter((a) => a.enabled).length;
	if (enabledCount > 0 && isConsentAccepted()) {
		activeAlarmDotEl.classList.remove('hidden');
		alarmCountBadgeEl.textContent = String(enabledCount);
		alarmCountBadgeEl.classList.remove('hidden');
	} else {
		activeAlarmDotEl.classList.add('hidden');
		alarmCountBadgeEl.classList.add('hidden');
	}
}

function renderAlarms() {
	alarmListEl.innerHTML = '';
	updateAlarmBadge();

	if (alarms.length === 0) {
		alarmEmptyEl.classList.remove('hidden');
		return;
	}
	alarmEmptyEl.classList.add('hidden');

	const sorted = [...alarms].sort((a, b) => {
		const secA = a.hour * 3600 + a.minute * 60 + a.second;
		const secB = b.hour * 3600 + b.minute * 60 + b.second;
		return secA - secB;
	});

	for (const alarm of sorted) {
		const li = document.createElement('li');
		li.className = `alarm-item${alarm.enabled ? '' : ' disabled'}`;

		const infoDiv = document.createElement('div');
		infoDiv.className = 'alarm-info';

		const timeDiv = document.createElement('div');
		timeDiv.className = 'alarm-time-text';
		timeDiv.textContent = `${pad2(alarm.hour)}:${pad2(alarm.minute)}:${pad2(alarm.second)}`;

		const metaDiv = document.createElement('div');
		metaDiv.className = 'alarm-meta';

		const labelSpan = document.createElement('span');
		labelSpan.className = 'alarm-label-text';
		labelSpan.textContent = alarm.label || 'アラーム';

		const badgesDiv = document.createElement('div');
		badgesDiv.className = 'alarm-badges';

		if (alarm.sound) {
			const soundBadge = document.createElement('span');
			soundBadge.className = 'badge';
			soundBadge.textContent = '音声';
			badgesDiv.appendChild(soundBadge);
		}
		if (alarm.flash) {
			const flashBadge = document.createElement('span');
			flashBadge.className = 'badge';
			flashBadge.textContent = 'ストロボ';
			badgesDiv.appendChild(flashBadge);
		}

		metaDiv.appendChild(labelSpan);
		metaDiv.appendChild(badgesDiv);
		infoDiv.appendChild(timeDiv);
		infoDiv.appendChild(metaDiv);

		const actionsDiv = document.createElement('div');
		actionsDiv.className = 'alarm-actions';

		const switchLabel = document.createElement('label');
		switchLabel.className = 'switch';
		switchLabel.setAttribute('aria-label', `${timeDiv.textContent} のアラームを切り替え`);

		const toggleInput = document.createElement('input');
		toggleInput.type = 'checkbox';
		toggleInput.checked = alarm.enabled;
		toggleInput.addEventListener('change', () => {
			ensureAudioContext();
			alarm.enabled = toggleInput.checked;
			saveAlarmsToCookie();
			renderAlarms();
		});

		const sliderSpan = document.createElement('span');
		sliderSpan.className = 'slider';

		switchLabel.appendChild(toggleInput);
		switchLabel.appendChild(sliderSpan);

		const deleteBtn = document.createElement('button');
		deleteBtn.type = 'button';
		deleteBtn.className = 'btn btn-ghost btn-xs';
		deleteBtn.textContent = '削除';
		deleteBtn.addEventListener('click', () => {
			alarms = alarms.filter((item) => item.id !== alarm.id);
			saveAlarmsToCookie();
			renderAlarms();
		});

		actionsDiv.appendChild(switchLabel);
		actionsDiv.appendChild(deleteBtn);

		li.appendChild(infoDiv);
		li.appendChild(actionsDiv);
		alarmListEl.appendChild(li);
	}
}

function updateConsentUI() {
	const status = getConsentStatus();

	if (status === 'accepted') {
		alarmLockedEl.classList.add('hidden');
		alarmPanelEl.classList.remove('hidden');
		cookieBannerEl.classList.add('hidden');
		cookieSetupBtnEl.classList.add('hidden');
		cookieCurrentStatusEl.textContent = '現在の状態: Cookie規約に同意済み（アラーム機能 有効）';
		loadSettingsFromCookie();
		loadAlarmsFromCookie();
		renderAlarms();
	} else {
		stopRinging();
		alarms = [];
		settings = { ...DEFAULT_SETTINGS };
		applySettingsToUI();
		deleteCookie(ALARMS_COOKIE);
		deleteCookie(SETTINGS_COOKIE);
		alarmPanelEl.classList.add('hidden');
		alarmLockedEl.classList.remove('hidden');

		if (status === 'declined') {
			cookieBannerEl.classList.add('hidden');
			cookieSetupBtnEl.classList.add('hidden');
			cookieCurrentStatusEl.textContent = '現在の状態: 同意しない（アラーム機能 無効）';
		} else {
			cookieBannerEl.classList.remove('hidden');
			cookieSetupBtnEl.classList.remove('hidden');
			cookieCurrentStatusEl.textContent = '現在の状態: 未選択（アラーム機能 無効）';
		}
		renderAlarms();
	}
}

function acceptConsent() {
	ensureAudioContext();
	setCookie(CONSENT_COOKIE, 'accepted', COOKIE_MAX_AGE_DAYS);
	closeCookieModal();
	updateConsentUI();
}

function declineConsent() {
	setCookie(CONSENT_COOKIE, 'declined', COOKIE_MAX_AGE_DAYS);
	deleteCookie(ALARMS_COOKIE);
	deleteCookie(SETTINGS_COOKIE);
	closeCookieModal();
	updateConsentUI();
}

function openOptionsModal() {
	optionsModalEl.classList.remove('hidden');
	openOptionsBtnEl.setAttribute('aria-expanded', 'true');
}

function closeOptionsModal() {
	optionsModalEl.classList.add('hidden');
	openOptionsBtnEl.setAttribute('aria-expanded', 'false');
}

function openCookieModal() {
	updateConsentUI();
	cookieModalEl.classList.remove('hidden');
}

function closeCookieModal() {
	cookieModalEl.classList.add('hidden');
}

function setTimeInputsFromDate(date) {
	hourInputEl.value = pad2(date.getHours());
	minuteInputEl.value = pad2(date.getMinutes());
	secondInputEl.value = pad2(date.getSeconds());
}

function normalizeTimeInput(inputEl, max) {
	const raw = inputEl.value.trim();
	if (raw === '') {
		inputEl.value = '00';
		return;
	}
	const num = Number.parseInt(raw, 10);
	if (Number.isNaN(num)) {
		inputEl.value = '00';
		return;
	}
	const clamped = Math.min(max, Math.max(0, num));
	inputEl.value = pad2(clamped);
}

function showFormError(message) {
	formErrorEl.textContent = message;
	formErrorEl.classList.remove('hidden');
}

function clearFormError() {
	formErrorEl.textContent = '';
	formErrorEl.classList.add('hidden');
}

function updateClock() {
	const now = new Date();
	const year = now.getFullYear();
	const month = pad2(now.getMonth() + 1);
	const day = pad2(now.getDate());
	const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
	const weekday = weekdays[now.getDay()];

	const hour = now.getHours();
	const minute = now.getMinutes();
	const second = now.getSeconds();

	dateDisplayEl.textContent = `${year}-${month}-${day} (${weekday})`;
	clockEl.textContent = `${pad2(hour)}:${pad2(minute)}:${pad2(second)}`;

	const secondKey = `${year}-${month}-${day} ${pad2(hour)}:${pad2(minute)}:${pad2(second)}`;
	if (secondKey === lastCheckedSecondKey) {
		return;
	}
	lastCheckedSecondKey = secondKey;

	if (!isConsentAccepted()) {
		return;
	}

	const matched = alarms.find(
		(alarm) =>
			alarm.enabled &&
			alarm.hour === hour &&
			alarm.minute === minute &&
			alarm.second === second
	);

	if (matched) {
		triggerAlarm(matched);
	}
}

hourInputEl.addEventListener('blur', () => normalizeTimeInput(hourInputEl, 23));
minuteInputEl.addEventListener('blur', () => normalizeTimeInput(minuteInputEl, 59));
secondInputEl.addEventListener('blur', () => normalizeTimeInput(secondInputEl, 59));

document.querySelectorAll('.quick-presets [data-offset]').forEach((btn) => {
	btn.addEventListener('click', () => {
		const offsetSec = Number.parseInt(btn.dataset.offset, 10);
		const target = new Date(Date.now() + offsetSec * 1000);
		setTimeInputsFromDate(target);
		clearFormError();
	});
});

setNowBtnEl.addEventListener('click', () => {
	setTimeInputsFromDate(new Date());
	clearFormError();
});

alarmFormEl.addEventListener('submit', (event) => {
	event.preventDefault();
	clearFormError();

	if (!isConsentAccepted()) {
		showFormError('アラーム機能を利用するにはCookie規約への同意が必要です。');
		return;
	}

	ensureAudioContext();

	const hour = Number.parseInt(hourInputEl.value, 10);
	const minute = Number.parseInt(minuteInputEl.value, 10);
	const second = Number.parseInt(secondInputEl.value, 10);

	if (
		Number.isNaN(hour) || hour < 0 || hour > 23 ||
		Number.isNaN(minute) || minute < 0 || minute > 59 ||
		Number.isNaN(second) || second < 0 || second > 59
	) {
		showFormError('時刻は 時(00〜23)・分(00〜59)・秒(00〜59) の範囲で入力してください。');
		return;
	}

	if (!soundCheckboxEl.checked && !flashCheckboxEl.checked) {
		showFormError('「音声アラーム」または「画面フラッシュ / ストロボ」のいずれかを有効にしてください。');
		return;
	}

	if (alarms.length >= MAX_ALARMS) {
		showFormError(`登録できるアラームは最大 ${MAX_ALARMS} 件までです。`);
		return;
	}

	const label = labelInputEl.value.trim();

	alarms.push({
		id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
		hour,
		minute,
		second,
		label,
		enabled: true,
		sound: soundCheckboxEl.checked,
		flash: flashCheckboxEl.checked
	});

	saveAlarmsToCookie();
	renderAlarms();
	labelInputEl.value = '';
});

testAlarmBtnEl.addEventListener('click', () => {
	if (!isConsentAccepted()) {
		return;
	}
	ensureAudioContext();
	const now = new Date();
	triggerAlarm({
		hour: now.getHours(),
		minute: now.getMinutes(),
		second: now.getSeconds(),
		label: labelInputEl.value.trim() || 'テスト鳴動',
		sound: soundCheckboxEl.checked,
		flash: flashCheckboxEl.checked
	});
});

// 高度なオプション Open/Close
toggleAdvancedBtnEl.addEventListener('click', () => {
	const isHidden = advancedOptionsPanelEl.classList.contains('hidden');
	if (isHidden) {
		advancedOptionsPanelEl.classList.remove('hidden');
		toggleAdvancedBtnEl.setAttribute('aria-expanded', 'true');
	} else {
		advancedOptionsPanelEl.classList.add('hidden');
		toggleAdvancedBtnEl.setAttribute('aria-expanded', 'false');
	}
});

function handleSettingChange() {
	settings = {
		clockSize: Number.parseInt(advClockSizeEl.value, 10) || DEFAULT_SETTINGS.clockSize,
		volume: Number.parseInt(advVolumeEl.value, 10) || DEFAULT_SETTINGS.volume,
		soundType: advSoundTypeEl.value,
		strobeSpeed: advStrobeSpeedEl.value,
		strobeTheme: advStrobeThemeEl.value,
		autoStopSec: Number.parseInt(advAutoStopEl.value, 10) || 0,
		snoozeMin: Number.parseInt(advSnoozeMinEl.value, 10) || 0,
		showDate: advShowDateEl.checked
	};
	applySettingsToUI();
	saveSettingsToCookie();
}

advClockSizeEl.addEventListener('input', handleSettingChange);
advVolumeEl.addEventListener('input', handleSettingChange);
advSoundTypeEl.addEventListener('change', handleSettingChange);
advStrobeSpeedEl.addEventListener('change', handleSettingChange);
advStrobeThemeEl.addEventListener('change', handleSettingChange);
advAutoStopEl.addEventListener('change', handleSettingChange);
advSnoozeMinEl.addEventListener('change', handleSettingChange);
advShowDateEl.addEventListener('change', handleSettingChange);

function updateFullscreenButtonLabel() {
	fullscreenBtnEl.textContent = document.fullscreenElement
		? '全画面を終了 (Exit Fullscreen)'
		: '全画面表示 (Fullscreen)';
}

fullscreenBtnEl.addEventListener('click', () => {
	if (!document.fullscreenElement) {
		document.documentElement.requestFullscreen().catch(() => {});
	} else {
		document.exitFullscreen().catch(() => {});
	}
});

document.addEventListener('fullscreenchange', updateFullscreenButtonLabel);

openOptionsBtnEl.addEventListener('click', openOptionsModal);
closeOptionsBtnEl.addEventListener('click', closeOptionsModal);
closeOptionsFooterBtnEl.addEventListener('click', closeOptionsModal);
optionsModalEl.addEventListener('click', (event) => {
	if (event.target === optionsModalEl) {
		closeOptionsModal();
	}
});

snoozeAlarmBtnEl.addEventListener('click', snoozeCurrentAlarm);
stopAlarmBtnEl.addEventListener('click', stopRinging);

bannerAcceptBtnEl.addEventListener('click', acceptConsent);
bannerDeclineBtnEl.addEventListener('click', declineConsent);
bannerPolicyBtnEl.addEventListener('click', openCookieModal);

cookieSetupBtnEl.addEventListener('click', openCookieModal);
openConsentBtnEl.addEventListener('click', openCookieModal);
cookieSettingsBtnEl.addEventListener('click', openCookieModal);
modalCloseBtnEl.addEventListener('click', closeCookieModal);
modalAcceptBtnEl.addEventListener('click', acceptConsent);
modalDeclineBtnEl.addEventListener('click', declineConsent);

cookieModalEl.addEventListener('click', (event) => {
	if (event.target === cookieModalEl) {
		closeCookieModal();
	}
});

document.addEventListener('keydown', (event) => {
	if (event.key === 'Escape') {
		if (isRinging) {
			stopRinging();
		} else if (!cookieModalEl.classList.contains('hidden')) {
			closeCookieModal();
		} else if (!optionsModalEl.classList.contains('hidden')) {
			closeOptionsModal();
		}
	}
});

// Initialize
setTimeInputsFromDate(new Date(Date.now() + 60 * 1000));
updateConsentUI();
updateClock();
setInterval(updateClock, 200);