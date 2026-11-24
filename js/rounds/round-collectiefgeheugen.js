const COLLECTIEF_POINTS = [10, 20, 30, 40, 50];

let collectiefEndOption = 'lowestOut'; 



let collectiefTimerRunning = false;
let collectiefManualAssignmentEnabled = false;
let collectiefAvailableQuestions = [];
let collectiefAssignedQuestionsByTurn = {};

function getCollectiefFragmentLabel(question, fallbackIndex = 0) {
    if (!question || typeof question !== 'object') {
        return `Fragment ${fallbackIndex + 1}`;
    }

    // 1. Controleer of er expliciet een title of label is ingesteld
    if (typeof question.title === 'string' && question.title.trim()) {
        return question.title.trim();
    }

    if (typeof question.label === 'string' && question.label.trim()) {
        return question.label.trim();
    }

    // 2. Als er antwoorden zijn, voeg deze samen (bijv. "Antwoord 1, Antwoord 2, ...")
    if (Array.isArray(question.answers) && question.answers.length > 0) {
        return question.answers.join(', ');
    }

    // 3. Fallback naar videonaam (en negeer Base64-strings)
    const videoPath = (question.video || question.videoUrl || question.clip || '').toString();
    if (videoPath.trim() && !videoPath.startsWith('data:')) {
        const fileName = videoPath.split('/').pop() || videoPath;
        return fileName;
    }

    // 4. Standaard fallback
    return `Fragment ${fallbackIndex + 1}`;
}

function isManualCollectiefAssignmentEnabled(questionsToUse) {
    const hasCustomCollectief = typeof gameConfig !== 'undefined' && Array.isArray(gameConfig?.collectief) && gameConfig.collectief.length > 0;
    const manualEnabled = typeof getRoundSetting === 'function'
        ? getRoundSetting('collectief', 'manualAssignment', false) === true
        : false;
    const hasQuestions = Array.isArray(questionsToUse) && questionsToUse.length > 0;

    return manualEnabled && hasCustomCollectief && hasQuestions;
}

function buildCollectiefSelectOptions() {
    if (!collectiefAvailableQuestions.length) {
        return '<option value="">Geen fragmenten beschikbaar</option>';
    }

    return collectiefAvailableQuestions.map((question, index) => {
        const label = getCollectiefFragmentLabel(question, index);
        return `<option value="${index}">${label}</option>`;
    }).join('');
}

function assignCollectiefQuestionForTurn(turnIndex) {
    const select = document.getElementById('collectief-select');
    if (!select) return null;

    const selectedIndex = parseInt(select.value, 10);
    if (Number.isNaN(selectedIndex)) return null;

    const selectedQuestion = collectiefAvailableQuestions[selectedIndex];
    if (!selectedQuestion) return null;

    collectiefAssignedQuestionsByTurn[turnIndex] = selectedQuestion;
    collectiefAvailableQuestions.splice(selectedIndex, 1);

    return selectedQuestion;
}

function renderCollectiefAssignmentControls(playerIndex, turnIndex) {
    if (!collectiefManualAssignmentEnabled) return '';

    const playerName = players[playerIndex] ? players[playerIndex].name : 'kandidaat';
    const alreadyAssigned = collectiefAssignedQuestionsByTurn[turnIndex];

    if (alreadyAssigned) {
        return `
            <div style="margin-top:8px;">
                <div class="small muted">Geselecteerd fragment voor ${playerName}: <strong>${getCollectiefFragmentLabel(alreadyAssigned, turnIndex)}</strong></div>
            </div>
        `;
    }

    const selectOptions = buildCollectiefSelectOptions();
    const disabled = collectiefAvailableQuestions.length === 0 ? 'disabled' : '';

    return `
        <div style="margin-top:8px;">
            <div class="small muted">Kies Collectief Geheugen-fragment voor ${playerName}</div>
            <select id="collectief-select" ${disabled}>
                ${selectOptions}
            </select>
        </div>
    `;
}

