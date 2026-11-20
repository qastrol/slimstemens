function getOpenDeurIntroVideoUrl(question) {
  if (!question) return '';
  return String(question.introVideoUrl || question.videoUrl || question.introVideo || question.video || '').trim();
}

function getOpenDeurIntroThumbnailUrl(question) {
  if (!question) return '';
  return String(
    question.introThumbnailUrl ||
    question.thumbnailUrl ||
    question.introImageUrl ||
    question.posterUrl || ''
  ).trim();
}

function validateOpenDeurVideoThumbnails() {
  const questions = getQuestionsForRound('opendeur', openDeurQuestions);
  const questionIndex = questions.findIndex((question) => (
    getOpenDeurIntroVideoUrl(question) && !getOpenDeurIntroThumbnailUrl(question)
  ));

  if (questionIndex !== -1) {
    flash(`Open Deur vraag ${questionIndex + 1}: voeg een thumbnail toe voor de introvideo.`);
    return false;
  }

  return true;
}

let openDeurForcedPerspectiveTimer = null;
let openDeurForcedPerspectiveRequest = 0;
let openDeurPreviewQuestionIndex = null;

function cancelOpenDeurForcedPerspectiveChange() {
  openDeurForcedPerspectiveRequest += 1;
  if (openDeurForcedPerspectiveTimer !== null) {
    clearTimeout(openDeurForcedPerspectiveTimer);
    openDeurForcedPerspectiveTimer = null;
  }
  if (typeof window.cancelAutomaticScenePerspectiveChange === 'function') {
    window.cancelAutomaticScenePerspectiveChange();
  }
}

window.cancelOpenDeurForcedPerspectiveChange = cancelOpenDeurForcedPerspectiveChange;

function showOpenDeurAdvancedPresenterPerspective() {
  if (
    window.advancedAutomaticSceneChangesEnabled !== true ||
    window.automaticSceneChangesEnabled !== true ||
    typeof window.applyOpenDeurAdvancedPerspective !== 'function'
  ) {
    return false;
  }

  cancelOpenDeurForcedPerspectiveChange();
  return window.applyOpenDeurAdvancedPerspective({ type: 'presenter' });
}

function scheduleOpenDeurForcedPerspective(mode, playerIndex = null, delay = 0) {
  cancelOpenDeurForcedPerspectiveChange();
  if (
    window.advancedAutomaticSceneChangesEnabled === true &&
    window.automaticSceneChangesEnabled === true
  ) {
    window.applyOpenDeurForcedPerspective?.(mode, playerIndex, delay);
    showOpenDeurAdvancedPresenterPerspective();
    return;
  }
  if (showOpenDeurAdvancedPresenterPerspective()) return;

  const request = openDeurForcedPerspectiveRequest;
  const question = perRoundState.currentQuestion;

  openDeurForcedPerspectiveTimer = setTimeout(() => {
    openDeurForcedPerspectiveTimer = null;
    if (request !== openDeurForcedPerspectiveRequest) return;
    if (typeof window.applyOpenDeurForcedPerspective !== 'function') return;

    if (mode === 'player' && (
      perRoundState.currentQuestion !== question ||
      perRoundState.openDeurAwaitingReturn ||
      activePlayerIndex !== playerIndex
    )) {
      return;
    }
    window.applyOpenDeurForcedPerspective(mode, playerIndex);
  }, delay);
}

