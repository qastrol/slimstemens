function sendPuzzelDisplayUpdate(scene, extraData = {}) {
  if (!streamerBotWS || streamerBotWS.readyState !== WebSocket.OPEN) {
    console.warn('Display update kon niet worden verzonden (WebSocket niet verbonden).');
    connectToQuizServer();
    return;
  }

  
  const currentLoopTime = (typeof loopTimerSeconds !== 'undefined') ? loopTimerSeconds : 0;

  const payload = {
    type: 'update',
    key: 'puzzel',
    scene,
    players: players.map((p, i) => ({
      name: p.name,
      seconds: p.seconds,
      index: p.index,
      photoUrl: p.photoUrl,
      isActive: i === activePlayerIndex,
      
      loopTimerSeconds: (i === activePlayerIndex && perRoundState.timerRunning) ? currentLoopTime : 0
    })),
    activeIndex: activePlayerIndex,
    currentPuzzelIndex: (perRoundState.currentPuzzelIndex ?? 0) + 1,
    maxPuzzles: perRoundState?.puzzles?.length ?? 3,
    currentTurnPlayer: players[activePlayerIndex]?.name || '-',
    timerRunning: !!perRoundState.timerRunning,
    automaticSceneChangesEnabled: window.automaticSceneChangesEnabled === true,
    activePlayerPassed: false,
    showScoreboard: false,
    ...extraData
  };
  if (
    window.advancedAutomaticSceneChangesEnabled === true &&
    window.automaticSceneChangesEnabled === true
  ) {
    payload.advancedPerspectiveCycleActive = true;
    payload.questionQuarterPerspective =
      window.getAdvancedQuestionQuarterPerspective?.(!perRoundState.timerRunning) || null;
  }

  if (typeof sendRoundDisplayUpdate === 'function') {
    const { type, key, scene: payloadScene, activeIndex, players: playersData, ...rest } = payload;
    sendRoundDisplayUpdate({
      type,
      key,
      scene: payloadScene,
      activeIndex,
      playersData,
      extraData: rest
    });
  } else {
    streamerBotWS.send(JSON.stringify(payload));
  }
}

function getPuzzelAnswerKey(answer) {
  if (answer && typeof answer === 'object' && answer.type === 'image') {
    return `image:${String(answer.url || answer.src || '').trim().toLowerCase()}`;
  }
  return `text:${String(answer).toLowerCase().trim()}`;
}

function getPuzzelAnswerLabel(answer) {
  return answer && typeof answer === 'object' && answer.type === 'image'
    ? 'Afbeelding'
    : String(answer);
}

function escapePuzzelHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getPuzzelImageUrls(puzzles) {
  const imageUrls = new Set();
  (Array.isArray(puzzles) ? puzzles : []).forEach(puzzel => {
    (Array.isArray(puzzel.links) ? puzzel.links : []).forEach(link => {
      (Array.isArray(link.answers) ? link.answers : []).forEach(answer => {
        if (answer && typeof answer === 'object' && answer.type === 'image') {
          const imageUrl = String(answer.url || answer.src || '').trim();
          if (imageUrl) imageUrls.add(imageUrl);
        }
      });
    });
  });
  return [...imageUrls];
}




