const CONSENT_COOKIE = 'swc_cookie_consent';
const ALARMS_COOKIE = 'swc_alarms';
const COOKIE_MAX_AGE_DAYS = 365;
const MAX_ALARMS = 20;

const clockEl = document.getElementById('clock');
const dateDisplayEl = document.getElementById('date-display');
const alarmDrawerEl = document.getElementById('alarm-drawer');
const toggleAlarmBtnEl = document.getElementById('toggle-alarm-btn');
const closeAlarmBtnEl = document.getElementById('close-alarm-btn');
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

const alarmListEl = document.getElementById('alarm-list');
const alarmEmptyEl = document.getElementById('alarm-empty');

const ringingOverlayEl = document.getElementById('alarm-ringing-overlay');
const ringingTimeEl = document.getElementById('ringing-time');
const ringingLabelEl = document.getElementById('ringing-label');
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
let lastCheckedSecondKey = '';
let audioCtx = null;
let alarmSoundInterval = null;
let isRinging = false;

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
	const beepOffsets = [0, 0.14, 0.28, 0.42];
	for (const offset of beepOffsets) {
		const osc = ctx.createOscillator();
		const gain = ctx.createGain();
		osc.type = 'square';
		osc.frequency.setValueAtTime(987.77, now + offset);

		gain.gain.setValueAtTime(0.0001, now + offset);
		gain.gain.exponentialRampToValueAtTime(0.18, now + offset + 0.01);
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
	alarmSoundInterval = setInterval(playBeepBurst, 1000);
}

function stopAlarmSound() {
	if (alarmSoundInterval !== null) {
		clearInterval(alarmSoundInterval);
		alarmSoundInterval = null;
	}
}

function triggerAlarm(alarm) {
	isRinging = true;
	const timeStr = `${pad2(alarm.hour)}:${pad2(alarm.minute)}:${pad2(alarm.second)}`;
	ringingTimeEl.textContent = timeStr;
	ringingLabelEl.textContent = alarm.label || 'アラーム';

	if (alarm.flash) {
		ringingOverlayEl.classList.add('strobe-active');
	} else {
		ringingOverlayEl.classList.remove('strobe-active');
	}

	ringingOverlayEl.classList.remove('hidden');

	if (alarm.sound) {
		startAlarmSound();
	} else {
		stopAlarmSound();
	}

	stopAlarmBtnEl.focus();
}

function stopRinging() {
	if (!isRinging) {
		return;
	}
	isRinging = false;
	stopAlarmSound();
	ringingOverlayEl.classList.remove('strobe-active');
	ringingOverlayEl.classList.add('hidden');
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
		cookieCurrentStatusEl.textContent = '現在の状態: Cookie規約に同意済み（アラーム機能 有効）';
		loadAlarmsFromCookie();
		renderAlarms();
	} else {
		stopRinging();
		alarms = [];
		deleteCookie(ALARMS_COOKIE);
		alarmPanelEl.classList.add('hidden');
		alarmLockedEl.classList.remove('hidden');

		if (status === 'declined') {
			cookieBannerEl.classList.add('hidden');
			cookieCurrentStatusEl.textContent = '現在の状態: 同意しない（アラーム機能 無効）';
		} else {
			cookieBannerEl.classList.remove('hidden');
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
	closeCookieModal();
	updateConsentUI();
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

function openAlarmDrawer() {
	alarmDrawerEl.classList.remove('hidden');
	toggleAlarmBtnEl.setAttribute('aria-expanded', 'true');
}

function closeAlarmDrawer() {
	alarmDrawerEl.classList.add('hidden');
	toggleAlarmBtnEl.setAttribute('aria-expanded', 'false');
}

toggleAlarmBtnEl.addEventListener('click', () => {
	if (alarmDrawerEl.classList.contains('hidden')) {
		openAlarmDrawer();
	} else {
		closeAlarmDrawer();
	}
});

closeAlarmBtnEl.addEventListener('click', closeAlarmDrawer);

alarmDrawerEl.addEventListener('click', (event) => {
	if (event.target === alarmDrawerEl) {
		closeAlarmDrawer();
	}
});

stopAlarmBtnEl.addEventListener('click', stopRinging);

bannerAcceptBtnEl.addEventListener('click', acceptConsent);
bannerDeclineBtnEl.addEventListener('click', declineConsent);
bannerPolicyBtnEl.addEventListener('click', openCookieModal);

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
		} else if (!alarmDrawerEl.classList.contains('hidden')) {
			closeAlarmDrawer();
		}
	}
});

// Initialize
setTimeInputsFromDate(new Date(Date.now() + 60 * 1000));
updateConsentUI();
updateClock();
setInterval(updateClock, 200);