function ensureCollectiefQuestionForCurrentTurn() {
    if (!collectiefManualAssignmentEnabled) {
        return true;
    }

    const qIndex = perRoundState.collectief.currentQuestionIndex;
    if (perRoundState.collectief.questions[qIndex]) {
        return true;
    }

    const turnIndex = perRoundState.collectief.currentStarterTurn || 0;
    let selectedQuestion = collectiefAssignedQuestionsByTurn[turnIndex] || null;

    if (!selectedQuestion) {
        selectedQuestion = assignCollectiefQuestionForTurn(turnIndex);
    }

    if (!selectedQuestion) {
        flash('Kies eerst een Collectief Geheugen-fragment voor deze kandidaat.', 'error');
        return false;
    }

    perRoundState.collectief.questions[qIndex] = {
        ...selectedQuestion,
        foundAnswers: [],
        playersWhoAnswered: []
    };

    return true;
}


function startLoopTimer() {
    const activePlayer = players[activePlayerIndex];
    if (!activePlayer) return flash('Fout: Geen actieve speler voor timer.');

    if (typeof startThinkingCountdownTimer !== 'function') {
        flash('Fout: startThinkingCountdownTimer niet gevonden in core.js.');
        return;
    }

    startThinkingCountdownTimer({
        getActivePlayer: () => players[activePlayerIndex],
        onTick: () => {
            renderPlayers();
            sendCollectiefDisplayUpdate('update', 'scene-round-collectief-main');
        },
        onTimeout: (player) => {
            flash(`${player.name} is door zijn tijd heen!`);
            if (typeof showPreFinaleBonusControls === 'function') showPreFinaleBonusControls();
            passCollectief();
        }
    });

    collectiefTimerRunning = true;
}


function stopLoopTimer(playEndSound = false) {
    if (typeof stopThinkingCountdownTimer === 'function') {
        stopThinkingCountdownTimer(playEndSound);
    }

    collectiefTimerRunning = false;
}


function stopGlobalTimer() {
    stopLoopTimer(false);
}


perRoundState.collectief = perRoundState.collectief || {};

function setupCollectiefRound() {
    // Stop klok als deze loopt (exclusief voor 3-6-9)
    if (typeof klok369_stopLoop === 'function') {
      klok369_stopLoop();
      klok369_resetTimer();
    }
    
    perRoundState.collectief = perRoundState.collectief || {};
    
    // Haal vragen op met fallback naar standaard vragen
    const questionsToUse = getQuestionsForRound('collectief', collectiefVragen);
    
    // Bepaal aantal vragen op basis van player mode
    const questionsCount = (typeof playerModeSettings !== 'undefined' && playerModeSettings.playerCount === 1) 
        ? playerModeSettings.questionsPerRound 
        : Math.min(players.length, 3);
    
    if (typeof questionsToUse === 'undefined' || questionsToUse.length < questionsCount) {
        flash(`Fout: Onvoldoende Collectief Geheugen-vragen beschikbaar (minstens ${questionsCount} nodig).`, 'error');
        return;
    }
    
    // Check of shuffle aan of uit staat
    const shouldShuffle = shouldShuffleRound('collectief');
    const questionPool = shouldShuffle
        ? (typeof shuffleArrayShared === 'function' ? shuffleArrayShared(questionsToUse) : questionsToUse.slice())
        : questionsToUse.slice();

    collectiefManualAssignmentEnabled = isManualCollectiefAssignmentEnabled(questionsToUse);
    collectiefAssignedQuestionsByTurn = {};

    if (collectiefManualAssignmentEnabled) {
        collectiefAvailableQuestions = questionPool.slice();
        perRoundState.collectief.questions = Array.from({ length: questionsCount }, () => null);

        if (collectiefAvailableQuestions.length < questionsCount) {
            flash('Let op: te weinig Collectief Geheugen-fragmenten beschikbaar voor alle beurten.');
        }
    } else {
        collectiefAvailableQuestions = [];
        perRoundState.collectief.questions = questionPool.slice(0, questionsCount).map(q => ({
            ...q,
            foundAnswers: [],
            playersWhoAnswered: []
        }));
    }
    
    perRoundState.collectief.currentQuestionIndex = 0;
    perRoundState.collectief.firstQuestionReached = false;
    
    // Bepaal de eerste startspeler dynamisch op basis van de LAAGSTE score
    const lowestPlayerIndex = players
        .map((p, i) => ({ i, seconds: p.seconds }))
        .sort((a, b) => a.seconds - b.seconds || a.i - b.i)[0].i;

    perRoundState.collectief.startedPlayerIndices = [lowestPlayerIndex];
    perRoundState.collectief.currentStarterTurn = 0;
    
    activePlayerIndex = lowestPlayerIndex;
    highlightActive();

    renderCollectiefHostUI('pre');

    if (typeof showPresenterScriptForPhase === 'function') {
        showPresenterScriptForPhase('collectiefFirstQuestion');
    }

    sendCollectiefDisplayUpdate('round_start', 'scene-round-collectief-pre');

    flash(`Collectief Geheugen klaar. Speler ${players[activePlayerIndex].name} start met fragment 1.`);
}