function setupPuzzelRound() {
  // Stop klok als deze loopt (exclusief voor 3-6-9)
  if (typeof klok369_stopLoop === 'function') {
    klok369_stopLoop();
    klok369_resetTimer();
  }
  
  // Haal vragen op met fallback naar standaard vragen
  const questionsToUse = getQuestionsForRound('puzzel', puzzelQuestions);
  
  // Bepaal aantal puzzels op basis van player mode
  const puzzelCount = (typeof playerModeSettings !== 'undefined' && playerModeSettings.playerCount === 1) 
    ? playerModeSettings.questionsPerRound 
    : Math.min(3, players.length);
  const linksNeeded = puzzelCount * 3;
  
  if (typeof questionsToUse === 'undefined' || questionsToUse.length < linksNeeded) {
    flash(`Fout: Onvoldoende puzzelvragen beschikbaar. Zorg voor minstens ${linksNeeded} unieke links.`);
    return;
  }
  
  // Check of shuffle aan of uit staat
  const shouldShuffle = shouldShuffleRound('puzzel');
  const pool = shouldShuffle
    ? (typeof shuffleArrayShared === 'function' ? shuffleArrayShared(questionsToUse) : questionsToUse.slice())
    : questionsToUse.slice();
  const puzzles = [];

  
  function linksHaveUniqueAnswers(links) {
    const seen = new Set();
    for (const l of links) {
      if (!Array.isArray(l.answers)) return false;
      for (const a of l.answers) {
        const key = getPuzzelAnswerKey(a);
        if (seen.has(key)) return false;
        seen.add(key);
      }
    }
    return true;
  }

  
  function pickUniqueGroup(available) {
    if (!shouldShuffle) {
      // Geen shuffle: neem altijd eerste 3 in volgorde
      return available.length >= 3 ? available.slice(0, 3) : null;
    }
    
    // Met shuffle: probeer tot je unieke antwoorden hebt
    const tries = 300;
    for (let t = 0; t < tries; t++) {
      const cand = (typeof shuffleArrayShared === 'function' ? shuffleArrayShared(available) : available.slice()).slice(0, 3);
      if (cand.length < 3) return null;
      if (linksHaveUniqueAnswers(cand)) return cand;
    }
    
    // Fallback: neem eerste 3 uit beschikbare
    return available.slice(0, 3);
  }

  let available = pool.slice();
  for (let i = 0; i < puzzelCount; i++) {
    if (available.length < 3) break;
    const group = pickUniqueGroup(available);
    if (!group || group.length < 3) break;
    puzzles.push({ links: group, played: false, currentWords: [] });
    
    available = available.filter(l => !group.includes(l));
  }

  
  if (puzzles.length < puzzelCount) {
    const remaining = pool.filter(l => !puzzles.flatMap(p => p.links).includes(l));
    while (puzzles.length < puzzelCount && remaining.length >= 3) {
      puzzles.push({ links: remaining.splice(0, 3), played: false, currentWords: [] });
    }
  }

  
  if (puzzles.length !== puzzelCount) {
    const fallback = (typeof shuffleArrayShared === 'function' ? shuffleArrayShared(questionsToUse) : questionsToUse.slice()).slice(0, puzzelCount * 3);
    perRoundState.puzzles = [];
    for (let i = 0; i < puzzelCount; i++) {
      perRoundState.puzzles.push({ 
        links: fallback.slice(i * 3, (i + 1) * 3), 
        played: false, 
        currentWords: [] 
      });
    }
  } else {
    perRoundState.puzzles = puzzles;
  }

  
  perRoundState.puzzles.forEach(puzzel => {
    
    const seen = new Set();
    const allWords = [];
    puzzel.links.forEach(link => {
      link.answers.forEach(a => {
        const key = getPuzzelAnswerKey(a);
        if (!seen.has(key)) {
          seen.add(key);
          allWords.push(a);
        }
      });
    });
    // ALTIJD antwoorden shufflen, ongeacht shuffle setting
    puzzel.currentWords = (typeof shuffleArrayShared === 'function') ? shuffleArrayShared(allWords) : allWords.slice();
    puzzel.foundLinks = [];
    puzzel.remainingWords = [...puzzel.currentWords];
  });

  perRoundState.currentPuzzelIndex = 0;
  perRoundState.currentPuzzel = perRoundState.puzzles[0];
  perRoundState.playerOrder = [];
  perRoundState.originalPlayer = null; 
  perRoundState.timerRunning = false; 
  perRoundState.playersWhoStartedPuzzel = [];
  perRoundState.puzzelFirstQuestionReached = false;
  perRoundState.puzzelStarterOrder = (typeof getStarterOrderByLowestSeconds === 'function')
    ? getStarterOrderByLowestSeconds()
    : players
        .map((p, i) => ({ i, seconds: p.seconds }))
        .sort((a, b) => a.seconds - b.seconds || a.i - b.i)
        .map(p => p.i);
  perRoundState.currentPuzzelStarterTurn = 0;

  
  activePlayerIndex = perRoundState.puzzelStarterOrder[0];
  perRoundState.playersWhoStartedPuzzel.push(activePlayerIndex);

  currentQuestionEl.innerHTML = `
    <em>Puzzel: 3 puzzels. De kandidaat met de **laagste tijd** start de eerste puzzel.</em><br>
    <div class="muted small">Startspeler: <strong>${players[activePlayerIndex].name}</strong></div>
    <div class="muted small">Puntentelling: **30 seconden** per gevonden verband.</div>
  `;
  highlightActive();
  document.getElementById('roundControls').innerHTML = '<button id="startPuzzelBtn" onclick="nextPuzzelQuestion()">Start Eerste Puzzel</button>';

  if (typeof showPresenterScriptForPhase === 'function') {
    showPresenterScriptForPhase('puzzelFirstQuestion');
  }

  sendPuzzelDisplayUpdate('scene-round-puzzel-waiting', {
    preloadPuzzelImages: getPuzzelImageUrls(perRoundState.puzzles)
  });
  if (typeof window.applyAutomaticScenePerspective === 'function') {
    window.applyAutomaticScenePerspective('miniLobby');
  }
}

