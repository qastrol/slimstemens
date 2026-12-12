
let players = [];
let originalPlayersOrder = []; // Bewaar originele volgorde voor finale-stoelen herstellen
let startSeconds = 60;
let currentRoundIndex = 0;
let roundsSequence = ["threeSixNine","opendeur","puzzel","galerij","collectief","finale"];
let playerModeSettings = { playerCount: 3, questionsPerRound: 1 };
let bumpersEnabled = true;
let roundBumperSequence = 0;
let pendingRoundBumper = null;
const roundBumperSponsors = [];
const flippedPlayerProfiles = new Set();
let introEnabled = false;
let outroEnabled = false;
let introText = '';
let safeRoundNavigationEnabled = false;
let roundRunning = false;
let currentQuestionIndex = 0;
let perRoundState = {};
let globalTimerInterval = null;
let thinkingTimerInterval = null;
let activePlayerIndex = 0;
let hostCheatsEnabled = false;
let standardJuryMediaStreamerBotUsed = false;
let hostTimerSpeed = 1;
let thinkingTimerTickProgress = 0;
let thinkingTimerPlayer = null;
let thinkingTimerActivationId = 0;
const consumedStreamerBotStackActionWindows = new Set();
const pendingHostTimerSpeeds = new Map();
const pendingHostTimerSpeedStacks = new Map();
const pendingHostAnswerMultipliers = new Map();
const pendingHostAnswerMultiplierStacks = new Map();
const activeHostAnswerMultipliers = new Map();
const pendingStreamerBotHostRequests = [];
const recentStreamerBotHostRequests = [];
const recentStreamerBotHostRequestLimit = 5;
let loopTimerAudio = null;
let loopTimerSeconds = 0;       
let presenterScriptsEnabled = false;
let presenterScriptsPhases = {};
let activePresenterScriptPhase = null;
let flashTimeout = null;

const PRESENTER_SCRIPT_LABELS = {
  lobbyBeforeThreeSixNine: 'Presentatorscript - Lobby (voor 3-6-9)',
  threeSixNineFirstQuestion: 'Presentatorscript - 3-6-9 (eerste vraag)',
  openDeurFirstQuestion: 'Presentatorscript - Open Deur (eerste vraag)',
  puzzelFirstQuestion: 'Presentatorscript - Puzzel (eerste vraag)',
  galerijFirstQuestion: 'Presentatorscript - Galerij (eerste vraag)',
  collectiefFirstQuestion: 'Presentatorscript - Collectief Geheugen (eerste vraag)',
  finaleFirstQuestion: 'Presentatorscript - Finale (eerste vraag)'
};

function normalizePresenterScriptsSettings(settings) {
  const source = settings && typeof settings === 'object' ? settings : {};
  const phasesSource = source.phases && typeof source.phases === 'object' ? source.phases : {};

  const normalizedPhases = {};
  Object.keys(PRESENTER_SCRIPT_LABELS).forEach((phaseKey) => {
    const value = phasesSource[phaseKey];
    normalizedPhases[phaseKey] = typeof value === 'string' ? value.trim() : '';
  });

  return {
    enabled: !!source.enabled,
    phases: normalizedPhases
  };
}

function hidePresenterScript() {
  const area = document.getElementById('introScriptArea');
  if (area) {
    area.style.display = 'none';
  }
  activePresenterScriptPhase = null;
}

function showPresenterScriptForPhase(phaseKey) {
  const text = presenterScriptsPhases[phaseKey];
  if (!presenterScriptsEnabled || !text) {
    return false;
  }

  const area = document.getElementById('introScriptArea');
  const title = document.getElementById('introScriptTitle');
  const textEl = document.getElementById('introScriptText');
  if (!area || !textEl) {
    return false;
  }

  if (title) {
    title.textContent = PRESENTER_SCRIPT_LABELS[phaseKey] || 'Presentator script:';
  }

  textEl.textContent = text;
  area.style.display = 'block';
  activePresenterScriptPhase = phaseKey;
  return true;
}

function applyPresenterScriptsSettings(settings) {
  const normalized = normalizePresenterScriptsSettings(settings);
  presenterScriptsEnabled = normalized.enabled;
  presenterScriptsPhases = normalized.phases;

  if (!presenterScriptsEnabled) {
    hidePresenterScript();
  }
}

window.applyPresenterScriptsSettings = applyPresenterScriptsSettings;


let galerijPhotoCount = 10;


window.addEventListener('DOMContentLoaded', function() {
  const el = document.getElementById('galerijPhotoCount');
  if (el) {
    // Check eerst of er een config setting is voor photoCount
    const configPhotoCount = typeof getRoundSetting === 'function' ? getRoundSetting('galerij', 'photoCount', null) : null;
    if (configPhotoCount !== null && !isNaN(configPhotoCount) && configPhotoCount > 0) {
      galerijPhotoCount = configPhotoCount;
      el.value = configPhotoCount;
      console.log(`Galerij: Aantal foto's uit config: ${configPhotoCount}`);
    } else {
      galerijPhotoCount = parseInt(el.value, 10) || 10;
    }
    
    el.addEventListener('change', function() {
      galerijPhotoCount = parseInt(el.value, 10) || 10;
    });
  }
});



let streamerBotWS = null; 
const desktopBridge = typeof window !== 'undefined' ? window.slimstemensDesktopBridge : null;
let discordWebhookQueue = Promise.resolve();
let lastDiscordRoundKey = null;
let lastDiscordTurnSignature = null;
let lastDiscordQuestionToken = null;
let lastDiscordGalleryToken = null;
let lastDiscordCollectiefFragmentToken = null;

const WS_ADDRESS = 'ws://127.0.0.1:8081/';

function getDiscordWebhookSettings() {
  const settings = gameConfig?.settings?.discordWebhook;
  return settings?.enabled === true && typeof settings.webhookUrl === 'string'
    ? settings
    : null;
}

function sendDiscordWebhookMessage(content) {
  const settings = getDiscordWebhookSettings();
  const message = String(content || '').trim();
  if (!settings || !message) return;

  const payload = {
    content: message.length > 2000 ? `${message.slice(0, 1997)}...` : message,
    allowed_mentions: { parse: [] }
  };
  const webhookUrl = settings.webhookUrl;

  discordWebhookQueue = discordWebhookQueue
    .then(async () => {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!response.ok) {
        throw new Error(`Discord antwoordde met HTTP ${response.status}.`);
      }
    })
    .catch(error => {
      console.error('Discord-webhookbericht kon niet worden verstuurd:', error.message);
    });
}

function formatDiscordDonationAmount(amountCents) {
  const negative = amountCents < 0;
  const absoluteCents = Math.abs(amountCents);
  const euros = Math.floor(absoluteCents / 100).toLocaleString('nl-NL');
  const cents = absoluteCents % 100;
  return `${negative ? '-' : ''}€${euros}${cents === 0 ? ',-' : `,${String(cents).padStart(2, '0')}`}`;
}

window.addEventListener('slimstemens:streamerbot-donation', event => {
  if (!getDiscordWebhookSettings() ||
      document.getElementById('streamerBotEnabled')?.checked !== true ||
      document.getElementById('hostCheatsEnabledCheckbox')?.checked !== true) {
    return;
  }

  const donation = event.detail || {};
  const donorName = typeof donation.name === 'string' && donation.name.trim()
    ? donation.name.trim()
    : 'onbekend';
  const rawAmount = String(donation.rawAmount || '').trim().replace(/[^\d.,+-]/g, '').slice(0, 40);
  const amount = Number.isSafeInteger(donation.amountCents)
    ? formatDiscordDonationAmount(donation.amountCents)
    : rawAmount ? `€${rawAmount}` : 'onbekend bedrag';
  const message = typeof donation.message === 'string' ? donation.message.trim() : '';
  sendDiscordWebhookMessage(
    `**Donatie**\n${donorName} heeft ${amount} gedoneerd${message ? `: ${message}` : '.'}`
  );
});

