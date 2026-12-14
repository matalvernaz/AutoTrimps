/* Add perk calc respec to Trimple/Atlantrimp map completion */
function atlantrimpRespecOverride() {
	if (typeof game.mapUnlocks.AncientTreasure.originalFire !== 'undefined') return;
	game.mapUnlocks.AncientTreasure.originalFire = game.mapUnlocks.AncientTreasure.fire;

	game.mapUnlocks.AncientTreasure.fire = function () {
		game.mapUnlocks.AncientTreasure.originalFire(...arguments);
		try {
			atlantrimpRespecMessage(true);
		} catch (e) {
			console.log('Loading respec function failed! ' + e, 'other');
		}
	};

	function setupChallengeAutoPortal(challengeName) {
		if (typeof game.challenges[challengeName].originalOnComplete !== 'function') {
			game.challenges[challengeName].originalOnComplete = game.challenges[challengeName].onComplete;
			game.challenges[challengeName].onComplete = function () {
				game.challenges[challengeName].originalOnComplete(...arguments);

				const portalSetting = getPageSetting(`${challengeName.toLowerCase()}AutoPortal`);
				if (!portalSetting) return;

				if (portalSetting === 1) autoPortalForce();
				if (portalSetting === 2) autoPortalForce(true);
			};
		}
	}

	setupChallengeAutoPortal('Frigid');
	setupChallengeAutoPortal('Mayhem');
	setupChallengeAutoPortal('Pandemonium');
	setupChallengeAutoPortal('Desolation');
}

/* On loading save */
if (typeof originalLoad !== 'function') {
	var originalLoad = load;
	load = function () {
		/* Before AT has finished loading, its loops would call modules that are not there yet, and the game must stay held until init. Init starts the loops. */
		if (atConfig.initialise.loaded) resetLoops();
		originalLoad(...arguments);
		try {
			loadAugustSettings();
			atlantrimpRespecOverride();
			resetVarsZone(true);
			_setButtonsPortal(false);
			setupAddonUser();
			updateAutoTrimpSettings(true);
			RTC_populateRunetrinketCounterInfo();
			updateHeirloomSwapElem();
			atData.autoPerks.displayGUI();
		} catch (e) {
			debug(`Load save failed: ${e}`, 'error');
		}
	};
}

/* On portal/game reset */
if (typeof originalresetGame !== 'function') {
	var originalresetGame = resetGame;
	resetGame = function () {
		const addonUser = game.global.addonUser;
		originalresetGame(...arguments);
		try {
			game.global.lastOnline = new Date().getTime();
			game.global.addonUser = addonUser;
			atlantrimpRespecOverride();
			_setButtonsPortal();
		} catch (e) {
			debug(`Load save failed: ${e}`, 'error');
		}
	};
}

/* Hacky way to allow the SA popup button to work within TW. */
if (typeof autoBattle.originalpopup !== 'function') {
	autoBattle.originalpopup = autoBattle.popup;
	autoBattle.popup = function () {
		const offlineMode = usingRealTimeOffline;
		usingRealTimeOffline = false;
		autoBattle.originalpopup(...arguments);
		usingRealTimeOffline = offlineMode;
	};
}

if (typeof game.options.menu.pauseGame.originalOnToggle !== 'function') {
	game.options.menu.pauseGame.originalOnToggle = game.options.menu.pauseGame.onToggle;
	game.options.menu.pauseGame.onToggle = function () {
		if (this.timeAtPause && mapSettings.mapType && mapSettings.mapType === 'Farm Time') {
			const value = game.global.universe === 2 ? 'valueU2' : 'value';
			const now = new Date().getTime();
			const dif = now - this.timeAtPause;
			game.global.addonUser.mapData.mapFarmSettings[value][mapSettings.settingIndex].timer += dif;
		}
		game.options.menu.pauseGame.originalOnToggle(...arguments);
	};
}

if (typeof originalstartFight !== 'function') {
	var originalstartFight = startFight;
	startFight = function () {
		if (!game.global.fighting && MODULES && MODULES.heirlooms && MODULES.heirlooms.breedHeirloom) {
			heirloomSwapping(true);
		}
		originalstartFight(...arguments);
	};
}

if (typeof originalNextWorld !== 'function') {
	var originalNextWorld = nextWorld;
	nextWorld = function () {
		originalNextWorld(...arguments);

		if (game.global.spireActive && !game.global.mapsActive && !game.global.preMapsActive) {
			farmingDecision();
			if (mapSettings.mapName !== '' && mapSettings.shouldRun && getPageSetting('autoMaps')) mapsClicked(true);
		}
	};
}

if (typeof Fluffy.originalisRewardActive !== 'function') {
	Fluffy.originalisRewardActive = Fluffy.isRewardActive;
	Fluffy.isRewardActive = function () {
		if (typeof trimpStats !== 'undefined' && typeof trimpStats.fluffyRewards !== 'undefined') {
			const fluffyLevel = Fluffy.getCurrentPrestige() + (masteryPurchased('fluffyAbility') ? 1 : 0) + Fluffy.currentLevel;

			if (trimpStats.fluffyRewards.universe !== game.global.universe || trimpStats.fluffyRewards.level !== fluffyLevel) {
				trimpStats.fluffyRewards = updateFluffyRewards();
			}

			if (typeof trimpStats.fluffyRewards[arguments[0]] !== 'undefined') {
				return trimpStats.fluffyRewards[arguments[0]];
			}
		}

		Fluffy.originalisRewardActive(...arguments);
	};
}

//Attach AT related buttons to the main TW UI.
//Will attach AutoMaps, AutoMaps Status, AutoTrimps Settings, AutoJobs, AutoStructure
if (typeof offlineProgress.originalStart !== 'function') {
	offlineProgress.originalStart = offlineProgress.start;
	offlineProgress.start = function () {
		/* Resume and every later part of a resumed warp leave the zone and portal clocks alone, so the push below must not run for them. */
		const skipClockPush = offlineProgress.atContinuing === true;
		offlineProgress.atContinuing = false;
		const trustWorthy = game.options.menu.offlineProgress.enabled;
		if (game.options.menu.offlineProgress.enabled === 1) game.options.menu.offlineProgress.enabled = 2;
		offlineProgress.originalStart(...arguments);
		/* AT started this warp, so the Hybrid grant for time past 24 hours was never paid: Stop Here can bank that time. */
		if (usingRealTimeOffline) offlineProgress.atWithheld = true;
		const atReady = typeof atConfig !== 'undefined' && atConfig.initialise && atConfig.initialise.loaded === true;
		if (atReady) {
			toggleCatchUpMode();
			_timeWarpSliderAdj();
		} else if (usingRealTimeOffline) {
			/* AT is still loading (a save imported in its first seconds). Hold the warp the way loadScriptsAT does; init restarts it under AT. */
			clearTimeout(offlineProgress.loop);
		}
		while (game.options.menu.offlineProgress.enabled !== trustWorthy) toggleSetting('offlineProgress');

		try {
			let offlineTime = (offlineProgress.totalOfflineTime / 1000 - 86400) * 1000;
			if (offlineTime > 0 && !skipClockPush) {
				const gameTime = getGameTime();
				offlineTime += 86400000;
				if (gameTime > game.global.zoneStarted + offlineTime) game.global.zoneStarted += offlineTime;
				if (gameTime > game.global.portalTime + offlineTime) game.global.portalTime += offlineTime;
			}
			if (atReady && typeof _setTimeWarpUI === 'function') _setTimeWarpUI();
		} catch (e) {
			console.log('Loading Time Warp failed ' + e, 'other');
		}
	};
}

/* Unplayed Time Warp time in milliseconds, which is what Stop Here banks: the rest of this part, the offline time past this part's 24 hours,
and the real time spent warping (AT warps that too). Each term is floored at 0, so a loop that ran past the end of the part never counts against the bank.
Real time spent paused is not counted, since the game never treats paused time as offline time. */
function _timeWarpRemainderMs(now = Date.now()) {
	const pause = game.options.menu.pauseGame;
	const wallEnd = pause.enabled && pause.timeAtPause > 0 ? Math.min(now, pause.timeAtPause) : now;
	const unplayedMs = Math.max(0, offlineProgress.progressMax - offlineProgress.ticksProcessed) * 100;
	const excessMs = Math.max(0, offlineProgress.totalOfflineTime - 86400000);
	const wallMs = offlineProgress.startTime > 0 ? Math.max(0, wallEnd - offlineProgress.startTime) : 0;
	return unplayedMs + excessMs + wallMs;
}

function _timeWarpFormat(seconds) {
	return offlineProgress.formatTime(Math.max(0, Math.floor(seconds)));
}

function _timeWarpAnnounce(text) {
	if (typeof usingScreenReader !== 'undefined' && usingScreenReader && typeof screenReaderAssert === 'function') screenReaderAssert(text);
}

function _timeWarpLog(text) {
	if (typeof clientLog === 'function') clientLog('tw', text);
}