function startCollectiefVideo() {
    stopGlobalTimer(); 
    stopLoopTimer(); 

    if (!perRoundState.collectief.firstQuestionReached) {
        if (typeof hidePresenterScript === 'function') {
            hidePresenterScript();
        }
        perRoundState.collectief.firstQuestionReached = true;
    }

    if (!ensureCollectiefQuestionForCurrentTurn()) {
        renderCollectiefHostUI('pre');
        return;
    }

    const currentQuestion = perRoundState.collectief.questions[perRoundState.collectief.currentQuestionIndex];
    
    flash(`Video gestart voor ${players[activePlayerIndex].name}. Druk op 'Start Klok' als de video voorbij is.`, 'info');
    renderCollectiefHostUI('video');

    
    const videoEl = document.getElementById('collectiefHostVideo');
    if (videoEl) {
        if (videoEl.dataset.videoSrc) {
            videoEl.pause();
            videoEl.removeAttribute('src');
            videoEl.load();
        }
        videoEl.style.display = 'none';
    }

    
    const audioBtn = document.getElementById('toggleAudioBtn');
    if (audioBtn && videoEl) {
        audioBtn.addEventListener('click', () => {
            videoEl.muted = !videoEl.muted;
            audioBtn.textContent = videoEl.muted ? 'Audio Aan' : 'Audio Uit';
        });
    }

    
    sendCollectiefDisplayUpdate('update', 'scene-round-collectief-video');
}




function startCollectiefTimer() {
    
    const videoEl = document.getElementById('collectiefHostVideo');
    if (videoEl) {
        videoEl.pause();
        videoEl.style.display = 'none';
    }

    startLoopTimer(); 
    renderCollectiefHostUI('main');
    sendCollectiefDisplayUpdate('update', 'scene-round-collectief-main');
    flash(`Klok gestart voor ${players[activePlayerIndex].name}.`);
}


function markCollectiefAnswer(answerIndex) {
    
    
    playSFX('SFX/goed.mp3'); 

    const currentQuestion = perRoundState.collectief.questions[perRoundState.collectief.currentQuestionIndex];
    const answerText = currentQuestion.answers[answerIndex];
    
    
    const alreadyFound = currentQuestion.foundAnswers.some(a => a.answer === answerText);
    if (alreadyFound) {
        flash(`Fout: Antwoord "${answerText}" is al gevonden. De beurt gaat naar de volgende kandidaat.`, 'wrong');
        passCollectief(true); 
        return; 
    }

    
    const pointsIndex = currentQuestion.foundAnswers.length; 
    const basePoints = COLLECTIEF_POINTS[pointsIndex];
    
    

const currentPlayer = players[activePlayerIndex];
const points = applyHostAnswerPoints(currentPlayer, basePoints, currentQuestion);
const newAnswer = {
    answer: answerText,
    points: points,
    finderIndex: activePlayerIndex,
    order: pointsIndex + 1
};
currentQuestion.foundAnswers.push(newAnswer);


updateAnswerButton(answerIndex);


    
    currentPlayer.seconds += points;
    currentPlayer.seconds = Math.max(0, currentPlayer.seconds); 
    renderPlayers();
    
    flash(`Antwoord "${answerText}" goed! +${points} seconden gewonnen door ${currentPlayer.name}.`, 'right');

    if (currentQuestion.foundAnswers.length === currentQuestion.answers.length) {
        
        stopLoopTimer(); 
        prepareNextCollectiefStarterForDisplay();
        sendCollectiefDisplayUpdate('update', 'scene-round-collectief-main');
        flash(`Alle antwoorden gevonden. ${currentPlayer.name} was de laatste vinder.`, 'success');
        if (perRoundState.collectief.currentQuestionIndex + 1 >= perRoundState.collectief.questions.length) {
            endCollectiefRound();
        } else {
            renderCollectiefHostUI('answered');
        }
    } else {
        sendCollectiefDisplayUpdate('update', 'scene-round-collectief-main');
    }
    
}