function nextPuzzelQuestion() {
  if (typeof stopThinkingCountdownTimer === 'function') stopThinkingCountdownTimer(false);
  perRoundState.timerRunning = false;

  if (perRoundState.currentPuzzelIndex >= perRoundState.puzzles.length) {
    flash('Einde van Puzzel!');
    currentQuestionEl.innerHTML = '<em>Ronde afgelopen.</em>';
    document.getElementById('nextRound').disabled = false;
    document.getElementById('roundControls').innerHTML = '';
    if (typeof markCurrentRoundComplete === 'function') {
      markCurrentRoundComplete();
    }
    return;
  }

  const puzzel = perRoundState.puzzles[perRoundState.currentPuzzelIndex];

  
  if (!puzzel.played) {
    puzzel.played = true;
    perRoundState.currentPuzzel = puzzel;
    perRoundState.originalPlayer = activePlayerIndex; 
    perRoundState.playerOrder = [activePlayerIndex]; 
    perRoundState.passCount = 0;

    
    puzzel.remainingWords = [...puzzel.currentWords];
  }

  if (!perRoundState.puzzelFirstQuestionReached) {
    if (typeof hidePresenterScript === 'function') {
      hidePresenterScript();
    }
    perRoundState.puzzelFirstQuestionReached = true;
  }

highlightActive();
  renderPuzzelDisplay(puzzel); 

  
  sendPuzzelDisplayUpdate('scene-round-puzzel-active', {
    puzzelWords: puzzel.currentWords.map(w => ({ 
        text: w && typeof w === 'object' ? '' : w,
        imageUrl: w && typeof w === 'object' && w.type === 'image' ? (w.url || w.src) : undefined,
        found: false, 
        linkIndex: null 
    })),
    puzzelLinks: puzzel.links.map(link => ({
        link: link.link,
        found: false,
        timeGain: 30 
    }))
  });
  if (typeof window.applyAutomaticScenePerspective === 'function') {
    window.applyAutomaticScenePerspective('player', activePlayerIndex, 0);
  }
}

function stopPuzzelTimerAndSound() {
  if (typeof stopThinkingCountdownTimer === 'function') {
    stopThinkingCountdownTimer(true);
  }
  perRoundState.timerRunning = false;
  window.stopAdvancedPerspectiveCycle?.(true);

  document.getElementById('startTimerBtn').disabled = false;
  document.getElementById('puzzelPassBtn').disabled = true;
  document.querySelectorAll('#checkLinks button').forEach(btn => btn.disabled = true);
}