/* The game would warp time carried in lastOnline back on load only when it is at least 5 minutes and offline progress is Hybrid or Time Warp Only
(checkOfflineProgress), and never for a paused save: load skips offline progress then, and unpausing resets lastOnline. Anything else is banked instead, or it would be lost. */
function _timeWarpCanCarryInLastOnline(remainderMs) {
	if (offlineProgress.atResumed === true) return false;
	if (game.options.menu.pauseGame.enabled) return false;
	if (remainderMs < 300000) return false;
	const setting = game.options.menu.offlineProgress.enabled;
	return setting === 1 || setting === 2;
}

/* Stop Here: end the warp now and keep everything not yet simulated in the bank, for Resume catch-up. */
function _timeWarpStopAndBank() {
	const now = Date.now();
	const unplayedTicks = Math.max(0, offlineProgress.progressMax - offlineProgress.ticksProcessed);
	const bankedSeconds = _timeWarpRemainderMs(now) / 1000;
	/* finish(true) skips the game's own end-of-warp Trustworthy grant and its clock change: this time is banked, not paid out. */
	offlineProgress.originalFinish(true);
	/* start() moved both clocks forward for every tick of this part and each tick moved them back. Undo it for the ticks that never ran,
	so the clocks read what a natural end of this part would leave. */
	game.global.zoneStarted -= unplayedTicks * 100;
	game.global.portalTime -= unplayedTicks * 100;
	/* The time is in the bank now, so the game is caught up to now. lastOnline can still hold the rewind that started this part (the game refreshes it
	about every 100 ms); left there, a save in that moment would carry the same time twice. */
	game.global.lastOnline = now;
	game.global.timeWarpBank = (game.global.timeWarpBank || 0) + bankedSeconds;
	_timeWarpAnnounce(`Time Warp stopped. ${_timeWarpFormat(bankedSeconds)} of catch-up banked, ${_timeWarpFormat(game.global.timeWarpBank)} in total. To run it, use the Resume catch-up button next to the AutoTrimps button.`);
	_timeWarpLog(`stop, banked ${Math.round(bankedSeconds)}s, bank ${Math.round(game.global.timeWarpBank)}s`);
	if (typeof _timeWarpUpdateResumeButton === 'function') _timeWarpUpdateResumeButton();
}

/* Starts the next part of a warp from `seconds` of time not yet simulated. AT's own chaining rewinds the clocks along with lastOnline (upstream behaviour, unchanged).
A resumed warp rewinds only lastOnline and the cooldown timers: Stop Here already left the clocks where a natural end would, so they must not move again. */
function _timeWarpContinue(seconds, resumed = false) {
	const keys = resumed ? ['lastSoldierSentAt', 'lastSkeletimp', 'lastBonePresimpt', 'lastChargeAt'] : ['portalTime', 'zoneStarted', 'lastSoldierSentAt', 'lastSkeletimp', 'lastBonePresimpt', 'lastChargeAt'];
	_adjustGlobalTimers(keys, -seconds * 1000);
	/* Set, not shifted: the game refreshes lastOnline only about every 100 ms, so it may still hold the rewind that started the part just finished. */
	game.global.lastOnline = Date.now() - seconds * 1000;
	offlineProgress.atContinuing = resumed;
	offlineProgress.atResumed = resumed;
	offlineProgress.start();
}

/* Starts a warp of `seconds` through _timeWarpContinue as one step that either happens or leaves no trace: if the warp is not running afterwards,
it is torn down and every value the attempt touched is put back. Returns '' on success, otherwise why it failed. */
function _timeWarpStartOrRollBack(seconds, resumed) {
	const global = game.global;
	const boosts = game.permaBoneBonuses.boosts;
	const before = {
		lastOnline: global.lastOnline,
		portalTime: global.portalTime,
		zoneStarted: global.zoneStarted,
		lastSoldierSentAt: global.lastSoldierSentAt,
		lastSkeletimp: global.lastSkeletimp,
		lastBonePresimpt: global.lastBonePresimpt,
		lastOfflineProgress: global.lastOfflineProgress,
		lastChargeAt: boosts.lastChargeAt,
		offlineSetting: game.options.menu.offlineProgress.enabled,
		atContinuing: offlineProgress.atContinuing,
		atResumed: offlineProgress.atResumed,
		atWithheld: offlineProgress.atWithheld
	};

	let failure = '';
	try {
		_timeWarpContinue(seconds, resumed);
		if (!(usingRealTimeOffline === true && offlineProgress.progressMax > 0)) failure = 'the warp did not start';
	} catch (e) {
		failure = String((e && e.message) || e) || 'unknown error';
	}
	if (!failure) return '';

	try {
		if (usingRealTimeOffline) offlineProgress.finish(true);
	} catch (e) {
		failure += '; teardown: ' + String((e && e.message) || e);
	}
	global.lastOnline = before.lastOnline;
	global.portalTime = before.portalTime;
	global.zoneStarted = before.zoneStarted;
	global.lastSoldierSentAt = before.lastSoldierSentAt;
	global.lastSkeletimp = before.lastSkeletimp;
	global.lastBonePresimpt = before.lastBonePresimpt;
	global.lastOfflineProgress = before.lastOfflineProgress;
	boosts.lastChargeAt = before.lastChargeAt;
	let guard = 0;
	while (game.options.menu.offlineProgress.enabled !== before.offlineSetting && guard++ < 8) toggleSetting('offlineProgress');
	offlineProgress.atContinuing = before.atContinuing;
	offlineProgress.atResumed = before.atResumed;
	offlineProgress.atWithheld = before.atWithheld;
	return failure;
}

/* Resume catch-up: run banked time as a new warp. Nothing leaves the bank until the warp is running; any failure puts every touched value back. */
function _timeWarpResume() {
	const bank = game.global.timeWarpBank || 0;
	let refusal = '';
	if (usingRealTimeOffline) refusal = 'Time Warp is already running.';
	else if (game.options.menu.pauseGame.enabled) refusal = 'The game is paused. Unpause it first.';
	else if (!(bank > 0)) refusal = 'There is no banked catch-up time.';
	else if (!game.global.lastOnline) refusal = 'The game has not finished loading.';
	else if (typeof game.global.lastOfflineProgress === 'number' && game.global.lastOfflineProgress > Date.now()) refusal = "The game's clock is ahead of real time, so it can't start safely.";
	else if (game.global.viewingUpgrades) refusal = 'Close the portal screen first.';
	if (refusal) {
		_timeWarpAnnounce(`Can't resume catch-up. ${refusal}`);
		return false;
	}

	const seconds = Math.min(bank, 86400 * 365);
	const global = game.global;
	const failure = _timeWarpStartOrRollBack(seconds, true);
	if (failure) {
		_timeWarpAnnounce("Couldn't start the catch-up. Nothing was taken from the bank.");
		_timeWarpLog(`resume failed: ${failure}`);
		if (typeof _timeWarpUpdateResumeButton === 'function') _timeWarpUpdateResumeButton();
		return false;
	}

	global.timeWarpBank = bank - seconds;
	try {
		if (typeof _setupTimeWarpAT === 'function') _setupTimeWarpAT();
		buildingsQueueReset();
	} catch (e) {
		console.log('Resume catch-up setup failed ' + e, 'other');
	}
	const rest = global.timeWarpBank > 0 ? ` ${_timeWarpFormat(global.timeWarpBank)} stays banked.` : '';
	_timeWarpAnnounce(`Resuming catch-up, ${_timeWarpFormat(seconds)}.${rest}`);
	_timeWarpLog(`resume ${Math.round(seconds)}s, bank left ${Math.round(global.timeWarpBank)}s`);
	if (typeof _timeWarpUpdateResumeButton === 'function') _timeWarpUpdateResumeButton();
	return true;
}