function passCollectief(isScoreAnnounced = false) {
    stopLoopTimer();
    if (!isScoreAnnounced) playSFX('SFX/klokeind.mp3');

    const currentQuestion = perRoundState.collectief.questions[perRoundState.collectief.currentQuestionIndex];
    
    
    if (!currentQuestion.playersWhoAnswered.includes(activePlayerIndex)) {
        currentQuestion.playersWhoAnswered.push(activePlayerIndex);
    }

    
    const allPlayerIndices = players.map((_, i) => i);
    const availablePlayersIndices = allPlayerIndices.filter(index => 
        !currentQuestion.playersWhoAnswered.includes(index)
    );

    if (availablePlayersIndices.length > 0) {
        
        const nextPlayerIndex = availablePlayersIndices
            .sort((a, b) => players[a].seconds - players[b].seconds || a - b)[0]; 

        activePlayerIndex = nextPlayerIndex;
        highlightActive(); 

        flash(`${players[activePlayerIndex].name} mag aanvullen.`, 'info');
        
        
        renderCollectiefHostUI('main');
        
        
        sendCollectiefDisplayUpdate('update', 'scene-round-collectief-main');

    } else {
        
        flash('Iedereen is geweest. Einde van dit fragment.', 'info');
        
        prepareNextCollectiefStarterForDisplay();
        
        sendCollectiefDisplayUpdate('update', 'scene-round-collectief-main');
        
        if (perRoundState.collectief.currentQuestionIndex + 1 >= perRoundState.collectief.questions.length) {
            endCollectiefRound();
        } else {
            renderCollectiefHostUI('answered');
        }
    }
}

function updateAnswerButton(answerIndex) {
    const currentQuestion = perRoundState.collectief.questions[perRoundState.collectief.currentQuestionIndex];
    const answerText = currentQuestion.answers[answerIndex];
    const foundAnswer = currentQuestion.foundAnswers.find(fa => fa.answer === answerText);
    if (!foundAnswer) return;

    const btn = document.querySelector(`#collectiefAnswerList button:nth-child(${answerIndex + 1})`);
    if (!btn) return;

    btn.innerHTML = `✅ ${foundAnswer.answer} (${foundAnswer.points}s)`;
    btn.classList.remove('primary');
    btn.classList.add('secondary');
    btn.disabled = true;
}

function getNextCollectiefStarterIndex() {
    const started = perRoundState.collectief.startedPlayerIndices || [];
    const availableToStart = players
        .map((p, i) => ({ index: i, seconds: p.seconds }))
        .filter(p => !started.includes(p.index))
        .sort((a, b) => a.seconds - b.seconds || a.index - b.index);

    return availableToStart.length > 0
        ? availableToStart[0].index
        : players
            .map((p, i) => ({ index: i, seconds: p.seconds }))
            .sort((a, b) => a.seconds - b.seconds || a.index - b.index)[0].index;
}

function prepareNextCollectiefStarterForDisplay() {
    if (perRoundState.collectief.currentQuestionIndex + 1 >= perRoundState.collectief.questions.length) {
        return;
    }

    activePlayerIndex = getNextCollectiefStarterIndex();
    highlightActive();
}

