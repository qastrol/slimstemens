let currentGallery = null;
let galleryImages = [];
let galleryAllImages = [];
let galerijReviewFilterDisabled = false;
let galerijReviewPhaseInitialized = false;
let galleryIndex = 0;
let passedImages = [];
let galleryPhase = 'pre'; 
let galleryPlayerIndex = 0;

let galerijManualAssignmentEnabled = false;
let galerijAvailableGalleries = [];
let galerijAssignedGalleries = {};




let galleryTimerRunning = false;

let galerijRoundOrder = []; 
let galerijStarterOrder = [];
let galerijStarterTurn = 0;

function getGalerijAdvancedPerspectiveUpdateData() {
  if (
    window.advancedAutomaticSceneChangesEnabled !== true ||
    window.automaticSceneChangesEnabled !== true
  ) {
    return {};
  }

  const usesQuestionQuarter = ['pre', 'main', 'aanvul', 'all-found'].includes(galleryPhase);
  return {
    advancedPerspectiveCycleActive: true,
    questionQuarterPerspective: usesQuestionQuarter
      ? window.getAdvancedQuestionQuarterPerspective?.(!galleryTimerRunning) || null
      : null
  };
}

function syncGalerijActivePlayerIndex() {
  if (galleryPhase === 'aanvul' && currentAanvulPlayer) {
    const aanvulPlayerIndex = players.findIndex(p => p === currentAanvulPlayer || p.name === currentAanvulPlayer.name);
    if (aanvulPlayerIndex !== -1) {
      activePlayerIndex = aanvulPlayerIndex;
      return activePlayerIndex;
    }
  }

  activePlayerIndex = galleryPlayerIndex;
  return activePlayerIndex;
}

function sendGalerijDisplayUpdate() {
  const resolvedActiveIndex = syncGalerijActivePlayerIndex();
  const baseData = {
    activeIndex: resolvedActiveIndex,
    playersData: players
  };
  const galleryPreloadData = window.slimstemensDesktopBridge
    ? { galleryImageSources: galleryImages.map(img => img.src) }
    : {};

  if (galleryPhase === 'pre') {
    if (typeof sendRoundDisplayUpdate === 'function') {
      sendRoundDisplayUpdate({
        type: 'update',
        key: 'galerij',
        scene: 'scene-round-galerij-pre',
        ...baseData,
        extraData: getGalerijAdvancedPerspectiveUpdateData()
      });
    } else {
      sendDisplayUpdate({
        type: 'update',
        key: 'galerij',
        scene: 'scene-round-galerij-pre',
        players: players,
        activeIndex: galleryPlayerIndex,
        ...getGalerijAdvancedPerspectiveUpdateData()
      });
      if (typeof window.applyAutomaticScenePerspective === 'function') {
        window.applyAutomaticScenePerspective('miniLobby');
      }
    }
  } else if (galleryPhase === 'main') {
    const img = galleryImages[galleryIndex];
    const extraData = {
      galleryTheme: currentGallery.theme,
      imageSrc: img?.src,
      activePlayer: players[galleryPlayerIndex],
      imageIndex: galleryIndex,
      totalImages: galleryImages.length,
      automaticSceneChangesEnabled: window.automaticSceneChangesEnabled === true,
      timerRunning: galleryTimerRunning,
      ...getGalerijAdvancedPerspectiveUpdateData(),
      ...galleryPreloadData
    };
    if (typeof sendRoundDisplayUpdate === 'function') {
      sendRoundDisplayUpdate({
        type: 'update',
        key: 'galerij',
        scene: 'scene-round-galerij-main',
        ...baseData,
        extraData
      });
    } else {
      sendDisplayUpdate({
        type: 'update',
        key: 'galerij',
        scene: 'scene-round-galerij-main',
        players: players,
        activeIndex: galleryPlayerIndex,
        ...extraData
      });
    }
  } else if (galleryPhase === 'aanvul' || galleryPhase === 'all-found') {
    const aanvulPlayerIndex = currentAanvulPlayer ? players.findIndex(p => p.name === currentAanvulPlayer.name) : resolvedActiveIndex;
    const extraData = {
      galleryTheme: currentGallery.theme,
      answers: (galleryPhase === 'all-found'
        ? galleryAllImages
        : galleryImages).map(img => ({
        text: img.answer,
        found: img.found || false,
        points: img.points ?? 15
      })),
      showLobbyDuringFill: galleryPhase === 'aanvul' &&
        getRoundSetting('galerij', 'showLobbyDuringFill', false) === true,
      allFound: galleryPhase === 'all-found' && galleryAllImages.every(img => img.found),
      showFoundAnswers: galleryPhase === 'all-found',
      activePlayer: currentAanvulPlayer,
      automaticSceneChangesEnabled: window.automaticSceneChangesEnabled === true,
      timerRunning: galleryTimerRunning,
      ...getGalerijAdvancedPerspectiveUpdateData()
    };
    if (typeof sendRoundDisplayUpdate === 'function') {
      sendRoundDisplayUpdate({
        type: 'update',
        key: 'galerij',
        scene: 'scene-round-galerij-aanvul',
        activeIndex: aanvulPlayerIndex,
        playersData: players,
        extraData
      });
    } else {
      sendDisplayUpdate({
        type: 'update',
        key: 'galerij',
        scene: 'scene-round-galerij-aanvul',
        players: players,
        activeIndex: aanvulPlayerIndex,
        ...extraData
      });
    }
  } else if (galleryPhase === 'slideshow') {
    const img = galleryImages[galleryIndex];
    const extraData = {
      galleryTheme: currentGallery.theme,
      imageSrc: img?.src,
      imageAnswer: img?.answer,
      imageIndex: galleryIndex,
      totalImages: galleryImages.length,
      activePlayer: players[galleryPlayerIndex],
      automaticSceneChangesEnabled: window.automaticSceneChangesEnabled === true,
      timerRunning: galleryTimerRunning,
      ...getGalerijAdvancedPerspectiveUpdateData(),
      ...galleryPreloadData
    };
    if (typeof sendRoundDisplayUpdate === 'function') {
      sendRoundDisplayUpdate({
        type: 'update',
        key: 'galerij',
        scene: 'scene-round-galerij-slideshow',
        ...baseData,
        extraData
      });
    } else {
      sendDisplayUpdate({
        type: 'update',
        key: 'galerij',
        scene: 'scene-round-galerij-slideshow',
        players: players,
        activeIndex: galleryPlayerIndex,
        ...extraData
      });
    }
  }
}