//Try to restart TW once it finishes to ensure we don't miss out on time spent running TW.
//A Stop Here press ends the warp and banks the rest instead of restarting it.
if (typeof offlineProgress.originalFinish !== 'function') {
	offlineProgress.originalFinish = offlineProgress.finish;
	offlineProgress.finish = function () {
		const { startTime, totalOfflineTime, maxTicks } = offlineProgress;
		const reset = !!arguments[0];
		const active = usingRealTimeOffline === true && startTime > 0;
		const completed = offlineProgress.ticksProcessed >= offlineProgress.progressMax;
		const paused = game.options.menu.pauseGame.enabled;
		const resumed = offlineProgress.atResumed === true;
		const withheld = offlineProgress.atWithheld === true;
		/* These flags belong to this warp; a chained part sets them again. */
		offlineProgress.atWithheld = false;
		offlineProgress.atResumed = false;
		offlineProgress.atContinuing = false;
		if (atConfig.timeWarp) atConfig.timeWarp.saveDue = false;

		if (game.options.menu.autoSave.enabled !== atConfig.autoSave) toggleSetting('autoSave');

		/* Loading a save, or a warp that is no longer running: finish it the game's own way, never chain. */
		if (reset || !active) {
			offlineProgress.originalFinish(...arguments);
			return;
		}

		/* Paused: never chain. A warp AT started banks what is left, whether Stop Here was pressed or the part ran out, so pausing loses nothing (a Resume has already left the bank). */
		if (paused) {
			if (withheld) _timeWarpStopAndBank();
			else offlineProgress.originalFinish(...arguments);
			return;
		}

		/* Stop Here, pressed before this part ran out. */
		if (!completed) {
			if (withheld) {
				_timeWarpStopAndBank();
				return;
			}
			/* The game started this warp before AT finished loading and its Hybrid grant still stands, so end it exactly as the game would. */
			offlineProgress.originalFinish(...arguments);
			_timeWarpAnnounce('Time Warp stopped.');
			_timeWarpLog('stop before AT loaded, game finish');
			return;
		}

		/* This part ran out on its own: keep catching up on whatever is left. */
		const currentTime = new Date().getTime();
		const fullTimeRun = Math.max(0, totalOfflineTime / 1000 - 86400) + Math.max(0, (currentTime - startTime) / 1000);
		const timeRun = Math.min(fullTimeRun, 86400 * 365); /* cap Time Warp time at 1 year */
		/* Anything past that year goes to the bank instead of being dropped. */
		const overflowSeconds = withheld ? fullTimeRun - timeRun : 0;

		offlineProgress.originalFinish(...arguments);

		try {
			if (timeRun > 30) {
				const offlineTime = offlineProgress.formatTime(Math.floor(Math.min(timeRun, maxTicks / 10)));
				const remainingTime = offlineProgress.formatTime(Math.floor(Math.max(0, timeRun)));
				const remainingText = remainingTime.includes('days') ? `You have ${remainingTime} left to run.` : `This is your last Time Warp loop.`;

				debug(`Running Time Warp again for ${offlineTime} to catchup on the time you missed whilst running it. ${remainingText}`, 'offline');
				if (overflowSeconds > 0) game.global.timeWarpBank = (game.global.timeWarpBank || 0) + overflowSeconds;
				const failure = _timeWarpStartOrRollBack(timeRun, resumed);
				if (failure) {
					/* The next part couldn't start (a clock jump, an error). Bank it rather than drop it; a game-started warp was already paid.
					The game is caught up to now, so lastOnline is now too (see _timeWarpStopAndBank). */
					game.global.lastOnline = Date.now();
					if (withheld) game.global.timeWarpBank = (game.global.timeWarpBank || 0) + timeRun;
					const bankedText = withheld ? ` ${_timeWarpFormat(timeRun + overflowSeconds)} of catch-up banked, ${_timeWarpFormat(game.global.timeWarpBank)} in total. To run it, use the Resume catch-up button next to the AutoTrimps button.` : '';
					_timeWarpAnnounce(`Time Warp couldn't start its next part.${bankedText}`);
					_timeWarpLog(`chain failed: ${failure}${withheld ? `, banked ${Math.round(timeRun)}s` : ''}`);
					if (typeof _timeWarpUpdateResumeButton === 'function') _timeWarpUpdateResumeButton();
					return;
				}
				if (typeof _setupTimeWarpAT === 'function') _setupTimeWarpAT();
				buildingsQueueReset();
				const overflowText = overflowSeconds > 0 ? ` ${_timeWarpFormat(overflowSeconds)} past a year went to the bank for Resume catch-up.` : '';
				_timeWarpAnnounce(`Time Warp: next part started, ${remainingTime} left. Press Stop Here to stop and bank the rest.${overflowText}`);
				_timeWarpLog(`chain, ${Math.round(timeRun)}s left${resumed ? ', resumed' : ''}${overflowSeconds > 0 ? `, banked ${Math.round(overflowSeconds)}s past a year` : ''}`);
			} else {
				if (game.options.menu.autoSave.enabled !== atConfig.autoSave) toggleSetting('autoSave');
				/* Caught up: lastOnline is now, not whatever rewind started this part (see _timeWarpStopAndBank). */
				game.global.lastOnline = Date.now();
				/* 30 seconds or less is left, too little to warp again. Any of it that is real offline time past this part's 24 hours goes to the bank;
				only the real time spent warping is let go, as before. A warp the game started has already paid that time as Hybrid's grant. */
				const unplayedOfflineSeconds = Math.max(0, totalOfflineTime / 1000 - 86400);
				if (withheld && unplayedOfflineSeconds > 0) {
					game.global.timeWarpBank = (game.global.timeWarpBank || 0) + unplayedOfflineSeconds;
					_timeWarpAnnounce(`Time Warp finished. ${_timeWarpFormat(unplayedOfflineSeconds)} of catch-up banked, ${_timeWarpFormat(game.global.timeWarpBank)} in total.`);
					_timeWarpLog(`finish, banked ${Math.round(unplayedOfflineSeconds)}s, bank ${Math.round(game.global.timeWarpBank)}s`);
					if (typeof _timeWarpUpdateResumeButton === 'function') _timeWarpUpdateResumeButton();
				}
			}
		} catch (e) {
			console.log('Failed to restart Time Warp to finish it off. ' + e, 'other');
		}
	};
}

/* Every save made during an AT warp stores exactly the state Stop Here would leave: the unplayed time in the bank, the clocks without the unplayed
ticks' pre-add, the repeat settings and autosave as they were before the warp, lastOnline at the save time, and the current cell's health capped.
_timeWarpSave and the download, when they carry the time in lastOnline instead, set atCarriesRemainder and get a plain save. */
if (typeof atData.originalSave !== 'function') {
	atData.originalSave = save;
	save = function () {
		const banking = usingRealTimeOffline === true && offlineProgress.atWithheld === true && offlineProgress.startTime > 0 && offlineProgress.atCarriesRemainder !== true;
		if (!banking) return atData.originalSave.apply(this, arguments);

		const global = game.global;
		const menu = game.options.menu;
		const now = Date.now();
		const unplayedTicks = Math.max(0, offlineProgress.progressMax - offlineProgress.ticksProcessed);
		const cell = global.gridArray ? global.gridArray[global.lastClearedCell + 1] : null;
		const live = {
			timeWarpBank: global.timeWarpBank,
			zoneStarted: global.zoneStarted,
			portalTime: global.portalTime,
			repeatMap: global.repeatMap,
			repeatUntil: menu.repeatUntil.enabled,
			exitTo: menu.exitTo.enabled,
			autoSave: menu.autoSave.enabled,
			lastOnline: global.lastOnline,
			cellHealth: cell ? cell.health : null
		};
		try {
			global.timeWarpBank = (global.timeWarpBank || 0) + _timeWarpRemainderMs(now) / 1000;
			global.zoneStarted -= unplayedTicks * 100;
			global.portalTime -= unplayedTicks * 100;
			global.repeatMap = offlineProgress.repeatSetting;
			menu.repeatUntil.enabled = offlineProgress.repeatUntil;
			menu.exitTo.enabled = offlineProgress.exitTo;
			menu.autoSave.enabled = atConfig.autoSave;
			global.lastOnline = now;
			if (cell && cell.health > cell.maxHealth) cell.health = cell.maxHealth;
			return atData.originalSave.apply(this, arguments);
		} finally {
			global.timeWarpBank = live.timeWarpBank;
			global.zoneStarted = live.zoneStarted;
			global.portalTime = live.portalTime;
			global.repeatMap = live.repeatMap;
			menu.repeatUntil.enabled = live.repeatUntil;
			menu.exitTo.enabled = live.exitTo;
			menu.autoSave.enabled = live.autoSave;
			global.lastOnline = live.lastOnline;
			if (cell) cell.health = live.cellHealth;
		}
	};
}

function timeWarpLoop(firstLoop = false) {
	const now = new Date().getTime();

	if (firstLoop) {
		atConfig.timeWarp.nextUpdate = Math.floor(offlineProgress.ticksProcessed / 1000) * 1000;
		atConfig.timeWarp.loopCount = offlineProgress.ticksProcessed;
		offlineProgress.lastLoop = now;
	}

	atConfig.timeWarp.loopCount += atConfig.timeWarp.loopTicks;

	if (atConfig.timeWarp.loopCount >= atConfig.timeWarp.nextUpdate) {
		offlineProgress.updateBar(atConfig.timeWarp.loopCount);
		atConfig.timeWarp.nextUpdate += 1000;
	}

	const keys = ['zoneStarted', 'portalTime', 'lastSoldierSentAt', 'lastSkeletimp'];
	for (let i = 0; i < atConfig.timeWarp.loopTicks; i++) {
		gameLoop(true);
		_adjustGlobalTimers(keys, -100);
		offlineProgress.ticksProcessed++;
	}

	const timeSpent = now - offlineProgress.lastLoop;

	if (timeSpent < 175) {
		atConfig.timeWarp.loopTicks += 5;
	} else if (timeSpent > 200 && atConfig.timeWarp.loopTicks > 50) {
		atConfig.timeWarp.loopTicks -= 5;
	}

	offlineProgress.lastLoop = now;
	let nextLoop = 0;
	if (game.global.timeWarpLimit !== -1 && atConfig.timeWarp.loopTicks !== game.global.timeWarpLimit * 2) {
		atConfig.timeWarp.loopTicks = game.global.timeWarpLimit * 2;
		nextLoop = 200 - timeSpent;
		if (nextLoop < 0) nextLoop = 0;
		else offlineProgress.lastLoop += nextLoop;
	}
	offlineProgress.loopTicks = atConfig.timeWarp.loopTicks;

	if (typeof steamCanvas !== 'undefined') steamCanvasContext.clearRect(0, 0, steamCanvas.width, steamCanvas.height);
	if (atConfig.timeWarp.loopCount < offlineProgress.progressMax && usingRealTimeOffline) {
		offlineProgress.loop = setTimeout(timeWarpLoop, nextLoop);
	} else {
		offlineProgress.finish();
	}
}