function getPuzzelStarterIndex() {
    
    const sortedPlayers = [...players].sort((a, b) => a.seconds - b.seconds);
    
    
    const availablePlayers = sortedPlayers
        .filter(p => !perRoundState.playersWhoStartedPuzzel.includes(p.index));

    if (availablePlayers.length > 0) {
        
        return availablePlayers[0].index;
    }

    
    
    return sortedPlayers[0].index;
}


function startPuzzelTimer() {
  if (typeof startThinkingCountdownTimer !== 'function' || typeof renderPlayers !== 'function') {
    flash('Fout: Benodigde timerfuncties niet gevonden in core.js.');
    return;
  }

  const timerStarted = startThinkingCountdownTimer({
    getActivePlayer: () => players[activePlayerIndex],
    onStartMessage: `Tijd gestart voor ${players[activePlayerIndex].name}`,
    onTick: () => {
      renderPlayers();
      sendPuzzelDisplayUpdate('scene-round-puzzel-active');
    },
    onTimeout: (player) => {
      flash(`${player.name} is door zijn tijd heen! Moet nu passen.`);
      if (typeof showPreFinaleBonusControls === 'function') showPreFinaleBonusControls();

      if (typeof passPuzzel === 'function') passPuzzel();
    }
  });

  if (!timerStarted) return;
  perRoundState.timerRunning = true;
  if (
    window.advancedAutomaticSceneChangesEnabled === true &&
    window.automaticSceneChangesEnabled === true
  ) {
    window.startAdvancedPerspectiveCycle?.();
  }
  sendPuzzelDisplayUpdate('scene-round-puzzel-active');
  
  
  document.getElementById('startTimerBtn').disabled = true;
  document.getElementById('puzzelPassBtn').disabled = false;
  document.querySelectorAll('#checkLinks button').forEach(btn => btn.disabled = false);
}