function setupGalerijRound() {
  // Stop klok als deze loopt (exclusief voor 3-6-9)
  if (typeof klok369_stopLoop === 'function') {
    klok369_stopLoop();
    klok369_resetTimer();
  }
  
  galleryPhase = 'pre';
  galleryPlayerIndex = 0;
  currentGallery = null;
  galleryImages = [];
  galleryAllImages = [];
  galleryIndex = 0;
  passedImages = [];
  perRoundState.galerijFirstQuestionReached = false;
  aanvulQueue = [];
  currentAanvulPlayer = null;
  stopGalerijTimer(false); 
  
  // Haal vragen op met fallback naar standaard vragen
  const questionsToUse = getQuestionsForRound('galerij', galerijQuestions);
  
  console.log('📸 Galerij setup - questionsToUse:', questionsToUse);
  
  // Valideer dat de vragen de juiste structuur hebben
  if (!Array.isArray(questionsToUse) || questionsToUse.length === 0) {
    flash('Fout: Geen galerijvragen beschikbaar.');
    console.error('setupGalerijRound: questionsToUse is leeg of geen array');
    return;
  }
  
  // Valideer elke galerij
  questionsToUse.forEach((gallery, index) => {
    if (!gallery.images || !Array.isArray(gallery.images)) {
      console.warn(`⚠️ Galerij ${index} (${gallery.theme || 'onbekend'}) heeft geen images array!`);
    } else {
      console.log(`✅ Galerij ${index}: ${gallery.theme} (${gallery.images.length} afbeeldingen)`);
    }
  });
  
  // Bepaal aantal gallerijen op basis van player mode
  const galerieCount = (typeof playerModeSettings !== 'undefined' && playerModeSettings.playerCount === 1) 
    ? playerModeSettings.questionsPerRound 
    : Math.min(3, players.length);

  galerijStarterOrder = (typeof getStarterOrderByLowestSeconds === 'function')
    ? getStarterOrderByLowestSeconds(galerieCount)
    : players
        .map((p, i) => ({ i, seconds: p.seconds }))
        .sort((a, b) => a.seconds - b.seconds || a.i - b.i)
        .map(p => p.i)
        .slice(0, galerieCount);
  galerijStarterTurn = 0;
  galleryPlayerIndex = galerijStarterOrder[0] ?? 0;
  syncGalerijActivePlayerIndex();

  galerijAssignedGalleries = {};

  // Check of handmatige toewijzing actief is
  galerijManualAssignmentEnabled = isManualGalleryAssignmentEnabled(questionsToUse);

  if (galerijManualAssignmentEnabled) {
    galerijAvailableGalleries = questionsToUse.slice();
    galerijRoundOrder = [];

    if (galerijAvailableGalleries.length < galerieCount) {
      flash('Let op: te weinig galerijen beschikbaar voor alle kandidaten.');
    }
  } else {
    galerijAvailableGalleries = [];
    // Check of shuffle aan of uit staat
    const shouldShuffle = shouldShuffleRound('galerij');
    galerijRoundOrder = shouldShuffle
      ? (typeof shuffleArrayShared === 'function' ? shuffleArrayShared(questionsToUse) : questionsToUse.slice()).slice(0, galerieCount)
      : questionsToUse.slice(0, galerieCount);
  }

  renderGalerijHostUI();

  if (typeof showPresenterScriptForPhase === 'function') {
    showPresenterScriptForPhase('galerijFirstQuestion');
  }

  flash('Galerijronde klaar om te starten.');
  
  sendGalerijDisplayUpdate();
  if (typeof window.applyAutomaticScenePerspective === 'function') {
    window.applyAutomaticScenePerspective('miniLobby');
  }
}