function buildingsQueueReset() {
	document.getElementById('queueItemsHere').innerHTML = '';

	for (let item in game.global.buildingsQueue) {
		addQueueItem(game.global.buildingsQueue[item]);
	}

	game.global.nextQueueId = game.global.buildingsQueue.length;
}

if (typeof originalrunMap !== 'function') {
	var originalrunMap = runMap;
	runMap = function () {
		const repeatCounter = mapSettings.mapBought === mapSettings.mapName && !MODULES.maps.fragmentFarming ? game.global.mapRunCounter : 0;
		const newMap = !game.global.mapsActive;
		originalrunMap(...arguments);

		if (!MODULES.maps.lastMapWeWereIn || MODULES.maps.lastMapWeWereIn.id !== game.global.currentMapId) {
			MODULES.maps.lastMapWeWereIn = getCurrentMapObject();
		}

		if (newMap && game.global.mapsActive && mapSettings.mapBought === mapSettings.mapName && game.global.mapStarted === getGameTime()) {
			const smithyFarming = mapSettings.mapName === 'Smithy Farm';
			const mapObject = MODULES.maps.lastMapWeWereIn;
			const mapSpecial = smithyFarming && typeof mapObject.bonus !== 'undefined' ? mapObject.bonus.slice(1) : '0';
			const index = smithyFarming ? ['sc', 'wc', 'mc'].indexOf(mapSpecial) : null;

			if (smithyFarming) MODULES.maps.mapRepeatsSmithy[index] = repeatCounter;
			else MODULES.maps.mapRepeats = repeatCounter;
			game.global.mapRunCounter = repeatCounter;
		}

		spireAssaultAcceptContract();
		const arrayCap = 12;
		mapSettings.levelData = new Array(arrayCap).fill(mapSettings.mapLevel);
	};
}

/* add misc functions onto the button to activate portals so that if a user wants to manually portal they can without losing the AT features. */
if (typeof originalActivateClicked !== 'function') {
	var originalActivateClicked = activateClicked;
	activateClicked = function () {
		const viewingUpgrades = game.global.viewingUpgrades;
		let magmiteText;
		if (!viewingUpgrades) {
			downloadSave(true);
			if (typeof Graphs !== 'undefined' && typeof Graphs.Push !== 'undefined' && typeof Graphs.Push.zoneData === 'function') Graphs.Push.zoneData();
			if (!MODULES.portal.dontPushData) pushSpreadsheetData();
			autoUpgradeHeirlooms();
			autoHeirlooms(true);

			magmiteText = autoMagmiteSpender(true);
			updateHeirloomSwapElem();
		}

		originalActivateClicked(...arguments);

		if (!viewingUpgrades) {
			resetVarsZone(true);
			_setButtonsPortal();
			setupAddonUser(true);
			_hideAutomationButtons();
		}

		if (magmiteText) debug(magmiteText, 'magmite');
	};
}

if (typeof originalActivatePortal !== 'function') {
	var originalActivatePortal = activatePortal;
	activatePortal = function () {
		const mutatorSetting = getPageSetting('presetSwapMutators', 2);
		let preset = 0;
		if (portalUniverse === 2) {
			const challenge = game.global.selectedChallenge;

			if (challenge === 'Daily' && getPageSetting('dailyMutatorPreset', portalUniverse) && _checkForPlaguedDaily()) preset = 6;
			else if (challenge === 'Desolation' && getPageSetting('desolationMutatorPreset', portalUniverse)) preset = 5;
			else if (challenge === 'Wither' && getPageSetting('witherMutatorPreset', portalUniverse)) preset = 4;
			else if (challengeSquaredMode || ['Mayhem', 'Pandemonium', 'Desolation'].includes(challenge)) preset = 3;
			else if (autoPortalChallenges('oneOff').slice(1).indexOf(game.global.selectedChallenge) > 0) preset = 3;
			else if (challenge === 'Daily') preset = 2;
			else preset = 1;

			if (!u2Mutations.respecOnPortal && mutatorSetting) {
				const mutatorObj = JSON.parse(localStorage.getItem('mutatorPresets'));

				if (mutatorObj[`Preset ${preset}`] && mutatorObj[`Preset ${preset}`].mutators.length > 0) {
					u2Mutations.toggleRespec();
				}
			}
		}

		originalActivatePortal(...arguments);

		if (u2Mutations.open && mutatorSetting) {
			_mutatorLoadPreset(`Preset ${preset}`);
			u2Mutations.closeTree();
		}
	};
}

if (typeof originalCheckAchieve !== 'function') {
	originalCheckAchieve = checkAchieve;
	checkAchieve = function () {
		if (arguments && arguments[0] === 'totalMaps') {
			const mapObj = getCurrentMapObject();
			mapObj.clears++;
		}
		originalCheckAchieve(...arguments);
	};
}

if (typeof originalFadeIn !== 'function') {
	originalFadeIn = fadeIn;
	fadeIn = function () {
		if (arguments[0] === 'pauseFight' && getPageSetting('displayHideAutoButtons').fight) return;
		originalFadeIn(...arguments);

		if (arguments[0] === 'metal' && getPageSetting('autoEggs')) easterEggClicked();
	};
}

//Check and update each patch!
function suicideTrimps() {
	//Throw this in so that if GS updates anything in there it won't cause AT to fuck with it till I can check it out
	//Check out mapsClicked(confirmed) && mapsSwitch(updateOnly, fromRecycle) patch notes for any changes to this section!
	if (game.global.stringVersion > '5.10.5') {
		mapsClicked();
		return;
	}

	if (game.resources.trimps.soldiers > 0) {
		game.global.soldierHealth = 0;
		game.stats.trimpsKilled.value += game.resources.trimps.soldiers;
		game.stats.battlesLost.value++;
		game.resources.trimps.soldiers = 0;
	}

	if (challengeActive('Berserk')) game.challenges.Berserk.trimpDied();
	if (challengeActive('Exterminate')) game.challenges.Exterminate.trimpDied();
	if (getPerkLevel('Frenzy')) game.portal.Frenzy.trimpDied();
	if (challengeActive('Storm')) {
		game.challenges.Storm.alpha = 0;
		game.challenges.Storm.drawStacks();
	}
	if (game.global.novaMutStacks > 0) u2Mutations.types.Nova.drawStacks();
	if (challengeActive('Smithless')) game.challenges.Smithless.drawStacks();

	game.global.titimpLeft = 0;
	game.global.fighting = false;
	game.global.switchToMaps = false;
	game.global.switchToWorld = false;
	game.global.mapsActive = false;
	updateGammaStacks(true);
	resetEmpowerStacks();
}