function setupOpenDeurRound() {
  if (!validateOpenDeurVideoThumbnails()) {
    return;
  }

  // Stop klok als deze loopt (exclusief voor 3-6-9)
  window.stopOpenDeurAdvancedPerspectiveCycle?.();
  cancelOpenDeurForcedPerspectiveChange();
  if (typeof klok369_stopLoop === 'function') {
    klok369_stopLoop();
    klok369_resetTimer();
  }
  
  // Haal vragen op met fallback naar standaard vragen
  const questionsToUse = getQuestionsForRound('opendeur', openDeurQuestions);
  
  // Bepaal aantal vragen op basis van player mode
  const questionsCount = (typeof playerModeSettings !== 'undefined' && playerModeSettings.playerCount === 1) 
    ? playerModeSettings.questionsPerRound 
    : Math.min(3, players.length);
  
  if (typeof questionsToUse === 'undefined' || questionsToUse.length < questionsCount) {
      flash(`Fout: Onvoldoende Open Deur-vragen beschikbaar (minstens ${questionsCount} nodig).`);
      return;
  }

  // Check of shuffle aan of uit staat
  const shouldShuffle = shouldShuffleRound('opendeur');
  const orderedQuestions = shouldShuffle
    ? (typeof shuffleArrayShared === 'function' ? shuffleArrayShared(questionsToUse) : questionsToUse.slice())
    : questionsToUse;
  perRoundState.questions = orderedQuestions.slice(0, questionsCount).map((q, index) => ({
      ...q,
      
      fromPlayerIndex: index, 
      played: false 
  }));

  perRoundState.remainingPlayers = (typeof getStarterOrderByLowestSeconds === 'function')
    ? getStarterOrderByLowestSeconds()
    : players
        .map((p, i) => ({ i, seconds: p.seconds }))
        .sort((a, b) => a.seconds - b.seconds || a.i - b.i)
        .map(p => p.i);
  perRoundState.openDeurStarterOrder = [...perRoundState.remainingPlayers];
  perRoundState.playersWhoChoseQuestion = []; 
  perRoundState.currentQuestion = null;
  perRoundState.openDeurAwaitingReturn = false;
  perRoundState.allPlayersHavePassed = false;
  perRoundState.openDeurFirstQuestionReached = false;
  openDeurPreviewQuestionIndex = null;
  currentQuestionIndex = 0;


activePlayerIndex = perRoundState.remainingPlayers[0];
highlightActive();

currentQuestionEl.innerHTML = `
  <em>Open Deur: kies een vraag van een van de drie vraagstellers.</em><br>
  <em><strong>${players[activePlayerIndex].name}</strong> is aan de beurt om een vraagsteller te kiezen.</em>
  <div id="opendeurChoices" style="margin-top:1em"></div>
`;

renderOpenDeurChoices();

  if (typeof showPresenterScriptForPhase === 'function') {
    showPresenterScriptForPhase('openDeurFirstQuestion');
  }


  
  sendOpenDeurDisplayUpdate('round_start', 'scene-round-opendeur-vragensteller');
  scheduleOpenDeurForcedPerspective('normal');
}

function renderOpenDeurChoices() {
  const cont = document.getElementById('opendeurChoices');
  if (!cont) return; 
  cont.innerHTML = '';

  if (openDeurPreviewQuestionIndex !== null) {
    const previewQuestion = perRoundState.questions[openDeurPreviewQuestionIndex];
    if (!previewQuestion || previewQuestion.played) {
      openDeurPreviewQuestionIndex = null;
    } else {
      const prompt = document.createElement('p');
      prompt.textContent = `Naar de video of vraag van ${previewQuestion.from} gaan?`;
      cont.appendChild(prompt);

      const continueButton = document.createElement('button');
      continueButton.textContent = 'Ja, ga naar de vraag';
      continueButton.addEventListener('click', confirmOpenDeurQuestion);
      cont.appendChild(continueButton);

      const cancelButton = document.createElement('button');
      cancelButton.textContent = 'Nee, kies opnieuw';
      cancelButton.className = 'secondary';
      cancelButton.addEventListener('click', cancelOpenDeurQuestionPreview);
      cont.appendChild(cancelButton);
      return;
    }
  }

  const remainingQuestions = perRoundState.questions.filter(q => !q.played);
  if (remainingQuestions.length === 0) {
    cont.innerHTML = '<em>Geen vragen meer over.</em>';
    const allQuestionersFinished = perRoundState.questions.every(q => q.played === true);
    if (allQuestionersFinished) {
      const rc = document.getElementById('roundControls');
      if (rc) rc.innerHTML = '';
      perRoundState.currentQuestion = null;
      perRoundState.openDeurAwaitingReturn = false;
      perRoundState.allPlayersHavePassed = false;
      if (typeof markCurrentRoundComplete === 'function') {
        markCurrentRoundComplete();
      }
    }
    return;
  }

  remainingQuestions.forEach((q,i)=>{
    const btn = document.createElement('button');
    btn.textContent = `(${i + 1}) Vraag van ${q.from}`;
    btn.className = 'secondary';
    btn.addEventListener('click', ()=>chooseOpenDeurQuestion(perRoundState.questions.indexOf(q)));
    cont.appendChild(btn);
  });
}