function isManualGalleryAssignmentEnabled(questionsToUse) {
  const hasCustomGalerij = typeof gameConfig !== 'undefined' && Array.isArray(gameConfig?.galerij) && gameConfig.galerij.length > 0;
  const manualEnabled = typeof getRoundSetting === 'function'
    ? getRoundSetting('galerij', 'manualAssignment', false) === true
    : false;
  const hasQuestions = Array.isArray(questionsToUse) && questionsToUse.length > 0;

  return manualEnabled && hasCustomGalerij && hasQuestions;
}

function buildGalerijSelectOptions() {
  if (!galerijAvailableGalleries.length) {
    return '<option value="">Geen galerijen beschikbaar</option>';
  }

  return galerijAvailableGalleries.map((gallery, index) => {
    const label = gallery.theme ? gallery.theme : `Galerij ${index + 1}`;
    return `<option value="${index}">${label}</option>`;
  }).join('');
}

function assignGalerijToPlayer(playerIndex) {
  const select = document.getElementById('galerij-select');
  if (!select) return null;

  const selectedIndex = parseInt(select.value, 10);
  if (Number.isNaN(selectedIndex)) return null;

  const selectedGallery = galerijAvailableGalleries[selectedIndex];
  if (!selectedGallery) return null;

  galerijAssignedGalleries[playerIndex] = selectedGallery;
  galerijAvailableGalleries.splice(selectedIndex, 1);

  return selectedGallery;
}

function renderGalerijAssignmentControls(playerIndex) {
  if (!galerijManualAssignmentEnabled) return '';

  const playerName = players[playerIndex] ? players[playerIndex].name : 'kandidaat';
  const selectOptions = buildGalerijSelectOptions();
  const disabled = galerijAvailableGalleries.length === 0 ? 'disabled' : '';

  return `
    <div style="margin-top:8px;">
      <div class="small muted">Kies galerij voor ${playerName}</div>
      <select id="galerij-select" ${disabled}>
        ${selectOptions}
      </select>
    </div>
  `;
}


function startGalerijTimer() {
  const activePlayer = galleryPhase === 'aanvul' ? currentAanvulPlayer : players[galleryPlayerIndex];
  if (!activePlayer) return flash('Fout: Geen actieve speler om de tijd voor te starten.');

  syncGalerijActivePlayerIndex();

  if (typeof startThinkingCountdownTimer !== 'function') {
    flash('Fout: startThinkingCountdownTimer niet gevonden in core.js.');
    return;
  }

  const timerStarted = startThinkingCountdownTimer({
    getActivePlayer: () => (galleryPhase === 'aanvul' ? currentAanvulPlayer : players[galleryPlayerIndex]),
    onStartMessage: `Tijd gestart voor ${activePlayer.name}`,
    onTick: () => {
      syncGalerijActivePlayerIndex();
      renderPlayers(false);
      sendGalerijDisplayUpdate();
    },
    onTimeout: (player) => {
      stopGalerijTimer(true);
      flash(`${player.name} is door zijn tijd heen! Pas/Ga verder.`);
      if (typeof showPreFinaleBonusControls === 'function') showPreFinaleBonusControls();
      if (galleryPhase === 'aanvul') {
        nextAanvulTurn();
      } else {
        const currentImage = galleryImages[galleryIndex];
        if (currentImage) markGalerijAnswer(false, currentImage.answer);
      }
    }
  });

  if (!timerStarted) return;
  galleryTimerRunning = true;
  if (
    window.advancedAutomaticSceneChangesEnabled === true &&
    window.automaticSceneChangesEnabled === true
  ) {
    window.startAdvancedPerspectiveCycle?.();
  }
  sendGalerijDisplayUpdate();
}