//Check and update each patch!
function untrustworthyTrimps(noTip, forceTime, negative) {
	if (!game.global.lastOnline) return;
	if (!forceTime) return;
	const dif = forceTime;

	const storageBought = [];
	const compatible = ['Farmer', 'Lumberjack', 'Miner', 'Dragimp', 'Explorer'];
	const storages = ['Barn', 'Shed', 'Forge'];
	for (let x = 0; x < compatible.length; x++) {
		const job = game.jobs[compatible[x]];
		const resName = job.increase;
		const resource = game.resources[resName];
		let amt = job.owned * job.modifier;
		amt += amt * getPerkLevel('Motivation') * game.portal.Motivation.modifier;
		if (getPerkLevel('Motivation_II') > 0) amt *= 1 + getPerkLevel('Motivation_II') * game.portal.Motivation_II.modifier;
		if (resName !== 'gems' && game.permaBoneBonuses.multitasking.owned > 0 && game.resources.trimps.owned >= game.resources.trimps.realMax()) amt *= 1 + game.permaBoneBonuses.multitasking.mult();
		if (job !== 'Explorer') {
			if (game.global.challengeActive === 'Alchemy') amt *= alchObj.getPotionEffect('Potion of Finding');
		}
		if (game.global.challengeActive === 'Frigid') amt *= game.challenges.Frigid.getShatteredMult();
		if (game.global.pandCompletions && job !== 'Explorer') amt *= game.challenges.Pandemonium.getTrimpMult();
		if (game.global.desoCompletions && job !== 'Explorer') amt *= game.challenges.Desolation.getTrimpMult();
		if (!game.portal.Observation.radLocked && game.global.universe === 2 && game.portal.Observation.trinkets > 0) amt *= game.portal.Observation.getMult();
		if (resName === 'food' || resName === 'wood' || resName === 'metal') {
			amt *= getParityBonus();
			if (autoBattle.oneTimers.Gathermate.owned && game.global.universe === 2) amt *= autoBattle.oneTimers.Gathermate.getMult();
		}
		if (Fluffy.isRewardActive('gatherer')) amt *= 2;

		if (getPerkLevel('Meditation') > 0 || (game.jobs.Magmamancer.owned > 0 && resName === 'metal')) {
			const medLevel = getPerkLevel('Meditation');
			const originalAmt = amt;
			//Find how many stacks of 10 minutes were already stacked before logging out
			const timeAtLastOnline = Math.floor((game.global.lastOnline - game.global.zoneStarted) / 600000);
			let toAlter;
			//Figure out what percentage of the total time offline one 10 minute chunk is. This will be used to modify amt to the proper amount in 10 minute chunks in order to mimic stacks
			let chunkPercent = 60000 / dif;
			//Start at 100% untouched
			let remaining = 100;
			//if a 10 minute chunk is larger than the time offline, no need to scale in chunks, skip to the end.
			let loops = 6;
			if (game.jobs.Magmamancer.owned && resName === 'metal') loops = 12;
			if (timeAtLastOnline < loops && chunkPercent < 100) {
				//Start from however many stacks were held before logging out. End at 5 stacks, the 6th will be all time remaining rather than chunks and handled at the end
				for (let z = timeAtLastOnline; z < loops; z++) {
					//If no full chunks left, let the final calculation handle it
					if (remaining < chunkPercent) break;
					//Remove a chunk from remaining, as it is about to be calculated
					remaining -= chunkPercent;
					//Check for z === 0 after removing chunkPercent, that way however much time was left before the first stack doesn't get calculated as having a stack
					if (z === 0) continue;
					//Find out exactly how much of amt needs to be modified to make up for this chunk
					toAlter = (originalAmt * chunkPercent) / 100;
					//Remove it from toAlter
					amt -= toAlter;
					//Modify and add back
					if (medLevel && z < 6) amt += toAlter * (1 + z * 0.01 * medLevel);
					//loops will only set to 72 if the current resource is metal and the player has Magmamancers
					if (loops === 12) amt += toAlter * game.jobs.Magmamancer.getBonusPercent(false, z);
				}
			}
			if (remaining) {
				//Check again how much needs to be altered
				toAlter = originalAmt * (remaining / 100);
				//Remove
				amt -= toAlter;
				//Modify and add back the final amount
				if (medLevel) amt += toAlter * (1 + game.portal.Meditation.getBonusPercent() * 0.01);
				if (loops === 12) amt += toAlter * game.jobs.Magmamancer.getBonusPercent();
			}
		}
		if (game.global.challengeActive === 'Decay' || game.global.challengeActive === 'Melt') {
			const challenge = game.challenges[game.global.challengeActive];
			amt *= 10;
			amt *= Math.pow(challenge.decayValue, challenge.stacks);
		}
		if (challengeActive('Meditate')) amt *= 1.25;
		if (challengeActive('Balance')) amt *= game.challenges.Balance.getGatherMult();
		if (game.global.challengeActive === 'Unbalance') amt *= game.challenges.Unbalance.getGatherMult();
		if (game.global.challengeActive === 'Archaeology' && resource !== 'fragments') amt *= game.challenges.Archaeology.getStatMult('science');
		if (game.global.challengeActive === 'Insanity' && resource !== 'fragments') amt *= game.challenges.Insanity.getLootMult();
		if (game.challenges.Nurture.boostsActive() && resource !== 'fragments') amt *= game.challenges.Nurture.getResourceBoost();
		if (game.global.challengeActive === 'Desolation' && resource !== 'fragments') amt *= game.challenges.Desolation.trimpResourceMult();
		if (game.global.challengeActive === 'Daily') {
			if (typeof game.global.dailyChallenge.famine !== 'undefined' && x < 4) {
				amt *= dailyModifiers.famine.getMult(game.global.dailyChallenge.famine.strength);
			}
			if (typeof game.global.dailyChallenge.dedication !== 'undefined') {
				amt *= dailyModifiers.dedication.getMult(game.global.dailyChallenge.dedication.strength);
			}
		}
		amt = calcHeirloomBonus('Staff', compatible[x] + 'Speed', amt);
		amt *= dif;
		if (x < 3) {
			let newMax = resource.max + resource.max * game.portal.Packrat.modifier * getPerkLevel('Packrat');
			newMax = calcHeirloomBonus('Shield', 'storageSize', newMax);
			const allowed = newMax - resource.owned;
			if (amt > allowed) {
				if (!game.global.autoStorage) {
					amt = allowed;
				} else {
					let storageBuilding = game.buildings[storages[x]];
					let count;
					for (count = 1; count < 300; count++) {
						amt -= storageBuilding.cost[resName]();
						storageBuilding.owned++;
						storageBuilding.purchased++;
						resource.max *= 2;
						newMax = resource.max + resource.max * game.portal.Packrat.modifier * getPerkLevel('Packrat');
						newMax = calcHeirloomBonus('Shield', 'storageSize', newMax);
						if (newMax > resource.owned + amt) break;
					}
					storageBought.push(count + ' ' + storages[x] + addAnS(count) + ', ');
				}
			}
		}
		if (amt > 0) {
			if (negative) amt = -amt;
			resource.owned += amt;
			if (resName === 'gems') game.stats.gemsCollected.value += amt;
		}
	}

	if (playerSpire.initialized && playerSpire.lootAvg.average) {
		const avg = playerSpire.getRsPs();
		if (!isNumberBad(avg)) {
			let rsCap = dif;
			if (rsCap > 604800) rsCap = 604800;
			let rsReward = rsCap * 0.75 * avg;
			if (negative) rsReward = -rsReward;
			playerSpire.runestones += rsReward;
		}
	}
}

function removeTrustworthyTrimps() {
	cancelTooltip();
	const dif = Math.floor(offlineProgress.totalOfflineTime / 100);
	const ticks = dif > offlineProgress.maxTicks ? offlineProgress.maxTicks : dif;
	const unusedTicks = dif - ticks;
	if (unusedTicks > 0) untrustworthyTrimps(false, unusedTicks / 10, true);
}

function saveToSteam(saveData) {
	if (typeof greenworks === 'undefined') return;
	greenworks.saveTextToFile('TrimpsSave.sav', saveData, cloudSaveCallback, cloudSaveErrorCallback);
}

function loadFromSteam() {
	if (typeof greenworks === 'undefined') return;
	greenworks.readTextFromFile('TrimpsSave.sav', loadFromSteamCallback, loadFromSteamErrorCallback);
}

function cloudSaveCallback(data) {}