function chooseOpenDeurQuestion(index){
  const q = perRoundState.questions[index];
  if (!q || q.played || openDeurPreviewQuestionIndex !== null) return;

  const animationToggle = document.getElementById('openDeurQuestionerAnimationCheckbox');
  if (animationToggle?.checked !== false) {
    openDeurPreviewQuestionIndex = index;
    sendOpenDeurDisplayUpdate('update', 'scene-round-opendeur-vragensteller');
    renderOpenDeurChoices();
    return;
  }

  startOpenDeurQuestion(index);
}

function confirmOpenDeurQuestion() {
  const questionIndex = openDeurPreviewQuestionIndex;
  openDeurPreviewQuestionIndex = null;
  if (questionIndex !== null) {
    startOpenDeurQuestion(questionIndex);
  }
}

function cancelOpenDeurQuestionPreview() {
  openDeurPreviewQuestionIndex = null;
  sendOpenDeurDisplayUpdate('update', 'scene-round-opendeur-vragensteller');
  renderOpenDeurChoices();
}

function startOpenDeurQuestion(index) {
  const q = perRoundState.questions[index];
  if (!q || q.played) return;

  q.played = true;
  q.introVideoPlayed = false;
  perRoundState.currentQuestion = q;
  perRoundState.openDeurAwaitingReturn = false;
  perRoundState.allPlayersHavePassed = false;

  if (!perRoundState.openDeurFirstQuestionReached) {
    if (typeof hidePresenterScript === 'function') {
      hidePresenterScript();
    }
    perRoundState.openDeurFirstQuestionReached = true;
  }
  
  q.answersDisplay = q.answers.slice(0, 4); 
  q.answered = Array(q.answersDisplay.length).fill(false);
  q.answerPoints = Array(q.answersDisplay.length).fill(20);
  q.passedPlayers = [];
  perRoundState.allPlayersHavePassed = false;

  
  if(!perRoundState.playersWhoChoseQuestion.includes(activePlayerIndex)){
    perRoundState.playersWhoChoseQuestion.push(activePlayerIndex);
  }

  
  perRoundState.currentAnswerPlayers = [...perRoundState.remainingPlayers]
    .filter(idx => !q.passedPlayers.includes(idx))
    .sort((a, b) => {
      if (a === activePlayerIndex) return -1;
      if (b === activePlayerIndex) return 1;
      return players[a].seconds - players[b].seconds || a - b;
    });
  
  
  currentQuestionEl.innerHTML = `
    <div class="small muted">Beurt: <strong>${players[activePlayerIndex].name}</strong></div>
    <strong>Vraag van ${q.from}</strong>
    <div class="small">"${q.question}"</div>
    <div id="openDeurAnswerArea" style="margin-top:1em"></div>
    <div class="muted small">Antwoorden: ${q.answersDisplay.join(', ')}</div>
    ${q.remarks ? `<div class="host-remarks">💬 ${q.remarks}</div>` : ''}
  `;

  showOpenDeurAnswerControls();
  flash(`${players[activePlayerIndex].name} mag antwoorden...`);

  
  sendOpenDeurDisplayUpdate('update', 'scene-round-opendeur-vraag');
  showOpenDeurAdvancedPresenterPerspective();
}