function stopGalerijTimerSound() {
  if (typeof stopThinkingCountdownTimer === 'function') {
    stopThinkingCountdownTimer(true);
  }
}

function stopGalerijTimer(playEndSound = false) { 
  if (typeof stopThinkingCountdownTimer === 'function') {
    stopThinkingCountdownTimer(playEndSound);
  }
  
  galleryTimerRunning = false;
  window.stopAdvancedPerspectiveCycle?.(true);
}


function renderGalerijHostUI() {
  const area = document.getElementById('currentQuestion');
  if (!area) return;

  
  const activePlayer = galleryPhase === 'aanvul' ? currentAanvulPlayer : players[galleryPlayerIndex];
  const playerName = activePlayer ? activePlayer.name : '—';
  const nextStarterTurn = galerijStarterTurn + 1;
  const nextPlayerIndex = galerijStarterOrder[nextStarterTurn];
  const nextPlayer = typeof nextPlayerIndex === 'number' ? players[nextPlayerIndex] : null;
  const isLastGallery = nextPlayer === null; 
  const currentAnswerStatus = galleryPhase === 'main' 
    ? (galleryIndex < galleryImages.length ? galleryImages[galleryIndex].answer : '—') 
    : '—';


  if (galleryPhase === 'pre') {
    area.innerHTML = `
      <h3>Galerijronde</h3>
      <p>Kandidaat aan de beurt: <strong>${playerName}</strong></p>
      ${renderGalerijAssignmentControls(galleryPlayerIndex)}
      <button onclick="startGalerijForPlayer(${galleryPlayerIndex})">
        ▶️ Start galerij (${playerName}) (S)
      </button>
    `;
  }
  else if (galleryPhase === 'main') {
    const img = galleryImages[galleryIndex];
    
    
    area.innerHTML = `
      <div class="small muted">Kandidaat: ${playerName}</div>
      <div style="width:480px;height:320px;background:#000;display:flex;align-items:center;justify-content:center;border-radius:8px;margin:8px 0;">
        ${img.src.endsWith('.webm')
          ? `<video src="${img.src}" autoplay loop muted style="max-width:100%;max-height:100%;object-fit:contain;"></video>`
          : `<img src="${img.src}" style="max-width:100%;max-height:100%;object-fit:contain;">`}
      </div>
      <div style="margin-top:4px;"><strong>Antwoord:</strong> ${img.answer}</div>
      ${img.remarks ? `<div class="host-remarks">💬 ${img.remarks}</div>` : ''}
      <div>Afbeelding ${galleryIndex + 1} / ${galleryImages.length}</div>
      <div style="margin-top:8px;">
        <button class="good" onclick="markGalerijAnswer(true, '${img.answer}')">✅ Goed (G)</button>
        <button class="wrong" onclick="markGalerijAnswer(false, '${img.answer}')">⏩ Pas (P)</button>
        ${!galleryTimerRunning ? '<button onclick="startGalerijTimer()" class="secondary" style="margin-left:8px;">Start Timer (T)</button>' : ''}
      </div>
    `;
  }
  else if (galleryPhase === 'aanvul') {
    
    area.innerHTML = `
      <div class="small muted">Beurt: ${playerName}</div>
      <p>Beantwoord de nog openstaande afbeeldingen:</p>
      <button onclick="startGalerijTimer()" class="bank" style="margin-bottom: 10px;" ${galleryTimerRunning ? 'disabled' : ''}>Start tijd (T)</button>
      <div id="aanvul-buttons" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;"></div>
      <div style="margin-top:8px;">
        <button class="secondary" onclick="nextAanvulTurn()">Pas op alle overblijvende antwoorden (P)</button>
      </div>
    `;
    const btnContainer = document.getElementById('aanvul-buttons');
    passedImages.forEach((img, index) => {
      const btn = document.createElement('button');
      btn.textContent = `(${index + 1}) ${img.answer}`;
      btn.className = 'good';
      btn.onclick = () => markAanvulAnswer(img);
      btnContainer.appendChild(btn);
    });
  }
  else if (galleryPhase === 'all-found') {
    const isLastGallery = galerijStarterTurn >= galerijStarterOrder.length - 1;
    area.innerHTML = `
      <h3>Onthulde antwoorden: ${currentGallery.theme}</h3>
      <ul>${galleryAllImages.map(image => `<li>${image.answer}</li>`).join('')}</ul>
      <button onclick="resumeGalerijSlideshow()">Terug naar bespreekfase</button>
      ${!isLastGallery
        ? `${renderGalerijAssignmentControls(nextPlayerIndex)}
           <button class="secondary" onclick="startNextGalerijStarter()" style="margin-left:8px;">Volgende galerij (S)</button>`
        : ''}
    `;
  }
else if (galleryPhase === 'slideshow') {
    const img = galleryImages[galleryIndex];
    const canGoPreviousImage = galleryIndex > 0;
    const canGoNextImage = galleryIndex < (galleryImages.length - 1);
    if (!img) {
      area.innerHTML = `
        <h3>Bespreekfase: ${currentGallery.theme}</h3>
        <p>Alle antwoorden zijn gevonden; er zijn geen foto's om na te bespreken.</p>
        ${isGalerijReviewFilterEnabled() && !galerijReviewFilterDisabled
          ? '<button class="secondary" onclick="includeFoundImagesInReview()">Bespreek ook gevonden foto\'s</button>'
          : ''}
        <button class="secondary" onclick="showAllFoundAnswers()">Toon alle onthulde antwoorden</button>
        ${isLastGallery
          ? '<button onclick="endGalerijRound()">Galerijronde afronden</button>'
          : `${renderGalerijAssignmentControls(nextPlayerIndex)}
             <button onclick="startNextGalerijStarter()">Start volgende galerij (${nextPlayer.name}) (S)</button>`}
      `;
      return;
    }

    area.innerHTML = `
      <h3>Bespreekfase: ${currentGallery.theme}</h3>
      <div style="width:480px;height:320px;background:#000;display:flex;align-items:center;justify-content:center;border-radius:8px;margin:8px 0;">
        ${img.src.endsWith('.webm')
          ? `<video src="${img.src}" autoplay loop muted style="max-width:100%;max-height:100%;object-fit:contain;"></video>`
          : `<img src="${img.src}" style="max-width:100%;max-height:100%;object-fit:contain;">`}
      </div>
      <div style="margin-top:4px;"><strong>Antwoord:</strong> ${img.answer}</div>
      ${img.remarks ? `<div class="host-remarks">💬 ${img.remarks}</div>` : ''}
      <div>Afbeelding ${galleryIndex + 1} / ${galleryImages.length}</div>
      <div style="margin-top:8px;">
        ${canGoPreviousImage ? '<button class="secondary" onclick="showPreviousSlideshow()">Vorige afbeelding (←)</button>' : ''}
        ${canGoNextImage ? '<button class="secondary" onclick="showNextSlideshow()" style="margin-left:8px;">Volgende afbeelding (→)</button>' : ''}
        ${isGalerijReviewFilterEnabled() && !galerijReviewFilterDisabled
          ? '<button class="secondary" onclick="includeFoundImagesInReview()" style="margin-left:8px;">Bespreek ook gevonden foto\'s</button>'
          : ''}
        <button class="secondary" onclick="showAllFoundAnswers()" style="margin-left:8px;">Toon alle onthulde antwoorden</button>
        ${isLastGallery 
          ? `<div></div>` 
           : `${renderGalerijAssignmentControls(nextPlayerIndex)}
             <button onclick="startNextGalerijStarter()" style="margin-left:8px;">Start volgende galerij (${nextPlayer.name}) (S)</button>`}
        <!-- ✅ Knop om display handmatig naar bespreekfase te sturen -->
        <button onclick="forceSlideshowPhaseOnDisplay()" class="secondary" style="margin-left:8px;">➡️ Forceer bespreekfase op display (B)</button>
      </div>
    `;
}
  else if (galleryPhase === 'done') {
    
    area.innerHTML = `
      <h3>✅ Galerijronde afgerond</h3>
      <p>Alle kandidaten hebben hun galerij gehad.</p>
    `;
    
    document.getElementById('nextRound').disabled = false;
  }
}