//Overall more performance efficient to remove the textStrings from getPsString so copied it from the game and removed the textStrings.
function getPsValues() {
	const what = ['food', 'wood', 'metal', 'science', 'gems', 'fragments'];
	const resourcesObj = {
		food: { normal: 0, manual: 0 },
		wood: { normal: 0, manual: 0 },
		metal: { normal: 0, manual: 0 },
		science: { normal: 0, manual: 0 },
		gems: { normal: 0, manual: 0 },
		fragments: { normal: 0, manual: 0 }
	};

	const resOrder = ['food', 'wood', 'metal', 'science', 'gems', 'fragments'];
	const books = ['farming', 'lumber', 'miner', 'science'];
	const jobs = ['Farmer', 'Lumberjack', 'Miner', 'Scientist', 'Dragimp', 'Explorer'];

	const multitaskingMult = game.permaBoneBonuses.multitasking.owned > 0 && game.resources.trimps.owned >= game.resources.trimps.realMax() ? game.permaBoneBonuses.multitasking.mult() : 0;
	const parityMult = getParityBonus();
	const playerModifier = getPlayerModifier();

	let baseMult = 1;
	if (game.unlocks.impCount.Whipimp > 0) baseMult *= Math.pow(1.003, game.unlocks.impCount.Whipimp);
	if (getPerkLevel('Motivation') > 0) baseMult *= 1 + getPerkLevel('Motivation') * getPerkModifier('Motivation');

	const balanceChallenge = ['Balance', 'Unbalance'].find(challengeActive);
	if (balanceChallenge) baseMult *= game.challenges[balanceChallenge].getGatherMult();

	const decayChallenge = ['Decay', 'Melt'].find(challengeActive);
	if (decayChallenge) baseMult *= 10 * Math.pow(game.challenges[decayChallenge].decayValue, game.challenges[decayChallenge].stacks);

	if (game.global.universe === 1) {
		if (challengeActive('Meditate')) baseMult *= 1.25;
		if (getPerkLevel('Meditation') > 0) baseMult *= 1 + game.portal.Meditation.getBonusPercent() * 0.01;
		if (challengeActive('Toxicity')) baseMult *= 1 + (game.challenges.Toxicity.lootMult * game.challenges.Toxicity.stacks) / 100;
		if (challengeActive('Watch')) baseMult /= 2;
		if (challengeActive('Lead') && game.global.world % 2 === 1) baseMult *= 2;
		if (getPerkLevel('Motivation_II') > 0) baseMult *= 1 + getPerkLevel('Motivation_II') * getPerkModifier('Motivation_II');
		if (challengeActive('Frigid')) baseMult *= game.challenges.Frigid.getShatteredMult();
	}

	if (game.global.universe === 2) {
		if (challengeActive('Downsize')) baseMult *= 5;
		if (Fluffy.isRewardActive('gatherer')) baseMult *= 2;
		if (challengeActive('Insanity')) baseMult *= game.challenges.Insanity.getLootMult();
		if (game.portal.Observation.trinkets > 0) baseMult *= game.portal.Observation.getMult();
	}

	if (challengeActive('Daily')) {
		if (typeof game.global.dailyChallenge.dedication !== 'undefined') {
			baseMult *= dailyModifiers.dedication.getMult(game.global.dailyChallenge.dedication.strength);
		}
		if (typeof game.global.dailyChallenge.famine !== 'undefined' && what !== 'fragments' && what !== 'science') {
			baseMult *= dailyModifiers.famine.getMult(game.global.dailyChallenge.famine.strength);
		}
	}

	let noFragMult = 1;
	if (game.global.pandCompletions) noFragMult *= game.challenges.Pandemonium.getTrimpMult();
	if (game.global.desoCompletions) noFragMult *= game.challenges.Desolation.getTrimpMult();

	if (game.global.universe === 1) {
		if (getEmpowerment() === 'Wind') noFragMult *= 1 + game.empowerments.Wind.getCombatModifier();
	}

	if (game.global.universe === 2) {
		if (challengeActive('Archaeology')) noFragMult *= game.challenges.Archaeology.getStatMult('science');
		if (game.challenges.Nurture.boostsActive()) noFragMult *= game.challenges.Nurture.getResourceBoost();
		if (challengeActive('Desolation')) noFragMult *= game.challenges.Desolation.getTrimpMult();
	}

	for (const resource of what) {
		const index = resOrder.indexOf(resource);
		const job = game.jobs[jobs[index]];
		const book = game.upgrades[`Speed${books[index]}`];
		const mBook = game.upgrades['Mega' + books[index]];
		const base = resource === 'fragments' ? 0.4 : 0.5;

		let currentCalc = job.owned * base;
		currentCalc *= baseMult;
		if (resource !== 'fragments') currentCalc *= noFragMult;

		if (resource !== 'gems') currentCalc *= 1 + multitaskingMult;
		if (typeof book !== 'undefined' && book.done > 0) currentCalc *= Math.pow(1.25, book.done);
		if (typeof mBook !== 'undefined' && mBook.done > 0) currentCalc *= Math.pow(game.global.frugalDone ? 1.6 : 1.5, mBook.done);

		if (resource !== 'gems' && game.upgrades.Bounty.done > 0) currentCalc *= 2;
		if (resource === 'gems' && game.buildings.Tribute.owned > 0) currentCalc *= Math.pow(game.buildings.Tribute.increase.by, game.buildings.Tribute.owned);

		if (game.global.universe === 1) {
			if (['food', 'metal', 'wood'].includes(resource) && challengeActive('Size')) currentCalc *= 1.5;
			if (resource === 'metal' && game.jobs.Magmamancer.owned > 0) currentCalc *= game.jobs.Magmamancer.getBonusPercent();
		}

		if (game.global.universe === 2) {
			if (resource !== 'science' && resource !== 'fragments' && challengeActive('Alchemy')) currentCalc *= alchObj.getPotionEffect('Potion of Finding');
			if (resource === 'wood' && challengeActive('Hypothermia') && game.challenges.Hypothermia.bonfires > 0) currentCalc *= game.challenges.Hypothermia.getWoodMult(true);
			if (['food', 'metal', 'wood'].includes(resource) && autoBattle.oneTimers.Gathermate.owned) currentCalc *= autoBattle.oneTimers.Gathermate.getMult();
			if ((['food', 'wood'].includes(resource) && game.buildings.Antenna.owned >= 5) || (resource === 'metal' && game.buildings.Antenna.owned >= 15)) currentCalc *= game.jobs.Meteorologist.getExtraMult();
		}

		if (resource === 'fragments' && game.upgrades.Speedexplorer.done > 0) currentCalc *= Math.pow(4, game.upgrades.Speedexplorer.done);

		if (['food', 'metal', 'wood'].includes(resource) && parityMult > 1) currentCalc *= parityMult;
		const heirloomBonus = calcHeirloomBonus('Staff', `${jobs[index]}Speed`, 0, true);
		if (heirloomBonus > 0) currentCalc *= heirloomBonus / 100 + 1;

		resourcesObj[resource].normal = currentCalc;

		if (['food', 'metal', 'wood', 'science'].includes(resource)) {
			if (game.global.playerGathering === resource) {
				if ((masteryPurchased('turkimp2') || game.global.turkimpTimer > 0) && ['food', 'metal', 'wood'].includes(resource)) {
					const turkimpBonus = masteryPurchased('turkimp2') ? 2 : masteryPurchased('turkimp2') ? 1.75 : 1.5;
					currentCalc *= turkimpBonus;
				}
				currentCalc += playerModifier;
			}

			if (game.options.menu.useAverages.enabled) {
				const avg = getAvgLootSecond(resource);
				if (avg > 0.001) currentCalc += avg;
			}
		}

		resourcesObj[resource].manual = currentCalc;
	}

	return resourcesObj;
}