function showOpenDeurAnswerControls(){
  const rc = document.getElementById('roundControls');
  rc.innerHTML = '';

  const startBtn = document.createElement('button');
  startBtn.textContent = 'Start tijd (T)';
  startBtn.className = 'right';
  startBtn.addEventListener('click', ()=>startOpenDeurTimer());
  rc.appendChild(startBtn);

  perRoundState.currentQuestion.answers.forEach((ans,i)=>{
    const ansBtn = document.createElement('button');
    ansBtn.textContent = `(${i + 1}) "${ans}" goed`;
    ansBtn.className = 'right';
    ansBtn.addEventListener('click', ()=>{
      if(!perRoundState.currentQuestion.answered[i]){
        markOpenDeurAnswer(i);
        ansBtn.disabled = true;
        ansBtn.style.filter = 'grayscale(80%)';
      }
    });
    rc.appendChild(ansBtn);
  });

  const passBtn = document.createElement('button');
  passBtn.textContent = 'Pas (P)';
  passBtn.className = 'secondary';
  passBtn.addEventListener('click', ()=>passOpenDeur());
  rc.appendChild(passBtn);
}

function startOpenDeurTimer(){
  if (perRoundState.openDeurAwaitingReturn || !perRoundState.currentQuestion) return;
  if (typeof startThinkingCountdownTimer !== 'function') {
    flash('Error: startThinkingCountdownTimer niet gevonden');
    return;
  }

  const useAdvancedPerspectives =
    window.advancedAutomaticSceneChangesEnabled === true &&
    window.automaticSceneChangesEnabled === true &&
    typeof window.startOpenDeurAdvancedPerspectiveCycle === 'function';
  if (useAdvancedPerspectives) {
    cancelOpenDeurForcedPerspectiveChange();
  } else if (typeof window.applyAutomaticScenePerspective === 'function') {
    window.applyAutomaticScenePerspective('player', activePlayerIndex, 0);
  }

  const timerStarted = startThinkingCountdownTimer({
    getActivePlayer: () => players[activePlayerIndex],
    onStartMessage: `Tijd gestart voor ${players[activePlayerIndex].name}`,
    onTick: () => {
      renderPlayers();
      sendOpenDeurDisplayUpdate('update', 'scene-round-opendeur-vraag');
    },
    onTimeout: (player) => {
      flash(`${player.name} is door zijn tijd heen!`);
      if (typeof showPreFinaleBonusControls === 'function') showPreFinaleBonusControls();
      if (typeof passOpenDeur === 'function') passOpenDeur();
    }
  });

  if (timerStarted && useAdvancedPerspectives) {
    window.startOpenDeurAdvancedPerspectiveCycle();
  }
  sendOpenDeurDisplayUpdate('update', 'scene-round-opendeur-vraag');
}

function markOpenDeurAnswer(ansIndex){
  if (perRoundState.openDeurAwaitingReturn) return;
  if (perRoundState.allPlayersHavePassed) return;
  const q = perRoundState.currentQuestion;
  if(!q || q.answered[ansIndex]) return;
  if(ansIndex >= q.answersDisplay.length) return;

  q.answered[ansIndex] = true;
  const gained = applyHostAnswerPoints(players[activePlayerIndex], 20, q);
  q.answerPoints[ansIndex] = gained;
  players[activePlayerIndex].seconds += gained;
  flash(`${players[activePlayerIndex].name} correct antwoord (+${gained}s)`);
  playSFX('SFX/goed.mp3');
  renderPlayers();

  if(q.answered.every(a => a)){
    if (typeof stopThinkingCountdownTimer === 'function') stopThinkingCountdownTimer(false);
    window.stopOpenDeurAdvancedPerspectiveCycle?.(true);
    flash(`Vraag "${q.from}" volledig opgelost!`);
    // playSFX('SFX/goed.mp3');

    
    sendOpenDeurDisplayUpdate('update', 'scene-round-opendeur-vraag', q, true);


    
    showReturnToQuestionerButton();

    
    perRoundState.openDeurAwaitingReturn = true;
    perRoundState.currentQuestion = null;
    scheduleOpenDeurForcedPerspective('miniLobby');
    showOpenDeurAdvancedPresenterPerspective();
    sendOpenDeurDisplayUpdate('update', 'scene-round-opendeur-vraag', q, true);
    return;
  }

  sendOpenDeurDisplayUpdate('update', 'scene-round-opendeur-vraag');
}