function forceSlideshowPhaseOnDisplay() {
    if (!currentGallery) return;

    const img = galleryImages[galleryIndex];

    sendDisplayUpdate({
        type: 'update',
        key: 'galerij',
        scene: 'scene-round-galerij-slideshow',
        galleryTheme: currentGallery.theme,
        imageSrc: img?.src,
        imageAnswer: img?.answer, 
        answers: galleryImages.map(p => ({
            text: p.answer,
            found: p.found || false,
            points: p.points ?? 15
        })),
        players: players,
        activePlayer: players[galleryPlayerIndex],
        activeIndex: galleryPlayerIndex,
        imageIndex: galleryIndex, 
        totalImages: galleryImages.length,
        ...(window.slimstemensDesktopBridge
          ? { galleryImageSources: galleryImages.map(image => image.src) }
          : {})
    });

    flash('Display handmatig naar bespreekfase gestuurd.');
}


function startGalerijForPlayer(playerIndex) {
  stopGalerijTimer(false);

  galleryPlayerIndex = playerIndex;
  syncGalerijActivePlayerIndex();
  const orderTurn = galerijStarterOrder.indexOf(playerIndex);
  if (orderTurn !== -1) {
    galerijStarterTurn = orderTurn;
  }
  let selectedGallery = null;

  if (galerijManualAssignmentEnabled) {
    selectedGallery = galerijAssignedGalleries[playerIndex] || assignGalerijToPlayer(playerIndex);
    if (!selectedGallery) {
      flash('Kies eerst een galerij voor deze kandidaat.');
      return;
    }
  } else {
    selectedGallery = galerijRoundOrder[playerIndex % galerijRoundOrder.length];
  }

  // Valideer dat selectedGallery bestaat en een images array heeft
  if (!selectedGallery) {
    flash('Fout: Geen galerij geselecteerd.');
    console.error('startGalerijForPlayer: selectedGallery is null/undefined');
    return;
  }

  if (!Array.isArray(selectedGallery.images) || selectedGallery.images.length === 0) {
    flash('Fout: Galerij heeft geen afbeeldingen.');
    console.error('startGalerijForPlayer: selectedGallery.images ontbreekt of is leeg', selectedGallery);
    return;
  }

  currentGallery = { theme: selectedGallery.theme, folder: selectedGallery.folder };
  
  let count = 10;
  if (typeof galerijPhotoCount !== 'undefined' && !isNaN(galerijPhotoCount)) {
    count = galerijPhotoCount;
  }
  
  // Beperk count tot beschikbare afbeeldingen
  count = Math.min(count, selectedGallery.images.length);
  
  galleryImages = selectedGallery.images
    .slice(0, count)
    .map(image => ({ ...image, found: false }));
  galleryAllImages = galleryImages;
  galerijReviewFilterDisabled = false;
  galerijReviewPhaseInitialized = false;
  galleryIndex = 0;
  passedImages = [];
  galleryPhase = 'main';

  if (!perRoundState.galerijFirstQuestionReached) {
    if (typeof hidePresenterScript === 'function') {
      hidePresenterScript();
    }
    perRoundState.galerijFirstQuestionReached = true;
  }

  console.log(`✅ Galerij gestart: ${currentGallery.theme} met ${galleryImages.length} afbeeldingen`);
  flash(`Start galerij: ${currentGallery.theme}`);

  sendGalerijDisplayUpdate();
  if (typeof window.applyAutomaticScenePerspective === 'function') {
    window.applyAutomaticScenePerspective('player', galleryPlayerIndex, 0);
  }

  startGalerijTimer();
  renderGalerijHostUI();
}