//Check and update each patch!
function simpleSeconds_AT(what, seconds, workerRatio = null) {
	if (typeof workerRatio === 'undefined' || workerRatio === null) return;

	const desiredRatios = workerRatio.split(',').map((ratio) => (ratio ? Number(ratio) : 0));
	const totalFraction = desiredRatios.reduce((a, b) => a + b, 0);

	const jobMap = {
		food: { jobName: 'Farmer', pos: 0 },
		wood: { jobName: 'Lumberjack', pos: 1 },
		metal: { jobName: 'Miner', pos: 2 },
		gems: { jobName: 'Dragimp' },
		fragments: { jobName: 'Explorer' },
		science: { jobName: 'Scientist', pos: 3 }
	};

	const { jobName, pos } = jobMap[what];

	let heirloom = !jobName
		? null
		: jobName === 'Miner' && challengeActive('Pandemonium') && getPageSetting('pandemoniumStaff') !== 'undefined'
			? 'pandemoniumStaff'
			: jobName === 'Farmer' && getPageSetting('heirloomStaffFood') !== 'undefined'
				? 'heirloomStaffFood'
				: jobName === 'Lumberjack' && getPageSetting('heirloomStaffWood') !== 'undefined'
					? 'heirloomStaffWood'
					: jobName === 'Miner' && getPageSetting('heirloomStaffMetal') !== 'undefined'
						? 'heirloomStaffMetal'
						: jobName === 'Scientist' && getPageSetting('heirloomStaffScience') !== 'undefined'
							? 'heirloomStaffScience'
							: getPageSetting('heirloomStaffMap') !== 'undefined'
								? 'heirloomStaffMap'
								: getPageSetting('heirloomStaffWorld') !== 'undefined'
									? 'heirloomStaffWorld'
									: null;

	if (game.global.StaffEquipped.name !== heirloom && heirloomSearch(heirloom) === undefined) heirloom = null;

	const job = game.jobs[jobName];
	const trimpworkers = noBreedChallenge() ? game.resources.trimps.owned : game.resources.trimps.realMax() / 2 - game.jobs.Explorer.owned - game.jobs.Meteorologist.owned - game.jobs.Worshipper.owned;
	const workers = workerRatio !== null ? Math.floor((trimpworkers * desiredRatios[pos]) / totalFraction) : mapSettings.mapName === 'Worshipper Farm' ? trimpworkers : job.owned;

	let amt = workers * job.modifier * seconds;

	amt += amt * getPerkLevel('Motivation') * game.portal.Motivation.modifier;
	if (what !== 'gems' && game.permaBoneBonuses.multitasking.owned > 0) amt *= 1 + game.permaBoneBonuses.multitasking.mult();

	const balanceChallenge = ['Balance', 'Unbalance'].find(challengeActive);
	if (balanceChallenge) amt *= game.challenges[balanceChallenge].getGatherMult();

	const decayChallenge = ['Decay', 'Melt'].find(challengeActive);
	if (decayChallenge) {
		amt *= 10;
		const stackStr = Math.pow(game.challenges[decayChallenge].decayValue, game.challenges[decayChallenge].stacks);
		amt *= stackStr;
	}

	if (game.global.universe === 1) {
		if (['food', 'metal', 'wood'].includes(what) && challengeActive('Size')) amt *= 1.5;
		if (challengeActive('Meditate')) amt *= 1.25;
		if (getPerkLevel('Meditation') > 0) amt *= 1 + game.portal.Meditation.getBonusPercent() * 0.01;
		if (challengeActive('Toxicity')) amt *= 1 + (game.challenges.Toxicity.lootMult * game.challenges.Toxicity.stacks) / 100;
		if (challengeActive('Watch')) amt /= 2;
		if (challengeActive('Lead') && game.global.world % 2 === 1) amt *= 2;
		if (getPerkLevel('Motivation_II') > 0) amt *= 1 + getPerkLevel('Motivation_II') * getPerkModifier('Motivation_II');
		if (what === 'metal' && game.jobs.Magmamancer.owned > 0) amt *= game.jobs.Magmamancer.getBonusPercent();
		if (challengeActive('Frigid')) amt *= game.challenges.Frigid.getShatteredMult();
		if (getEmpowerment() === 'Wind') amt *= 1 + game.empowerments.Wind.getCombatModifier();
	}

	if (game.global.universe === 2) {
		if (challengeActive('Downsize')) amt *= 5;
		if (Fluffy.isRewardActive('gatherer')) amt *= 2;
		if ((['food', 'wood'].includes(what) && game.buildings.Antenna.owned >= 5) || (what === 'metal' && game.buildings.Antenna.owned >= 15)) amt *= game.jobs.Meteorologist.getExtraMult();
		if (game.challenges.Nurture.boostsActive()) amt *= game.challenges.Nurture.getResourceBoost();
		if (game.portal.Observation.trinkets > 0) amt *= game.portal.Observation.getMult();
		if (what !== 'science' && what !== 'fragments' && challengeActive('Alchemy')) amt *= alchObj.getPotionEffect('Potion of Finding');
		if (what === 'wood' && challengeActive('Hypothermia') && game.challenges.Hypothermia.bonfires > 0) amt *= game.challenges.Hypothermia.getWoodMult();
		if (challengeActive('Desolation') && what !== 'fragments') amt *= game.challenges.Desolation.trimpResourceMult();
	}

	if (['food', 'metal', 'wood'].includes(what)) {
		if (workerRatio) amt *= calculateParityBonus_AT(desiredRatios, heirloomSearch(heirloom));
		else amt *= getParityBonus();
		if (autoBattle.oneTimers.Gathermate.owned && game.global.universe === 2) amt *= autoBattle.oneTimers.Gathermate.getMult();
	}

	if (game.global.pandCompletions && what !== 'fragments') amt *= game.challenges.Pandemonium.getTrimpMult();
	if (game.global.desoCompletions && what !== 'fragments') amt *= game.challenges.Desolation.getTrimpMult();

	if (challengeActive('Daily')) {
		if (typeof game.global.dailyChallenge.famine !== 'undefined' && what !== 'fragments' && what !== 'science') amt *= dailyModifiers.famine.getMult(game.global.dailyChallenge.famine.strength);
		if (typeof game.global.dailyChallenge.dedication !== 'undefined') amt *= dailyModifiers.dedication.getMult(game.global.dailyChallenge.dedication.strength);
	}

	const calcHeirloomBonusFunc = heirloom ? calcHeirloomBonus_AT : calcHeirloomBonus;
	amt = calcHeirloomBonusFunc('Staff', `${jobName}Speed`, amt, false, heirloom);

	if ((masteryPurchased('turkimp2') || game.global.turkimpTimer > 0) && ['food', 'metal', 'wood'].includes(what)) {
		amt *= masteryPurchased('turkimp2') ? 2 : 1.5;
		amt += getPlayerModifier() * seconds;
	}
	return amt;
}

//Check and update each patch!
function scaleToCurrentMap_AT(amt, ignoreBonuses, ignoreScry, map) {
	map = map ? game.global.world + map : game.global.mapsActive ? getCurrentMapObject().level : challengeActive('Pandemonium') ? game.global.world - 1 : game.global.world;
	let compare = game.global.world;

	if (map > compare) {
		amt *= Math.pow(1.1, map - compare);
	} else {
		if (masteryPurchased('mapLoot')) compare--;
		if (map < compare) {
			amt *= Math.pow(0.8, compare - map);
		}
	}

	if (ignoreBonuses) return amt;

	const goldenMaps = game.singleRunBonuses.goldMaps.owned ? 1 : 0;
	const mapLoot = (game.global.farmlandsUnlocked ? 2.6 : game.global.decayDone ? 1.85 : 1.6) + goldenMaps;
	amt = Math.round(amt * mapLoot);
	amt = scaleLootBonuses(amt, ignoreScry);
	return amt;
}

//Check and update each patch!
function calculateParityBonus_AT(workerRatio, heirloom) {
	if (!game.global.StaffEquipped || game.global.StaffEquipped.rarity < 10) return 1;

	const allowed = ['Farmer', 'Lumberjack', 'Miner'];
	let totalWorkers = 0;
	let numWorkers = [];

	if (!workerRatio) {
		numWorkers = allowed.map((job) => game.jobs[job].owned);
		totalWorkers = numWorkers.reduce((a, b) => a + b, 0);
	} else {
		const freeWorkers = Math.ceil(Math.min(game.resources.trimps.realMax() / 2), game.resources.trimps.owned) - (game.resources.trimps.employed - game.jobs.Explorer.owned - game.jobs.Meteorologist.owned - game.jobs.Worshipper.owned);
		const workerRatios = workerRatio;
		const ratio = workerRatios.reduce((a, b) => a + b, 0);
		const freeWorkerDivided = Math.max(1, freeWorkers / ratio);

		numWorkers = workerRatios.map((workerRatio) => freeWorkerDivided * workerRatio);
		totalWorkers = numWorkers.reduce((a, b) => a + b, 0);
	}

	const resourcePop = Math.log(totalWorkers) / Math.log(3);
	const largestWorker = Math.log(Math.max(...numWorkers)) / Math.log(3);
	const spreadFactor = resourcePop - largestWorker;
	const preLoomBonus = spreadFactor * spreadFactor;
	const finalWithParity = (1 + preLoomBonus) * getHazardParityMult(heirloom);
	return finalWithParity;
}

//Check and update each patch!
function calculateMaxAfford_AT(itemObj, isBuilding, isEquipment, isJob, forceMax, forceRatio, resources) {
	if (!itemObj.cost) return 1;
	let mostAfford = -1;
	if (Number.isInteger(forceMax)) forceMax = forceMax;
	forceMax = Number.isInteger(forceMax) ? forceMax : false;
	let currentOwned = itemObj.purchased ? itemObj.purchased : itemObj.level ? itemObj.level : itemObj.done ? itemObj.done : itemObj.owned;
	const costMult = isEquipment ? getEquipPriceMult() : isBuilding && getPerkLevel('Resourceful') ? getResourcefulMult() : 1;
	const runningHypo = challengeActive('Hypothermia');
	const hypoWoodCost = runningHypo && hypothermiaEndZone() - 1 > game.global.world ? hypothermiaBonfireCost() : 0;
	if (!currentOwned) currentOwned = 0;
	if (isJob && game.global.firing && !forceRatio) return Math.floor(currentOwned * game.global.maxSplit);

	const costArray = itemObj.cost.resources ? itemObj.cost.resources : itemObj.cost;
	for (let item in costArray) {
		let price = costArray[item];
		let toBuy;
		const resource = game.resources[item];
		let resourcesAvailable = !resources ? resource.owned : resources;
		if (item === 'wood' && runningHypo) resourcesAvailable -= hypoWoodCost;
		if (resourcesAvailable < 0) resourcesAvailable = 0;
		if (game.global.maxSplit !== 1 && !forceMax && !forceRatio) resourcesAvailable = Math.floor(resourcesAvailable * game.global.maxSplit);
		else if (forceRatio) resourcesAvailable = Math.floor(resourcesAvailable * forceRatio);

		if (item === 'fragments' && game.global.universe === 2) {
			const buildingSetting = getPageSetting('buildingSettingsArray');
			if (buildingSetting.SafeGateway) {
				const { enabled, zone, mapLevel, mapCount } = buildingSetting.SafeGateway;

				resourcesAvailable = zone !== 0 && game.global.world >= zone ? resourcesAvailable : enabled && resourcesAvailable > resource.owned - mapCost(mapLevel, 'lmc') * mapCount ? resource.owned - mapCost(10, 'lmc') * mapCount : resourcesAvailable;
				if (resourcesAvailable <= 0) resourcesAvailable = resource.owned * 0.001;
			}
		}

		if (!resource || typeof resourcesAvailable === 'undefined') {
			console.log(`resource ${item} not found`);
			return 1;
		}

		if (typeof price[1] !== 'undefined') {
			let start = price[0];
			if (isEquipment) start = Math.ceil(start * costMult);
			if (isBuilding) start = start * costMult;
			toBuy = Math.floor(log10((resourcesAvailable / (start * Math.pow(price[1], currentOwned))) * (price[1] - 1) + 1) / log10(price[1]));
		} else if (typeof price === 'function') {
			return 1;
		} else {
			if (isBuilding) price = Math.ceil(price * costMult);
			toBuy = Math.floor(resourcesAvailable / price);
		}

		if (mostAfford === -1 || mostAfford > toBuy) mostAfford = toBuy;
	}

	if (forceRatio && (mostAfford <= 0 || isNaN(mostAfford))) return 0;
	if (mostAfford <= 0) return 1;
	if (forceMax !== false && mostAfford > forceMax) return forceMax;
	if (isJob && itemObj.max && itemObj.owned + mostAfford > itemObj.max) return itemObj.max - itemObj.owned;
	return mostAfford;
}