function renderPuzzelDisplay(puzzel) {
  const puzzelNumber = perRoundState.currentPuzzelIndex + 1;
  const allWords = puzzel.currentWords;
  let tableHtml = '<div class="puzzel-host-grid">';

  for (let i = 0; i < allWords.length; i++) {
    const word = allWords[i];
    const isFound = !puzzel.remainingWords.includes(word);

    const linkIndices = puzzel.links.reduce((acc, link, idx) => {
      try {
        if (Array.isArray(link.answers) && link.answers.some(a => getPuzzelAnswerKey(a) === getPuzzelAnswerKey(word))) acc.push(idx);
      } catch (e) {}
      return acc;
    }, []);

    
    const classes = ['puzzel-word'];
    if (isFound) classes.push('found');
    if (linkIndices.length) {
      classes.push(...linkIndices.map(idx => `link-${idx}`));
      const anyLinkedFound = puzzel.foundLinks.some(fl => linkIndices.includes(puzzel.links.indexOf(fl)));
      classes.push(anyLinkedFound ? 'linked-found' : 'linked-unfound');
    }

    const classAttr = classes.join(' ');
    const dataLinks = linkIndices.join(',');

    const isImage = word && typeof word === 'object' && word.type === 'image';
    const answerHtml = isImage
      ? `<img class="puzzel-word-image" src="${escapePuzzelHtml(word.url || word.src || '')}" alt="Puzzelwoord als afbeelding">`
      : `<span class="puzzel-word-text">${escapePuzzelHtml(word)}</span>`;
    const imageClasses = isImage ? `${classAttr} puzzel-word-has-image` : classAttr;
    tableHtml += `<div data-word="${escapePuzzelHtml(getPuzzelAnswerKey(word))}" data-links="${dataLinks}" class="${imageClasses}">${answerHtml}</div>`;
  }

  tableHtml += '</div>';

  const foundLinksDisplay = puzzel.foundLinks.map(link =>
    `<div class="found-link">${link.link} (${link.answers.map(getPuzzelAnswerLabel).join(', ')})${link.remarks ? `<div class="host-remarks" style="font-size:0.85em;margin-top:4px;">💬 ${link.remarks}</div>` : ''}</div>`
  ).join('');

  currentQuestionEl.innerHTML = `
    <div class="small muted">Beurt: <strong>${players[activePlayerIndex].name}</strong></div>
    <strong>Puzzel ${puzzelNumber}</strong>
    <div id="puzzelGrid" style="margin-top: 1em;">${tableHtml}</div>
    <div style="margin-top: 1em; border-top: 1px solid #ccc; padding-top: 1em;">
      <strong>Gevonden Verbanden:</strong>
      <div id="foundLinks">${foundLinksDisplay || '<em>Nog geen verbanden gevonden.</em>'}</div>
    </div>
    <div class="muted small">De kandidaat noemt de link. De host klikt op de knop om de link goed te keuren.</div>
  `;

  
  const rc = document.getElementById('roundControls');
  
  const disabledAttr = (perRoundState.timerRunning) ? '' : 'disabled';
  const checkLinkButtons = puzzel.links
    .map((link, originalIndex) => {
      // Controleer of deze link al gevonden is
      if (puzzel.foundLinks.includes(link)) return null;
      
      // Gebruik altijd de originele index, niet de gefilterde index
      return `<button onclick="markPuzzelLink('${link.link.replace(/'/g, "\\'")}')" class="right" ${disabledAttr}>(${originalIndex + 1}) ${link.link} goed (${link.answers.map(getPuzzelAnswerLabel).join(', ')})</button>`;
    })
    .filter(btn => btn !== null)
    .join('');

  rc.innerHTML = `
    <button id="startTimerBtn" onclick="startPuzzelTimer()" class="bank">Start Timer (T)</button>
    <div id="checkLinks" class="button-row" style="flex-wrap: wrap;">${checkLinkButtons}</div>
    <button id="puzzelPassBtn" onclick="passPuzzel()" class="secondary" style="margin-top: 10px;" ${disabledAttr}>Pas (P)</button>
  `;

sendPuzzelDisplayUpdate('scene-round-puzzel-active', {
  puzzelWords: puzzel.currentWords.map(w => ({
    text: w && typeof w === 'object' ? '' : w,
    imageUrl: w && typeof w === 'object' && w.type === 'image' ? (w.url || w.src) : undefined,
    found: !puzzel.remainingWords.includes(w),
    linkIndex: (() => {
      const idxs = puzzel.links.reduce((acc, l, idx) => { if (l.answers.some(answer => getPuzzelAnswerKey(answer) === getPuzzelAnswerKey(w))) acc.push(idx); return acc; }, []);
      return idxs.length ? idxs[0] : null;
    })()
  })),
  puzzelLinks: puzzel.links.map(link => ({
    link: link.link,
    found: puzzel.foundLinks.includes(link),
    timeGain: 30,
    points: link.points ?? 30
  }))
});

}