function startNextGalerijStarter() {
  const nextTurn = galerijStarterTurn + 1;
  if (nextTurn >= galerijStarterOrder.length) {
    endGalerijRound();
    return;
  }

  galerijStarterTurn = nextTurn;
  const nextPlayerIndex = galerijStarterOrder[galerijStarterTurn];
  startGalerijForPlayer(nextPlayerIndex);
}

function nextGalerijQuestion() {
    galleryIndex++;
    if (galleryIndex >= galleryImages.length) {
        stopGalerijTimer(true);
        if (passedImages.length > 0) {
            startAanvulPhase();
        } else if (galleryImages.every(image => image.found)) {
            startAllFoundPhase();
        } else {
            startSlideshowPhase();
        }
    } else {
        renderGalerijHostUI();
        sendGalerijDisplayUpdate();
    }
}

function markGalerijAnswer(isRight, answer) {
  const currentPlayer = players[galleryPlayerIndex];
  if (!currentPlayer) return;

  const currentImage = galleryImages[galleryIndex];

  if (isRight) {
    const gained = applyHostAnswerPoints(currentPlayer, 15, currentImage);
    currentPlayer.seconds += gained;
    currentImage.points = gained;
    flash(`Goed! ${answer} levert +${gained}s op voor ${currentPlayer.name}`);
    playSFX('SFX/goed.mp3');
    currentImage.found = true; 
  } else {
    flash(`Pas op ${answer}`);
    if (!passedImages.some(img => img.answer === currentImage.answer)) {
      passedImages.push(currentImage);
    }
  }

  syncGalerijActivePlayerIndex();
  renderPlayers(false);
  
  
  sendGalerijDisplayUpdate();
  
  
  nextGalerijQuestion();
}