function showRemainingQuestionsForNextPlayer(){
  
  highlightActive();

  const remainingQuestions = perRoundState.questions.filter(q => !q.played);
  if(remainingQuestions.length === 0){
    
    flash('Open Deur-ronde afgerond!');
    currentQuestionEl.innerHTML = '<em>Einde van de Open Deur-ronde.</em>';
    const cont = document.getElementById('opendeurChoices');
    if(cont) cont.innerHTML = '';
    const rc = document.getElementById('roundControls');
    if(rc) rc.innerHTML = '';
    if (typeof markCurrentRoundComplete === 'function') {
      markCurrentRoundComplete();
    }
    return;
  }

  
  currentQuestionEl.innerHTML = `
    <em>${players[activePlayerIndex].name} mag een vraag kiezen van de overgebleven vraagstellers.</em>
    <div id="opendeurChoices" style="margin-top:1em"></div>
  `;
  renderOpenDeurChoices();
}

function nextOpenDeurTurn() {
  
  const candidates = (perRoundState.openDeurStarterOrder || perRoundState.remainingPlayers || [])
    .filter(idx => !perRoundState.playersWhoChoseQuestion.includes(idx));
  const remainingQuestions = perRoundState.questions.filter(q => !q.played);

  if(remainingQuestions.length === 0){
    
    flash('Open Deur-ronde afgerond!');
    currentQuestionEl.innerHTML = '<em>Einde van de Open Deur-ronde.</em>';
    document.getElementById('opendeurChoices').innerHTML = '';
    document.getElementById('roundControls').innerHTML = '';
    perRoundState.currentQuestion = null;
    if (typeof markCurrentRoundComplete === 'function') {
      markCurrentRoundComplete();
    }
    return;
  }

  if (candidates.length === 0) {
    currentQuestionEl.innerHTML = '<em>Einde van de Open Deur-ronde.</em>';
    document.getElementById('roundControls').innerHTML = '';
    perRoundState.currentQuestion = null;
    return;
  }

  
  activePlayerIndex = candidates[0];
  highlightActive();
  perRoundState.currentQuestion = null;
  perRoundState.openDeurAwaitingReturn = false;
  perRoundState.allPlayersHavePassed = false;

  if(remainingQuestions.length > 0){
    currentQuestionEl.innerHTML = `
      <em>${players[activePlayerIndex].name} mag een vraag kiezen van de overgebleven vraagstellers.</em>
      <div id="opendeurChoices" style="margin-top:1em"></div>
    `;
    renderOpenDeurChoices();
    sendOpenDeurDisplayUpdate('update', 'scene-round-opendeur-vragensteller');
    scheduleOpenDeurForcedPerspective('normal');
  } else {
    currentQuestionEl.innerHTML = '<em>Alle vragen zijn gespeeld.</em>';
    const cont = document.getElementById('opendeurChoices');
    if(cont) cont.innerHTML = '';
  }
}


function passOpenDeur(){
  if (perRoundState.openDeurAwaitingReturn || perRoundState.allPlayersHavePassed) return;
  if (typeof stopThinkingCountdownTimer === 'function') {
    stopThinkingCountdownTimer(true);
  }
  const q = perRoundState.currentQuestion;
  if(!q) return;
  window.stopOpenDeurAdvancedPerspectiveCycle?.(true);

  flash(`${players[activePlayerIndex].name} heeft gepast`);

  
  if(!q.passedPlayers.includes(activePlayerIndex)){
    q.passedPlayers.push(activePlayerIndex);
  }

  
  perRoundState.currentAnswerPlayers = perRoundState.currentAnswerPlayers
    .filter(idx => !q.passedPlayers.includes(idx));

  perRoundState.currentAnswerPlayers.sort((a,b) => players[a].seconds - players[b].seconds || a - b);

  if(perRoundState.currentAnswerPlayers.length > 0){
    
    activePlayerIndex = perRoundState.currentAnswerPlayers[0];
    highlightActive();
    flash(`${players[activePlayerIndex].name} mag antwoorden of passen...`);
    
    
    scheduleOpenDeurForcedPerspective('player', activePlayerIndex);
  } else {
    
    // Alle kandidaten hebben gepast - toon alle antwoorden en voeg knop toe
    perRoundState.allPlayersHavePassed = true;
    flash('Alle kandidaten hebben gepast - alle antwoorden worden zichtbaar.');
    perRoundState.openDeurAwaitingReturn = true;
    showReturnToQuestionerButton();
    perRoundState.currentQuestion = null;
    scheduleOpenDeurForcedPerspective('miniLobby');
  }
  showOpenDeurAdvancedPresenterPerspective();
  sendOpenDeurDisplayUpdate('update', 'scene-round-opendeur-vraag', q);
}