function markPuzzelLink(linkName) {
  const puzzel = perRoundState.currentPuzzel;
  const foundLink = puzzel.links.find(link => link.link === linkName && !puzzel.foundLinks.includes(link));

  if (!foundLink) {
    flash(`Fout: Link "${linkName}" is niet gevonden of is al opgelost.`);
    return;
  }

  const gained = applyHostAnswerPoints(players[activePlayerIndex], 30, puzzel);
  players[activePlayerIndex].seconds += gained;
  foundLink.points = gained;
  flash(`${players[activePlayerIndex].name} juist! Verband gevonden: "${linkName}" (+${gained}s)`);
  if (typeof playSFX === 'function') playSFX('SFX/goed.mp3');

  
puzzel.foundLinks.push(foundLink);
  puzzel.remainingWords = puzzel.remainingWords.filter(word => !foundLink.answers.some(answer => getPuzzelAnswerKey(answer) === getPuzzelAnswerKey(word)));
  renderPlayers(); 

  renderPuzzelDisplay(puzzel);

  
if (puzzel.foundLinks.length === puzzel.links.length) {
    stopPuzzelTimerAndSound();
    flash(`Puzzel ${perRoundState.currentPuzzelIndex + 1} volledig opgelost!`);

    
    const isLastPuzzle = (perRoundState.currentPuzzelIndex + 1) >= perRoundState.puzzles.length;

    if (isLastPuzzle) {
        
        perRoundState.currentPuzzelIndex++; 
        
        
        sendPuzzelDisplayUpdate('scene-round-puzzel-active', {
            puzzelWords: [], 
            statusText: "Alle puzzels voltooid. Wacht op host.",
            showScoreboard: true
        });
        if (typeof window.applyAutomaticScenePerspective === 'function') {
          window.applyAutomaticScenePerspective('miniLobby');
        }
        
        
        document.getElementById('roundControls').innerHTML = '';
        document.getElementById('nextRound').disabled = false; 
        if (typeof markCurrentRoundComplete === 'function') {
          markCurrentRoundComplete();
        }

    } else {
        
        determineNextPuzzleStarter(); 
        
        perRoundState.currentPuzzelIndex++; 
        
        if(perRoundState.currentPuzzelIndex < perRoundState.puzzles.length){
            const nextPuzzel = perRoundState.puzzles[perRoundState.currentPuzzelIndex];
            nextPuzzel.played = false; 
        }

        
        sendPuzzelDisplayUpdate('scene-round-puzzel-active', {
            puzzelWords: [], 
            
            statusText: `Puzzel voltooid. ${players[activePlayerIndex].name} start Puzzel ${perRoundState.currentPuzzelIndex + 1}.`,
            showScoreboard: true
        });
        if (typeof window.applyAutomaticScenePerspective === 'function') {
          window.applyAutomaticScenePerspective('miniLobby');
        }

        
        document.getElementById('roundControls').innerHTML = '<button onclick="nextPuzzelQuestion()">Start Volgende Puzzel</button>';
    }
  }
}



function passPuzzel() {
  stopPuzzelTimerAndSound();

  const puzzel = perRoundState.currentPuzzel;
  if (!puzzel) return;

  flash(`${players[activePlayerIndex].name} past/fout. Beurt naar de volgende kandidaat.`);

  if (!perRoundState.playerOrder.includes(activePlayerIndex)) {
    perRoundState.playerOrder.push(activePlayerIndex);
  }
  sendPuzzelDisplayUpdate('scene-round-puzzel-active', { activePlayerPassed: true });

  const allPlayersIndices = perRoundState.puzzelStarterOrder || players.map((p,i) => i);
  const remainingCandidates = allPlayersIndices
    .filter(idx => !perRoundState.playerOrder.includes(idx))
    .sort((a,b) => players[a].seconds - players[b].seconds || a - b);

  if (remainingCandidates.length > 0) {
    activePlayerIndex = remainingCandidates[0];
    perRoundState.playerOrder.push(activePlayerIndex);
    highlightActive();
    renderPuzzelDisplay(puzzel);
    flash(`Beurt naar ${players[activePlayerIndex].name} (volgende laagste tijd).`);
    if (typeof window.applyAutomaticScenePerspective === 'function') {
      window.applyAutomaticScenePerspective('player', activePlayerIndex);
    }
    // Geen aparte display-update sturen: renderPuzzelDisplay() verstuurt al de
    // correcte update (met linkIndex per gevonden woord). Een tweede update met
    // linkIndex: null zou de gevonden woorden in de tabel laten 'doven'.
  } else {
    
    showPuzzelSolution(puzzel);
  }
}



