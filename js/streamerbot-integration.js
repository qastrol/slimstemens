(() => {
  const hostCheatsCheckbox = document.getElementById('hostCheatsEnabledCheckbox');
  const integrationOption = document.getElementById('streamerBotOption');
  const enabledCheckbox = document.getElementById('streamerBotEnabled');
  const addressField = document.getElementById('streamerBotAddressField');
  const urlInput = document.getElementById('streamerBotUrl');
  const status = document.getElementById('streamerBotStatus');
  const commandHistory = document.getElementById('streamerBotCommandHistory');
  const pendingCommandCount = document.getElementById('streamerBotPendingCount');
  const pendingCommandList = document.getElementById('streamerBotPendingList');
  const recentCommandList = document.getElementById('streamerBotRecentList');
  const donationOverviewButton = document.getElementById('donationOverviewBtn');
  const donationPauseButton = document.getElementById('streamerBotDonationPauseBtn');
  const subscriptionId = 'de-slimste-mens-host';
  const hostActionLabels = {
    addScore: 'Score verhogen',
    subtractScore: 'Score verlagen',
    giveTurn: 'Beurt geven',
    speedUpTimer: 'Timer versnellen',
    slowDownTimer: 'Timer vertragen',
    doubleAnswerPoints: 'Punten verdubbelen',
    revealAnswer: 'Antwoord onthullen',
    enableStandardJuryMedia: 'Standaardjury toevoegen aan Media',
    flipPlayerProfile: 'Profielfoto omdraaien',
    addBumperSponsor: 'Bumper-sponsor toevoegen',
    setQuizName: 'Quiznaam wijzigen',
    swapPlayers: 'Scores wisselen',
    swapPlayersKeepScores: 'Stoelen wisselen (scores behouden)'
  };

  if (!integrationOption || !enabledCheckbox || !addressField || !urlInput || !status || !hostCheatsCheckbox) return;

  let socket = null;
  let reconnectTimeout = null;
  let gameStarted = false;
  let donationOverviewShowing = false;
  let donationStartTimeReached = false;
  let donationActionsPaused = false;
  const donations = [];
  const pendingDonationActionContexts = [];

  function rememberDonationActionContext(args) {
    const now = Date.now();
    while (pendingDonationActionContexts.length &&
        now - pendingDonationActionContexts[0].receivedAt > 10000) {
      pendingDonationActionContexts.shift();
    }

    pendingDonationActionContexts.push({
      name: typeof args.donationName === 'string' && args.donationName.trim()
        ? args.donationName.trim()
        : 'onbekend',
      amountCents: parseDonationAmountCents(args.donationAmount),
      rawAmount: args.donationAmount,
      message: typeof args.donationMessage === 'string' ? args.donationMessage.trim() : '',
      receivedAt: now
    });
    if (pendingDonationActionContexts.length > 100) pendingDonationActionContexts.shift();
  }

  function attachDonationActionContext(request) {
    const args = request.arguments && typeof request.arguments === 'object'
      ? request.arguments
      : {};
    request.arguments = args;
    args.discordDonationLog = false;

    const now = Date.now();
    while (pendingDonationActionContexts.length &&
        now - pendingDonationActionContexts[0].receivedAt > 10000) {
      pendingDonationActionContexts.shift();
    }

    const donorName = typeof args.donationName === 'string' && args.donationName.trim()
      ? args.donationName.trim()
      : 'onbekend';
    let contextIndex = -1;
    for (let index = pendingDonationActionContexts.length - 1; index >= 0; index--) {
      if (pendingDonationActionContexts[index].name.toLocaleLowerCase() === donorName.toLocaleLowerCase()) {
        contextIndex = index;
        break;
      }
    }
    if (contextIndex < 0) return;

    const [donation] = pendingDonationActionContexts.splice(contextIndex, 1);
    args.donationAmount = donation.rawAmount;
    args.donationMessage = donation.message;
    args.donationAmountCents = donation.amountCents;
    args.discordDonationLog = true;
  }

  function isDonationTrackingEnabled() {
    return typeof configLoaded !== 'undefined' &&
      configLoaded &&
      typeof gameConfig !== 'undefined' &&
      gameConfig?.settings?.hostCheats?.forceStreamerBot === true &&
      gameConfig?.settings?.streamerBotDonations?.enabled === true;
  }

  function isDonationStartTimeReached() {
    const startTime = gameConfig?.settings?.streamerBotDonations?.startTime;
    if (typeof startTime !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) {
      return true;
    }

    const [startHour, startMinute] = startTime.split(':').map(Number);
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes() >= startHour * 60 + startMinute;
  }

  function parseDonationAmountCents(rawAmount) {
    let numericAmount = typeof rawAmount === 'number' ? rawAmount : NaN;
    if (typeof rawAmount === 'string' && rawAmount.trim()) {
      let normalizedAmount = rawAmount.trim().replace(/[^\d.,+-]/g, '');
      const lastComma = normalizedAmount.lastIndexOf(',');
      const lastPeriod = normalizedAmount.lastIndexOf('.');
      if (lastComma >= 0 && lastPeriod >= 0) {
        const decimalSeparator = lastComma > lastPeriod ? ',' : '.';
        const groupingSeparator = decimalSeparator === ',' ? '.' : ',';
        normalizedAmount = normalizedAmount.split(groupingSeparator).join('');
        if (decimalSeparator === ',') normalizedAmount = normalizedAmount.replace(',', '.');
      } else {
        normalizedAmount = normalizedAmount.replace(',', '.');
      }
      numericAmount = Number(normalizedAmount);
    }

    const amountCents = Math.round(numericAmount * 100);
    return Number.isFinite(numericAmount) && Number.isSafeInteger(amountCents)
      ? amountCents
      : null;
  }

  function getDonationOverviewSummary() {
    return {
      donations: donations.map(({ name, amountCents }) => ({ name, amountCents })),
      totalCents: donations.reduce((total, donation) => total + donation.amountCents, 0)
    };
  }

  function sendDonationOverviewUpdate(action) {
    if (typeof sendDisplayUpdate !== 'function') {
      throw new Error('De displayverbinding is niet beschikbaar.');
    }
    sendDisplayUpdate({
      type: 'donation_overview',
      action,
      ...(action === 'show' ? getDonationOverviewSummary() : {})
    });
  }

  function updateDonationOverviewAvailability() {
    if (!donationOverviewButton) return;
    const available = gameStarted &&
      enabledCheckbox.checked &&
      isIntegrationAvailable() &&
      isDonationTrackingEnabled();
    donationOverviewButton.style.display = available ? '' : 'none';
    donationOverviewButton.textContent = donationOverviewShowing
      ? 'Donatie-overzicht verbergen'
      : 'Donatie-overzicht tonen';
    if (!available && donationOverviewShowing) {
      donationOverviewShowing = false;
      sendDonationOverviewUpdate('hide');
    }
  }

  function setDonationOverviewShowing(showing) {
    if (donationOverviewShowing === showing) return;
    donationOverviewShowing = showing;
    sendDonationOverviewUpdate(showing ? 'show' : 'hide');
    updateDonationOverviewAvailability();
  }

  function recordDonation(args) {
    if (!gameStarted || !isDonationTrackingEnabled()) return;
    if (!donationStartTimeReached) {
      if (!isDonationStartTimeReached()) return;
      donationStartTimeReached = true;
    }
    const name = typeof args.donationName === 'string' && args.donationName.trim()
      ? args.donationName.trim()
      : 'onbekend';
    const rawAmount = args.donationAmount;
    const amountCents = parseDonationAmountCents(rawAmount);
    if (amountCents === null) {
      console.warn('Streamer.bot-donatie heeft geen geldig bedrag:', rawAmount);
      return;
    }

    donations.push({
      name,
      amountCents,
      message: typeof args.donationMessage === 'string' ? args.donationMessage.trim() : ''
    });
    if (donationOverviewShowing) sendDonationOverviewUpdate('show');
  }

  function setStatus(message) {
    status.textContent = message;
    status.hidden = !enabledCheckbox.checked || !hostCheatsCheckbox.checked;
  }

  function renderCommandList(list, entries, emptyMessage, isRecent) {
    if (!list) return;
    list.textContent = '';
    if (!entries.length) {
      const emptyItem = document.createElement('li');
      emptyItem.className = 'streamerbot-command-empty';
      emptyItem.textContent = emptyMessage;
      list.appendChild(emptyItem);
      return;
    }

    entries.forEach((entry, index) => {
      const request = isRecent ? entry.request : entry;
      const args = request?.arguments && typeof request.arguments === 'object'
        ? request.arguments
        : {};
      const donationName = typeof args.donationName === 'string' && args.donationName.trim()
        ? args.donationName.trim()
        : 'onbekend';
      const operation = typeof args.operation === 'string' ? args.operation : '';
      const actionLabel = hostActionLabels[operation] || operation || 'Onbekende actie';
      const playerName = [args.playerName, args.otherPlayerName]
        .filter(name => typeof name === 'string' && name.trim())
        .map(name => name.trim())
        .join(' en ');
      const sponsorName = typeof args.sponsorName === 'string' ? args.sponsorName.trim() : '';

      const item = document.createElement('li');
      item.className = 'streamerbot-command-entry';
      const donor = document.createElement('strong');
      donor.textContent = donationName;
      const action = document.createElement('span');
      const actionDetail = playerName || (operation === 'addBumperSponsor' ? sponsorName : '');
      action.textContent = actionDetail ? `${actionLabel} - ${actionDetail}` : actionLabel;
      item.append(donor, action);

      if (!isRecent && operation === 'revealAnswer') {
        const startButton = document.createElement('button');
        startButton.type = 'button';
        startButton.className = 'streamerbot-command-start';
        startButton.dataset.streamerbotQueueIndex = String(index);
        startButton.textContent = 'Start';
        item.appendChild(startButton);
      }

      if (isRecent && Number.isFinite(entry.executedAt)) {
        const time = document.createElement('time');
        time.dateTime = new Date(entry.executedAt).toISOString();
        time.textContent = new Date(entry.executedAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit'
        });
        item.appendChild(time);
      }

      list.appendChild(item);
    });
  }

  function updateCommandHistoryVisibility() {
    if (commandHistory) {
      commandHistory.hidden = !hostCheatsCheckbox.checked || !enabledCheckbox.checked;
    }
  }

  function updateDonationPauseButton() {
    if (!donationPauseButton) return;
    donationPauseButton.hidden = !hostCheatsCheckbox.checked || !enabledCheckbox.checked;
    const label = donationActionsPaused ? 'Donatie-acties hervatten' : 'Donatie-acties pauzeren';
    donationPauseButton.textContent = donationActionsPaused ? '▶' : '⏸';
    donationPauseButton.setAttribute('aria-label', label);
    donationPauseButton.title = label;
    donationPauseButton.setAttribute('aria-pressed', String(donationActionsPaused));
  }

  function renderCommandHistory(event) {
    const pending = Array.isArray(event?.detail?.pending) ? event.detail.pending : [];
    const recent = Array.isArray(event?.detail?.recent) ? event.detail.recent : [];
    if (pendingCommandCount) pendingCommandCount.textContent = String(pending.length);
    renderCommandList(pendingCommandList, pending, 'Geen opdrachten in de wachtrij.', false);
    renderCommandList(recentCommandList, recent, 'Nog geen opdrachten uitgevoerd.', true);
    updateCommandHistoryVisibility();
  }

  function clearReconnect() {
    clearTimeout(reconnectTimeout);
    reconnectTimeout = null;
  }

  function closeConnection() {
    clearReconnect();
    if (!socket) return;
    const currentSocket = socket;
    socket = null;
    currentSocket.onclose = null;
    currentSocket.onerror = null;
    currentSocket.onmessage = null;
    currentSocket.close();
  }

  function isIntegrationAvailable() {
    return hostCheatsCheckbox.checked;
  }

  function updateAvailability() {
    const available = isIntegrationAvailable();
    updateCommandHistoryVisibility();
    updateDonationPauseButton();
    integrationOption.hidden = false;
    enabledCheckbox.disabled = !available;
    addressField.style.display = available && enabledCheckbox.checked ? 'block' : 'none';
    if (!available) {
      enabledCheckbox.checked = false;
      closeConnection();
      setStatus('Streamer.bot: niet ingeschakeld.');
    } else if (!enabledCheckbox.checked) {
      closeConnection();
      setStatus('Streamer.bot: niet ingeschakeld.');
    } else {
      connect();
    }
    updateDonationOverviewAvailability();
  }

  function scheduleReconnect() {
    clearReconnect();
    if (!enabledCheckbox.checked || !isIntegrationAvailable()) return;
    reconnectTimeout = setTimeout(connect, 5000);
  }

  function handleMessage(event) {
    let message;
    try {
      message = JSON.parse(event.data);
    } catch (error) {
      console.warn('Streamer.bot stuurde ongeldige JSON:', error);
      setStatus('Bericht ontvangen met ongeldige JSON.');
      return;
    }

    if (message?.id === subscriptionId && typeof message.status === 'string') {
      if (message.status === 'ok') {
        setStatus('Streamer.bot: verbonden; Custom-events geabonneerd.');
      } else {
        setStatus(`Streamer.bot: abonnement mislukt (${message.error || message.status}).`);
      }
      return;
    }

    if (message?.status === 'ok' ||
        (message?.event?.source === null && message?.event?.type !== 'Custom')) return;
    let request = message?.event?.type === 'Custom'
      ? message.data
      : message?.data?.name || typeof message?.data === 'string'
        ? message.data
        : message;
    if (typeof request === 'string') {
      try {
        request = JSON.parse(request);
      } catch {
        setStatus('Streamer.bot: Custom-event ontvangen met ongeldige JSON-data.');
        return;
      }
    }
    if (request?.name !== 'HostCheat' && request?.data?.name === 'HostCheat') {
      request = request.data;
    }
    if (request?.name !== 'HostCheat') {
      if (request?.name === 'DonationReceived') {
        if (enabledCheckbox.checked && isIntegrationAvailable()) {
          const args = request.arguments && typeof request.arguments === 'object'
            ? request.arguments
            : {};
          if (isDonationTrackingEnabled() && isDonationStartTimeReached()) {
            if (!donationActionsPaused) rememberDonationActionContext(args);
            window.dispatchEvent(new CustomEvent('slimstemens:streamerbot-donation', {
              detail: {
                name: typeof args.donationName === 'string' && args.donationName.trim()
                  ? args.donationName.trim()
                  : 'onbekend',
                amountCents: parseDonationAmountCents(args.donationAmount),
                rawAmount: args.donationAmount,
                message: typeof args.donationMessage === 'string' ? args.donationMessage.trim() : ''
              }
            }));
          }
          recordDonation(args);
        }
        return;
      }
      const payloadShape = request && typeof request === 'object'
        ? `${typeof request.name === 'string' ? `name=${request.name}; ` : ''}keys: ${Object.keys(request).join(', ') || 'leeg'}`
        : typeof request;
      console.warn('Streamer.bot-bericht bevat geen HostCheat-opdracht:', payloadShape);
      setStatus(`Streamer.bot: bericht ontvangen, maar geen HostCheat-opdracht (${payloadShape}).`);
      return;
    }

    if (donationActionsPaused) {
      setStatus('Streamer.bot: donatie-acties gepauzeerd; inkomende actie genegeerd.');
      return;
    }

    try {
      if (!isIntegrationAvailable() || !enabledCheckbox.checked) {
        throw new Error('De Streamer.bot-integratie is uitgeschakeld.');
      }
      attachDonationActionContext(request);
      const executed = window.executeStreamerBotHostRequest(request);
      if (executed === 'queued') {
        setStatus('Streamer.bot: opdracht wacht op het juiste uitvoermoment.');
        return;
      }
      if (!executed) {
        setStatus(`Opdracht niet uitgevoerd: ${request.arguments?.operation || 'onbekende actie'}.`);
        return;
      }
      setStatus(`Opdracht uitgevoerd: ${request.arguments?.operation || 'hostactie'}.`);
    } catch (error) {
      console.error('Streamer.bot-hostopdracht mislukt:', error);
      setStatus(`Opdracht mislukt: ${error.message || error}`);
    }
  }

  function connect() {
    clearReconnect();
    if (!enabledCheckbox.checked || !isIntegrationAvailable()) return;
    if (socket && (socket.readyState === WebSocket.CONNECTING || socket.readyState === WebSocket.OPEN)) return;

    let endpoint;
    try {
      endpoint = new URL(urlInput.value.trim());
      if (!['ws:', 'wss:'].includes(endpoint.protocol)) {
        throw new Error('Gebruik een ws://- of wss://-adres.');
      }
    } catch (error) {
      setStatus(`Ongeldig WebSocket-adres: ${error.message}`);
      return;
    }

    setStatus(`Streamer.bot: verbinden met ${endpoint.host}…`);
    try {
      const connection = new WebSocket(endpoint.href);
      socket = connection;
      connection.onopen = () => {
        if (socket !== connection) return;
        try {
          connection.send(JSON.stringify({
            request: 'Subscribe',
            id: subscriptionId,
            events: { General: ['Custom'] }
          }));
          setStatus('Streamer.bot: verbonden; abonnement bevestigen…');
        } catch (error) {
          console.error('Streamer.bot Custom-events konden niet worden aangevraagd:', error);
          setStatus(`Streamer.bot: abonneren mislukt: ${error.message || error}`);
          connection.close();
        }
      };
      connection.onmessage = handleMessage;
      connection.onerror = () => {
        if (socket === connection) setStatus('Streamer.bot: verbindingsfout; opnieuw proberen…');
      };
      connection.onclose = () => {
        if (socket !== connection) return;
        socket = null;
        setStatus('Streamer.bot: verbinding verbroken; opnieuw proberen…');
        scheduleReconnect();
      };
    } catch (error) {
      socket = null;
      setStatus(`Streamer.bot: verbinding mislukt: ${error.message || error}`);
      scheduleReconnect();
    }
  }

  enabledCheckbox.addEventListener('change', () => {
    updateCommandHistoryVisibility();
    updateDonationPauseButton();
    addressField.style.display = isIntegrationAvailable() && enabledCheckbox.checked ? 'block' : 'none';
    updateDonationOverviewAvailability();
    if (enabledCheckbox.checked && isIntegrationAvailable()) {
      connect();
    } else {
      closeConnection();
      setStatus('Streamer.bot: niet ingeschakeld.');
    }
  });

  urlInput.addEventListener('change', () => {
    if (!enabledCheckbox.checked || !isIntegrationAvailable()) return;
    closeConnection();
    connect();
  });

  hostCheatsCheckbox.addEventListener('change', updateAvailability);
  donationPauseButton?.addEventListener('click', () => {
    donationActionsPaused = !donationActionsPaused;
    if (donationActionsPaused) pendingDonationActionContexts.length = 0;
    updateDonationPauseButton();
    setStatus(donationActionsPaused
      ? 'Streamer.bot: donatie-acties gepauzeerd; inkomende acties worden genegeerd.'
      : 'Streamer.bot: donatie-acties hervat.');
  });
  donationOverviewButton?.addEventListener('click', () => {
    try {
      setDonationOverviewShowing(!donationOverviewShowing);
    } catch (error) {
      console.error('Donatie-overzicht kon niet naar het display worden gestuurd:', error);
      setStatus(`Donatie-overzicht niet bijgewerkt: ${error.message || error}`);
    }
  });
  window.addEventListener('slimstemens:streamerbot-request-lists-updated', renderCommandHistory);
  pendingCommandList?.addEventListener('click', event => {
    const button = event.target?.closest?.('[data-streamerbot-queue-index]');
    if (!button || !pendingCommandList.contains(button)) return;

    try {
      const executeQueuedRequest = window.executeQueuedStreamerBotHostRequest;
      if (typeof executeQueuedRequest !== 'function') {
        throw new Error('Handmatig starten van wachtrijopdrachten is niet beschikbaar.');
      }
      const result = executeQueuedRequest(Number(button.dataset.streamerbotQueueIndex));
      if (result === true) {
        setStatus('Streamer.bot: antwoord onthuld; opdracht uitgevoerd.');
      } else if (result === 'unavailable') {
        setStatus('Streamer.bot: antwoord kan nu niet worden onthuld; opdracht blijft in de wachtrij.');
      }
    } catch (error) {
      console.error('Handmatige Streamer.bot-opdracht mislukt:', error);
      setStatus(`Opdracht mislukt: ${error.message || error}`);
    }
  });
  renderCommandHistory({ detail: { pending: [], recent: [] } });
  window.addEventListener('slimstemens:streamerbot-host-requests-applied', event => {
    if (!enabledCheckbox.checked) return;
    const { appliedCount, totalCount } = event.detail || {};
    setStatus(`Streamer.bot: ${appliedCount || 0} van ${totalCount || 0} uitgestelde opdracht(en) uitgevoerd.`);
  });
  window.addEventListener('slimstemens:game-started', () => {
    if (donationOverviewShowing) setDonationOverviewShowing(false);
    gameStarted = true;
    donationStartTimeReached = isDonationStartTimeReached();
    donations.length = 0;
    updateDonationOverviewAvailability();
    if (enabledCheckbox.checked && isIntegrationAvailable()) connect();
  });
  window.addEventListener('slimstemens:game-reset', () => {
    if (donationOverviewShowing) setDonationOverviewShowing(false);
    gameStarted = false;
    donationStartTimeReached = false;
    donations.length = 0;
    pendingDonationActionContexts.length = 0;
    updateDonationOverviewAvailability();
    if (enabledCheckbox.checked && isIntegrationAvailable()) {
      connect();
    }
  });
  updateAvailability();
})();