function sendOpenDeurDisplayUpdate(type, scene, questionOverride, questionCompleted = false) {
    const data = {
        type: type,
        name: 'Open Deur',
        key: 'opendeur',
        scene: scene,
        activeIndex: activePlayerIndex,
        players: players.map(p => ({
            index: p.index,
            name: p.name,
            seconds: p.seconds,
          photoUrl: p.photoUrl || 'assets/avatar.png',
            isActive: p.index === activePlayerIndex
        }))
    };
    if (
      window.advancedAutomaticSceneChangesEnabled === true &&
      window.automaticSceneChangesEnabled === true
    ) {
      data.advancedPerspectiveCycleActive = true;
      data.questionQuarterPerspective =
        window.getAdvancedQuestionQuarterPerspective?.(!thinkingTimerInterval) || null;
    }

    if (scene === 'scene-round-opendeur-lobby') {
        data.statusText = 'Wacht op de host om de ronde te starten.';
    }

if (scene === 'scene-round-opendeur-vragensteller') {
    data.questioners = perRoundState.questions.map((q, idx) => ({
        index: idx,
        name: q.from,
        isChosen: q.played,
        isPreviewDimmed: openDeurPreviewQuestionIndex !== null &&
            idx !== openDeurPreviewQuestionIndex &&
            !q.played,
        hideNameDuringSelection: q.hideNameDuringSelection === true &&
            !!getOpenDeurIntroThumbnailUrl(q),
        introThumbnailUrl: getOpenDeurIntroThumbnailUrl(q) || null
    }));

    if (openDeurPreviewQuestionIndex !== null &&
        document.getElementById('openDeurQuestionerAnimationCheckbox')?.checked !== false) {
        data.preloadIntroVideoUrl = getOpenDeurIntroVideoUrl(
            perRoundState.questions[openDeurPreviewQuestionIndex]
        ) || null;
    }

    data.activeChoosingPlayerIndex = activePlayerIndex;
    data.activeChoosingPlayer = players[activePlayerIndex]?.name || '-';
}


    if (scene === 'scene-round-opendeur-vraag' && (questionOverride || perRoundState.currentQuestion)) {
        const q = questionOverride || perRoundState.currentQuestion;
        const introVideoUrl = getOpenDeurIntroVideoUrl(q);
        const showIntroVideo = !!introVideoUrl && !q.introVideoPlayed;
        const introThumbnailUrl = getOpenDeurIntroThumbnailUrl(q) || null;
        const introVideoPayload = showIntroVideo ? (introVideoUrl || null) : null;
        if (showIntroVideo) {
          q.introVideoPlayed = true;
        }
        const currentAnswerPlayerIndex = perRoundState.currentAnswerPlayers 
              ? perRoundState.currentAnswerPlayers[0] 
              : activePlayerIndex;

        data.currentQuestion = {
            from: q.from,
            questionText: q.question,
            answers: q.answersDisplay.map((text, i) => ({
                text: text,
                isAnswered: q.answered[i],
                points: q.answerPoints?.[i] ?? 20
            })),
          timeGain: 20,
          introVideoUrl: introVideoPayload,
          introThumbnailUrl: introThumbnailUrl
        };

        data.introVideoUrl = introVideoPayload;
        data.showIntroVideo = showIntroVideo;
        data.hasIntroVideo = !!introVideoUrl;
        data.introThumbnailUrl = introThumbnailUrl;

        data.activeAnsweringPlayer = currentAnswerPlayerIndex !== undefined ? players[currentAnswerPlayerIndex].name : '-';
        data.activeAnsweringPlayerIndex = currentAnswerPlayerIndex;
        data.totalAnswers = q.answersDisplay.length;
        data.guessedAnswers = q.answered.filter(a => a).length;
        data.isTimerRunning = !!thinkingTimerInterval;
        data.isAllAnswersVisible = perRoundState.allPlayersHavePassed || false;
        data.automaticSceneChangesEnabled = window.automaticSceneChangesEnabled === true;
        data.isActiveAnsweringPlayerPassed = q.passedPlayers.includes(currentAnswerPlayerIndex);
    }

    
    if (questionCompleted) {
        data.questionCompleted = true;
    }

    if (typeof sendRoundDisplayUpdate === 'function') {
      const { type: payloadType, key: payloadKey, scene: payloadScene, activeIndex: payloadActiveIndex, players: payloadPlayers, ...extraData } = data;
      sendRoundDisplayUpdate({
        type: payloadType,
        key: payloadKey,
        scene: payloadScene,
        activeIndex: payloadActiveIndex,
        playersData: payloadPlayers,
        extraData
      });
    } else {
      sendDisplayUpdate(data);
    }
}
function returnToOpenDeurQuestioners() {
    window.stopOpenDeurAdvancedPerspectiveCycle?.();
    cancelOpenDeurForcedPerspectiveChange();
    flash('Terug naar vragensteller-keuze');

    // Reset de state voor alle kandidaten gepast
    perRoundState.allPlayersHavePassed = false;
    perRoundState.openDeurAwaitingReturn = false;
    perRoundState.currentQuestion = null;
    
    // Haal volgende beschikbare kandidaat
    const remainingCandidates = (perRoundState.openDeurStarterOrder || perRoundState.remainingPlayers || [])
      .filter(idx => !perRoundState.playersWhoChoseQuestion.includes(idx));

    if (remainingCandidates.length > 0) {
        activePlayerIndex = remainingCandidates[0]; 
    }

    const currentPlayer = players[activePlayerIndex];

    currentQuestionEl.innerHTML = `
      <em>Open Deur: kies een vraag van een van de drie vraagstellers.</em><br>
      <em><strong>${currentPlayer.name}</strong> is aan de beurt om een vraagsteller te kiezen.</em>
      <div id="opendeurChoices" style="margin-top:1em"></div>
    `;

    renderOpenDeurChoices();
    resetRoundControls();

    sendOpenDeurDisplayUpdate('update', 'scene-round-opendeur-vragensteller');
    if (window.advancedAutomaticSceneChangesEnabled === true &&
        window.automaticSceneChangesEnabled === true) {
      window.applyOpenDeurForcedPerspective?.('miniLobby', null, 0);
      showOpenDeurAdvancedPresenterPerspective();
    } else if (typeof window.applyOpenDeurForcedPerspective === 'function') {
      window.applyOpenDeurForcedPerspective('miniLobby');
    }
}

function showReturnToQuestionerButton() {
  const rc = document.getElementById('roundControls');
  if (!rc) return;

  
  rc.innerHTML = '';

  
  const returnBtn = document.createElement('button');
  returnBtn.textContent = 'Terug naar vragenstellers (R)';
  returnBtn.className = 'secondary highlight-return';
  returnBtn.style.marginTop = '1em';
  returnBtn.style.padding = '0.5em 1em';
  returnBtn.style.fontWeight = 'bold';

  
returnBtn.addEventListener('click', () => {
    returnToOpenDeurQuestioners();
});



  rc.appendChild(returnBtn);
}


function resetRoundControls() {
  const rc = document.getElementById('roundControls');
  if (!rc) return;
  rc.innerHTML = '';
}