function startAanvulPhase() {
    stopGalerijTimer(false);
    galleryPhase = 'aanvul';
    aanvulQueue = players.filter((p,i)=>i!==galleryPlayerIndex).sort((a,b)=>a.seconds-b.seconds);
    nextAanvulTurn();
}

function nextAanvulTurn() {
    stopGalerijTimer(true);
    if (aanvulQueue.length === 0) {
        startSlideshowPhase();
        return;
    }

    currentAanvulPlayer = aanvulQueue.shift();
    renderGalerijHostUI();

    
    const aanvulPlayerIndex = currentAanvulPlayer ? players.findIndex(p => p.name === currentAanvulPlayer.name) : -1;
    if (aanvulPlayerIndex !== -1) {
      activePlayerIndex = aanvulPlayerIndex;
    }

    
    sendGalerijDisplayUpdate();
    if (typeof window.applyAutomaticScenePerspective === 'function') {
      window.applyAutomaticScenePerspective('player', aanvulPlayerIndex);
    }
}

function markAanvulAnswer(img) {
    if (!currentAanvulPlayer) return;

    const gained = applyHostAnswerPoints(currentAanvulPlayer, 15, img);
    currentAanvulPlayer.seconds += gained;
    img.points = gained;
    flash(`${currentAanvulPlayer.name} correct: ${img.answer} (+${gained}s)`);
    playSFX('SFX/goed.mp3');

    
    img.found = true;

    
    passedImages = passedImages.filter(p => p !== img);

    syncGalerijActivePlayerIndex();
    renderPlayers(false);

    
    if (galleryImages.every(p => p.found)) {
        stopGalerijTimer(false);
        startAllFoundPhase();
    } else {
        renderGalerijHostUI(); 
    }

    
    sendGalerijDisplayUpdate();
}

function startAllFoundPhase() {
    stopGalerijTimer(false);
    galleryPhase = 'all-found';
    currentAanvulPlayer = null;
    if (galerijStarterTurn >= galerijStarterOrder.length - 1
        && typeof markCurrentRoundComplete === 'function') {
      markCurrentRoundComplete();
    }
    syncGalerijActivePlayerIndex();
    renderGalerijHostUI();
    sendGalerijDisplayUpdate();
    if (typeof window.applyAutomaticScenePerspective === 'function') {
      window.applyAutomaticScenePerspective('miniLobby');
    }
}

function isGalerijReviewFilterEnabled() {
    return typeof getRoundSetting === 'function'
      && getRoundSetting('galerij', 'onlyUnfoundForReview', false) === true;
}