function nextCollectiefQuestion() {
    stopLoopTimer();
    
    perRoundState.collectief.currentQuestionIndex++;
    
    if (perRoundState.collectief.currentQuestionIndex < perRoundState.collectief.questions.length) {
        perRoundState.collectief.currentStarterTurn = (perRoundState.collectief.currentStarterTurn || 0) + 1;
        activePlayerIndex = getNextCollectiefStarterIndex();
        if (!perRoundState.collectief.startedPlayerIndices) {
            perRoundState.collectief.startedPlayerIndices = [];
        }
        perRoundState.collectief.startedPlayerIndices.push(activePlayerIndex);
        
        highlightActive();

        flash(`Start Fragment ${perRoundState.collectief.currentQuestionIndex + 1} voor ${players[activePlayerIndex].name}.`);

        startCollectiefVideo();
    } else {
        endCollectiefRound();
    }
}

function finishCollectiefRoundResult(slimsteVanDeDag, afvaller, finalistNames) {
    perRoundState.collectief.tieBreakPending = false;
    roundRunning = false;
    if (typeof markCurrentRoundComplete === 'function') markCurrentRoundComplete();
    stopAllTimers();
    activePlayerIndex = -1;
    highlightActive();
    renderPlayers();

    
    document.getElementById('roundControls').innerHTML = `
        <div style="margin-bottom: 10px;">
            <p><strong>Collectief Geheugen</strong></p>
            ${afvaller ? `<p><strong>Afvaller:</strong> ${afvaller.name}</p>` : ''}
            ${slimsteVanDeDag ? `<p><strong>Slimste van de Dag:</strong> ${slimsteVanDeDag.name}</p>` : ''}
            <p><strong>Finalisten:</strong> ${finalistNames.join(' en ')}.</p>
        </div>
    `;

    currentQuestionEl.innerHTML = `
        <em>Collectief Geheugen afgelopen. De finalisten en einduitslag zijn vastgesteld. Druk op 'Volgende ronde' om naar de finale te gaan.</em>
    `;

}

function resolveCollectiefTieBreak(playerIndex) {
    const tieBreak = perRoundState.collectief?.tieBreak;
    const selectedPlayer = players.find(player => player.index === playerIndex);
    if (!tieBreak || !selectedPlayer) {
        flash('Ongeldige keuze voor de gelijke stand.', 'wrong');
        return;
    }

    if (tieBreak.option === 'highestWinner') {
        selectedPlayer.seconds += 10;
        finishCollectiefRoundResult(
            selectedPlayer,
            null,
            players.filter(player => player.index !== playerIndex).map(player => player.name)
        );
    } else {
        const finalists = players
            .filter(player => player.index !== playerIndex)
            .sort((a, b) => b.seconds - a.seconds || a.index - b.index);

        finalists[0].seconds += 10;
        finalists[1].seconds += 10;

        finishCollectiefRoundResult(
            null,
            selectedPlayer,
            finalists.map(player => player.name)
        );
    }
}