function getDiscordPuzzelImageName(word) {
  const imageUrl = String(word.url || word.src || '').trim();
  const fallbackName = word.alt || word.label || word.name || 'afbeelding';
  if (!imageUrl || /^(data|blob):/i.test(imageUrl)) return fallbackName;

  const fileName = imageUrl
    .split(/[?#]/, 1)[0]
    .replace(/\\/g, '/')
    .split('/')
    .pop() || '';
  const extensionIndex = fileName.lastIndexOf('.');
  const imageName = extensionIndex > 0 ? fileName.slice(0, extensionIndex) : fileName;
  if (!imageName) return fallbackName;

  try {
    return decodeURIComponent(imageName);
  } catch {
    return imageName;
  }
}

function getDiscordCurrentQuestion(roundKey) {
  if (roundKey === 'threeSixNine') {
    const question = perRoundState.currentQuestion;
    if (!question) return null;

    let text = question.text || question.question || '';
    if (question.type === 'multiple-choice' && question.options && typeof question.options === 'object') {
      const optionLines = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
        .filter(key => question.options[key] !== undefined && question.options[key] !== null)
        .map(key => {
          const option = question.options[key];
          const isImageObject = option && typeof option === 'object' && option.type === 'image';
          const optionText = isImageObject ? 'Afbeelding' : String(option).trim();
          return `- **${key}:** ${optionText}`;
        });
      if (optionLines.length > 0) {
        text += `\n${optionLines.join('\n')}`;
      }
    }

    return { token: `threeSixNine:${currentQuestionIndex}`, number: currentQuestionIndex, text };
  }

  if (roundKey === 'opendeur') {
    const question = perRoundState.currentQuestion;
    if (!question) return null;
    const number = (perRoundState.questions || []).indexOf(question) + 1;
    return {
      token: `opendeur:${number}`,
      number,
      questioner: question.from || `Vragensteller ${number}`,
      text: question.question || question.text
    };
  }

  if (roundKey === 'puzzel') {
    const question = perRoundState.currentPuzzel;
    if (!question?.played) return null;
    const number = (perRoundState.currentPuzzelIndex || 0) + 1;
    const words = (question.currentWords || []).map(word => (
      word && typeof word === 'object'
        ? getDiscordPuzzelImageName(word)
        : String(word)
    ));
    const rows = [];
    for (let index = 0; index < words.length; index += 3) {
      rows.push(words.slice(index, index + 3).join(' • '));
    }
    return { token: `puzzel:${number}`, number, text: `### Puzzel:\n${rows.join('\n')}` };
  }

  if (roundKey === 'finale') {
    const finale = perRoundState.finale;
    const question = finale?.currentQuestion;
    if (!question || finale.currentQuestionIndex < 0) return null;
    const number = finale.currentQuestionIndex + 1;
    return { token: `finale:${number}`, number, text: question.question };
  }

  return null;
}

function getDiscordActivePlayerName(data) {
  const updatePlayers = Array.isArray(data?.players) ? data.players : players;
  const activeIndex = Number.isInteger(data?.activeIndex)
    ? data.activeIndex
    : Number.isInteger(data?.active)
      ? data.active
      : activePlayerIndex;
  const activePlayer = updatePlayers.find(player => player.index === activeIndex) ||
    players.find(player => player.index === activeIndex) ||
    updatePlayers[activeIndex] ||
    updatePlayers.find(player => player.isActive);
  return activePlayer?.name || data?.activePlayer || '';
}

function startDiscordRoundLogging(roundKey) {
  lastDiscordRoundKey = roundKey;
  lastDiscordTurnSignature = null;
  lastDiscordQuestionToken = null;
  lastDiscordGalleryToken = null;
  lastDiscordCollectiefFragmentToken = null;
  if (!roundRunning || !getDiscordWebhookSettings()) return;

  const roundName = niceRoundName(roundKey);
  let message = `# Ronde gestart: ${roundName}`;
  if (roundKey === 'finale') {
    const finalistNames = players.map(player => player.name).filter(Boolean);
    if (finalistNames.length) {
      message += `\n## Finalisten\n${finalistNames.join(' en ')}`;
    }
  } else if (roundKey === 'opendeur') {
    const questioners = (perRoundState.questions || [])
      .map((question, index) => String(question.from || `Vragensteller ${index + 1}`).trim())
      .filter(Boolean);
    if (questioners.length) {
      message += `\n## Vragenstellers\n${questioners.map(name => `- ${name}`).join('\n')}`;
    }
  }
  sendDiscordWebhookMessage(message);

  const activePlayerName = getDiscordActivePlayerName({ activeIndex: activePlayerIndex, players });
  if (activePlayerName) {
    const activePlayer = players.find(player => player.name === activePlayerName);
    lastDiscordTurnSignature = `${roundKey}:${activePlayer?.index ?? activePlayerName}`;
    sendDiscordWebhookMessage(`## Beurt: ${activePlayerName}`);
  }
}

function notifyDiscordWebhookForGameUpdate(data) {
  if (
    !getDiscordWebhookSettings() ||
    !roundRunning ||
    !perRoundState?.round ||
    perRoundState.round !== lastDiscordRoundKey
  ) return;
  const roundKey = perRoundState.round;
  const activePlayerName = getDiscordActivePlayerName(data);
  if (activePlayerName) {
    const activePlayer = players.find(player => player.name === activePlayerName);
    const signature = `${roundKey}:${activePlayer?.index ?? activePlayerName}`;
    if (signature !== lastDiscordTurnSignature) {
      lastDiscordTurnSignature = signature;
      sendDiscordWebhookMessage(`## Beurt: ${activePlayerName}`);
    }
  }

  if (roundKey === 'galerij') {
    if (data?.scene === 'scene-round-galerij-main' && data.imageIndex === 0) {
      const galleryToken = `${data.activeIndex ?? activePlayerIndex}:${galerijStarterTurn}`;
      if (galleryToken !== lastDiscordGalleryToken) {
        lastDiscordGalleryToken = galleryToken;
        sendDiscordWebhookMessage(`## Galerij ${galerijStarterTurn + 1} gestart`);
      }
    }
    return;
  }

  if (roundKey === 'collectief') {
    if (data?.scene === 'scene-round-collectief-video') {
      const fragmentNumber = Number(data.currentQuestionIndex);
      if (Number.isInteger(fragmentNumber) && fragmentNumber > 0) {
        const fragmentToken = `collectief:${fragmentNumber}`;
        if (fragmentToken !== lastDiscordCollectiefFragmentToken) {
          lastDiscordCollectiefFragmentToken = fragmentToken;
          sendDiscordWebhookMessage(`## Collectief Geheugen - Fragment ${fragmentNumber} gestart`);
        }
      }
    }
    return;
  }

  const question = getDiscordCurrentQuestion(roundKey);
  if (!question || !question.text || question.token === lastDiscordQuestionToken) return;

  lastDiscordQuestionToken = question.token;
  const turnText = activePlayerName ? `\n### Beurt: ${activePlayerName}` : '';
  const questionTitle = roundKey === 'opendeur'
    ? `${niceRoundName(roundKey)} - Vraag van ${question.questioner}`
    : `${niceRoundName(roundKey)} - vraag ${question.number}`;
  sendDiscordWebhookMessage(
    `## ${questionTitle}${turnText}\n${question.text}`
  );
}

function completeRoundBumper(bumperId) {
  if (!pendingRoundBumper || pendingRoundBumper.id !== bumperId) return;

  clearTimeout(pendingRoundBumper.timeoutId);
  const callback = pendingRoundBumper.callback;
  pendingRoundBumper = null;
  callback(bumperId);
}

function handleQuizTransportMessage(message) {
  let data;
  try {
    data = typeof message === 'string' ? JSON.parse(message) : message;
  } catch (error) {
    console.error('Ongeldig bericht ontvangen via de quizverbinding:', error);
    return;
  }

  if (data?.type === 'bumper_covered' && typeof data.bumperId === 'string') {
    completeRoundBumper(data.bumperId);
    return;
  }

  if (data?.type === 'universal_media_ended' && typeof data.mediaId === 'string') {
    window.handleUniversalMediaEnded?.(data.mediaId);
  }
}

function connectToQuizServer() {
  if (desktopBridge && typeof desktopBridge.send === 'function') {
    if (!streamerBotWS || streamerBotWS.__transport !== 'electron') {
      streamerBotWS = {
        __transport: 'electron',
        readyState: WebSocket.OPEN,
        send(message) {
          desktopBridge.send(message);
        }
      }
      if (typeof desktopBridge.onMessage === 'function') {
        desktopBridge.onMessage(handleQuizTransportMessage);
      }
      console.log('Verbonden met lokale Electron-bridge.');
      sendDisplayUpdate({ type: 'init', players, active: activePlayerIndex, round: perRoundState?.round || '-' });
    }

    return;
  }

  if (streamerBotWS && streamerBotWS.readyState === WebSocket.OPEN) return;
  
  try {
    
    streamerBotWS = new WebSocket(WS_ADDRESS);

    streamerBotWS.onopen = () => {
      console.log('Verbonden met Lokale Quiz Server.');
      
      sendDisplayUpdate({ type: 'init', players, active: activePlayerIndex, round: perRoundState?.round || '-' });
    };

    streamerBotWS.onerror = (error) => {
      console.error('WebSocket Fout:', error.message);
    };

    streamerBotWS.onclose = (event) => {
      console.warn('WebSocket Verbinding gesloten.', event.reason);
      streamerBotWS = null;
      
      setTimeout(connectToQuizServer, 3000); 
    };

    
    streamerBotWS.onmessage = (event) => handleQuizTransportMessage(event.data);

  } catch (e) {
    console.error('Kon geen WebSocket object aanmaken:', e.message);
  }
}


let pendingScoreboardDismissal = false;
let scoreboardDismissalFallbackTimeout = null;

function deferScoreboardDismissal() {
  pendingScoreboardDismissal = true;
  clearTimeout(scoreboardDismissalFallbackTimeout);
  scoreboardDismissalFallbackTimeout = setTimeout(() => {
    if (!pendingScoreboardDismissal) return;
    sendDisplayUpdate({ type: 'scoreboard_toggle', showing: false });
  }, 0);
}

function sendDisplayUpdate(data) {
  const fallbackBranding = {
    titlePrefix: 'de slimste mens',
    titleSuffix: '',
    logoPath: 'assets/slimstemens.png'
  };
  const branding = typeof getBrandingSettings === 'function' ? getBrandingSettings() : fallbackBranding;
  const dismissScoreboard = pendingScoreboardDismissal && data?.type !== 'audio';
  if (dismissScoreboard) {
    pendingScoreboardDismissal = false;
    clearTimeout(scoreboardDismissalFallbackTimeout);
  }
  const payload = {
    ...data,
    ...(dismissScoreboard ? { dismissScoreboard: true } : {}),
    branding: data?.branding || branding
  };

  notifyDiscordWebhookForGameUpdate(payload);

  if (streamerBotWS && streamerBotWS.readyState === WebSocket.OPEN) {
    streamerBotWS.send(JSON.stringify(payload));
  } else {
    
    if (!streamerBotWS || streamerBotWS.readyState === WebSocket.CLOSED) {
        connectToQuizServer(); 
    }
  }
}

function sendRoundDisplayUpdate({
  type = 'update',
  key,
  scene,
  activeIndex = activePlayerIndex,
  playersData = players,
  extraData = {}
} = {}) {
  if (!key) {
    console.warn('sendRoundDisplayUpdate: key ontbreekt.');
    return;
  }

  sendDisplayUpdate({
    type,
    key,
    scene,
    activeIndex,
    players: playersData,
    ...extraData
  });
}


connectToQuizServer();

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}


let introAudio = new Audio('SFX/generiek.mp3');
let bumperAudio = new Audio('SFX/snd_bumper.mp3');


introAudio.preload = 'auto';
bumperAudio.preload = 'auto';


introAudio.loop = false;
bumperAudio.loop = false;



function playSFX(file) {
  
  try { sendDisplayUpdate({ type: 'audio', action: 'play', src: file }); } catch(e) {}
}

function playLoopSFX(file, channel = 'default', playbackRate = 1) {
  try { sendDisplayUpdate({ type: 'audio', action: 'loopStart', src: file, channel, playbackRate }); } catch(e) {}
}

function setLoopSFXPlaybackRate(channel = 'default', playbackRate = 1) {
  try { sendDisplayUpdate({ type: 'audio', action: 'loopRate', channel, playbackRate }); } catch(e) {}
}

function stopLoopSFX(channel = 'default') {
  try { sendDisplayUpdate({ type: 'audio', action: 'loopStop', channel }); } catch(e) {}
}


const Q_3_6_9 = (typeof quizQuestions!=='undefined'?quizQuestions.slice(0,30):[]).map(q=>({
  text: q.question || 'Placeholdervraag',
  answers: q.answers || [],
  type: 'classic'
}));
const Q_OPEN_DEUR = [];
const Q_PUZZEL = [];
const Q_GALERIJ = [];
const Q_COLLECTIEF = [];
const Q_FINALE = [];


function fmtS(s) {
  const value = Math.max(0, Number(s) || 0);
  const rounded = Math.round(value * 2) / 2;
  return Number.isInteger(rounded) ? rounded : String(rounded).replace('.', ',');
}



const playersArea = document.getElementById('playersArea');
const playerCountEl = document.getElementById('playerCount');
const currentRoundEl = document.getElementById('currentRound');
const currentQuestionEl = document.getElementById('currentQuestion');


function renderPlayers(updateDisplay = true){
  playersArea.innerHTML = '';
  players.forEach((p,i)=>{
    const el = document.createElement('div');
    el.className = 'player-card';
    el.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center">
      <div><span class="player-token ${i===0?'left':i===1?'center':'rightTok'}"></span><strong>${p.name}</strong></div>
      <div><div class="small">Seconden</div><div class="big timer">${fmtS(p.seconds)}</div></div>
    </div>`;
    playersArea.appendChild(el);
  });
  renderHostCheatControls();

  // Zoek de speler eerst op ID/index, anders val terug op de actieve index als geldige array-index
  let safeActiveIndex = players.findIndex(p => p.index === activePlayerIndex);
  
  if (safeActiveIndex === -1) {
    // Als er geen matchende p.index is, controleer of activePlayerIndex rechtstreeks binnen de array-grenzen valt
    if (activePlayerIndex >= 0 && activePlayerIndex < players.length) {
      safeActiveIndex = activePlayerIndex;
    } else {
      safeActiveIndex = 0;
    }
  }

  const scoreboardIsVisible = typeof window.shouldSyncPlayersToScoreboard === 'function' &&
    window.shouldSyncPlayersToScoreboard();
  if (updateDisplay || scoreboardIsVisible) {
    sendDisplayUpdate({
      type: 'players',
      players,
      active: safeActiveIndex,
      round: perRoundState?.round || 'lobby'
    });
  }
}

function getHostCheatSelectedPlayer() {
  const playerSelect = document.getElementById('hostCheatPlayer');
  if (!playerSelect) return null;
  return players.find(player => String(player.index) === playerSelect.value) || null;
}

function getHostTimerActivePlayer() {
  return players.find(player => player.index === activePlayerIndex) || players[activePlayerIndex] || null;
}

function getHostQuestionReference() {
  switch (perRoundState?.round) {
    case 'threeSixNine':
    case 'opendeur':
      return perRoundState.currentQuestion || null;
    case 'puzzel':
      return perRoundState.currentPuzzel || null;
    case 'galerij':
      return galleryImages?.[galleryIndex] || null;
    case 'collectief':
      return perRoundState.collectief?.questions?.[perRoundState.collectief.currentQuestionIndex] || null;
    case 'finale':
      return perRoundState.finale?.currentQuestion || null;
    default:
      return null;
  }
}

function getSelectedHostAnswerMultiplier(player) {
  const active = activeHostAnswerMultipliers.get(player);
  if (active && active.question === getHostQuestionReference() && !active.consumed) {
    return active.multiplier;
  }
  const pending = pendingHostAnswerMultipliers.get(player);
  if (pending) return pending.multiplier ?? pending;
  return pendingHostAnswerMultiplierStacks.get(player)?.[0]?.multiplier || 1;
}

function setHostAnswerMultiplier(player, multiplier, stack = false) {
  if (!hostCheatsEnabled || !players.includes(player)) {
    flash('Deze hostfunctie is niet beschikbaar.');
    return false;
  }
  if (![0.5, 2].includes(multiplier)) {
    throw new RangeError('Antwoordvermenigvuldiger moet 0,5× of 2× zijn.');
  }

  const question = getHostQuestionReference();
  const isCurrentPlayer = getHostTimerActivePlayer() === player;
  const isThreeSixNineDouble = multiplier === 2 && perRoundState?.round === 'threeSixNine';
  if (stack) {
    const pending = pendingHostAnswerMultiplierStacks.get(player) || [];
    pending.push({
      multiplier,
      mode: isThreeSixNineDouble ? 'threeSixNineBonus' : null
    });
    pendingHostAnswerMultiplierStacks.set(player, pending);
    const stackedCount = pending.length;
    if (!isThreeSixNineDouble && isCurrentPlayer && question) {
      activateHostAnswerMultiplier(player, question);
    }
    renderHostCheatControls();
    flash(`Puntenmodifier klaar voor een volgende vraag van ${player.name} (${stackedCount} gestapeld).`);
    return true;
  }

  if (!isThreeSixNineDouble && isCurrentPlayer && question) {
    activeHostAnswerMultipliers.set(player, {
      multiplier,
      question,
      mode: null
    });
    pendingHostAnswerMultipliers.delete(player);
  } else {
    activeHostAnswerMultipliers.delete(player);
    pendingHostAnswerMultipliers.set(player, {
      multiplier,
      mode: isThreeSixNineDouble ? 'threeSixNineBonus' : null
    });
  }

  renderHostCheatControls();
  flash(isThreeSixNineDouble
    ? `Dubbele punten ingesteld voor de eerstvolgende derde vraag van ${player.name}; anders diens eerstvolgende beurt in Open Deur.`
    : isCurrentPlayer && question
    ? `Goede antwoorden van ${player.name} leveren op deze vraag ${multiplier === 2 ? 'dubbel' : 'de helft'} van de punten op.`
    : `Puntenmodifier ingesteld voor de eerstvolgende beurt van ${player.name}.`);
  return true;
}

function activateHostAnswerMultiplier(player, question = getHostQuestionReference(), forAnswer = false) {
  if (!question) return;
  const active = activeHostAnswerMultipliers.get(player);
  if (active) {
    if (active.question === question) return;
    activeHostAnswerMultipliers.delete(player);
  }

  const pendingMultiplier = pendingHostAnswerMultipliers.get(player);
  const stackedMultipliers = pendingHostAnswerMultiplierStacks.get(player);
  const nextStackedMultiplier = stackedMultipliers?.[0];
  const nextMultiplier = pendingMultiplier || nextStackedMultiplier;
  if (!nextMultiplier) return;

  const isThreeSixNineBonus = perRoundState?.round === 'threeSixNine' &&
    perRoundState.currentIsBonus === true &&
    question === getHostQuestionReference();
  const isOpenDeurAnswer = perRoundState?.round === 'opendeur' &&
    question === getHostQuestionReference();
  const canActivate = nextMultiplier.mode !== 'threeSixNineBonus' ||
    (forAnswer && (isThreeSixNineBonus || isOpenDeurAnswer));
  if (canActivate) {
    const multiplier = nextMultiplier.multiplier ?? nextMultiplier;
    if (pendingMultiplier) {
      pendingHostAnswerMultipliers.delete(player);
    } else {
      stackedMultipliers.shift();
      if (stackedMultipliers.length === 0) {
        pendingHostAnswerMultiplierStacks.delete(player);
      }
    }
    activeHostAnswerMultipliers.set(player, {
      multiplier,
      question,
      mode: nextMultiplier.mode || null
    });
  }
}

function applyHostAnswerPoints(player, points, question = getHostQuestionReference()) {
  if (!question || !player) return points;
  activateHostAnswerMultiplier(player, question, true);
  const active = activeHostAnswerMultipliers.get(player);
  if (active?.question !== question || active.consumed) return points;

  const adjustedPoints = Math.round(points * active.multiplier * 2) / 2;
  if (active.mode === 'threeSixNineBonus') {
    active.consumed = true;
  }
  return adjustedPoints;
}

function getHostRevealChoices() {
  switch (perRoundState?.round) {
    case 'opendeur': {
      const question = perRoundState.currentQuestion;
      if (!question) return [];
      question.hostRevealedAnswerIndexes ||= [];
      return (question.answersDisplay || question.answers || [])
        .map((answer, index) => ({ answer, index }))
        .filter(({ index }) => !question.answered?.[index] && !question.hostRevealedAnswerIndexes.includes(index))
        .map(({ answer, index }) => ({
          answer,
          reveal: () => question.hostRevealedAnswerIndexes.push(index)
        }));
    }
    case 'puzzel': {
      const question = perRoundState.currentPuzzel;
      if (!question) return [];
      question.hostRevealedLinks ||= [];
      return (question.links || [])
        .filter(link => !question.foundLinks?.includes(link) && !question.hostRevealedLinks.includes(link.link))
        .map(link => ({
          answer: `${link.link}: ${link.answers.join(', ')}`,
          reveal: () => question.hostRevealedLinks.push(link.link)
        }));
    }
    case 'collectief': {
      const question = getHostQuestionReference();
      if (!question) return [];
      question.hostRevealedAnswers ||= [];
      return (question.answers || [])
        .filter(answer =>
          !question.foundAnswers?.some(found => found.answer === answer) &&
          !question.hostRevealedAnswers.includes(answer))
        .map(answer => ({
          answer,
          reveal: () => question.hostRevealedAnswers.push(answer)
        }));
    }
    case 'finale': {
      const question = getHostQuestionReference();
      if (!question) return [];
      question.hostRevealedAnswers ||= [];
      return (question.answers || [])
        .filter(answer =>
          !question.foundAnswers?.some(found => found.answer === answer) &&
          !question.hostRevealedAnswers.includes(answer))
        .map(answer => ({
          answer,
          reveal: () => question.hostRevealedAnswers.push(answer)
        }));
    }
    default:
      return [];
  }
}

function revealRandomHostAnswer() {
  if (!hostCheatsEnabled) return false;
  if (perRoundState?.round === 'threeSixNine' || perRoundState?.round === 'galerij') {
    flash('Willekeurig antwoord onthullen is niet beschikbaar in deze ronde.');
    return false;
  }
  const choices = getHostRevealChoices();
  if (choices.length === 0) {
    flash('Er zijn geen antwoorden meer om te onthullen.');
    return false;
  }
  const choice = choices[Math.floor(Math.random() * choices.length)];
  choice.reveal();
  sendDisplayUpdate({ type: 'host_answer_reveal', answer: choice.answer });
  renderHostCheatControls();
  flash(`Onthuld antwoord: ${choice.answer}`);
  return true;
}

function toggleHostProfileFlip(player) {
  if (!hostCheatsEnabled || !players.includes(player)) {
    throw new Error('Deze hostfunctie is niet beschikbaar.');
  }

  const isFlipped = !flippedPlayerProfiles.has(player.index);
  if (isFlipped) flippedPlayerProfiles.add(player.index);
  else flippedPlayerProfiles.delete(player.index);

  sendDisplayUpdate({
    type: 'player_profile_flip',
    playerIndex: player.index,
    isFlipped
  });
  flash(`Profielfoto van ${player.name} ${isFlipped ? 'ondersteboven gezet' : 'teruggedraaid'}.`);
  return true;
}

function renderHostCheatControls() {
  const panel = document.getElementById('hostCheatPanel');
  const playerSelect = document.getElementById('hostCheatPlayer');
  const doubleTimerButton = document.getElementById('hostCheatDoubleTimer');
  const halfTimerButton = document.getElementById('hostCheatHalfTimer');
  const normalTimerButton = document.getElementById('hostCheatNormalTimer');
  const timerStatus = document.getElementById('hostCheatTimerStatus');
  const doubleAnswerButton = document.getElementById('hostCheatDoubleAnswerPoints');
  const halfAnswerButton = document.getElementById('hostCheatHalfAnswerPoints');
  const revealAnswerButton = document.getElementById('hostCheatRevealAnswer');
  const answerStatus = document.getElementById('hostCheatAnswerStatus');
  const swapPlayerA = document.getElementById('hostCheatSwapPlayerA');
  const swapPlayerB = document.getElementById('hostCheatSwapPlayerB');
  if (!panel || !playerSelect) return;

  panel.hidden = !hostCheatsEnabled || players.length === 0;
  const selectedPlayerIndex = playerSelect.value;
  playerSelect.replaceChildren();
  players.forEach(player => {
    const option = document.createElement('option');
    option.value = String(player.index);
    option.textContent = player.name;
    playerSelect.appendChild(option);
  });
  if (players.some(player => String(player.index) === selectedPlayerIndex)) {
    playerSelect.value = selectedPlayerIndex;
  }
  [swapPlayerA, swapPlayerB].forEach((select, selectIndex) => {
    if (!select) return;
    const selectedIndex = select.value;
    select.replaceChildren();
    players.forEach((player, playerIndex) => {
      const option = document.createElement('option');
      option.value = String(player.index);
      option.textContent = player.name;
      select.appendChild(option);
      if (!selectedIndex && playerIndex === selectIndex) option.selected = true;
    });
    if (players.some(player => String(player.index) === selectedIndex)) {
      select.value = selectedIndex;
    }
  });

  const selectedPlayer = getHostCheatSelectedPlayer();
  const selectedPlayerIsOnClock = !!selectedPlayer &&
    !!thinkingTimerInterval &&
    thinkingTimerPlayer === selectedPlayer &&
    getHostTimerActivePlayer() === selectedPlayer;
  const stackedTimerSpeeds = selectedPlayer
    ? pendingHostTimerSpeedStacks.get(selectedPlayer) || []
    : [];
  const selectedSpeed = selectedPlayerIsOnClock
    ? hostTimerSpeed
    : (stackedTimerSpeeds[0] ??
      (selectedPlayer && pendingHostTimerSpeeds.has(selectedPlayer)
        ? pendingHostTimerSpeeds.get(selectedPlayer)
        : 1));

  if (doubleTimerButton) {
    doubleTimerButton.disabled = !hostCheatsEnabled || !selectedPlayer;
    doubleTimerButton.setAttribute('aria-pressed', String(selectedSpeed === 2));
  }

  if (halfTimerButton) {
    halfTimerButton.disabled = !hostCheatsEnabled || !selectedPlayer;
    halfTimerButton.setAttribute('aria-pressed', String(selectedSpeed === 0.5));
  }

  if (normalTimerButton) {
    normalTimerButton.hidden = !hostCheatsEnabled || !selectedPlayerIsOnClock || selectedSpeed === 1;
    normalTimerButton.disabled = !hostCheatsEnabled;
  }

  if (timerStatus) {
    const pendingSpeedCount = stackedTimerSpeeds.length +
      (selectedPlayer && pendingHostTimerSpeeds.has(selectedPlayer) ? 1 : 0);
    const status = selectedPlayerIsOnClock
      ? 'Actief voor deze beurt'
      : pendingSpeedCount > 1
        ? `${pendingSpeedCount} effecten klaar voor volgende beurten`
        : pendingSpeedCount === 1
          ? getHostTimerActivePlayer() === selectedPlayer
            ? 'Ingesteld voor de huidige beurt'
            : 'Ingesteld voor de volgende beurt'
          : 'Normale snelheid';
    const speedDescription = selectedSpeed === 2
      ? '2× zo snel'
      : selectedSpeed === 0.5
        ? '2× zo langzaam'
        : 'normaal';
    timerStatus.textContent = selectedPlayer
      ? `Timer voor ${selectedPlayer.name}: ${speedDescription} (${status.toLowerCase()}).`
      : 'Selecteer een kandidaat om een timersnelheid in te stellen.';
  }

  const answerMultiplier = selectedPlayer ? getSelectedHostAnswerMultiplier(selectedPlayer) : 1;
  if (doubleAnswerButton) {
    doubleAnswerButton.disabled = !hostCheatsEnabled || !selectedPlayer;
    doubleAnswerButton.setAttribute('aria-pressed', String(answerMultiplier === 2));
  }
  if (halfAnswerButton) {
    halfAnswerButton.disabled = !hostCheatsEnabled || !selectedPlayer;
    halfAnswerButton.setAttribute('aria-pressed', String(answerMultiplier === 0.5));
  }
  if (answerStatus) {
    const activeMultiplier = selectedPlayer && activeHostAnswerMultipliers.get(selectedPlayer);
    const pendingMultiplier = selectedPlayer && (
      pendingHostAnswerMultipliers.get(selectedPlayer) ||
      pendingHostAnswerMultiplierStacks.get(selectedPlayer)?.[0]
    );
    const pendingEffectCount = selectedPlayer
      ? (pendingHostAnswerMultipliers.has(selectedPlayer) ? 1 : 0) +
        (pendingHostAnswerMultiplierStacks.get(selectedPlayer)?.length || 0)
      : 0;
    const hasActiveMultiplier = activeMultiplier?.question === getHostQuestionReference() &&
      !activeMultiplier.consumed;
    answerStatus.textContent = !selectedPlayer
      ? 'Selecteer een kandidaat om een puntenmodifier in te stellen.'
      : pendingMultiplier?.mode === 'threeSixNineBonus'
        ? `Dubbele punten: eerstvolgende derde vraag van ${selectedPlayer.name}; als die niet meer komt, diens eerste goede antwoord in Open Deur.${pendingEffectCount > 1 ? ` ${pendingEffectCount} effecten klaar.` : ''}`
        : answerMultiplier !== 1
          ? `Goede antwoorden: ${answerMultiplier === 2 ? 'dubbele' : 'halve'} punten (${hasActiveMultiplier ? 'deze vraag' : 'bij de eerstvolgende beurt'}).${pendingEffectCount > 1 ? ` ${pendingEffectCount} effecten klaar.` : ''}`
          : 'Goede antwoorden leveren de normale punten op.';
  }
  if (revealAnswerButton) {
    revealAnswerButton.disabled = !hostCheatsEnabled || getHostRevealChoices().length === 0;
  }

}

function applyHostScoreChange(player, operation, amount, minimumScore = 0) {
  if (!hostCheatsEnabled || !players.includes(player)) {
    flash('Deze hostfunctie is niet beschikbaar.');
    return false;
  }
  if (!Number.isSafeInteger(amount) || amount < 0) {
    flash('Voer een geldig, niet-negatief geheel aantal punten/seconden in.');
    return false;
  }

  if (operation === 'add') {
    player.seconds += amount;
    playSFX('SFX/goed.mp3');
  } else if (operation === 'subtract') {
    if (minimumScore > 0 && player.seconds <= minimumScore) {
      flash(`${player.name} heeft ${fmtS(minimumScore)} seconden of minder; er worden geen seconden afgenomen.`);
      return true;
    }
    player.seconds = Math.max(minimumScore, player.seconds - amount);
    playSFX('SFX/fout.mp3');
  }
  else if (operation === 'set') player.seconds = amount;
  else throw new Error(`Onbekende scorebewerking: ${operation}`);

  renderPlayers();
  flash(`${player.name}: score aangepast naar ${fmtS(player.seconds)} seconden.`);
  return true;
}

function setHostActivePlayer(player) {
  if (!hostCheatsEnabled || !players.includes(player)) {
    flash('Deze hostfunctie is niet beschikbaar.');
    return false;
  }

  const playerIndex = players.indexOf(player);
  if (perRoundState?.round === 'galerij') {
    if (galleryPhase === 'aanvul') {
      if (currentAanvulPlayer && currentAanvulPlayer !== player && !aanvulQueue.includes(currentAanvulPlayer)) {
        aanvulQueue.unshift(currentAanvulPlayer);
      }
      aanvulQueue = aanvulQueue.filter(candidate => candidate !== player);
      currentAanvulPlayer = player;
    } else {
      galleryPlayerIndex = playerIndex;
    }
    syncGalerijActivePlayerIndex();
    renderGalerijHostUI();
    sendGalerijDisplayUpdate();
  } else {
    activePlayerIndex = player.index;
  }

  renderPlayers();
  highlightActive();
  return true;
}

function setHostTimerSpeed(player, speed, stack = false) {
  if (!hostCheatsEnabled || !players.includes(player)) {
    flash('Deze hostfunctie is niet beschikbaar.');
    return false;
  }
  if (![0.5, 1, 2].includes(speed)) {
    throw new RangeError('Timersnelheid moet 0,5×, 1× of 2× zijn.');
  }

  if (stack) {
    const pending = pendingHostTimerSpeedStacks.get(player) || [];
    pending.push(speed);
    pendingHostTimerSpeedStacks.set(player, pending);
    renderHostCheatControls();
    const speedDescription = speed === 2
      ? 'twee keer zo snel'
      : speed === 0.5
        ? 'twee keer zo langzaam'
        : 'normale snelheid';
    flash(`${speedDescription[0].toUpperCase()}${speedDescription.slice(1)} toegevoegd voor de volgende klok van ${player.name}.`);
    return true;
  }

  const isCurrentTurn = getHostTimerActivePlayer() === player;
  if (thinkingTimerInterval && thinkingTimerPlayer === player && isCurrentTurn) {
    hostTimerSpeed = speed;
    thinkingTimerTickProgress = 0;
    setLoopSFXPlaybackRate('timer', speed);
    pendingHostTimerSpeeds.delete(player);
  } else if (speed === 1) {
    pendingHostTimerSpeeds.delete(player);
  } else {
    pendingHostTimerSpeeds.set(player, speed);
  }

  renderHostCheatControls();
  const speedDescription = speed === 2
    ? 'twee keer zo snel'
    : speed === 0.5
      ? 'twee keer zo langzaam'
      : 'normale snelheid';
  flash(isCurrentTurn && thinkingTimerInterval && thinkingTimerPlayer === player
    ? `Timer en klok lopen nu ${speedDescription} voor ${player.name}.`
    : `${speedDescription[0].toUpperCase()}${speedDescription.slice(1)} ingesteld voor de ${
      isCurrentTurn ? 'huidige' : 'volgende'
    } beurt van ${player.name}.`);
  return true;
}

function getStreamerBotHostRequestPlayer(index, name) {
  if (index !== undefined && index !== null && String(index).trim() !== '') {
    const numericIndex = Number(index);
    return Number.isFinite(numericIndex)
      ? players.find(player => player.index === numericIndex)
      : undefined;
  }
  if (typeof name !== 'string' || !name.trim()) return undefined;
  const normalizedName = name.trim().toLocaleLowerCase();
  const matchingPlayers = players.filter(player =>
    player.name.trim().toLocaleLowerCase() === normalizedName
  );
  if (matchingPlayers.length > 1) {
    throw new Error(`Meerdere kandidaten hebben de naam "${name.trim()}"; gebruik playerIndex.`);
  }
  return matchingPlayers[0];
}

function isStreamerBotStackableAction(request) {
  const operation = request?.arguments?.operation;
  return operation === 'speedUpTimer' ||
    operation === 'slowDownTimer' ||
    operation === 'doubleAnswerPoints';
}

function resolveMissingStreamerBotHostRequestPlayer(request) {
  const args = request?.arguments;
  const operation = args?.operation;
  const requiresPlayer = operation === 'addScore' ||
    operation === 'subtractScore' ||
    operation === 'setScore' ||
    operation === 'giveTurn' ||
    operation === 'speedUpTimer' ||
    operation === 'slowDownTimer' ||
    operation === 'doubleAnswerPoints' ||
    operation === 'flipPlayerProfile';
  if (!requiresPlayer || !args || typeof args !== 'object') return;

  const hasPlayerTarget =
    args.playerIndex !== undefined && args.playerIndex !== null &&
    String(args.playerIndex).trim() !== '' ||
    typeof args.playerName === 'string' && args.playerName.trim() !== '';
  if (hasPlayerTarget || players.length === 0) return;

  const player = players[Math.floor(Math.random() * players.length)];
  args.playerIndex = player.index;
}

const MAX_HOST_QUIZ_TITLE_LENGTH = 50;

function normalizeHostQuizTitleParts(titlePrefix, titleSuffix) {
  const prefix = String(titlePrefix ?? '').trim();
  const suffix = String(titleSuffix ?? '').trim();
  const normalizedPrefix = prefix.slice(0, MAX_HOST_QUIZ_TITLE_LENGTH).trimEnd();
  const remainingLength = MAX_HOST_QUIZ_TITLE_LENGTH - normalizedPrefix.length;

  return {
    titlePrefix: normalizedPrefix,
    titleSuffix: suffix.slice(0, remainingLength).trimEnd()
  };
}

function getStreamerBotStackActionWindow(request, player) {
  const operation = request?.arguments?.operation;
  if (thinkingTimerInterval &&
      thinkingTimerPlayer === player &&
      getHostTimerActivePlayer() === player) {
    return `${operation}:timer:${thinkingTimerActivationId}:${player.index}`;
  }
  if (operation === 'doubleAnswerPoints' &&
      perRoundState?.round === 'threeSixNine' &&
      roundRunning &&
      perRoundState.currentQuestion &&
      getHostTimerActivePlayer() === player) {
    return `${operation}:threeSixNine:${currentQuestionIndex}:${player.index}`;
  }
  return null;
}

function isStreamerBotHostRequestReady(request) {
  resolveMissingStreamerBotHostRequestPlayer(request);
  const operation = request?.arguments?.operation;
  if (operation === 'setQuizName') return true;
  if (operation === 'revealAnswer') return false;
  if (isStreamerBotStackableAction(request)) {
    const args = request.arguments;
    const player = getStreamerBotHostRequestPlayer(args.playerIndex, args.playerName);
    if (!player) return true;
    const windowKey = getStreamerBotStackActionWindow(request, player);
    return windowKey !== null && !consumedStreamerBotStackActionWindows.has(windowKey);
  }
  return !isStreamerBotHostClockRunning();
}

function applyStreamerBotHostRequest(request) {
  if (!hostCheatsEnabled) {
    throw new Error('Streamer.bot-opdrachten zijn alleen beschikbaar met uitgebreide hostmodus.');
  }
  if (!request || typeof request !== 'object' || typeof request.name !== 'string') {
    throw new TypeError('Ongeldige Streamer.bot-opdracht.');
  }

  const args = request.arguments && typeof request.arguments === 'object'
    ? request.arguments
    : {};
  resolveMissingStreamerBotHostRequestPlayer(request);
  const getPlayer = getStreamerBotHostRequestPlayer;
  const getRequiredPlayer = (index = args.playerIndex, name = args.playerName) => {
    const player = getPlayer(index, name);
    if (!player) {
      const hasPlayerTarget =
        index !== undefined && index !== null && String(index).trim() !== '' ||
        typeof name === 'string' && name.trim() !== '';
      if (!hasPlayerTarget && players.length === 0) {
        throw new Error('Start eerst een spel voordat een willekeurige kandidaat wordt gekozen.');
      }
      throw new Error('Kandidaat niet gevonden; geef een geldige playerIndex of playerName mee.');
    }
    return player;
  };
  const amount = Number(args.amount);

  switch (request.name) {
    case 'HostCheat':
      switch (args.operation) {
        case 'addScore':
          return applyHostScoreChange(getRequiredPlayer(), 'add', amount);
        case 'subtractScore':
          return applyHostScoreChange(
            getRequiredPlayer(),
            'subtract',
            amount,
            args.minimumScore === 100 ? 100 : 0
          );
        case 'setScore':
          return applyHostScoreChange(getRequiredPlayer(), 'set', amount);
        case 'giveTurn':
          return setHostActivePlayer(getRequiredPlayer());
        case 'speedUpTimer':
          return setHostTimerSpeed(getRequiredPlayer(), 2);
        case 'slowDownTimer':
          return setHostTimerSpeed(getRequiredPlayer(), 0.5);
        case 'doubleAnswerPoints':
          return setHostAnswerMultiplier(getRequiredPlayer(), 2, true);
        case 'revealAnswer':
          return revealRandomHostAnswer();
        case 'enableStandardJuryMedia': {
          if (standardJuryMediaStreamerBotUsed) {
            throw new Error('Deze Streamer.bot-actie kan maar één keer per spel worden gebruikt.');
          }
          if (players.length === 0) {
            throw new Error('Start eerst een spel voordat je de standaardjury toevoegt.');
          }
          const jurySettings = typeof gameConfig !== 'undefined'
            ? gameConfig?.settings?.jury
            : null;
          if (jurySettings?.enabled !== true || jurySettings.type !== 'custom') {
            throw new Error('Stel eerst een aangepast jurylid in voordat je de standaardjury toevoegt.');
          }
          if (jurySettings.standardImageInMedia === true) {
            throw new Error('De standaardjury is al beschikbaar in de mediatab; deze Streamer.bot-actie kan dan niet worden gebruikt.');
          }
          if (typeof setStreamerBotStandardJuryMediaAvailable !== 'function') {
            throw new Error('De mediabediening is niet beschikbaar.');
          }

          setStreamerBotStandardJuryMediaAvailable(true);
          standardJuryMediaStreamerBotUsed = true;
          flash('De standaardjury is beschikbaar in de mediatab als aanvullend jurylid.');
          return true;
        }
        case 'flipPlayerProfile':
          return toggleHostProfileFlip(getRequiredPlayer());
        case 'addBumperSponsor': {
          if (players.length === 0) {
            throw new Error('Start eerst een spel voordat je een bumper-sponsor toevoegt.');
          }
          const sponsorName = typeof args.sponsorName === 'string'
            ? args.sponsorName.trim().slice(0, 60)
            : '';
          if (!sponsorName) {
            throw new Error('Geef een geldige sponsorName mee.');
          }

          const alreadyAdded = roundBumperSponsors.some(sponsor =>
            sponsor.toLocaleLowerCase() === sponsorName.toLocaleLowerCase()
          );
          if (!alreadyAdded) roundBumperSponsors.push(sponsorName);
          flash(alreadyAdded
            ? `${sponsorName} was al als bumper-sponsor toegevoegd.`
            : `${sponsorName} toegevoegd als bumper-sponsor.`);
          return true;
        }
        case 'setQuizName': {
          const titleParts = normalizeHostQuizTitleParts(args.titlePrefix, args.titleSuffix);
          if (!titleParts.titlePrefix) throw new Error('titlePrefix mag niet leeg zijn.');
          const branding = {
            ...(typeof getBrandingSettings === 'function' ? getBrandingSettings() : {}),
            ...titleParts
          };
          if (typeof gameConfig !== 'undefined') {
            gameConfig ||= {};
            gameConfig.settings ||= {};
            gameConfig.settings.branding = branding;
          }
          sendDisplayUpdate({ type: 'branding_update', branding });
          return true;
        }
        case 'swapPlayers':
        case 'swapPlayersKeepScores': {
          const hasPrimaryPlayer = args.playerIndex !== undefined && args.playerIndex !== null &&
            String(args.playerIndex).trim() !== '' ||
            typeof args.playerName === 'string' && args.playerName.trim() !== '';
          const hasSecondaryPlayer = args.otherPlayerIndex !== undefined && args.otherPlayerIndex !== null &&
            String(args.otherPlayerIndex).trim() !== '' ||
            typeof args.otherPlayerName === 'string' && args.otherPlayerName.trim() !== '';
          let playerA;
          let playerB;

          const randomPrimarySelection = !hasPrimaryPlayer && !hasSecondaryPlayer;
          const randomSecondarySelection = hasPrimaryPlayer && !hasSecondaryPlayer;
          if (randomPrimarySelection) {
            if (players.length < 2) {
              throw new Error('Voor een willekeurige wissel zijn minstens twee actieve kandidaten nodig.');
            }
            const firstIndex = Math.floor(Math.random() * players.length);
            let secondIndex = Math.floor(Math.random() * (players.length - 1));
            if (secondIndex >= firstIndex) secondIndex++;
            playerA = players[firstIndex];
            playerB = players[secondIndex];
          } else {
            playerA = getRequiredPlayer();
            if (randomSecondarySelection) {
              const otherPlayers = players.filter(player => player !== playerA);
              if (otherPlayers.length === 0) {
                throw new Error('Voor een willekeurige tweede kandidaat is minstens één andere actieve kandidaat nodig.');
              }
              playerB = otherPlayers[Math.floor(Math.random() * otherPlayers.length)];
            } else {
              playerB = getPlayer(args.otherPlayerIndex, args.otherPlayerName);
            }
            if (!playerB) {
              throw new Error('Tweede kandidaat niet gevonden; geef een geldige otherPlayerIndex of otherPlayerName mee.');
            }
          }
          if (playerA === playerB) throw new Error('Kies twee verschillende kandidaten om te wisselen.');
          if (args.operation === 'swapPlayersKeepScores') {
            const indexA = players.indexOf(playerA);
            const indexB = players.indexOf(playerB);
            [players[indexA], players[indexB]] = [playerB, playerA];
            [playerA.index, playerB.index] = [playerB.index, playerA.index];
            [playerA.position, playerB.position] = [playerB.position, playerA.position];
            if (perRoundState?.round === 'galerij') {
              syncGalerijActivePlayerIndex();
              renderGalerijHostUI();
              sendGalerijDisplayUpdate();
            }
          } else {
            [playerA.seconds, playerB.seconds] = [playerB.seconds, playerA.seconds];
          }
          renderPlayers();
          if (args.operation === 'swapPlayersKeepScores' &&
              perRoundState?.round === 'finale' && roundRunning &&
              perRoundState.finale?.questions && !perRoundState.finale.gameEnded) {
            const finale = perRoundState.finale;
            if (finale.currentQuestion) {
              renderFinaleHostUI(finale.awaitingHostNext ? 'answered' : 'main');
              sendFinaleDisplayUpdate('update', 'scene-round-finale-main');
            } else {
              renderFinaleHostUI('pre_start', finale.afvallerOriginalIndex);
              sendFinaleDisplayUpdate('update', 'scene-round-finale-pre', { afvallerIndex: -1 });
            }
          }
          const randomSelectionPrefix = randomPrimarySelection
            ? 'Geen kandidaten herkend; willekeurig gekozen: '
            : randomSecondarySelection
              ? `Geen tweede kandidaat herkend; ${playerA.name} blijft gekozen en ${playerB.name} is willekeurig gekozen. `
              : '';
          flash(args.operation === 'swapPlayersKeepScores'
            ? `${randomSelectionPrefix}${playerA.name} en ${playerB.name} wisselen van stoel; hun scores blijven bij hen.`
            : `${randomSelectionPrefix}De scores van ${playerA.name} en ${playerB.name} zijn gewisseld; de stoelen blijven gelijk.`);
          return true;
        }
        default:
          throw new Error(`Onbekende Streamer.bot-hostactie: ${String(args.operation)}`);
      }
    default:
      throw new Error(`Onbekende Streamer.bot-opdracht: ${request.name}`);
  }
}

function isStreamerBotHostClockRunning() {
  return !!thinkingTimerInterval ||
    (typeof klok369IsPlaying !== 'undefined' && klok369IsPlaying);
}

function captureStreamerBotHostActionState(request) {
  const args = request?.arguments || {};
  const player = getStreamerBotHostRequestPlayer(args.playerIndex, args.playerName);
  return {
    player,
    playerScore: player?.seconds,
    activePlayerIndex,
    players: players.map(candidate => ({
      player: candidate,
      index: candidate.index,
      position: candidate.position,
      seconds: candidate.seconds
    })),
    title: typeof getBrandingFullTitle === 'function' ? getBrandingFullTitle() : '',
    sponsorExists: typeof args.sponsorName === 'string' &&
      roundBumperSponsors.some(sponsor =>
        sponsor.toLocaleLowerCase() === args.sponsorName.trim().toLocaleLowerCase()
      ),
    revealChoices: args.operation === 'revealAnswer'
      ? getHostRevealChoices().map(choice => choice.answer)
      : []
  };
}

function getStreamerBotHostActionLog(request, previousState) {
  const args = request?.arguments || {};
  if (args.discordDonationLog !== true || !getDiscordWebhookSettings()) return '';

  const operation = args.operation;
  const descriptions = {
    addScore: 'seconden geven aan kandidaat',
    subtractScore: 'seconden afnemen van kandidaat',
    setScore: 'de score van een kandidaat instellen',
    flipPlayerProfile: 'de profielfoto van een kandidaat omdraaien',
    addBumperSponsor: 'de naam aan de rondebumper toevoegen',
    setQuizName: 'de quiznaam aanpassen',
    swapPlayersKeepScores: 'twee kandidaten van stoel laten wisselen',
    giveTurn: 'een kandidaat de beurt geven',
    revealAnswer: 'een nog niet onthuld antwoord in de huidige vraag zichtbaar maken',
    slowDownTimer: 'de klok van een kandidaat twee keer zo langzaam laten lopen',
    speedUpTimer: 'de klok van een kandidaat twee keer zo snel laten lopen',
    enableStandardJuryMedia: 'Maarten van Rossem als extra jurylid tonen',
    doubleAnswerPoints: 'een kandidaat bij de eerstvolgende vraag dubbele antwoordpunten geven',
    swapPlayers: 'de scores van twee kandidaten wisselen'
  };
  const description = descriptions[operation];
  if (!description) return '';

  const player = previousState.player;
  const playerName = player?.name || 'onbekende kandidaat';
  let outcome = '';
  switch (operation) {
    case 'addScore':
    case 'subtractScore':
    case 'setScore': {
      const newScore = player?.seconds;
      if (Number.isFinite(previousState.playerScore) && Number.isFinite(newScore)) {
        const change = newScore - previousState.playerScore;
        outcome = change === 0
          ? operation === 'subtractScore' && args.minimumScore === 100 && newScore <= 100
            ? `${playerName} had ${newScore} seconden; er zijn geen seconden afgenomen omdat de score niet onder 100 zakt.`
            : `${playerName}: geen wijziging; score blijft ${newScore} seconden.`
          : `${playerName}: score gewijzigd van ${previousState.playerScore} naar ${newScore} seconden (${change > 0 ? '+' : ''}${change}).`;
      }
      break;
    }
    case 'flipPlayerProfile':
      outcome = `De profielfoto van ${playerName} is ${flippedPlayerProfiles.has(player.index) ? 'ondersteboven gezet' : 'teruggedraaid'}.`;
      break;
    case 'addBumperSponsor': {
      const sponsorName = typeof args.sponsorName === 'string' ? args.sponsorName.trim() : '';
      outcome = previousState.sponsorExists
        ? `${sponsorName} stond al op de rondebumper.`
        : `Aan de rondebumper toegevoegd: "Mede mogelijk gemaakt door: ${sponsorName}".`;
      break;
    }
    case 'setQuizName': {
      const title = typeof getBrandingFullTitle === 'function' ? getBrandingFullTitle() : '';
      outcome = `Quiznaam gewijzigd van "${previousState.title}" naar "${title}".`;
      break;
    }
    case 'swapPlayersKeepScores': {
      const movedPlayers = previousState.players
        .filter(entry => entry.player.index !== entry.index || entry.player.position !== entry.position)
        .map(entry => entry.player.name);
      outcome = movedPlayers.length >= 2
        ? `${movedPlayers[0]} en ${movedPlayers[1]} hebben van stoel gewisseld; hun scores bleven gelijk.`
        : 'De stoelen zijn gewisseld; de scores bleven gelijk.';
      break;
    }
    case 'swapPlayers': {
      const changedScores = previousState.players
        .filter(entry => entry.player.seconds !== entry.seconds)
        .map(entry => `${entry.player.name}: ${entry.seconds} → ${entry.player.seconds} seconden`);
      outcome = changedScores.length
        ? `Scores gewisseld: ${changedScores.join('; ')}.`
        : 'De scores zijn niet gewijzigd.';
      break;
    }
    case 'giveTurn': {
      const activePlayer = players.find(candidate => candidate.index === activePlayerIndex);
      const previousPlayer = players.find(candidate => candidate.index === previousState.activePlayerIndex);
      outcome = `De beurt is gegeven aan ${activePlayer?.name || playerName}${previousPlayer ? ` (was ${previousPlayer.name})` : ''}.`;
      break;
    }
    case 'revealAnswer': {
      const remainingChoices = getHostRevealChoices().map(choice => choice.answer);
      const revealedAnswer = previousState.revealChoices.find(answer => {
        const remainingIndex = remainingChoices.indexOf(answer);
        if (remainingIndex < 0) return true;
        remainingChoices.splice(remainingIndex, 1);
        return false;
      });
      outcome = revealedAnswer
        ? `Onthuld antwoord: ${revealedAnswer}.`
        : 'Er is een antwoord onthuld.';
      break;
    }
    case 'slowDownTimer':
    case 'speedUpTimer': {
      const isCurrentTurn = thinkingTimerInterval &&
        thinkingTimerPlayer === player &&
        getHostTimerActivePlayer() === player;
      const speed = operation === 'speedUpTimer' ? 'twee keer zo snel' : 'twee keer zo langzaam';
      outcome = `De klok van ${playerName} is ${isCurrentTurn ? `nu ${speed}` : `ingesteld om de volgende beurt ${speed} te lopen`}.`;
      break;
    }
    case 'doubleAnswerPoints':
      outcome = `Dubbele antwoordpunten ingesteld voor de eerstvolgende vraag van ${playerName}.`;
      break;
    case 'enableStandardJuryMedia':
      outcome = 'Maarten van Rossem is beschikbaar als extra jurylid in de mediatab.';
      break;
  }

  const donorName = typeof args.donationName === 'string' && args.donationName.trim()
    ? args.donationName.trim()
    : 'onbekend';
  const rawAmount = String(args.donationAmount || '').trim();
  const amountCents = Number.isSafeInteger(args.donationAmountCents)
    ? args.donationAmountCents
    : null;
  const rawAmountValue = rawAmount.replace(/[^\d.,+-]/g, '').slice(0, 40);
  const donationAmount = amountCents === null
    ? (rawAmountValue ? `€${rawAmountValue}` : '')
    : formatDiscordDonationAmount(amountCents);
  return `**Donatieactie**\n${donorName}${donationAmount ? ` (${donationAmount})` : ''}: Volgende actie wordt uitgevoerd: ${description}.${outcome ? `\n${outcome}` : ''}`;
}

function notifyStreamerBotRequestListsUpdated() {
  window.dispatchEvent(new CustomEvent('slimstemens:streamerbot-request-lists-updated', {
    detail: {
      pending: pendingStreamerBotHostRequests.slice(),
      recent: recentStreamerBotHostRequests.slice()
    }
  }));
}

function applyAndRecordStreamerBotHostRequest(request, notify = true) {
  resolveMissingStreamerBotHostRequestPlayer(request);
  const args = request?.arguments && typeof request.arguments === 'object'
    ? request.arguments
    : {};
  const previousState = captureStreamerBotHostActionState(request);
  const player = isStreamerBotStackableAction(request)
    ? getStreamerBotHostRequestPlayer(args.playerIndex, args.playerName)
    : undefined;
  const windowKey = player
    ? getStreamerBotStackActionWindow(request, player)
    : null;
  const result = applyStreamerBotHostRequest(request);
  if (result !== false) {
    if (windowKey) consumedStreamerBotStackActionWindows.add(windowKey);
    recentStreamerBotHostRequests.unshift({
      request,
      executedAt: Date.now()
    });
    recentStreamerBotHostRequests.length = Math.min(
      recentStreamerBotHostRequests.length,
      recentStreamerBotHostRequestLimit
    );
    const actionLog = getStreamerBotHostActionLog(request, previousState);
    if (actionLog) sendDiscordWebhookMessage(actionLog);
  }
  if (notify) notifyStreamerBotRequestListsUpdated();
  return result;
}

function flushPendingStreamerBotHostRequests() {
  if (pendingStreamerBotHostRequests.length === 0) {
    return 0;
  }

  const requests = pendingStreamerBotHostRequests.splice(0);
  let appliedCount = 0;
  let processedCount = 0;
  for (let index = 0; index < requests.length; index++) {
    const request = requests[index];
    try {
      if (!isStreamerBotHostRequestReady(request)) {
        pendingStreamerBotHostRequests.push(request);
        continue;
      }
      processedCount++;
      if (applyAndRecordStreamerBotHostRequest(request, false) !== false) {
        appliedCount++;
      }
    } catch (error) {
      processedCount++;
      console.error('Uitgestelde Streamer.bot-hostopdracht mislukt:', error);
      flash(`Uitgestelde Streamer.bot-opdracht mislukt: ${error.message || error}`);
    }
  }

  notifyStreamerBotRequestListsUpdated();
  if (processedCount > 0) {
    window.dispatchEvent(new CustomEvent('slimstemens:streamerbot-host-requests-applied', {
      detail: { appliedCount, totalCount: processedCount }
    }));
  }
  return appliedCount;
}

window.flushPendingStreamerBotHostRequests = flushPendingStreamerBotHostRequests;
window.executeStreamerBotHostRequest = function executeStreamerBotHostRequest(request) {
  if (!hostCheatsEnabled) {
    throw new Error('Streamer.bot-opdrachten zijn alleen beschikbaar met uitgebreide hostmodus.');
  }
  if (!request || typeof request !== 'object' || typeof request.name !== 'string') {
    throw new TypeError('Ongeldige Streamer.bot-opdracht.');
  }

  if (!isStreamerBotHostRequestReady(request)) {
    pendingStreamerBotHostRequests.push(request);
    notifyStreamerBotRequestListsUpdated();
    flash(`Streamer.bot-opdracht staat in de wachtrij (${pendingStreamerBotHostRequests.length}).`);
    return 'queued';
  }

  return applyAndRecordStreamerBotHostRequest(request);
};
window.executeQueuedStreamerBotHostRequest = function executeQueuedStreamerBotHostRequest(index) {
  if (!hostCheatsEnabled) {
    throw new Error('Streamer.bot-opdrachten zijn alleen beschikbaar met uitgebreide hostmodus.');
  }
  if (!Number.isInteger(index) || index < 0 || index >= pendingStreamerBotHostRequests.length) {
    return false;
  }

  const request = pendingStreamerBotHostRequests[index];
  if (request?.arguments?.operation !== 'revealAnswer') {
    throw new TypeError('Alleen opdrachten voor antwoord onthullen kunnen handmatig worden gestart.');
  }

  const result = applyAndRecordStreamerBotHostRequest(request, false);
  if (result === false) {
    notifyStreamerBotRequestListsUpdated();
    return 'unavailable';
  }

  pendingStreamerBotHostRequests.splice(index, 1);
  notifyStreamerBotRequestListsUpdated();
  return true;
};

document.getElementById('hostCheatsEnabledCheckbox')?.addEventListener('change', event => {
  hostCheatsEnabled = event.currentTarget.checked;
  let cancelledStreamerBotRequests = 0;
  if (!hostCheatsEnabled) {
    cancelledStreamerBotRequests = pendingStreamerBotHostRequests.length;
    pendingStreamerBotHostRequests.length = 0;
    consumedStreamerBotStackActionWindows.clear();
    notifyStreamerBotRequestListsUpdated();
    pendingHostTimerSpeeds.clear();
    pendingHostTimerSpeedStacks.clear();
    pendingHostAnswerMultipliers.clear();
    pendingHostAnswerMultiplierStacks.clear();
    activeHostAnswerMultipliers.clear();
    resetHostTimerSpeed();
  } else {
    const branding = typeof getBrandingSettings === 'function' ? getBrandingSettings() : null;
    const titlePrefixInput = document.getElementById('hostCheatQuizTitlePrefix');
    const titleSuffixInput = document.getElementById('hostCheatQuizTitleSuffix');
    if (branding && titlePrefixInput && titleSuffixInput) {
      titlePrefixInput.value = branding.titlePrefix;
      titleSuffixInput.value = branding.titleSuffix;
    }
    renderHostCheatControls();
  }
  if (cancelledStreamerBotRequests > 0) {
    flash(`${cancelledStreamerBotRequests} uitgestelde Streamer.bot-hostactie(s) geannuleerd.`);
  }
});

document.getElementById('hostCheatAddScore')?.addEventListener('click', () => {
  const player = getHostCheatSelectedPlayer();
  if (!player) return flash('Selecteer eerst een kandidaat.');
  applyHostScoreChange(player, 'add', document.getElementById('hostCheatAmount').valueAsNumber);
});

document.getElementById('hostCheatSubtractScore')?.addEventListener('click', () => {
  const player = getHostCheatSelectedPlayer();
  if (!player) return flash('Selecteer eerst een kandidaat.');
  applyHostScoreChange(player, 'subtract', document.getElementById('hostCheatAmount').valueAsNumber);
});

document.getElementById('hostCheatSetScore')?.addEventListener('click', () => {
  const player = getHostCheatSelectedPlayer();
  if (!player) return flash('Selecteer eerst een kandidaat.');
  applyHostScoreChange(player, 'set', document.getElementById('hostCheatAmount').valueAsNumber);
});

document.getElementById('hostCheatGiveTurn')?.addEventListener('click', () => {
  const player = getHostCheatSelectedPlayer();
  if (!player) return flash('Selecteer eerst een kandidaat.');
  setHostActivePlayer(player);
});

document.getElementById('hostCheatDoubleTimer')?.addEventListener('click', () => {
  const player = getHostCheatSelectedPlayer();
  if (!player) return flash('Selecteer eerst een kandidaat.');
  const isCurrentTurn = thinkingTimerInterval &&
    thinkingTimerPlayer === player &&
    getHostTimerActivePlayer() === player;
  const currentSpeed = isCurrentTurn
    ? hostTimerSpeed
    : (pendingHostTimerSpeeds.get(player) || 1);
  setHostTimerSpeed(player, currentSpeed === 2 ? 1 : 2);
});

document.getElementById('hostCheatHalfTimer')?.addEventListener('click', () => {
  const player = getHostCheatSelectedPlayer();
  if (!player) return flash('Selecteer eerst een kandidaat.');
  const isCurrentTurn = thinkingTimerInterval &&
    thinkingTimerPlayer === player &&
    getHostTimerActivePlayer() === player;
  const currentSpeed = isCurrentTurn
    ? hostTimerSpeed
    : (pendingHostTimerSpeeds.get(player) || 1);
  setHostTimerSpeed(player, currentSpeed === 0.5 ? 1 : 0.5);
});

document.getElementById('hostCheatNormalTimer')?.addEventListener('click', () => {
  const player = getHostCheatSelectedPlayer();
  if (!player) return flash('Selecteer eerst een kandidaat.');
  const isCurrentTurn = thinkingTimerInterval &&
    thinkingTimerPlayer === player &&
    getHostTimerActivePlayer() === player;
  const currentSpeed = isCurrentTurn
    ? hostTimerSpeed
    : (pendingHostTimerSpeeds.get(player) ?? 1);
  if (currentSpeed === 1) return;
  setHostTimerSpeed(player, 1);
});

document.getElementById('hostCheatPlayer')?.addEventListener('change', renderHostCheatControls);

document.getElementById('hostCheatDoubleAnswerPoints')?.addEventListener('click', () => {
  const player = getHostCheatSelectedPlayer();
  if (player) setHostAnswerMultiplier(player, 2);
});

document.getElementById('hostCheatHalfAnswerPoints')?.addEventListener('click', () => {
  const player = getHostCheatSelectedPlayer();
  if (player) setHostAnswerMultiplier(player, 0.5);
});

document.getElementById('hostCheatRevealAnswer')?.addEventListener('click', revealRandomHostAnswer);

document.getElementById('hostCheatSetQuizName')?.addEventListener('click', () => {
  if (!hostCheatsEnabled) return;
  const titlePrefixInput = document.getElementById('hostCheatQuizTitlePrefix');
  const titleSuffixInput = document.getElementById('hostCheatQuizTitleSuffix');
  const titleParts = normalizeHostQuizTitleParts(titlePrefixInput?.value, titleSuffixInput?.value);
  if (!titleParts.titlePrefix) {
    flash('Voer tekst in voor het logo.');
    return;
  }

  const wasTruncated =
    titleParts.titlePrefix.length + titleParts.titleSuffix.length <
    String(titlePrefixInput?.value || '').trim().length +
    String(titleSuffixInput?.value || '').trim().length;
  titlePrefixInput.value = titleParts.titlePrefix;
  titleSuffixInput.value = titleParts.titleSuffix;
  const branding = {
    ...(typeof getBrandingSettings === 'function' ? getBrandingSettings() : {}),
    ...titleParts
  };
  if (typeof gameConfig !== 'undefined') {
    gameConfig ||= {};
    gameConfig.settings ||= {};
    gameConfig.settings.branding = branding;
  }
  sendDisplayUpdate({ type: 'branding_update', branding });
  if (wasTruncated) flash(`Quiznaam ingekort tot maximaal ${MAX_HOST_QUIZ_TITLE_LENGTH} tekens.`);
});

document.getElementById('hostCheatSwapPlayers')?.addEventListener('click', () => {
  if (!hostCheatsEnabled) return;
  const playerA = players.find(player =>
    String(player.index) === document.getElementById('hostCheatSwapPlayerA')?.value);
  const playerB = players.find(player =>
    String(player.index) === document.getElementById('hostCheatSwapPlayerB')?.value);
  if (!playerA || !playerB) return flash('Selecteer twee kandidaten om te wisselen.');
  if (playerA === playerB) return flash('Kies twee verschillende kandidaten.');
  [playerA.name, playerB.name] = [playerB.name, playerA.name];
  [playerA.photoUrl, playerB.photoUrl] = [playerB.photoUrl, playerA.photoUrl];

  renderPlayers();
  flash(`${playerA.name} en ${playerB.name} wisselen van stoel en score.`);
});

function flash(text){
  let f = document.getElementById('hostFlashMessage');
  if (!f) {
    f = document.createElement('div');
    f.id = 'hostFlashMessage';
    f.className = 'flash';
    document.body.appendChild(f);
  }
  f.textContent = text;
  clearTimeout(flashTimeout);
  flashTimeout = setTimeout(() => {
    f.remove();
    flashTimeout = null;
  }, 2200);

  
  sendDisplayUpdate({ type: 'flash', text });
}

function clearPreFinaleBonusControls() {
  const area = document.getElementById('preFinaleBonusControls');
  if (area) area.innerHTML = '';
}

function grantPreFinaleBonus(seconds = 30) {
  if (perRoundState?.round === 'finale') {
    flash('Bonus is niet beschikbaar tijdens de finale.');
    return;
  }

  players.forEach(p => {
    p.seconds += seconds;
  });

  renderPlayers();
  if (typeof playSFX === 'function') playSFX('SFX/30.mp3');
  flash(`Quizmaster bonus: iedereen +${seconds} seconden.`);
  clearPreFinaleBonusControls();
}

function showPreFinaleBonusControls(seconds = 30) {
  if (perRoundState?.round === 'finale') return;

  const area = document.getElementById('preFinaleBonusControls');
  if (!area) return;
  if (area.querySelector('#preFinaleBonusBtn')) return;

  const btn = document.createElement('button');
  btn.id = 'preFinaleBonusBtn';
  btn.className = 'secondary';
  btn.textContent = `Geef iedereen ${seconds} seconden`;
  btn.addEventListener('click', () => grantPreFinaleBonus(seconds));
  area.appendChild(btn);
  renderPlayers();
}

function highlightActive(){
  flash('Beurt: ' + (players[activePlayerIndex]?players[activePlayerIndex].name:'-'));
}

function stopLoopTimerSFX() {
  
  if (loopTimerAudio) {
    loopTimerAudio = null;
  }
  
  stopLoopSFX('timer');
}

function resetHostTimerSpeed(nextPlayer = null) {
  hostTimerSpeed = 1;
  thinkingTimerTickProgress = 0;
  thinkingTimerPlayer = nextPlayer;
  setLoopSFXPlaybackRate('timer', 1);
  renderHostCheatControls();
}

function activateHostTimerSpeed(player) {
  thinkingTimerActivationId++;
  const stackedSpeeds = pendingHostTimerSpeedStacks.get(player);
  if (stackedSpeeds?.length) {
    hostTimerSpeed = stackedSpeeds.shift();
    if (stackedSpeeds.length === 0) {
      pendingHostTimerSpeedStacks.delete(player);
    }
  } else {
    hostTimerSpeed = pendingHostTimerSpeeds.get(player) ?? 1;
    pendingHostTimerSpeeds.delete(player);
  }
  thinkingTimerTickProgress = 0;
  thinkingTimerPlayer = player;
  setLoopSFXPlaybackRate('timer', hostTimerSpeed);
  renderHostCheatControls();
}

function stopThinkingCountdownTimer(playEndSound = false, flushPendingActions = true) {
  if (thinkingTimerInterval) {
    clearInterval(thinkingTimerInterval);
    thinkingTimerInterval = null;
  }

  resetHostTimerSpeed();
  stopLoopTimerSFX();

  if (playEndSound && typeof playSFX === 'function') {
    playSFX('SFX/klokeind.mp3');
  }

  if (flushPendingActions) {
    flushPendingStreamerBotHostRequests();
  }
}

function startThinkingCountdownTimer(options = {}) {
  const {
    getActivePlayer,
    onTick,
    onTimeout,
    onStartMessage = null,
    startAudio = true
  } = options;

  if (typeof getActivePlayer !== 'function') {
    console.warn('startThinkingCountdownTimer: getActivePlayer ontbreekt of is geen functie.');
    return false;
  }

  stopThinkingCountdownTimer(false, false);

  const initialPlayer = getActivePlayer();
  if (!initialPlayer) {
    flushPendingStreamerBotHostRequests();
    return false;
  }

  activateHostTimerSpeed(initialPlayer);
  activateHostAnswerMultiplier(initialPlayer, getHostQuestionReference());
  if (startAudio) {
    playLoopSFX('SFX/klok2.mp3', 'timer', hostTimerSpeed);
  }

  if (onStartMessage) {
    flash(onStartMessage);
  }

  thinkingTimerInterval = setInterval(() => {
    const activePlayer = getActivePlayer();
    if (!activePlayer) {
      stopThinkingCountdownTimer(false);
      return;
    }

    if (activePlayer !== thinkingTimerPlayer) {
      activateHostTimerSpeed(activePlayer);
      activateHostAnswerMultiplier(activePlayer, getHostQuestionReference());
      flushPendingStreamerBotHostRequests();
    }
    thinkingTimerTickProgress += hostTimerSpeed;
    if (thinkingTimerTickProgress < 2) return;
    thinkingTimerTickProgress -= 2;

    activePlayer.seconds = Math.max(0, activePlayer.seconds - 1);

    if (typeof onTick === 'function') {
      onTick(activePlayer);
    }

    if (activePlayer.seconds <= 0) {
      stopThinkingCountdownTimer(false, false);

      try {
        if (typeof onTimeout === 'function') {
          onTimeout(activePlayer);
        }
      } finally {
        flushPendingStreamerBotHostRequests();
      }
    }
  }, 500);

  flushPendingStreamerBotHostRequests();
  renderHostCheatControls();
  return true;
}

function getStarterOrderByLowestSeconds(maxCount = null) {
  const ordered = players
    .map((p, i) => ({ i, seconds: p.seconds }))
    .sort((a, b) => a.seconds - b.seconds || a.i - b.i)
    .map(p => p.i);

  if (typeof maxCount === 'number' && maxCount > 0) {
    return ordered.slice(0, maxCount);
  }

  return ordered;
}

function shuffleArrayShared(array) {
  const arr = Array.isArray(array) ? array.slice() : [];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function stopAllTimers(){
  if(globalTimerInterval){ clearInterval(globalTimerInterval); globalTimerInterval=null; }
  stopThinkingCountdownTimer(false);
}

function updateRoundsSequence() {
  const playerCount = playerModeSettings.playerCount;
  
  if (playerCount === 1) {
    // Bij 1 speler: finale overslaan
    roundsSequence = ["threeSixNine","opendeur","puzzel","galerij","collectief"];
    console.log(`Rounds aangepast voor ${playerCount} speler: Finale overgeslagen`);
  } else {
    // Bij 2-3 spelers: inclusief finale
    roundsSequence = ["threeSixNine","opendeur","puzzel","galerij","collectief","finale"];
  }
}




function niceRoundName(key){
  const map = {
    threeSixNine:'3-6-9',
    opendeur:'Open Deur',
    puzzel:'Puzzel',
    galerij:'Galerij',
    collectief:'Collectief Geheugen',
    finale:'Finale'
  };
  return map[key] || key;
}

function startRound(roundKey) {
  if (
    roundKey === 'opendeur' &&
    typeof validateOpenDeurVideoThumbnails === 'function' &&
    !validateOpenDeurVideoThumbnails()
  ) {
    return;
  }

  const roundControls = document.getElementById('roundControls');
  if (roundControls) {
    roundControls.innerHTML = '';
  }

  // Als bumpers enabled zijn, toon eerst de bumper
  if (bumpersEnabled) {
    showRoundBumper(roundKey, (bumperId) => startRoundAfterBumper(roundKey, bumperId));
  } else {
    startRoundAfterBumper(roundKey);
  }
}

function startRoundAfterBumper(roundKey, bumperId) {
  const preserveQuestionQuarter = !bumpersEnabled;
  if (typeof window.resetPerspectiveMenuSelection === 'function') {
    window.resetPerspectiveMenuSelection({ preserveQuestionQuarter });
  }

  roundRunning = true;
  perRoundState = { round: roundKey, roundComplete: false };
  lastDiscordRoundKey = null;
  lastDiscordTurnSignature = null;
  lastDiscordQuestionToken = null;
  currentQuestionIndex = 0;
  activePlayerIndex = 0;
  currentRoundEl.textContent = niceRoundName(roundKey);
  if (typeof window.updatePerspectiveMenu === 'function') {
    window.updatePerspectiveMenu({ preserveQuestionQuarter });
  }
  currentQuestionEl.innerHTML = '<em>Ronde gestart - druk op Volgende vraag om te beginnen.</em>';
  hidePresenterScript();
  stopAllTimers();
  clearPreFinaleBonusControls();

  // Verberg intro controls wanneer ronde start
  const introControlArea = document.getElementById('introControlArea');
  if (introControlArea) {
    introControlArea.style.display = 'none';
  }

  if (roundKey === 'threeSixNine') setupThreeSixNineRound();
  else if (roundKey === 'opendeur') {
    if(typeof setupOpenDeurRound==='function') setupOpenDeurRound();
  }

  else if (roundKey === 'puzzel') setupPuzzelRound && setupPuzzelRound();
  else if (roundKey === 'galerij') setupGalerijRound && setupGalerijRound();
  else if (roundKey === 'collectief') setupCollectiefRound && setupCollectiefRound();
  else if (roundKey === 'finale') setupFinaleRound && setupFinaleRound();

  renderPlayers();
  updateRoundNavigationButtons();
  
  startDiscordRoundLogging(roundKey);
  
  sendDisplayUpdate({
      type: 'round_start',
      name: niceRoundName(roundKey),
      key: roundKey,
      players,
      activeIndex: activePlayerIndex,
      bumperId,
      scene: roundKey === 'puzzel' ? 'scene-round-puzzel-waiting' : undefined
  });
}

function canAdvanceToNextRound() {
  if (!Array.isArray(roundsSequence) || roundsSequence.length === 0) return false;

  const currentKey = roundsSequence[currentRoundIndex];
  const hasNextRound = currentRoundIndex < roundsSequence.length - 1;
  const allowSoloEndScreen = playerModeSettings.playerCount === 1 && currentKey === 'collectief';

  return hasNextRound || allowSoloEndScreen;
}

function updateRoundNavigationButtons() {
  const startRoundBtn = document.getElementById('startRound');
  const nextRoundBtn = document.getElementById('nextRound');
  if (!startRoundBtn || !nextRoundBtn) return;

  const expectedCount = playerModeSettings.playerCount;
  const hasValidPlayers = players.length === expectedCount && players.length > 0;
  const hasStartedRound = !!(perRoundState && perRoundState.round);

  if (!safeRoundNavigationEnabled) {
    startRoundBtn.style.display = '';
    nextRoundBtn.style.display = '';
    startRoundBtn.disabled = !hasValidPlayers;
    nextRoundBtn.disabled = !hasValidPlayers;
    return;
  }

  const canStartFirstRound = hasValidPlayers && !hasStartedRound;
  const hasPendingCollectiefTieBreak = perRoundState?.collectief?.tieBreakPending === true;
  const canGoNext = hasValidPlayers && hasStartedRound && perRoundState.roundComplete === true &&
    !hasPendingCollectiefTieBreak && canAdvanceToNextRound();

  startRoundBtn.style.display = canStartFirstRound ? '' : 'none';
  nextRoundBtn.style.display = canGoNext ? '' : 'none';
  startRoundBtn.disabled = !canStartFirstRound;
  nextRoundBtn.disabled = !canGoNext;
}

function markCurrentRoundComplete() {
  if (!perRoundState || !perRoundState.round) return;
  perRoundState.roundComplete = true;
  roundRunning = false;
  updateRoundNavigationButtons();
}

function showRoundBumper(roundKey, callback) {
  const roundTitle = niceRoundName(roundKey);
  const bumperId = `${Date.now()}-${++roundBumperSequence}`;

  if (pendingRoundBumper) {
    clearTimeout(pendingRoundBumper.timeoutId);
  }
  const timeoutId = setTimeout(() => completeRoundBumper(bumperId), 4500);
  pendingRoundBumper = { id: bumperId, callback, timeoutId };

  // Stuur bumper naar display
  sendDisplayUpdate({
    type: 'show_bumper',
    roundTitle,
    sponsors: roundBumperSponsors.slice(),
    bumperId
  });
}

function nextQuestion() {
  if (!roundRunning) { flash('Start eerst een ronde'); return; }
  const r = perRoundState.round;
  if (r === 'threeSixNine') nextThreeSixNineQuestion();
  else if (r==='opendeur' && typeof nextOpenDeurTurn==='function') nextOpenDeurTurn();

  else if (r === 'puzzel' && typeof nextPuzzelQuestion==='function') nextPuzzelQuestion();
  else if (r === 'galerij' && typeof nextGalerijQuestion==='function') nextGalerijQuestion();
  else if (r === 'collectief' && typeof nextCollectiefQuestion==='function') nextCollectiefQuestion();
  else if (r === 'finale' && typeof nextFinaleQuestion==='function') nextFinaleQuestion();
}

function markAnswer(isRight) {
  if (!roundRunning) {
    flash('Er loopt geen actieve ronde.');
    return;
  }
  const r = perRoundState.round;
  if (r === 'threeSixNine') markThreeSixNineAnswer(isRight);
  else if (r === 'opendeur' && typeof markOpenDeurAnswer==='function') markOpenDeurAnswer(isRight);
  else if (r === 'puzzel' && typeof markPuzzelAnswer==='function') markPuzzelAnswer(isRight);
  else if (r === 'galerij' && typeof markGalerijAnswer==='function') markGalerijAnswer(isRight);
  else if (r === 'collectief' && typeof markCollectiefAnswer==='function') markCollectiefAnswer(isRight);
  else if (r === 'finale' && typeof markFinaleAnswer==='function') markFinaleAnswer(isRight);
  renderPlayers();
}

document.getElementById('applyBtn').addEventListener('click', async ()=>{
  const playerCountSelect = parseInt(document.getElementById('playerCountSelect').value) || 3;
  const questionsPerRound = parseInt(document.getElementById('questionsPerRoundSelect').value) || 1;
  
  // Lees bumpers setting
  bumpersEnabled = document.getElementById('bumpersEnabledCheckbox').checked;
  
  // Lees intro setting
  introEnabled = document.getElementById('introEnabledCheckbox').checked;
  introText = document.getElementById('introText').value.trim();
  
  // Sla player mode settings op
  playerModeSettings = {
    playerCount: playerCountSelect,
    questionsPerRound: questionsPerRound
  };
  
  // Sla ook op in config manager
  if (typeof setPlayerModeSettings === 'function') {
    setPlayerModeSettings(playerCountSelect, questionsPerRound);
  }
  const shuffleCustomGamePlayers =
    typeof getPlayerModeSettings === 'function' &&
    getPlayerModeSettings().shufflePlayers === true;
  
  // Update rounds sequence op basis van player count
  updateRoundsSequence();
  
  const nameInputs = Array.from(document.querySelectorAll('.playerName')).filter((_, i) => i < playerCountSelect);
  const photoInputs = Array.from(document.querySelectorAll('.playerPhoto')).filter((_, i) => i < playerCountSelect);
  
  startSeconds = parseInt(document.getElementById('startSeconds').value)||60;
  standardJuryMediaStreamerBotUsed = false;
  setStreamerBotStandardJuryMediaAvailable(false);
  pendingStreamerBotHostRequests.length = 0;
  recentStreamerBotHostRequests.length = 0;
  consumedStreamerBotStackActionWindows.clear();
  flippedPlayerProfiles.clear();
  notifyStreamerBotRequestListsUpdated();
  pendingHostTimerSpeeds.clear();
  pendingHostTimerSpeedStacks.clear();
  pendingHostAnswerMultipliers.clear();
  pendingHostAnswerMultiplierStacks.clear();
  activeHostAnswerMultipliers.clear();
  roundBumperSponsors.length = 0;

  
  players = await Promise.all(nameInputs.map(async (nameInput, i) => {
    const name = nameInput.value.trim() || nameInput.placeholder || `Kandidaat ${i+1}`;
    const photoInput = photoInputs[i];
    let photoUrl = 'assets/avatar.png'; 

    // Controleer eerst of foto van config beschikbaar is
    if (window.playerPhotosFromConfig && window.playerPhotosFromConfig[i]) {
      photoUrl = window.playerPhotosFromConfig[i];
      console.log(`✅ Speler ${i} "${name}": foto van config`);
    }
    // Anders: gebruik foto van file input als aanwezig
    else if (photoInput && photoInput.files && photoInput.files[0]) {
      photoUrl = await readFileAsDataURL(photoInput.files[0]);
      console.log(`✅ Speler ${i} "${name}": foto van file input`);
    } else {
      console.log(`⚠️ Speler ${i} "${name}": standaard avatar`);
    }

    return { name, seconds: startSeconds, index: i, position: i, photoUrl };
  }));

  if (shuffleCustomGamePlayers) {
    players = shuffleArrayShared(players).map((player, index) => ({
      ...player,
      index,
      position: index
    }));
  }

  // Sla originele volgorde op voor later herstellen in finale
  originalPlayersOrder = JSON.parse(JSON.stringify(players));

  playerCountEl.textContent = players.length;
  renderPlayers();
  perRoundState = {};
  roundRunning = false;
  currentRoundIndex = 0;
  currentRoundEl.textContent = '-';
  updateRoundNavigationButtons();
  if (typeof window.resetPerspectiveMenuSelection === 'function') {
    window.resetPerspectiveMenuSelection();
  }

  sendDisplayUpdate({
      type: 'scene_change',
      scene: 'lobby',
      players: players 
  });
  sendDisplayUpdate({ type: 'universal_perspective', fullscreenLobby: false, playerIndex: null });

  if (!showPresenterScriptForPhase('lobbyBeforeThreeSixNine')) {
    hidePresenterScript();
  }
  
  window.dispatchEvent(new Event('slimstemens:game-started'));
  const modeText = playerCountSelect === 1 ? `${questionsPerRound} vraag/vragen per ronde` : '';
  flash(`Spel aangemaakt met ${playerCountSelect} speler(s) ${modeText} - klaar om te starten`);
});


document.getElementById('resetBtn').addEventListener('click', ()=>{
  window.dispatchEvent(new Event('slimstemens:game-reset'));
  standardJuryMediaStreamerBotUsed = false;
  setStreamerBotStandardJuryMediaAvailable(false);
  pendingStreamerBotHostRequests.length = 0;
  recentStreamerBotHostRequests.length = 0;
  consumedStreamerBotStackActionWindows.clear();
  notifyStreamerBotRequestListsUpdated();
  pendingHostTimerSpeeds.clear();
  pendingHostTimerSpeedStacks.clear();
  pendingHostAnswerMultipliers.clear();
  pendingHostAnswerMultiplierStacks.clear();
  activeHostAnswerMultipliers.clear();
  roundBumperSponsors.length = 0;
  flippedPlayerProfiles.clear();
  players = [];
  renderPlayers();
  currentRoundIndex = 0;
  perRoundState = {};
  roundRunning = false;
  currentRoundEl.textContent = '-';
  currentQuestionEl.innerHTML = '<em>Spel gereset</em>';
  if (typeof window.resetPerspectiveMenuSelection === 'function') {
    window.resetPerspectiveMenuSelection();
  }
  sendDisplayUpdate({ type: 'universal_perspective', fullscreenLobby: false, playerIndex: null });
  hidePresenterScript();
  stopAllTimers();
  updateRoundNavigationButtons();
  flash('Spel gereset');
});

const electronGameMediaBridge = window.slimstemensDesktopBridge;
if (electronGameMediaBridge && typeof electronGameMediaBridge.setGameMediaInUse === 'function') {
  window.addEventListener('slimstemens:game-started', () => {
    electronGameMediaBridge.setGameMediaInUse(true).catch((error) => {
      console.error('Electron kon game-media niet als actief markeren:', error);
    });
  });
  window.addEventListener('slimstemens:game-reset', () => {
    electronGameMediaBridge.setGameMediaInUse(false).catch((error) => {
      console.error('Electron kon game-media niet vrijgeven:', error);
    });
  });
}

document.getElementById('startRound').addEventListener('click', ()=>{
  const expectedCount = playerModeSettings.playerCount;
  if(players.length !== expectedCount){ 
    flash(`Maak eerst het spel aan met ${expectedCount} kandidaat/kandidaten`); 
    return; 
  }
  if (safeRoundNavigationEnabled && perRoundState?.round) {
    flash('Veilige modus: gebruik pas "Volgende ronde" nadat de huidige ronde is afgerond.');
    return;
  }
  currentRoundIndex = currentRoundIndex % roundsSequence.length;
  startRound(roundsSequence[currentRoundIndex]);
});

document.getElementById('nextRound').addEventListener('click', ()=>{
  const expectedCount = playerModeSettings.playerCount;
  if (players.length !== expectedCount || players.length === 0) {
    flash(`Maak eerst het spel aan met ${expectedCount} kandidaat/kandidaten`);
    updateRoundNavigationButtons();
    return;
  }

  if (perRoundState?.collectief?.tieBreakPending === true) {
    flash('Bepaal eerst de afvaller of de Slimste van de Dag.');
    return;
  }

  if (safeRoundNavigationEnabled && (!perRoundState?.round || perRoundState.roundComplete !== true)) {
    flash('Veilige modus: deze ronde is nog niet klaar om door te gaan.');
    return;
  }

  // Bij 1 speler en einde van collectief: toon eindstand
  if (playerModeSettings.playerCount === 1 && 
      currentRoundIndex < roundsSequence.length && 
      roundsSequence[currentRoundIndex] === 'collectief') {
    if (typeof window.resetPerspectiveMenuSelection === 'function') {
      window.resetPerspectiveMenuSelection();
    }

    // Toon solo eindscherm op display
    const player = players[0];
    
    // Speel finale geluid af
    if (typeof playSFX === 'function') playSFX('SFX/finale.mp3');
    
    sendDisplayUpdate({
      type: 'game_end',
      key: 'solo_end',
      scene: 'solo-game-end',
      player: player,
      finalSeconds: Math.floor(player.seconds)
    });
    flash('Solo spel afgelopen! Eindstand wordt getoond op display.');
    return;
  }

  currentRoundIndex++;
  if(currentRoundIndex>=roundsSequence.length) currentRoundIndex = roundsSequence.length-1;
  startRound(roundsSequence[currentRoundIndex]);
});

const safeRoundNavigationCheckbox = document.getElementById('safeRoundNavigationCheckbox');
if (safeRoundNavigationCheckbox) {
  safeRoundNavigationCheckbox.addEventListener('change', (event) => {
    safeRoundNavigationEnabled = !!event.target.checked;
    updateRoundNavigationButtons();
    flash(
      safeRoundNavigationEnabled
        ? 'Veilige rondeknoppen ingeschakeld.'
        : 'Veilige rondeknoppen uitgeschakeld.'
    );
  });
}

function toggleAudio(audioObj) {
  if (!audioObj) return;
  
  audioObj.pause(); 
  audioObj.currentTime = 0;
  audioObj.play()
    .then(() => console.log('Audio gestart:', audioObj.src))
    .catch(err => console.warn('Audio kon niet starten:', err));
}

// Audio Buttons - met null checks
const stingBtn = document.getElementById('playSting');
if (stingBtn) {
  stingBtn.addEventListener('click', () => {
    sendDisplayUpdate({ type: 'audio', action: 'play', src: 'SFX/generiek.mp3' });
  });
}

const bumperBtn = document.getElementById('playBumper');
if (bumperBtn) {
  bumperBtn.addEventListener('click', () => {
    sendDisplayUpdate({ type: 'audio', action: 'play', src: 'SFX/snd_bumper.mp3' });
  });
}

const applauseBtn = document.getElementById('playApplause');
if (applauseBtn) {
  applauseBtn.addEventListener('click', () => {
    sendDisplayUpdate({ type: 'audio', action: 'play', src: 'SFX/applause.ogg' });
  });
}

const goedBtn = document.getElementById('playGoed');
if (goedBtn) {
  goedBtn.addEventListener('click', () => {
    sendDisplayUpdate({ type: 'audio', action: 'play', src: 'SFX/goed.mp3' });
  });
}

const klokBtn = document.getElementById('playKlok');
if (klokBtn) {
  klokBtn.addEventListener('click', () => {
    playLoopSFX('SFX/klok2.mp3', 'timer');
    startLoopTimer();
  });
}

const stopKlokBtn = document.getElementById('stopKlokFout');
if (stopKlokBtn) {
  stopKlokBtn.addEventListener('click', () => {
    stopLoopTimerSFX(); 
    playSFX('SFX/fout.mp3');
    if(loopTimerInterval){
      clearInterval(loopTimerInterval);
      loopTimerInterval = null;
    }
  });
}

const klokEindBtn = document.getElementById('playKlokEind');
if (klokEindBtn) {
  klokEindBtn.addEventListener('click', () => {
    playSFX('SFX/klokeind.mp3');
  });
}


const finalBumperBtn = document.getElementById('playFinaleBumper');
if (finalBumperBtn) {
  finalBumperBtn.addEventListener('click', () => {
    playSFX('SFX/finale.mp3');
  });
}

const collectiefEndSelect = document.getElementById('collectiefEndOption');
if (collectiefEndSelect) {
  collectiefEndSelect.addEventListener('change', (e)=>{
    collectiefEndOption = e.target.value;
  });
}

let loopTimerInterval = null;   

function startLoopTimer() {
    
    if(loopTimerInterval){
        clearInterval(loopTimerInterval);
    }

    
    loopTimerSeconds = 0;

    
    let timerDisplay = document.getElementById('loopTimerDisplay');
    if(!timerDisplay){
        const btn = document.getElementById('playKlok');
        timerDisplay = document.createElement('div');
        timerDisplay.id = 'loopTimerDisplay';
        timerDisplay.style.fontSize = '14px';
        timerDisplay.style.color = '#c084fc';
        timerDisplay.style.marginTop = '4px';
        btn.parentNode.insertBefore(timerDisplay, btn.nextSibling);
    }

    
    timerDisplay.textContent = fmtS(loopTimerSeconds) + 's';

loopTimerInterval = setInterval(() => {
        loopTimerSeconds++;
        timerDisplay.textContent = fmtS(loopTimerSeconds) + 's';

        
        sendDisplayUpdate({ 
            type: 'timer_update', 
            seconds: loopTimerSeconds, 
            activeIndex: activePlayerIndex 
        }); 
        
    }, 1000);
}

// Intro Start knop
document.addEventListener('DOMContentLoaded', () => {
  const introPerspectives = {
    'introPerspectiveFull': 'full',
    'introPerspectiveCand1': 'cand1',
    'introPerspectiveCand2': 'cand2',
    'introPerspectiveCand3': 'cand3'
  };
  let activeIntroPerspective = 'full';
  const updateIntroPerspectiveButtons = () => {
    for (const [btnId, perspective] of Object.entries(introPerspectives)) {
      document.getElementById(btnId)?.setAttribute(
        'aria-pressed',
        String(activeIntroPerspective === perspective)
      );
    }
  };

  const startIntroBtn = document.getElementById('startIntroBtn');
  if (startIntroBtn) {
    startIntroBtn.addEventListener('click', function() {
      console.log('🎬 Start Intro knop geklikt');
      
      if (!introEnabled) {
        console.warn('⚠️ Intro niet ingeschakeld');
        alert('Intro is niet ingeschakeld!');
        return;
      }
      
      // Lees intro-tekst rechtstreeks uit input element
      const introTextInput = document.getElementById('introText');
      const finalIntroText = introTextInput ? introTextInput.value.trim() : '';
      
      console.log('📤 Stuur intro_start bericht');
      console.log('- ingeschakeld:', introEnabled);
      console.log('- tekst:', finalIntroText || '(leeg)');
      
      // Stuur WebSocket bericht naar display
      sendDisplayUpdate({
        type: 'intro_start',
        text: finalIntroText || ''
      });
      activeIntroPerspective = 'full';
      updateIntroPerspectiveButtons();
      
      // Toon intro script voor presentator
      const introScriptArea = document.getElementById('introScriptArea');
      const introScriptTitle = document.getElementById('introScriptTitle');
      const introScriptText = document.getElementById('introScriptText');
      if (introScriptArea && introScriptText) {
        if (finalIntroText) {
          if (introScriptTitle) {
            introScriptTitle.textContent = 'Presentatorscript - Intro';
          }
          introScriptText.textContent = finalIntroText;
          introScriptArea.style.display = 'block';
        } else {
          introScriptArea.style.display = 'none';
        }
      }
      
      // Toon video controls
      document.getElementById('playIntroVideo').style.display = 'inline-block';
      document.getElementById('introPerspectiveFull').style.display = 'inline-block';
      document.getElementById('introPerspectiveCand1').style.display = 'inline-block';
      document.getElementById('introPerspectiveCand2').style.display = 'inline-block';
      document.getElementById('introPerspectiveCand3').style.display = 'inline-block';
      document.getElementById('stopIntroBtn').style.display = 'inline-block';
      
      // Verberg Start Intro knop
      startIntroBtn.style.display = 'none';
    });
  } else {
    console.error('❌ Start Intro knop niet gevonden in HTML');
  }
  
  // Play Video knop
  const playIntroVideo = document.getElementById('playIntroVideo');
  if (playIntroVideo) {
    playIntroVideo.addEventListener('click', function() {
      console.log('▶️ Speel Video knop geklikt');
      sendDisplayUpdate({ type: 'intro_play_video' });
    });
  }
  
  // Perspectief knoppen
  for (const [btnId, perspective] of Object.entries(introPerspectives)) {
    const btn = document.getElementById(btnId);
    if (btn) {
      btn.addEventListener('click', function() {
        activeIntroPerspective =
          activeIntroPerspective === perspective && perspective !== 'full'
            ? 'full'
            : perspective;
        updateIntroPerspectiveButtons();
        console.log(`🔄 Perspectief wissel naar: ${activeIntroPerspective}`);
        sendDisplayUpdate({ 
          type: 'intro_perspective',
          perspective: activeIntroPerspective
        });
      });
    }
  }
  
  // Stop Intro knop
  const stopIntroBtn = document.getElementById('stopIntroBtn');
  if (stopIntroBtn) {
    stopIntroBtn.addEventListener('click', function() {
      console.log('⏹️ Stop Intro knop geklikt');
      sendDisplayUpdate({ type: 'intro_stop' });
      activeIntroPerspective = 'full';
      updateIntroPerspectiveButtons();
      
      // Verberg intro script
      const introScriptArea = document.getElementById('introScriptArea');
      if (introScriptArea) {
        introScriptArea.style.display = 'none';
      }

      showPresenterScriptForPhase('lobbyBeforeThreeSixNine');
      
      // Reset button visibility
      startIntroBtn.style.display = 'inline-block';
      playIntroVideo.style.display = 'none';
      document.getElementById('introPerspectiveFull').style.display = 'none';
      document.getElementById('introPerspectiveCand1').style.display = 'none';
      document.getElementById('introPerspectiveCand2').style.display = 'none';
      document.getElementById('introPerspectiveCand3').style.display = 'none';
      stopIntroBtn.style.display = 'none';
    });
  }
});

renderPlayers();
updateRoundNavigationButtons();
console.log('Core.js geladen - basisfunctionaliteit actief');

function shouldIgnoreHotkeys(event) {
  if (event.ctrlKey || event.altKey || event.metaKey) return true;
  const target = event.target;
  if (!target) return false;
  const tag = target.tagName ? target.tagName.toLowerCase() : '';
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
}

function handleRoundHotkey(key) {
  if (!roundRunning) return false;
  if (!perRoundState || !perRoundState.round) return false;

  const round = perRoundState.round;
  const numberIndex = /^[1-9]$/.test(key) ? parseInt(key, 10) - 1 : null;

  if (key === 'n' && typeof nextQuestion === 'function') {
    nextQuestion();
    return true;
  }

  if (key === 't') {
    if (round === 'opendeur') {
      if (perRoundState?.openDeurAwaitingReturn || !perRoundState?.currentQuestion) return false;
      if (typeof startOpenDeurTimer === 'function') { startOpenDeurTimer(); return true; }
      return false;
    }
    if (round === 'puzzel' && typeof startPuzzelTimer === 'function') { startPuzzelTimer(); return true; }
    if (round === 'galerij' && typeof startGalerijTimer === 'function') { startGalerijTimer(); return true; }
    if (round === 'collectief' && typeof startCollectiefTimer === 'function') { startCollectiefTimer(); return true; }
    if (round === 'finale' && typeof startFinaleTimer === 'function') { startFinaleTimer(); return true; }
  }

  if (key === 'k' && round === 'threeSixNine' && typeof klok369_toggleLoop === 'function') {
    klok369_toggleLoop();
    return true;
  }

  if (key === 'g') {
    if (round === 'threeSixNine' && typeof markThreeSixNineAnswer === 'function') {
      markThreeSixNineAnswer(true);
      if (typeof playSFX === 'function') playSFX('SFX/goed.mp3');
      return true;
    }
    if (round === 'galerij' && typeof markGalerijAnswer === 'function' && galleryPhase === 'main') {
      const img = galleryImages[galleryIndex];
      if (img) {
        markGalerijAnswer(true, img.answer);
        return true;
      }
    }
  }

  if (key === 'f') {
    if (round === 'threeSixNine' && typeof markThreeSixNineAnswer === 'function') {
      markThreeSixNineAnswer(false);
      if (typeof playSFX === 'function') playSFX('SFX/fout.mp3');
      return true;
    }
  }

  if (key === 'p') {
    if (round === 'opendeur') {
      if (perRoundState?.openDeurAwaitingReturn || !perRoundState?.currentQuestion) return false;
      if (typeof passOpenDeur === 'function') { passOpenDeur(); return true; }
      return false;
    }
    if (round === 'puzzel' && typeof passPuzzel === 'function') { passPuzzel(); return true; }
    if (round === 'galerij') {
      if (galleryPhase === 'aanvul' && typeof nextAanvulTurn === 'function') { nextAanvulTurn(); return true; }
      if (typeof markGalerijAnswer === 'function' && galleryPhase === 'main') {
        const img = galleryImages[galleryIndex];
        if (img) { markGalerijAnswer(false, img.answer); return true; }
      }
    }
    if (round === 'collectief' && typeof passCollectief === 'function') { passCollectief(); return true; }
    if (round === 'finale' && typeof passFinale === 'function') { passFinale(); return true; }
  }

  if (round === 'threeSixNine' && perRoundState.currentQuestion && typeof getThreeSixNineMediaUrls === 'function') {
    const mediaItems = typeof getThreeSixNineMediaItems === 'function'
      ? getThreeSixNineMediaItems(perRoundState.currentQuestion)
      : [];
    const firstMediaIndex = (mediaType) => mediaItems.findIndex((media) => media.type === mediaType);

    if (key === 'q' && firstMediaIndex('photo') >= 0 && typeof toggleThreeSixNinePhoto === 'function') {
      toggleThreeSixNinePhoto(firstMediaIndex('photo'));
      return true;
    }
    if (key === 'w' && firstMediaIndex('audio') >= 0 && typeof playThreeSixNineAudio === 'function') {
      playThreeSixNineAudio(firstMediaIndex('audio'));
      return true;
    }
    if (key === 'e' && firstMediaIndex('video') >= 0 && typeof playThreeSixNineVideo === 'function') {
      playThreeSixNineVideo(firstMediaIndex('video'));
      return true;
    }
  }

  if (round === 'galerij') {
    if (key === 'arrowleft' && galleryPhase === 'slideshow' && typeof showPreviousSlideshow === 'function') {
      showPreviousSlideshow();
      return true;
    }

    if (key === 'arrowright' && galleryPhase === 'slideshow' && typeof showNextSlideshow === 'function') {
      showNextSlideshow();
      return true;
    }

    if (key === 'b' && galleryPhase === 'slideshow' && typeof forceSlideshowPhaseOnDisplay === 'function') {
      forceSlideshowPhaseOnDisplay();
      return true;
    }

    if (key === 's') {
      if (galleryPhase === 'pre' && typeof startGalerijForPlayer === 'function') {
        startGalerijForPlayer(galleryPlayerIndex);
        return true;
      }

      const hasNextGalerijStarter = Array.isArray(galerijStarterOrder) && (galerijStarterTurn + 1) < galerijStarterOrder.length;
      if ((galleryPhase === 'slideshow' || galleryPhase === 'done' || galleryPhase === 'all-found') && hasNextGalerijStarter && typeof startNextGalerijStarter === 'function') {
        startNextGalerijStarter();
        return true;
      }
      if (galleryPhase === 'all-found' && !hasNextGalerijStarter && typeof endGalerijRound === 'function') {
        endGalerijRound();
        return true;
      }
    }
  }

  if (key === 'r' && round === 'opendeur' && typeof returnToOpenDeurQuestioners === 'function') {
    const hasReturnButton = !!document.querySelector('#roundControls .highlight-return');
    if (hasReturnButton) {
      returnToOpenDeurQuestioners();
      return true;
    }
  }

  if (key === 'v' && round === 'collectief' && typeof startCollectiefVideo === 'function') {
    if (perRoundState?.collectief?.hostPhase === 'pre') {
      startCollectiefVideo();
      return true;
    }
  }

  if (numberIndex !== null) {
    if (round === 'opendeur') {
      if (perRoundState?.openDeurAwaitingReturn) return false;
      if (!perRoundState?.currentQuestion && typeof chooseOpenDeurQuestion === 'function') {
        const remainingQuestions = (perRoundState?.questions || []).filter((q) => !q.played);
        if (numberIndex < remainingQuestions.length) {
          const chosenQuestion = remainingQuestions[numberIndex];
          const questionIndex = perRoundState.questions.indexOf(chosenQuestion);
          if (questionIndex !== -1) {
            chooseOpenDeurQuestion(questionIndex);
            return true;
          }
        }
      }

      if (typeof markOpenDeurAnswer === 'function') {
        const answers = perRoundState?.currentQuestion?.answersDisplay || [];
        if (numberIndex < answers.length) {
          markOpenDeurAnswer(numberIndex);
          return true;
        }
      }
    }

    if (round === 'collectief' && typeof markCollectiefAnswer === 'function') {
      const currentQuestion = perRoundState?.collectief?.questions?.[perRoundState?.collectief?.currentQuestionIndex] || null;
      const answers = currentQuestion?.answers || [];
      if (numberIndex < answers.length) {
        markCollectiefAnswer(numberIndex);
        return true;
      }
    }

    if (round === 'finale' && typeof markFinaleAnswer === 'function') {
      const currentQuestion = perRoundState?.finale?.currentQuestion || null;
      const answers = currentQuestion?.answers || [];
      if (numberIndex < answers.length) {
        markFinaleAnswer(numberIndex);
        return true;
      }
    }

    if (round === 'puzzel' && typeof markPuzzelLink === 'function') {
      const puzzel = perRoundState?.currentPuzzel || null;
      const links = puzzel?.links || [];
      if (numberIndex < links.length) {
        markPuzzelLink(links[numberIndex].link);
        return true;
      }
    }

    if (round === 'galerij' && galleryPhase === 'aanvul' && typeof markAanvulAnswer === 'function') {
      if (numberIndex < passedImages.length) {
        markAanvulAnswer(passedImages[numberIndex]);
        return true;
      }
    }
  }

  return false;
}

document.addEventListener('keydown', (event) => {
  if (shouldIgnoreHotkeys(event)) return;
  const key = event.key.toLowerCase();
  if (handleRoundHotkey(key)) {
    event.preventDefault();
    if (typeof window.dismissScoreboard === 'function') window.dismissScoreboard();
  }
});