function startSlideshowPhase(resumeIndex = 0, preserveReviewSelection = false) {
    stopGalerijTimer(false);
    window.setQuestionQuarterPerspective?.(null);
    galleryPhase = 'slideshow';
    if (!preserveReviewSelection) {
      galerijReviewFilterDisabled = false;
      galleryImages = isGalerijReviewFilterEnabled()
        ? galleryAllImages.filter(image => !image.found)
        : galleryAllImages.slice();
    }
    galerijReviewPhaseInitialized = true;
    galleryIndex = Math.min(Math.max(resumeIndex, 0), Math.max(galleryImages.length - 1, 0));
  const isLastGallery = galerijStarterTurn >= (galerijStarterOrder.length - 1);
  if (isLastGallery && typeof markCurrentRoundComplete === 'function') {
    markCurrentRoundComplete();
  }
  syncGalerijActivePlayerIndex();
    renderGalerijHostUI();

    sendDisplayUpdate({
        type: 'update',
        key: 'galerij',
        scene: 'scene-round-galerij-slideshow',
        galleryTheme: currentGallery.theme,
        imageSrc: galleryImages[galleryIndex]?.src,
        imageAnswer: galleryImages[galleryIndex]?.answer, 
        players: players,
        activePlayer: players[galleryPlayerIndex],
        activeIndex: galleryPlayerIndex,
        imageIndex: galleryIndex, 
        totalImages: galleryImages.length 
    });
    if (typeof window.applyAutomaticScenePerspective === 'function') {
      window.applyAutomaticScenePerspective('miniLobby');
    }
}

function resumeGalerijSlideshow() {
    startSlideshowPhase(galerijReviewPhaseInitialized ? galleryIndex : 0, galerijReviewPhaseInitialized);
}

function includeFoundImagesInReview() {
    const currentImage = galleryImages[galleryIndex] || null;
    galerijReviewFilterDisabled = true;
    galleryImages = galleryAllImages.slice();
    const originalIndex = currentImage ? galleryImages.indexOf(currentImage) : -1;
    galleryIndex = originalIndex >= 0 ? originalIndex : 0;
    renderGalerijHostUI();
    sendGalerijDisplayUpdate();
}

function showAllFoundAnswers() {
    galleryPhase = 'all-found';
    renderGalerijHostUI();
    sendGalerijDisplayUpdate();
}

function showNextSlideshow() {
    const isLastGallery = galerijStarterTurn >= galerijStarterOrder.length - 1;

    // Check of we al op de allerlaatste afbeelding van de huidige galerij staan
    if (galleryIndex >= galleryImages.length - 1) {
        if (isLastGallery) {
            endGalerijRound(); // Echte einde van de ronde
            return;
        } else {
            // Voorkom dat de fase op 'done' wordt gezet en dat de index out-of-bounds gaat
            flash(`Galerij van ${players[galleryPlayerIndex].name} besproken. Start de volgende galerij (S).`);
            return;
        }
    }

    // Alleen ophogen als er daadwerkelijk een volgende afbeelding is
    galleryIndex++;
    const currentImage = galleryImages[galleryIndex]; 

    sendDisplayUpdate({
        type: 'update',
        key: 'galerij',
        scene: 'scene-round-galerij-slideshow',
        galleryTheme: currentGallery.theme,
        imageSrc: currentImage?.src,
        imageAnswer: currentImage?.answer, 
        players: players,
        activePlayer: players[galleryPlayerIndex],
        activeIndex: galleryPlayerIndex,
        imageIndex: galleryIndex, 
        totalImages: galleryImages.length 
    });

    renderGalerijHostUI();
}

function showPreviousSlideshow() {
  if (galleryIndex <= 0) {
    renderGalerijHostUI();
    return;
  }

  galleryIndex -= 1;
  const currentImage = galleryImages[galleryIndex];

  sendDisplayUpdate({
    type: 'update',
    key: 'galerij',
    scene: 'scene-round-galerij-slideshow',
    galleryTheme: currentGallery.theme,
    imageSrc: currentImage?.src,
    imageAnswer: currentImage?.answer,
    players: players,
    activePlayer: players[galleryPlayerIndex],
    activeIndex: galleryPlayerIndex,
    imageIndex: galleryIndex,
    totalImages: galleryImages.length
  });

  renderGalerijHostUI();
}


function endGalerijRound() {
    window.stopAdvancedPerspectiveCycle?.();
    window.setQuestionQuarterPerspective?.(null);
    galleryPhase = 'done';
    flash('Galerijronde compleet. Ga naar het eindscherm.');
    renderGalerijHostUI();

    sendDisplayUpdate({
        type: 'round_end',
        key: 'galerij',
        scene: 'scene-round-galerij-done',
        name: 'Galerijronde',
        players: players.map(p => ({ name: p.name, seconds: p.seconds }))
    });
}