function endCollectiefRound() {
    roundRunning = false;
    if (typeof markCurrentRoundComplete === 'function') markCurrentRoundComplete();
    stopAllTimers();

    const sortedPlayers = [...players].sort((a, b) => b.seconds - a.seconds);

    if (players.length === 1) {
        const player = players[0];
        document.getElementById('roundControls').innerHTML = `
            <div style="margin-bottom: 10px;">
                <p><strong>Collectief Geheugen - Solo Modus</strong></p>
                <p><strong>Kandidaat:</strong> ${player.name}</p>
                <p><strong>Eindstand:</strong> ${Math.floor(player.seconds)} seconden</p>
            </div>
        `;
        currentQuestionEl.innerHTML = `
            <em>Spel afgelopen! ${player.name} heeft ${Math.floor(player.seconds)} seconden behaald.</em>
        `;
        if (typeof playSFX === 'function') playSFX('SFX/finale.mp3');
        sendDisplayUpdate({
            type: 'game_end',
            key: 'solo_end',
            scene: 'solo-game-end',
            player: player,
            finalSeconds: Math.floor(player.seconds)
        });
        return;
    }

    if (players.length === 2) {
        finishCollectiefRoundResult(null, null, sortedPlayers.map(player => player.name));
        return;
    }

    const collectiefEndOption = document.getElementById('collectiefEndOption')?.value || 'lowestOut';
    const boundaryScore = collectiefEndOption === 'highestWinner'
        ? sortedPlayers[0].seconds
        : sortedPlayers[sortedPlayers.length - 1].seconds;
    const tiedBoundaryPlayers = sortedPlayers.filter(player => player.seconds === boundaryScore);

    if (tiedBoundaryPlayers.length > 1) {
        perRoundState.collectief.tieBreakPending = true;
        perRoundState.collectief.tieBreak = { option: collectiefEndOption };
        const decisionLabel = collectiefEndOption === 'highestWinner'
            ? 'Slimste van de Dag'
            : 'afvaller';
        const bonusLabel = collectiefEndOption === 'highestWinner'
            ? 'Deze kandidaat krijgt 10 seconden.'
            : 'De twee finalisten krijgen ieder 10 seconden.';
        document.getElementById('roundControls').innerHTML = `
            <div style="margin-bottom: 10px;">
                <p><strong>Gelijke stand na Collectief Geheugen</strong></p>
                <p>De host bepaalt wie de ${decisionLabel} wordt:</p>
                <p>${bonusLabel}</p>
                <div class="button-row">
                    ${tiedBoundaryPlayers.map(player => `
                        <button class="primary" onclick="resolveCollectiefTieBreak(${player.index})">
                            ${decisionLabel}: ${player.name}
                        </button>
                    `).join('')}
                </div>
            </div>
        `;
        currentQuestionEl.innerHTML = `
            <em>Maak eerst de keuze bij de gelijke stand. Daarna kan de finale worden gestart.</em>
        `;
        updateRoundNavigationButtons();
        return;
    }

    if (collectiefEndOption === 'highestWinner') {
        finishCollectiefRoundResult(sortedPlayers[0], null, sortedPlayers.slice(1).map(player => player.name));
    } else {
        finishCollectiefRoundResult(null, sortedPlayers[sortedPlayers.length - 1], sortedPlayers.slice(0, 2).map(player => player.name));
    }
}