function determineNextPuzzleStarter() {
  if (!perRoundState.puzzelStarterOrder || !perRoundState.puzzelStarterOrder.length) {
    perRoundState.puzzelStarterOrder = (typeof getStarterOrderByLowestSeconds === 'function')
      ? getStarterOrderByLowestSeconds()
      : players
          .map((p, i) => ({ i, seconds: p.seconds }))
          .sort((a, b) => a.seconds - b.seconds || a.i - b.i)
          .map(p => p.i);
  }

  if (!Array.isArray(perRoundState.playersWhoStartedPuzzel)) {
    perRoundState.playersWhoStartedPuzzel = [];
  }

  const nextStarter = perRoundState.puzzelStarterOrder.find(idx => !perRoundState.playersWhoStartedPuzzel.includes(idx));
  if (typeof nextStarter === 'number') {
    activePlayerIndex = nextStarter;
    perRoundState.playersWhoStartedPuzzel.push(activePlayerIndex);
  } else {
    activePlayerIndex = perRoundState.puzzelStarterOrder[0];
  }

  perRoundState.originalPlayer = activePlayerIndex; 
  highlightActive();
  flash(`Volgende puzzel start door ${players[activePlayerIndex].name}`);

}




function showPuzzelSolution(puzzel) {
  if (typeof stopThinkingCountdownTimer === 'function') stopThinkingCountdownTimer(false);
  perRoundState.timerRunning = false;
  window.stopAdvancedPerspectiveCycle?.(true);

  flash(`Oplossing van Puzzel ${perRoundState.currentPuzzelIndex + 1} wordt getoond.`);
  document.getElementById('roundControls').innerHTML = '';

  const solutionDisplay = puzzel.links.map(link => {
    const isFound = puzzel.foundLinks.includes(link);
    const status = isFound ? 'gevonden' : 'NIET gevonden';
    return `
      <div style="margin-bottom: 0.5em;">
        <strong>${link.link}</strong> (${status}): ${link.answers.map(getPuzzelAnswerLabel).join(', ')}
        ${link.remarks ? `<div class="host-remarks" style="font-size:0.85em;margin-top:4px;">💬 ${link.remarks}</div>` : ''}
      </div>
    `;
  }).join('');

  currentQuestionEl.innerHTML = `
    <strong>Oplossing Puzzel ${perRoundState.currentPuzzelIndex + 1}</strong>
    <div style="margin-top: 1em;">${solutionDisplay}</div>
  `;

  
  sendPuzzelDisplayUpdate('scene-round-puzzel-active', {
    puzzelWords: puzzel.currentWords.map(w => ({
      text: w && typeof w === 'object' ? '' : w,
      imageUrl: w && typeof w === 'object' && w.type === 'image' ? (w.url || w.src) : undefined,
      found: true, 
      linkIndex: (() => {
        const fl = puzzel.links.find(fl => fl.answers.some(answer => getPuzzelAnswerKey(answer) === getPuzzelAnswerKey(w)));
        return fl ? puzzel.links.indexOf(fl) : null;
      })()
    })),
    puzzelLinks: puzzel.links.map(link => ({
      link: link.link,
      answers: link.answers,
      found: true,
      timeGain: 30
    })),
    statusText: "Alle kandidaten hebben gepast. Volledige puzzel wordt getoond.",
    showScoreboard: true
  });
  if (typeof window.applyAutomaticScenePerspective === 'function') {
    window.applyAutomaticScenePerspective('miniLobby');
  }

  
  perRoundState.currentPuzzelIndex++;

  if (perRoundState.currentPuzzelIndex < perRoundState.puzzles.length) {
    determineNextPuzzleStarter();
    flash(`${players[activePlayerIndex].name} start Puzzel ${perRoundState.currentPuzzelIndex + 1}.`);

    document.getElementById('roundControls').innerHTML =
      '<button onclick="nextPuzzelQuestion()">Start Volgende Puzzel</button>';
  } else {
    
    document.getElementById('roundControls').innerHTML = '';
    flash('Einde van Puzzel! Druk op "Volgende ronde" om verder te gaan.');
    document.getElementById('nextRound').disabled = false;
    if (typeof markCurrentRoundComplete === 'function') {
      markCurrentRoundComplete();
    }
  }
}