//AT versions for heirloom bonuses.
//Check and update each patch!
function getHeirloomBonus_AT(type, modName, customShield) {
	if (!customShield && (!game.heirlooms[type] || !game.heirlooms[type][modName])) return 0;
	let bonus;

	const modMapping = {
		metalDrop: 'allMetal',
		MinerSpeed: 'allMetal',
		woodDrop: 'allWood',
		LumberjackSpeed: 'allWood',
		foodDrop: 'allFood',
		FarmerSpeed: 'allFood'
	};

	if (customShield && modMapping.hasOwnProperty(modName) && heirloomSearch(customShield, type).rarity >= 12) {
		modName = modMapping[modName];
	}

	/* override bonus if needed with gammaBurst otherwise check customShield and lastly use the game heirloom bonus. */
	if (customShield) bonus = heirloomModSearch(customShield, modName);
	else if (modName === 'gammaBurst') bonus = game.global.gammaMult / 100;
	else bonus = game.heirlooms[type][modName].currentBonus;
	if (bonus === undefined) return 0;

	if (challengeActive('Daily') && typeof game.global.dailyChallenge.heirlost !== 'undefined') {
		if (modName !== 'FluffyExp' && modName !== 'VoidMaps') bonus *= dailyModifiers.heirlost.getMult(game.global.dailyChallenge.heirlost.strength);
	}
	return scaleHeirloomModUniverse(type, modName, bonus);
}

function calcHeirloomBonus_AT(type, modName, number, getValueOnly, customShield) {
	let mod = getHeirloomBonus_AT(type, modName, customShield);
	if (getValueOnly) return mod;
	if (!mod || mod <= 0) return number;
	return number * (mod / 100 + 1);
}

function getPlayerDoubleCritChance_AT(customShield) {
	const heirloomValue = getHeirloomBonus_AT('Shield', 'doubleCrit', customShield);
	let amt = heirloomValue / 100;
	if (Fluffy.isRewardActive('doubleCrit')) amt += 0.2;
	return amt;
}

function getPlayerCritChance_AT(customShield) {
	//returns decimal: 1 = 100%
	if (challengeActive('Frigid') && game.challenges.Frigid.warmth <= 0) return 0;
	if (challengeActive('Duel')) return game.challenges.Duel.enemyStacks / 100;
	const heirloomValue = getHeirloomBonus_AT('Shield', 'critChance', customShield);

	let critChance = 0;
	critChance += game.portal.Relentlessness.modifier * getPerkLevel('Relentlessness');
	critChance += heirloomValue / 100;
	if (masteryPurchased('crit') && heirloomValue) critChance += heirloomValue * 0.005;
	if (Fluffy.isRewardActive('critChance')) critChance += 0.5 * Fluffy.isRewardActive('critChance');
	if (game.challenges.Nurture.boostsActive() && game.challenges.Nurture.getLevel() >= 5) critChance += 0.35;
	if (game.global.universe === 2 && u2Mutations.tree.CritChance.purchased) critChance += 0.25;
	if (challengeActive('Daily')) {
		if (typeof game.global.dailyChallenge.trimpCritChanceUp !== 'undefined') critChance += dailyModifiers.trimpCritChanceUp.getMult(game.global.dailyChallenge.trimpCritChanceUp.strength);
		if (typeof game.global.dailyChallenge.trimpCritChanceDown !== 'undefined') critChance -= dailyModifiers.trimpCritChanceDown.getMult(game.global.dailyChallenge.trimpCritChanceDown.strength);
		if (Fluffy.isRewardActive('SADailies')) critChance += Fluffy.rewardConfig.SADailies.critChance();
	}

	critChance += u2SpireBonuses.critChance();
	if (critChance > 9) critChance = 9;
	return critChance;
}

function getPlayerCritDamageMult_AT(customShield) {
	const relentLevel = getPerkLevel('Relentlessness');
	const heirloomValue = getHeirloomBonus_AT('Shield', 'critDamage', customShield);
	let critMult = game.portal.Relentlessness.otherModifier * relentLevel + heirloomValue / 100 + 1;
	critMult += getPerkLevel('Criticality') * game.portal.Criticality.modifier;
	if (relentLevel > 0) critMult += 1;
	if (game.challenges.Nurture.boostsActive() && game.challenges.Nurture.getLevel() >= 5) critMult += 0.5;
	critMult += alchObj.getPotionEffect('Elixir of Accuracy');
	return critMult;
}

function getPlayerEqualityMult_AT(customShield) {
	let modifier = game.portal.Equality.modifier;
	let tempModifier = 1 - modifier;
	const heirloomValue = getHeirloomBonus_AT('Shield', 'inequality', customShield);
	tempModifier *= heirloomValue / 100;
	modifier += tempModifier;
	return modifier;
}

function getEnergyShieldMult_AT(mapType, noHeirloom) {
	if (game.global.universe !== 2) return 0;
	let total = 0;
	if (game.upgrades.Prismatic.done) total += 0.5; //Prismatic: Drops Z2
	if (game.upgrades.Prismalicious.done) total += 0.5; //Prismalicious: Drops from Prismatic Palace at Z20
	if (getPerkLevel('Prismal') > 0) total += getPerkLevel('Prismal') * game.portal.Prismal.modifier; //Prismal perk, total possible is 100%
	total += Fluffy.isRewardActive('prism') * 0.25; //Fluffy Prism reward, 25% each, total of 25% available
	if (challengeActive('Bublé')) total += 2.5; //Bublé challenge - 100%
	if (autoBattle.oneTimers.Suprism.owned) total += autoBattle.oneTimers.Suprism.getMult(); //SpireAssault - 3% per level

	if (!noHeirloom) {
		const heirloomValue = getHeirloomBonus_AT('Shield', 'prismatic', heirloomShieldToEquip(mapType));
		if (heirloomValue > 0) total += heirloomValue / 100;
	}
	return total;
}

function getHazardGammaBonus_AT(heirloom) {
	if (!heirloom) heirloom = game.global.ShieldEquipped;
	if (!heirloom || heirloom.rarity < 10) return 0;
	const spent = getTotalHeirloomRefundValue(heirloom, true) + 1e6;
	const mult = heirloom.rarity === 11 ? 10000 : 4000;
	const bonus = log10(spent) * mult;
	return bonus;
}

function recycleMap(map, fromMass, killVoid, noRefund) {
	if (typeof map === 'undefined' || map == -1) {
		if (game.global.lookingAtMap === '') return;
		map = getMapIndex(game.global.lookingAtMap);
	}
	if (map === null) return;
	var mapObj = game.global.mapsOwnedArray[map];
	if (game.global.tutorialActive && game.global.tutorialStep < 7 && mapObj && mapObj.name == 'Tricky Paradise') {
		message("ADVISOR suggests not recycling this map until you've completed it at least three times. Press V or click ADVISOR's gold star for more info.", 'Notices');
		return;
	}
	var loc = 'mapsHere';
	if (killVoid) {
		game.global.voidBuff = '';
		document.getElementById('voidBuff').innerHTML = '';
	}
	if (mapObj.location == 'Void') loc = 'voidMapsHere';
	if (mapObj.noRecycle) {
		game.global.currentMapId = '';
		game.global.lastClearedMapCell = -1;
		game.global.mapGridArray = [];
		mapsSwitch(true);
		return;
	}
	document.getElementById(loc).removeChild(document.getElementById(mapObj.id));
	if (game.global.currentMapId == mapObj.id) {
		game.global.lookingAtMap = '';
		game.global.currentMapId = '';
		game.global.lastClearedMapCell = -1;
	} else if (game.global.lookingAtMap == mapObj.id) game.global.lookingAtMap = '';
	game.global.mapsOwned--;
	var refund;
	if (!killVoid && !noRefund) {
		refund = getRecycleValue(mapObj.level);
		game.resources.fragments.owned += refund;
		const displaySetting = getPageSetting('displayHideAutoButtons');
		const hideRecycle = displaySetting ? displaySetting.recycleMaps : false;
		if (!fromMass && !hideRecycle) message('Recycled ' + mapObj.name + ' for ' + prettify(refund) + ' fragments.', 'Notices');
	}
	game.global.mapsOwnedArray.splice(map, 1);
	if (killVoid) {
		game.global.totalVoidMaps -= mapObj.stacked ? mapObj.stacked + 1 : 1;
		return;
	}
	if (!noRefund) {
		mapsSwitch(true, true);
	}
	return refund;
}