function renderCollectiefHostUI(phase = 'pre') {
    perRoundState.collectief.hostPhase = phase;

    const controlsEl = document.getElementById('roundControls');
    const qIndex = perRoundState.collectief.currentQuestionIndex;
    const currentQuestion = perRoundState.collectief.questions[qIndex];

    if (!controlsEl) return;
    
    let html = '';
    const activePlayerName = players[activePlayerIndex]?.name || '-';

    if (phase === 'pre') {
        const turnIndex = perRoundState.collectief.currentStarterTurn || 0;
        const assignmentControls = renderCollectiefAssignmentControls(activePlayerIndex, turnIndex);
        const assignedQuestion = currentQuestion || collectiefAssignedQuestionsByTurn[turnIndex] || null;
        const assignedLabel = assignedQuestion ? getCollectiefFragmentLabel(assignedQuestion, qIndex) : 'Nog niet gekozen';

        if (typeof currentQuestionEl !== 'undefined' && currentQuestionEl) {
            currentQuestionEl.innerHTML = `
                <em>Fragment ${qIndex + 1}/${perRoundState.collectief.questions.length}: ${activePlayerName} is aan de beurt.</em>
                ${assignmentControls}
                <div class="small muted" style="margin-top:8px;">Gekozen fragment: <strong>${assignedLabel}</strong></div>
                ${assignedQuestion?.remarks ? `<div class="host-remarks">💬 ${assignedQuestion.remarks}</div>` : ''}
            `;
        }

        html = `<button onclick="startCollectiefVideo()">Start Fragment ${qIndex + 1} Video (V)</button>`;
        controlsEl.innerHTML = html;
        return;
    }

    if (!currentQuestion) {
        if (typeof currentQuestionEl !== 'undefined' && currentQuestionEl) {
            currentQuestionEl.innerHTML = `<em>Geen Collectief Geheugen-fragment geselecteerd.</em>`;
        }
        controlsEl.innerHTML = '';
        return;
    }

    const answers = currentQuestion.answers;
    const foundAnswers = currentQuestion.foundAnswers;
    const allFound = foundAnswers.length === answers.length;

    if (typeof currentQuestionEl !== 'undefined' && currentQuestionEl) {
        currentQuestionEl.innerHTML = `
            <em>Fragment ${qIndex + 1}/${perRoundState.collectief.questions.length}: ${activePlayerName} is aan de beurt.</em>
            
            <div style="margin-top:10px;">
                <strong>Video:</strong>
                <div style="margin-top:5px;">
                    <button id="toggleAudioBtn">Audio Aan/Uit</button>
                </div>
            </div>
            ${currentQuestion.remarks ? `<div class="host-remarks">💬 ${currentQuestion.remarks}</div>` : ''}
            <div id="collectiefAnswerList" style="margin-top:10px; display:flex; flex-wrap:wrap; gap:10px;">
                ${answers.map((ans, i) => {
                    const found = foundAnswers.find(fa => fa.answer === ans);
                    const display = found ? 
                        `✅ (${i + 1}) ${ans} (${found.points}s)` : 
                        `❓ (${i + 1}) ${ans}`;
                    const className = found ? 'secondary' : 'primary';
                    const disabled = found || phase !== 'main' ? 'disabled' : ''; 
                    return `<button onclick="markCollectiefAnswer(${i})" class="${className}" ${disabled}>${display}</button>`;
                }).join('')}
            </div>

            <video id="collectiefHostVideo" muted playsinline preload="none" data-video-src="${currentQuestion.video || ''}" style="display:none; max-width:100%; border:1px solid #ccc;"></video>
        `;
    }

    if (phase === 'video') {
        html = `
            <button onclick="startCollectiefTimer()" id="collectiefStartTimer">Start Klok (T) voor ${activePlayerName}</button>
        `;
    } 
    else if (phase === 'main') {
        const passDisabled = allFound ? 'disabled' : ''; 
        html = `
            <button onclick="startCollectiefTimer()" id="collectiefRestartTimer">Start Klok (T)</button>
            <button onclick="passCollectief()" ${passDisabled} class="secondary">Passen (P) (${activePlayerName} is klaar)</button>
        `;
    } 
    else if (phase === 'answered') {
        const isLastQuestion = (qIndex + 1 >= perRoundState.collectief.questions.length);

        if (isLastQuestion) {
            if (typeof markCurrentRoundComplete === 'function') {
                markCurrentRoundComplete();
            }

            if (players.length === 1) {
                html = `
                    <div style="margin-top:10px; padding:10px; border:1px solid #c084fc; font-weight:bold;">
                        Laatste fragment afgerond.
                    </div>
                    <button onclick="endCollectiefRound()">Einde Ronde (N)</button>
                `;
            } else {
                html = `
                    <div style="margin-top:10px; padding:10px; border:1px solid #c084fc; font-weight:bold; background: rgba(192, 132, 252, 0.1);">
                        Fragment ${qIndex + 1} Afgerond. Alle fragmenten zijn behandeld.<br>
                        <em>Klik op <strong>Volgende ronde</strong> om door te gaan naar de finale.</em>
                    </div>
                `;
            }
        } else {
            let nextControls = '';
            
            if (collectiefManualAssignmentEnabled) {
                const nextTurnIndex = (perRoundState.collectief.currentStarterTurn || 0) + 1;
                
                // Bereken wie de volgende dynamische starter zal zijn op basis van huidige scores
                const started = perRoundState.collectief.startedPlayerIndices || [];
                const availableToStart = players
                    .map((p, i) => ({ index: i, seconds: p.seconds }))
                    .filter(p => !started.includes(p.index))
                    .sort((a, b) => a.seconds - b.seconds || a.index - b.index);

                const nextStarterIndex = availableToStart.length > 0 
                    ? availableToStart[0].index 
                    : players.map((p, i) => ({ index: i, seconds: p.seconds })).sort((a, b) => a.seconds - b.seconds)[0].index;

                nextControls = `
                    <div style="margin-top:12px; padding:10px; border-top:1px dashed #ccc;">
                        ${renderCollectiefAssignmentControls(nextStarterIndex, nextTurnIndex)}
                    </div>
                `;
            }

            html = `
                <div style="margin-top:10px; padding:10px; border:1px solid #c084fc; font-weight:bold;">
                    Fragment ${qIndex + 1} Afgerond. Tussenstand bekendgemaakt.
                </div>
                ${nextControls}
                <div style="margin-top:10px;">
                    <button onclick="nextCollectiefQuestion()">Start Volgende Fragment (${qIndex + 2}) (N)</button>
                </div>
            `;
        }
    }

    controlsEl.innerHTML = html;
}


function sendCollectiefDisplayUpdate(action, scene) {
    const qIndex = perRoundState.collectief.currentQuestionIndex;
    const currentQuestion = perRoundState.collectief.questions[qIndex];

    const hasCurrentQuestion = !!currentQuestion;
    const answersData = hasCurrentQuestion
        ? currentQuestion.answers.map(ans => {
            const found = currentQuestion.foundAnswers.find(fa => fa.answer === ans);
            return {
                answer: ans,
                isFound: !!found,
                points: found ? found.points : 0,
                finderName: found && players[found.finderIndex] ? players[found.finderIndex].name : null,
                order: found ? found.order : null
            };
        })
        : [];

    const extraData = {
        currentQuestionIndex: qIndex + 1,
        maxQuestions: perRoundState.collectief.questions.length,
        activePlayer: players[activePlayerIndex]?.name || '-',
        answers: answersData,
        timerRunning: collectiefTimerRunning,
        automaticSceneChangesEnabled: window.automaticSceneChangesEnabled === true,
        advancedAutomaticSceneChangesEnabled: window.advancedAutomaticSceneChangesEnabled === true,
        allAnswersFound: hasCurrentQuestion ? currentQuestion.foundAnswers.length === currentQuestion.answers.length : false,
        allPlayersAnswered: hasCurrentQuestion ? currentQuestion.playersWhoAnswered.length === players.length : false
    };
    if (
        window.advancedAutomaticSceneChangesEnabled === true &&
        window.automaticSceneChangesEnabled === true
    ) {
        const presenterPerspective = window.getAdvancedQuestionQuarterPerspective?.(true);
        const showPresenterInInfo = scene === 'scene-round-collectief-pre';
        const presenterInAnswers = presenterPerspective
            ? {
                ...presenterPerspective,
                zone: 'answers'
            }
            : null;
        extraData.questionQuarterPerspective = showPresenterInInfo
            ? { ...presenterPerspective, zone: 'info' }
            : null;
        if (scene === 'scene-round-collectief-video') {
            extraData.afterVideoQuestionQuarterPerspective = presenterInAnswers;
        }
    }
    if (window.automaticSceneChangesEnabled === true) {
        const questionFinished = hasCurrentQuestion &&
            (extraData.allAnswersFound || extraData.allPlayersAnswered);
        const activePlayer = players[activePlayerIndex];
        const activePlayerPerspective = !questionFinished && activePlayer
            ? {
                type: 'player',
                playerIndex: activePlayer.index,
                zone: 'info'
            }
            : null;

        if (scene === 'scene-round-collectief-main') {
            extraData.questionQuarterPerspective = activePlayerPerspective;
        } else if (
            scene === 'scene-round-collectief-video' &&
            window.advancedAutomaticSceneChangesEnabled !== true
        ) {
            extraData.afterVideoQuestionQuarterPerspective = activePlayerPerspective;
        }
    }

    if (scene === 'scene-round-collectief-video' && hasCurrentQuestion && currentQuestion.video) {
        extraData.videoSrc = currentQuestion.video;
    }
    if (
        scene === 'scene-round-collectief-pre' &&
        hasCurrentQuestion &&
        currentQuestion.video &&
        typeof window !== 'undefined' &&
        window.slimstemensDesktopBridge
    ) {
        extraData.preloadVideoSrc = currentQuestion.video;
    }

    if (typeof sendRoundDisplayUpdate === 'function') {
        sendRoundDisplayUpdate({
            type: action,
            key: 'collectief',
            scene,
            activeIndex: activePlayerIndex,
            playersData: players,
            extraData
        });
    } else {
        sendDisplayUpdate({
            type: action,
            key: 'collectief',
            scene,
            activeIndex: activePlayerIndex,
            players,
            ...extraData
        });
    }
}

console.log('Round-CollectiefGeheugen.js geladen met Collectief Geheugen logica.');