(function () {
  const threeSixNineList = document.getElementById('threeSixNineList');
  const openDeurList = document.getElementById('openDeurList');
  const puzzelList = document.getElementById('puzzelList');
  const galerijList = document.getElementById('galerijList');
  const collectiefList = document.getElementById('collectiefList');
  const finaleList = document.getElementById('finaleList');
  const prefillPlayersList = document.getElementById('prefillPlayersList');
  const universalMediaList = document.getElementById('universalMediaList');

  const addThreeSixNineBtn = document.getElementById('addThreeSixNineBtn');
  const addOpenDeurBtn = document.getElementById('addOpenDeurBtn');
  const addPuzzelBtn = document.getElementById('addPuzzelBtn');
  const addGalerijBtn = document.getElementById('addGalerijBtn');
  const addCollectiefBtn = document.getElementById('addCollectiefBtn');
  const addFinaleBtn = document.getElementById('addFinaleBtn');
  const addUniversalMediaBtn = document.getElementById('addUniversalMediaBtn');

  const downloadBuilderZipBtn = document.getElementById('downloadBuilderZipBtn');
  const builderImportInput = document.getElementById('builderImportInput');
  const builderStatus = document.getElementById('builderStatus');
  const introTextOptions = document.getElementById('introTextOptions');
  const presenterScriptsOptions = document.getElementById('presenterScriptsOptions');
  const presenterPhotoOptions = document.getElementById('presenterPhotoOptions');
  const settingJuryOptions = document.getElementById('settingJuryOptions');
  const settingJuryPhotoOptions = document.getElementById('settingJuryPhotoOptions');
  const settingJuryStandardMediaOptions = document.getElementById('settingJuryStandardMediaOptions');
  const prefillOptions = document.getElementById('prefillOptions');
  const settingPresenterPhotoPath = document.getElementById('settingPresenterPhotoPath');
  const settingPresenterPhotoUpload = document.getElementById('settingPresenterPhotoUpload');
  const settingJuryPhotoPath = document.getElementById('settingJuryPhotoPath');
  const settingJuryPhotoUpload = document.getElementById('settingJuryPhotoUpload');
  const brandingLogoPath = document.getElementById('brandingLogoPath');
  const brandingLogoUpload = document.getElementById('brandingLogoUpload');

  let uid = 0;

  function nextId(prefix) {
    uid += 1;
    return `${prefix}-${uid}`;
  }

  function setStatus(message, isError = false) {
    builderStatus.textContent = message;
    builderStatus.style.color = isError ? '#a73333' : '#59685f';
  }

  function todayDate() {
    return new Date().toISOString().split('T')[0];
  }

  function slugify(value) {
    return String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'media';
  }

  function normalizePath(value) {
    return String(value || '').trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
  }

  function normalizeDiscordWebhookUrl(value) {
    const rawUrl = String(value || '').trim();
    let url;
    try {
      url = new URL(rawUrl);
    } catch (error) {
      throw new Error('Vul een geldige Discord webhook-URL in.');
    }

    if (
      url.protocol !== 'https:' ||
      !['discord.com', 'discordapp.com'].includes(url.hostname) ||
      !/^\/api\/webhooks\/\d+\/[^/]+\/?$/.test(url.pathname) ||
      url.username ||
      url.password
    ) {
      throw new Error('Gebruik een HTTPS-webhook-URL van discord.com of discordapp.com.');
    }

    return url.toString();
  }

  function splitAnswers(value) {
    return String(value || '')
      .split(/\r?\n|,|;/)
      .map(item => item.trim())
      .filter(Boolean);
  }

  function getOptionalRemark(data = {}) {
    const remark = data.remarks || data.opmerking || data.comment || data.note || '';
    return String(remark || '').trim();
  }

  function stringifyAnswers(answers) {
    if (!Array.isArray(answers)) {
      return '';
    }
    return answers.join('\n');
  }

  function getGalerijPhotoCount() {
    return Math.max(1, parseInt(document.getElementById('photoCountGalerij')?.value, 10) || 10);
  }

  function createFixedAnswerGroup(groupLabel, count, values = [], classPrefix) {
    const wrapper = document.createElement('div');
    wrapper.className = 'compact-grid';

    for (let index = 0; index < count; index += 1) {
      const field = createTextField(`${groupLabel} ${index + 1}`, values[index] || '');
      field.input.classList.add(`${classPrefix}-${index + 1}`);
      wrapper.appendChild(field.label);
    }

    return wrapper;
  }

  function readFixedAnswers(item, classPrefix, count, label) {
    const answers = [];

    for (let index = 0; index < count; index += 1) {
      const input = item.querySelector(`.${classPrefix}-${index + 1}`);
      if (!input) {
        throw new Error(`${label}: veld ${index + 1} ontbreekt.`);
      }

      const value = input.value.trim();
      if (!value) {
        throw new Error(`${label}: antwoord ${index + 1} is verplicht.`);
      }

      answers.push(value);
    }

    return answers;
  }

  function getFixedAnswerValues(item, classPrefix, count) {
    return Array.from({ length: count }, (_, index) => {
      const input = item.querySelector(`.${classPrefix}-${index + 1}`);
      return input ? input.value.trim() : '';
    });
  }

  function hasAnyValue(values) {
    return values.some(value => String(value || '').trim() !== '');
  }

  function createGalleryImageItem(imageData = {}, themeSlug = 'thema', imageIndex = 1) {
    const imageItem = document.createElement('div');
    imageItem.className = 'item';

    const title = document.createElement('div');
    title.className = 'item-title';
    const strong = document.createElement('strong');
    strong.textContent = `Galerij foto ${imageIndex}`;
    title.appendChild(strong);

    const answerField = createTextField('Antwoord', imageData.answer || '');
    answerField.input.classList.add('field-galerij-answer');

    const remarksField = createTextAreaField('Opmerking (optioneel)', getOptionalRemark(imageData));
    remarksField.textarea.classList.add('field-galerij-remarks');

    const mediaField = createMediaInput(
      'Afbeelding pad',
      imageData.src || '',
      `galerij/${themeSlug}`,
      {
        placeholder: `galerij/${themeSlug}/foto-${imageIndex}`,
        helperText: 'Verplicht voor Galerij.',
        required: true,
        uploadAccept: 'image/*',
        uploadTitle: 'Kies een galerijafbeelding'
      }
    );
    mediaField.pathInput.classList.add('field-galerij-src');

    imageItem.append(title, answerField.label, mediaField.wrapper, remarksField.label);
    return imageItem;
  }

  function getGalleryImageValues(themeItem) {
    return Array.from(themeItem.querySelectorAll(':scope .list > .item')).map((imageItem) => ({
      answer: imageItem.querySelector('.field-galerij-answer')?.value?.trim() || '',
      src: imageItem.querySelector('.field-galerij-src')?.value?.trim() || '',
      remarks: imageItem.querySelector('.field-galerij-remarks')?.value?.trim() || ''
    }));
  }

  function syncGalerijThemeImages(themeItem, sourceImages = []) {
    const imageList = themeItem.querySelector('.field-galerij-images');
    const themeField = themeItem.querySelector('.field-galerij-theme');
    if (!imageList || !themeField) {
      return;
    }

    const targetCount = getGalerijPhotoCount();
    const themeSlug = slugify(themeField.value || 'thema');
    const currentImages = Array.isArray(sourceImages) && sourceImages.length > 0 ? sourceImages : getGalleryImageValues(themeItem);

    imageList.innerHTML = '';
    for (let index = 0; index < targetCount; index += 1) {
      imageList.appendChild(createGalleryImageItem(currentImages[index] || {}, themeSlug, index + 1));
    }
  }

  function syncAllGalerijThemes() {
    galerijList.querySelectorAll(':scope > .item').forEach((themeItem) => {
      syncGalerijThemeImages(themeItem);
    });
  }

  function updatePrefillVisibility() {
    const enabled = !!document.getElementById('prefillPlayersEnabled')?.checked;
    if (prefillOptions) {
      prefillOptions.style.display = enabled ? '' : 'none';
    }

    if (!enabled) {
      return;
    }

    const playerCount = Math.max(1, Math.min(3, parseInt(document.getElementById('prefillPlayerCount')?.value, 10) || 3));
    const questionsPerRoundField = document.getElementById('prefillQuestionsPerRound');
    const questionsPerRoundLabel = questionsPerRoundField?.closest('label');

    if (questionsPerRoundLabel) {
      questionsPerRoundLabel.style.display = playerCount === 1 ? '' : 'none';
    }

    prefillPlayersList.querySelectorAll('.prefill-player-item').forEach((item, index) => {
      item.style.display = index < playerCount ? '' : 'none';
    });
  }

  function updateSettingsVisibility() {
    if (introTextOptions) {
      introTextOptions.style.display = document.getElementById('settingIntroEnabled')?.checked ? '' : 'none';
    }

    if (presenterPhotoOptions) {
      presenterPhotoOptions.style.display = document.getElementById('settingPresenterEnabled')?.checked ? '' : 'none';
    }

    const juryEnabled = !!document.getElementById('settingJuryEnabled')?.checked;
    const customJurySelected = document.getElementById('settingJuryType')?.value === 'custom';
    if (settingJuryOptions) {
      settingJuryOptions.style.display = juryEnabled ? '' : 'none';
    }
    if (settingJuryPhotoOptions) {
      settingJuryPhotoOptions.style.display = juryEnabled && customJurySelected ? '' : 'none';
    }
    if (settingJuryStandardMediaOptions) {
      settingJuryStandardMediaOptions.style.display = juryEnabled && customJurySelected ? '' : 'none';
    }

    if (presenterScriptsOptions) {
      presenterScriptsOptions.style.display = document.getElementById('settingPresenterScriptsEnabled')?.checked ? '' : 'none';
    }

    const advancedAutomaticSceneChangesEnabled = [
      'settingAutomaticSceneChanges',
      'settingPresenterEnabled',
      'settingJuryEnabled'
    ].every(id => !!document.getElementById(id)?.checked);
    const advancedAutomaticSceneChangesOptions = document.getElementById('advancedAutomaticSceneChangesOptions');
    const advancedAutomaticSceneChangesCheckbox = document.getElementById('settingAdvancedAutomaticSceneChanges');
    if (advancedAutomaticSceneChangesOptions) {
      advancedAutomaticSceneChangesOptions.style.display = advancedAutomaticSceneChangesEnabled ? '' : 'none';
    }
    if (advancedAutomaticSceneChangesCheckbox) {
      advancedAutomaticSceneChangesCheckbox.disabled = !advancedAutomaticSceneChangesEnabled;
      if (!advancedAutomaticSceneChangesEnabled) {
        advancedAutomaticSceneChangesCheckbox.checked = false;
      }
    }

    const discordWebhookEnabled = !!document.getElementById('discordWebhookEnabled')?.checked;
    const discordWebhookOptions = document.getElementById('discordWebhookOptions');
    const discordWebhookUrl = document.getElementById('discordWebhookUrl');
    if (discordWebhookOptions) {
      discordWebhookOptions.style.display = discordWebhookEnabled ? '' : 'none';
    }
    if (discordWebhookUrl) {
      discordWebhookUrl.required = discordWebhookEnabled;
    }

    const hostCheatsEnabled = !!document.getElementById('settingHostCheatsEnabled')?.checked;
    const forceStreamerBotEnabled = !!document.getElementById('settingForceStreamerBot')?.checked;
    const streamerBotUrlOptions = document.getElementById('settingStreamerBotUrlOptions');
    if (streamerBotUrlOptions) {
      streamerBotUrlOptions.style.display = hostCheatsEnabled && forceStreamerBotEnabled ? '' : 'none';
    }
    const streamerBotDonationTrackingOptions = document.getElementById('settingStreamerBotDonationTrackingOptions');
    if (streamerBotDonationTrackingOptions) {
      streamerBotDonationTrackingOptions.style.display =
        hostCheatsEnabled && forceStreamerBotEnabled ? '' : 'none';
    }
    const donationTrackingEnabled =
      hostCheatsEnabled &&
      forceStreamerBotEnabled &&
      !!document.getElementById('settingStreamerBotDonationTracking')?.checked;
    const donationStartTimeOptions = document.getElementById('settingStreamerBotDonationStartTimeOptions');
    const donationStartTimeEnabled = document.getElementById('settingStreamerBotDonationStartTimeEnabled');
    const donationStartTimeInput = document.getElementById('settingStreamerBotDonationStartTime');
    if (donationStartTimeOptions) {
      donationStartTimeOptions.style.display = donationTrackingEnabled ? '' : 'none';
    }
    if (donationStartTimeInput) {
      donationStartTimeInput.disabled = !donationTrackingEnabled || !donationStartTimeEnabled?.checked;
    }

    updatePrefillVisibility();
  }

  function downloadBlob(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function escapeRegExp(value) {
    return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function clearImportedMediaInputs() {
    document.querySelectorAll('input[type="file"][data-path-input-id]').forEach((fileInput) => {
      fileInput.value = '';
    });
  }

  function setCheckboxValue(id, value) {
    const checkbox = document.getElementById(id);
    if (checkbox) {
      checkbox.checked = !!value;
    }
  }

  function setFileInputFiles(fileInput, files) {
    if (!fileInput || !Array.isArray(files) || files.length === 0) {
      return false;
    }

    if (typeof DataTransfer === 'undefined') {
      return false;
    }

    const dataTransfer = new DataTransfer();
    files.forEach((file) => dataTransfer.items.add(file));

    try {
      fileInput.files = dataTransfer.files;
      return true;
    } catch (error) {
      return false;
    }
  }

  function findZipEntryByTargetPath(zip, targetPath) {
    const normalized = normalizePath(targetPath);
    if (!normalized) {
      return null;
    }

    const exact = zip.file(normalized);
    if (exact) {
      return exact;
    }

    const matches = zip.file(new RegExp(`(^|/)${escapeRegExp(normalized)}$`, 'i'));
    return Array.isArray(matches) && matches.length > 0 ? matches[0] : null;
  }

  async function hydrateMediaInputsFromZip(zip) {
    const importedFiles = new Map();

    const fileInputs = Array.from(document.querySelectorAll('input[type="file"][data-path-input-id]'));
    for (const fileInput of fileInputs) {
      const pathInput = document.getElementById(fileInput.dataset.pathInputId);
      const targetPath = normalizePath(pathInput?.value || '');
      if (!targetPath) {
        continue;
      }

      const zipEntry = findZipEntryByTargetPath(zip, targetPath);
      if (!zipEntry) {
        continue;
      }

      const blob = await zipEntry.async('blob');
      const fileName = targetPath.split('/').pop() || zipEntry.name.split('/').pop() || 'media';
      const file = new File([blob], fileName, {
        type: blob.type || 'application/octet-stream',
        lastModified: Date.now()
      });

      if (setFileInputFiles(fileInput, [file])) {
        importedFiles.set(targetPath, file);
      }
    }

    return importedFiles;
  }

  function renumberItemShells(list) {
    list.querySelectorAll(':scope > .item[data-title-base]').forEach((item, index) => {
      const title = item.querySelector('.item-title strong');
      const baseLabel = item.dataset.titleBase || '';

      if (title && baseLabel) {
        title.textContent = `${baseLabel} #${index + 1}`;
      }
    });
  }

  function createItemShell(list, titleText, options = {}) {
    const { indexed = false } = options;
    const item = document.createElement('article');
    item.className = 'item';

    const title = document.createElement('div');
    title.className = 'item-title';

    const strong = document.createElement('strong');
    strong.textContent = titleText;

    const removeBtn = document.createElement('button');
    removeBtn.className = 'secondary remove';
    removeBtn.type = 'button';
    removeBtn.textContent = 'Verwijder';
    removeBtn.addEventListener('click', () => {
      item.remove();
      if (indexed) {
        renumberItemShells(list);
      }
    });

    const actions = document.createElement('div');
    actions.className = 'item-actions';

    if (indexed) {
      const moveUpBtn = document.createElement('button');
      moveUpBtn.className = 'secondary';
      moveUpBtn.type = 'button';
      moveUpBtn.textContent = 'Omhoog';
      moveUpBtn.addEventListener('click', () => {
        const previous = item.previousElementSibling;
        if (!previous) {
          return;
        }

        list.insertBefore(item, previous);
        renumberItemShells(list);
      });

      const moveDownBtn = document.createElement('button');
      moveDownBtn.className = 'secondary';
      moveDownBtn.type = 'button';
      moveDownBtn.textContent = 'Omlaag';
      moveDownBtn.addEventListener('click', () => {
        const next = item.nextElementSibling;
        if (!next) {
          return;
        }

        list.insertBefore(next, item);
        renumberItemShells(list);
      });

      actions.appendChild(moveUpBtn);
      actions.appendChild(moveDownBtn);
    }

    actions.appendChild(removeBtn);

    title.appendChild(strong);
    title.appendChild(actions);

    if (indexed) {
      item.dataset.titleBase = titleText;
    }

    item.appendChild(title);
    list.appendChild(item);

    if (indexed) {
      renumberItemShells(list);
    }

    return item;
  }

  function createTextField(labelText, defaultValue = '', placeholder = '') {
    const label = document.createElement('label');
    label.textContent = labelText;

    const input = document.createElement('input');
    input.type = 'text';
    input.value = defaultValue;
    input.placeholder = placeholder;

    label.appendChild(input);
    return { label, input };
  }

  function createTextAreaField(labelText, defaultValue = '', placeholder = '') {
    const label = document.createElement('label');
    label.textContent = labelText;

    const textarea = document.createElement('textarea');
    textarea.value = defaultValue;
    textarea.placeholder = placeholder;

    label.appendChild(textarea);
    return { label, textarea };
  }

  function createMediaInput(labelText, defaultPath = '', autoPrefix = 'media', options = {}) {
    const {
      placeholder = `${autoPrefix}/bestandsnaam`,
      helperText = '',
      required = false,
      uploadAccept = '',
      uploadTitle = 'Selecteer bestand'
    } = options;

    const wrapper = document.createElement('div');

    const pathField = createTextField(labelText, defaultPath, placeholder);
    pathField.input.id = nextId('media-path');
    pathField.input.required = required;

    const mediaRow = document.createElement('div');
    mediaRow.className = 'media-row';

    const uploadInput = document.createElement('input');
    uploadInput.type = 'file';
    uploadInput.dataset.pathInputId = pathField.input.id;
    if (uploadAccept) {
      uploadInput.accept = uploadAccept;
    }
    uploadInput.title = uploadTitle;

    let helper = null;
    if (helperText) {
      helper = document.createElement('p');
      helper.className = 'helper';
      helper.textContent = helperText;
    }

    uploadInput.addEventListener('change', () => {
      const file = uploadInput.files && uploadInput.files[0];
      if (!file) {
        return;
      }

      const safeName = file.name.replace(/\s+/g, '_');
      pathField.input.value = `${autoPrefix}/${safeName}`;
    });

    mediaRow.appendChild(pathField.label);
    mediaRow.appendChild(uploadInput);

    wrapper.appendChild(mediaRow);
    if (helper) {
      wrapper.appendChild(helper);
    }

    return { wrapper, pathInput: pathField.input, fileInput: uploadInput, helper };
  }

  function wirePresenterPhotoUpload() {
    if (!settingPresenterPhotoPath || !settingPresenterPhotoUpload) {
      return;
    }

    settingPresenterPhotoUpload.addEventListener('change', () => {
      const file = settingPresenterPhotoUpload.files && settingPresenterPhotoUpload.files[0];
      if (!file) {
        return;
      }

      const safeName = file.name.replace(/\s+/g, '_');
      settingPresenterPhotoPath.value = `media/presenter/${safeName}`;
    });
  }

  function wireJuryPhotoUpload() {
    if (!settingJuryPhotoPath || !settingJuryPhotoUpload) {
      return;
    }

    settingJuryPhotoUpload.addEventListener('change', () => {
      const file = settingJuryPhotoUpload.files && settingJuryPhotoUpload.files[0];
      if (!file) {
        return;
      }

      const safeName = file.name.replace(/\s+/g, '_');
      settingJuryPhotoPath.value = `media/jury/${safeName}`;
    });
  }

  function wireBrandingLogoUpload() {
    if (!brandingLogoPath || !brandingLogoUpload) {
      return;
    }

    brandingLogoUpload.addEventListener('change', () => {
      const file = brandingLogoUpload.files && brandingLogoUpload.files[0];
      if (!file) {
        return;
      }

      const safeName = file.name.replace(/\s+/g, '_');
      brandingLogoPath.value = `media/branding/${safeName}`;
    });
  }

  function addThreeSixNineItem(data = {}) {
    const item = createItemShell(threeSixNineList, '3-6-9 vraag', { indexed: true });

    const normalizedType = (() => {
      const rawType = data.type || 'classic';
      if (rawType === 'photo' || rawType === 'audio') return 'classic';
      if (rawType === 'photo-multiple-choice') return 'multiple-choice';
      if (rawType === 'multiple-choice' || rawType === 'doe' || rawType === 'estimation') return rawType;
      return 'classic';
    })();

    const legacyMedia = [
      { type: 'photo', url: data.questionPhotoUrl || data.photoUrl || '' },
      { type: 'audio', url: data.questionAudioUrl || data.audioUrl || '' },
      { type: 'video', url: data.questionVideoUrl || data.videoUrl || data.clip || '' },
      { type: 'photo', url: data.afterPhotoUrl || data.revealPhotoUrl || '' },
      { type: 'audio', url: data.afterAudioUrl || data.revealAudioUrl || '' },
      { type: 'video', url: data.afterVideoUrl || data.revealVideoUrl || '' }
    ].filter((media) => media.url);
    const importedMedia = Array.isArray(data.media)
      ? data.media
        .filter((media) => media && typeof media === 'object')
        .map((media) => ({
          type: media.type,
          url: media.url,
          note: media.note || media.remarks || ''
        }))
      : [];
    const mediaSeed = importedMedia.length > 0
      ? importedMedia
      : legacyMedia.length > 0
        ? legacyMedia
        : [{ type: 'photo', url: '' }];
    const initialMedia = mediaSeed;

    const questionField = createTextField('Vraag', data.text || data.question || '');
    questionField.input.classList.add('field-369-question');

    const mediaEnabled = Boolean(
      data.mediaEnabled ||
      initialMedia.some((media) => media.url) ||
      data.questionPhotoUrl || data.photoUrl ||
      data.questionAudioUrl || data.audioUrl ||
      data.questionVideoUrl || data.videoUrl || data.clip ||
      data.afterPhotoUrl || data.revealPhotoUrl ||
      data.afterAudioUrl || data.revealAudioUrl ||
      data.afterVideoUrl || data.revealVideoUrl
    );

    const mediaToggleLabel = document.createElement('label');
    mediaToggleLabel.className = 'checkbox-label-align';
    const mediaToggle = document.createElement('input');
    mediaToggle.type = 'checkbox';
    mediaToggle.checked = mediaEnabled;
    mediaToggle.classList.add('field-369-media-enabled');
    mediaToggleLabel.append(mediaToggle, document.createTextNode(' Vraag bevat media'));

    const typeLabel = document.createElement('label');
    typeLabel.textContent = 'Type';
    const typeSelect = document.createElement('select');
    ['classic', 'multiple-choice', 'doe', 'estimation'].forEach((type) => {
      const option = document.createElement('option');
      option.value = type;
      option.textContent = type;
      if (normalizedType === type) {
        option.selected = true;
      }
      typeSelect.appendChild(option);
    });
    typeSelect.classList.add('field-369-type');
    typeLabel.appendChild(typeSelect);

    const typeHelp = document.createElement('p');
    typeHelp.className = 'helper type-help field-369-type-help';

    const answerValues = Array.isArray(data.answers) && data.answers.length > 0
      ? data.answers.map((answer) => String(answer || '').trim()).filter(Boolean)
      : [''];

    const classicAnswersWrapper = document.createElement('div');
    classicAnswersWrapper.className = 'list field-369-classic-answers';

    const classicAnswersList = document.createElement('div');
    classicAnswersList.className = 'list field-369-answers-list';

    function renumberClassicAnswerFields() {
      classicAnswersList.querySelectorAll(':scope > .field-369-answer-row').forEach((row, index) => {
        const labelNode = row.querySelector('label');
        const removeBtn = row.querySelector('.field-369-answer-remove');

        if (labelNode && labelNode.firstChild) {
          labelNode.firstChild.textContent = `Antwoord ${index + 1}`;
        }

        if (removeBtn) {
          removeBtn.disabled = classicAnswersList.children.length <= 1;
        }
      });
    }

    function addClassicAnswerField(defaultValue = '') {
      const row = document.createElement('div');
      row.className = 'field-369-answer-row';

      const answerField = createTextField('Antwoord', defaultValue, 'bijv. Parijs');
      answerField.input.classList.add('field-369-answer');

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'secondary field-369-answer-remove';
      removeBtn.textContent = 'Verwijder';
      removeBtn.addEventListener('click', () => {
        if (classicAnswersList.children.length <= 1) {
          return;
        }

        row.remove();
        renumberClassicAnswerFields();
      });

      row.append(answerField.label, removeBtn);
      classicAnswersList.appendChild(row);
      renumberClassicAnswerFields();
    }

    answerValues.forEach((value) => addClassicAnswerField(value));

    const addAlternativeAnswerBtn = document.createElement('button');
    addAlternativeAnswerBtn.type = 'button';
    addAlternativeAnswerBtn.className = 'secondary';
    addAlternativeAnswerBtn.textContent = '+ Alternatief antwoord';
    addAlternativeAnswerBtn.addEventListener('click', () => {
      addClassicAnswerField('');
    });

    classicAnswersWrapper.append(classicAnswersList, addAlternativeAnswerBtn);

    const mcWrapper = document.createElement('div');
    mcWrapper.className = 'compact-grid';
    const optionKeys = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    const initialOptionCount = Math.max(4, optionKeys.reduce((count, key, index) => {
      const optionValue = data.options?.[key];
      const value = typeof optionValue === 'string'
        ? optionValue
        : optionValue && typeof optionValue === 'object'
          ? typeof optionValue.url === 'string'
            ? optionValue.url
            : typeof optionValue.text === 'string'
              ? optionValue.text
              : ''
          : '';
      return value.trim() ? index + 1 : count;
    }, 4));
    const optionCountLabel = document.createElement('label');
    optionCountLabel.textContent = 'Aantal antwoorden';
    optionCountLabel.style.gridColumn = '1 / -1';
    const optionCountSelect = document.createElement('select');
    optionCountSelect.classList.add('field-369-option-count');
    for (let count = 4; count <= 8; count += 1) {
      const option = document.createElement('option');
      option.value = String(count);
      option.textContent = String(count);
      option.selected = count === initialOptionCount;
      optionCountSelect.appendChild(option);
    }
    optionCountLabel.appendChild(optionCountSelect);

    const separatedOptionsLayoutLabel = document.createElement('label');
    separatedOptionsLayoutLabel.textContent = 'Indeling losse antwoorden';
    separatedOptionsLayoutLabel.style.gridColumn = '1 / -1';
    const separatedOptionsLayoutSelect = document.createElement('select');
    separatedOptionsLayoutSelect.classList.add('field-369-separated-options-layout');
    [
      ['vertical', 'Onder elkaar'],
      ['columns', 'Twee kolommen naast elkaar']
    ].forEach(([value, label]) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      option.selected = value === (data.separatedOptionsLayout === 'columns' ? 'columns' : 'vertical');
      separatedOptionsLayoutSelect.appendChild(option);
    });
    separatedOptionsLayoutLabel.appendChild(separatedOptionsLayoutSelect);

    const optionFields = optionKeys.map((key) => {
      const optionValue = data.options?.[key];
      const legacyImageOption = data.optionType === 'image';
      const optionType = optionValue && typeof optionValue === 'object' && optionValue.type === 'image'
        ? 'image'
        : legacyImageOption
          ? 'image'
          : 'text';
      const textValue = typeof optionValue === 'string' && !legacyImageOption
        ? optionValue
        : optionValue?.type === 'text'
          ? optionValue.text || ''
          : '';
      const imageValue = optionValue && typeof optionValue === 'object' && optionValue.type === 'image'
        ? optionValue.url || ''
        : legacyImageOption && typeof optionValue === 'string'
          ? optionValue
          : '';
      const optionField = document.createElement('div');
      optionField.className = 'field-369-option-field';
      const optionTypeLabel = document.createElement('label');
      optionTypeLabel.textContent = `Antwoordtype ${key}`;
      const optionTypeSelect = document.createElement('select');
      optionTypeSelect.classList.add(`field-369-option-type-${key.toLowerCase()}`);
      [
        ['text', 'Tekst'],
        ['image', 'Afbeelding']
      ].forEach(([value, label]) => {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = label;
        optionTypeSelect.appendChild(option);
      });
      optionTypeSelect.value = optionType;
      optionTypeLabel.appendChild(optionTypeSelect);

      const textField = createTextField(`Tekstantwoord ${key}`, textValue);
      textField.input.classList.add(`field-369-option-${key.toLowerCase()}`);
      const imageField = createMediaInput(
        `Afbeelding optie ${key}`,
        imageValue,
        'media/369/answers',
        {
          placeholder: `media/369/answers/optie-${key.toLowerCase()}`,
          uploadAccept: 'image/*',
          uploadTitle: `Kies afbeelding voor optie ${key}`
        }
      );
      imageField.pathInput.classList.add(`field-369-option-image-${key.toLowerCase()}`);
      optionField.append(optionTypeLabel, textField.label, imageField.wrapper);
      const optionFieldData = { key, optionField, optionTypeSelect, textField, imageField };
      const updateOptionTypeVisibility = () => {
        const useImage = optionTypeSelect.value === 'image';
        textField.label.style.display = useImage ? 'none' : '';
        imageField.wrapper.style.display = useImage ? '' : 'none';
      };
      optionTypeSelect.addEventListener('change', updateOptionTypeVisibility);
      updateOptionTypeVisibility();
      return optionFieldData;
    });

    const correctLabel = document.createElement('label');
    correctLabel.textContent = 'Correct antwoord';
    const correctSelect = document.createElement('select');
    optionKeys.forEach((key) => {
      const option = document.createElement('option');
      option.value = key;
      option.textContent = key;
      if ((data.correctAnswer || 'A') === key) {
        option.selected = true;
      }
      correctSelect.appendChild(option);
    });
    correctSelect.classList.add('field-369-correct');
    correctLabel.appendChild(correctSelect);

    function updateOptionCountVisibility() {
      const visibleOptionCount = Number(optionCountSelect.value);
      optionFields.forEach((field, index) => {
        field.optionField.style.display = index < visibleOptionCount ? '' : 'none';
      });
      separatedOptionsLayoutLabel.style.display = visibleOptionCount >= 5 ? '' : 'none';
      Array.from(correctSelect.options).forEach((option, index) => {
        option.hidden = index >= visibleOptionCount;
      });
      if (optionKeys.indexOf(correctSelect.value) >= visibleOptionCount) {
        correctSelect.value = 'A';
      }
    }

    optionCountSelect.addEventListener('change', updateOptionCountVisibility);
    updateOptionCountVisibility();

    const shuffleOptionsLabel = document.createElement('label');
    const shuffleOptionsCheckbox = document.createElement('input');
    shuffleOptionsCheckbox.type = 'checkbox';
    shuffleOptionsCheckbox.checked = data.shuffleOptions === true;
    shuffleOptionsCheckbox.classList.add('field-369-shuffle-options');
    shuffleOptionsLabel.append(shuffleOptionsCheckbox, document.createTextNode(' Antwoorden husselen'));

    mcWrapper.append(
      optionCountLabel,
      separatedOptionsLayoutLabel,
      ...optionFields.map((field) => field.optionField),
      correctLabel,
      shuffleOptionsLabel
    );

    const mediaList = document.createElement('div');
    mediaList.className = 'list field-369-media-list';

    function addMediaField(media = {}) {
      const row = document.createElement('div');
      row.className = 'field-369-media-row';

      const typeSelect = document.createElement('select');
      typeSelect.className = 'field-369-media-type';
      [
        ['photo', 'Foto'],
        ['video', 'Video'],
        ['audio', 'Audio']
      ].forEach(([value, label]) => {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = label;
        typeSelect.appendChild(option);
      });
      typeSelect.value = ['photo', 'video', 'audio'].includes(media.type) ? media.type : 'photo';
      const typeLabel = document.createElement('label');
      typeLabel.textContent = 'Type';
      typeLabel.appendChild(typeSelect);

      const input = createMediaInput(
        'Mediabestand',
        media.url || '',
        'media/369',
        {
          placeholder: `media/369/${typeSelect.value}`,
          uploadAccept: `${typeSelect.value === 'photo' ? 'image' : typeSelect.value}/*`,
          uploadTitle: `Kies een ${typeSelect.value}`
        }
      );
      input.pathInput.classList.add('field-369-media-url');
      typeSelect.addEventListener('change', () => {
        input.fileInput.accept = `${typeSelect.value === 'photo' ? 'image' : typeSelect.value}/*`;
        input.fileInput.title = `Kies een ${typeSelect.value}`;
        input.pathInput.placeholder = `media/369/${typeSelect.value}`;
      });

      const noteField = createTextField('Opmerking', media.note || '', 'bijv. Introfragment');
      noteField.input.classList.add('field-369-media-note');

      const removeButton = document.createElement('button');
      removeButton.type = 'button';
      removeButton.className = 'secondary';
      removeButton.textContent = 'Verwijder media';
      removeButton.addEventListener('click', () => row.remove());

      row.append(typeLabel, noteField.label, input.wrapper, removeButton);
      mediaList.appendChild(row);
    }

    initialMedia.forEach(addMediaField);

    const addMediaButtons = document.createElement('div');
    addMediaButtons.className = 'button-row';
    const addMediaButton = document.createElement('button');
    addMediaButton.type = 'button';
    addMediaButton.className = 'secondary';
    addMediaButton.textContent = '+ Media toevoegen';
    addMediaButton.addEventListener('click', () => addMediaField({ type: 'photo' }));
    addMediaButtons.appendChild(addMediaButton);

    const mediaEditor = document.createElement('div');
    mediaEditor.className = 'field-369-media-editor';
    mediaEditor.append(mediaList, addMediaButtons);

    const estimationAnswerField = createTextField('Schatting correct antwoord', data.correctAnswer || '');
    estimationAnswerField.input.classList.add('field-369-estimation-answer');

    const estimationWrapper = document.createElement('div');
    estimationWrapper.className = 'list';
    estimationWrapper.append(estimationAnswerField.label);

    const remarksField = createTextAreaField('Opmerking (optioneel)', getOptionalRemark(data));
    remarksField.textarea.classList.add('field-369-remarks');

    function updateMediaVisibility() {
      const showMedia = mediaToggle.checked;
      mediaEditor.style.display = showMedia ? 'grid' : 'none';
    }

    function updateByType() {
      const type = typeSelect.value;
      mcWrapper.style.display = type === 'multiple-choice' ? 'grid' : 'none';
      estimationWrapper.style.display = type === 'estimation' ? 'grid' : 'none';

      classicAnswersWrapper.style.display = type === 'classic' ? 'grid' : 'none';

      const typeDescriptions = {
        classic: 'classic: standaard open vraag.',
        'multiple-choice': 'multiple-choice: gesloten vraag met 4 tot 8 opties, met tekst- of afbeeldingsantwoorden. Optioneel met foto/audio/video.',
        doe: 'doe: Een doevraag, de kandidaten krijgen een opdracht en de presentator / jury / chat bepaald wie de opdracht het beste heeft uitgevoerd.',
        estimation: 'estimation: Schattingsvraag, de kandidaat die het dichtste bij het juiste antwoord zit wint de vraag.'
      };
      typeHelp.textContent = typeDescriptions[type] || '';
      updateMediaVisibility();
    }

    typeSelect.addEventListener('change', updateByType);
    mediaToggle.addEventListener('change', updateMediaVisibility);

    item.append(
      questionField.label,
      mediaToggleLabel,
      typeLabel,
      typeHelp,
      classicAnswersWrapper,
      mcWrapper,
      mediaEditor,
      estimationWrapper,
      remarksField.label
    );
    updateByType();
  }

  function addOpenDeurItem(data = {}) {
    const item = createItemShell(openDeurList, 'Open Deur vraag', { indexed: true });

    const fromField = createTextField('Naam van vragensteller', data.from || data.questioner || '');
    const questionField = createTextField('Vraag', data.question || data.text || '');
    const hideNameLabel = document.createElement('label');
    const hideNameInput = document.createElement('input');
    hideNameInput.type = 'checkbox';
    hideNameInput.checked = data.hideNameDuringSelection === true;
    hideNameInput.className = 'field-open-hide-name';
    hideNameLabel.append(hideNameInput, ' Naam van vragensteller verbergen bij vragensteller-fase (alleen met thumbnail)');
    const remarksField = createTextAreaField('Opmerking (optioneel)', getOptionalRemark(data));
    const answersField = createFixedAnswerGroup('Antwoord', 4, Array.isArray(data.answers) ? data.answers : splitAnswers(data.answers), 'field-open-answer');
    const mediaField = createMediaInput(
      'Vragensteller introvideo',
      data.introVideoUrl || data.videoUrl || data.video || '',
      'media/opendeur',
      {
        placeholder: 'Vragensteller introvideo',
        helperText: 'Optioneel: gebruik een introvideo voor de vraagsteller/vraag.',
        uploadAccept: 'video/*',
        uploadTitle: 'Kies een video'
      }
    );
    const thumbnailField = createMediaInput(
      'Thumbnail',
      data.introThumbnailUrl || data.thumbnailUrl || data.introImageUrl || data.posterUrl || '',
      'media/opendeur',
      {
        placeholder: 'Pad naar thumbnail',
        helperText: 'Verplicht bij gebruik van een introvideo.',
        uploadAccept: 'image/*',
        uploadTitle: 'Kies een afbeelding'
      }
    );
    mediaField.fileInput.addEventListener('change', () => {
      if (!mediaField.fileInput.files?.length) {
        return;
      }

      if (!thumbnailField.pathInput.value.trim()) {
        mediaField.fileInput.value = '';
        mediaField.pathInput.value = '';
        setStatus('Upload eerst een thumbnail voor deze Open Deur-video.', true);
        return;
      }

      setStatus('Open Deur-video toegevoegd.');
    });
    fromField.input.classList.add('field-open-from');
    questionField.input.classList.add('field-open-question');
    remarksField.textarea.classList.add('field-open-remarks');
    mediaField.pathInput.classList.add('field-open-video');
    thumbnailField.pathInput.classList.add('field-open-thumbnail');

    item.append(fromField.label, questionField.label, answersField, mediaField.wrapper, thumbnailField.wrapper, hideNameLabel, remarksField.label);
  }

  function addPuzzelItem(data = {}) {
    const item = createItemShell(puzzelList, 'Puzzel-link', { indexed: true });

    const linkField = createTextField('Antwoord', data.link || '');
    const remarksField = createTextAreaField('Opmerking (optioneel)', getOptionalRemark(data));
    const answersField = document.createElement('div');
    answersField.className = 'compact-grid field-puzzel-answers';
    const answerValues = Array.isArray(data.answers) ? data.answers : splitAnswers(data.answers);

    for (let index = 0; index < 4; index += 1) {
      const answer = answerValues[index];
      const isImage = answer && typeof answer === 'object' && answer.type === 'image';
      const answerWrapper = document.createElement('div');
      answerWrapper.className = 'puzzel-answer-field';

      const typeSelect = document.createElement('select');
      typeSelect.className = `field-puzzel-answer-type-${index + 1}`;
      typeSelect.setAttribute('aria-label', `Puzzelwoord ${index + 1}: Tekst of Foto`);
      typeSelect.title = `Puzzelwoord ${index + 1}: Tekst of Foto`;
      [
        { value: 'text', label: 'Tekst' },
        { value: 'image', label: 'Foto' }
      ].forEach(({ value, label }) => {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = label;
        typeSelect.appendChild(option);
      });
      typeSelect.value = isImage ? 'image' : 'text';

      const textField = createTextField(
        `Puzzelwoord ${index + 1}`,
        typeof answer === 'string' ? answer : ''
      );
      textField.input.classList.add(`field-puzzel-answer-${index + 1}`);
      const imageField = createMediaInput(
        `Puzzelwoord ${index + 1}`,
        isImage ? (answer.url || answer.src || '') : '',
        'puzzel',
        {
          placeholder: `puzzel/afbeelding-${index + 1}`,
          uploadAccept: 'image/*',
          uploadTitle: 'Kies een afbeelding voor dit puzzelwoord'
        }
      );
      imageField.pathInput.classList.add(`field-puzzel-image-${index + 1}`);
      textField.label.classList.add(`field-puzzel-text-${index + 1}`);
      imageField.wrapper.classList.add(
        'puzzel-answer-media',
        `field-puzzel-image-wrapper-${index + 1}`
      );

      const updateAnswerType = () => {
        const imageMode = typeSelect.value === 'image';
        textField.label.style.display = imageMode ? 'none' : '';
        imageField.wrapper.style.display = imageMode ? '' : 'none';
      };
      typeSelect.addEventListener('change', updateAnswerType);
      updateAnswerType();

      answerWrapper.append(typeSelect, textField.label, imageField.wrapper);
      answersField.appendChild(answerWrapper);
    }

    linkField.input.classList.add('field-puzzel-link');
    remarksField.textarea.classList.add('field-puzzel-remarks');

    item.append(linkField.label, answersField, remarksField.label);
  }

  function addGalerijTheme(data = {}) {
    const item = createItemShell(galerijList, 'Galerij thema', { indexed: true });

    const themeField = createTextField('Thema', data.theme || '');
    themeField.input.classList.add('field-galerij-theme');

    const imageList = document.createElement('div');
    imageList.className = 'list field-galerij-images';

    item.append(themeField.label, imageList);
    syncGalerijThemeImages(item, Array.isArray(data.images) ? data.images : []);
  }

  function addCollectiefItem(data = {}) {
    const item = createItemShell(collectiefList, 'Collectief Geheugen vraag', { indexed: true });

    const answersField = createFixedAnswerGroup('Antwoord', 5, Array.isArray(data.answers) ? data.answers : splitAnswers(data.answers), 'field-collectief-answer');
    const remarksField = createTextAreaField('Opmerking (optioneel)', getOptionalRemark(data));
    const mediaField = createMediaInput(
      'Video pad',
      data.video || data.videoUrl || data.clip || '',
      'collectief_geheugen',
      {
        placeholder: 'collectief_geheugen/fragment-1',
        helperText: 'Verplicht voor Collectief Geheugen.',
        required: true,
        uploadAccept: 'video/*',
        uploadTitle: 'Kies een collectief-videofragment'
      }
    );
    remarksField.textarea.classList.add('field-collectief-remarks');
    mediaField.pathInput.classList.add('field-collectief-video');

    item.append(answersField, mediaField.wrapper, remarksField.label);
  }

  function addFinaleItem(data = {}) {
    const item = createItemShell(finaleList, 'Finale vraag', { indexed: true });

    const questionField = createTextField('Vraag', data.question || data.text || '');
    const remarksField = createTextAreaField('Opmerking (optioneel)', getOptionalRemark(data));
    const answersField = createFixedAnswerGroup('Antwoord', 5, Array.isArray(data.answers) ? data.answers : splitAnswers(data.answers), 'field-finale-answer');
    questionField.input.classList.add('field-finale-question');
    remarksField.textarea.classList.add('field-finale-remarks');

    item.append(questionField.label, answersField, remarksField.label);
  }

  function addPrefillPlayerItem(index, data = {}) {
    const item = createItemShell(prefillPlayersList, `Speler ${index + 1}`);
    item.classList.add('prefill-player-item');
    item.dataset.playerIndex = String(index);

    // In deze sectie houden we exact 3 vaste spelers-slots aan; verwijderen verbergt het slot niet.
    const removeBtn = item.querySelector('.remove');
    if (removeBtn) {
      removeBtn.style.display = 'none';
    }

    const nameField = createTextField('Naam', data.name || '', `Kandidaat ${String.fromCharCode(65 + index)}`);
    nameField.input.classList.add('field-prefill-name');

    const defaultPhotoPath = typeof data.photoUrl === 'string' ? data.photoUrl : '';
    const mediaField = createMediaInput(
      'Profielfoto pad',
      defaultPhotoPath,
      'media/players',
      {
        placeholder: 'Foto kandidaat',
        helperText: 'Optioneel: wordt gebruikt om spelers automatisch in te vullen bij het laden van de config.',
        uploadAccept: 'image/*',
        uploadTitle: 'Kies een profielfoto'
      }
    );
    mediaField.pathInput.classList.add('field-prefill-photo');

    item.append(nameField.label, mediaField.wrapper);
  }

  function addUniversalMediaItem(data = {}) {
    const item = createItemShell(universalMediaList, 'Universele media');
    const typeLabel = document.createElement('label');
    typeLabel.textContent = 'Type';
    const typeSelect = document.createElement('select');
    typeSelect.className = 'field-universal-media-type';
    [
      ['photo', 'Afbeelding'],
      ['video', 'Video'],
      ['audio', 'Audio']
    ].forEach(([value, label]) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      typeSelect.appendChild(option);
    });
    typeSelect.value = ['photo', 'video', 'audio'].includes(data.type) ? data.type : 'photo';
    typeLabel.appendChild(typeSelect);

    const noteField = createTextField('Naam (optioneel)', data.note || data.remarks || '');
    noteField.input.classList.add('field-universal-media-note');
    const mediaField = createMediaInput(
      'Bestandspad',
      data.url || '',
      'media/universal',
      {
        placeholder: 'media/universal/bestandsnaam',
        helperText: 'Upload het bestand of vul het pad in. Het bestand wordt met de ZIP-export meegestuurd.',
        uploadAccept: 'image/*,video/*,audio/*',
        uploadTitle: 'Kies een universeel mediabestand'
      }
    );
    mediaField.pathInput.classList.add('field-universal-media-url');
    item.append(typeLabel, noteField.label, mediaField.wrapper);
  }

  function getMetadata() {
    return {
      name: document.getElementById('metaName')?.value?.trim() || 'Custom Game',
      description: document.getElementById('metaDescription')?.value?.trim() || 'Aangepaste configuratie',
      created: todayDate(),
      author: document.getElementById('metaAuthor')?.value?.trim() || undefined
    };
  }

  function getSettings() {
    const discordWebhookEnabled = !!document.getElementById('discordWebhookEnabled')?.checked;
    const forceStreamerBot = !!document.getElementById('settingForceStreamerBot')?.checked;
    const donationTrackingEnabled =
      forceStreamerBot && !!document.getElementById('settingStreamerBotDonationTracking')?.checked;
    const donationStartTimeEnabled =
      donationTrackingEnabled &&
      !!document.getElementById('settingStreamerBotDonationStartTimeEnabled')?.checked;
    const donationStartTime = document.getElementById('settingStreamerBotDonationStartTime')?.value || '';
    const streamerBotUrl = document.getElementById('settingStreamerBotUrl')?.value?.trim() || 'ws://127.0.0.1:8080/';
    const settings = {
      branding: {
        titlePrefix: document.getElementById('brandingPrefix').value.trim() || 'de slimste mens',
        titleSuffix: document.getElementById('brandingSuffix').value.trim() || '',
        logoPath: normalizePath(brandingLogoPath?.value) || 'assets/slimstemens.png'
      },
      bumpers: {
        enabled: !!document.getElementById('settingBumpersEnabled')?.checked
      },
      safeRoundNavigation: {
        enabled: !!document.getElementById('settingSafeRoundNavigation')?.checked
      },
      automaticSceneChanges: {
        enabled: !!document.getElementById('settingAutomaticSceneChanges')?.checked
      },
      advancedAutomaticSceneChanges: {
        enabled: !!document.getElementById('settingAdvancedAutomaticSceneChanges')?.checked &&
          !!document.getElementById('settingAutomaticSceneChanges')?.checked &&
          !!document.getElementById('settingPresenterEnabled')?.checked &&
          !!document.getElementById('settingJuryEnabled')?.checked
      },
      hostCheats: {
        enabled: !!document.getElementById('settingHostCheatsEnabled')?.checked ||
          forceStreamerBot,
        forceStreamerBot,
        ...(forceStreamerBot ? { streamerBotUrl } : {})
      },
      streamerBotDonations: {
        enabled: donationTrackingEnabled,
        startTime: donationStartTimeEnabled && /^([01]\d|2[0-3]):[0-5]\d$/.test(donationStartTime)
          ? donationStartTime
          : ''
      },
      universalMedia: {
        allowRuntimeUploads: !!document.getElementById('allowUniversalMediaUploads')?.checked
      },
      discordWebhook: {
        enabled: discordWebhookEnabled
      },
      game: {
        startSeconds: Math.max(10, parseInt(document.getElementById('settingStartSeconds')?.value, 10) || 60)
      },
      presenter: {
        enabled: !!document.getElementById('settingPresenterEnabled')?.checked
      },
      jury: {
        enabled: !!document.getElementById('settingJuryEnabled')?.checked,
        type: document.getElementById('settingJuryType')?.value === 'custom' ? 'custom' : 'standard',
        standardImageInMedia:
          !!document.getElementById('settingJuryEnabled')?.checked &&
          document.getElementById('settingJuryType')?.value === 'custom' &&
          !!document.getElementById('settingJuryStandardMedia')?.checked
      },
      scoreboard: {
        enabled: !!document.getElementById('settingScoreboardEnabled')?.checked
      },
      intro: {
        enabled: !!document.getElementById('settingIntroEnabled')?.checked,
        text: document.getElementById('settingIntroText')?.value?.trim() || ''
      },
      presenterScripts: {
        enabled: !!document.getElementById('settingPresenterScriptsEnabled')?.checked,
        phases: {
          lobbyBeforeThreeSixNine: document.getElementById('settingPresenterScriptLobby')?.value?.trim() || '',
          threeSixNineFirstQuestion: document.getElementById('settingPresenterScript369')?.value?.trim() || '',
          openDeurFirstQuestion: document.getElementById('settingPresenterScriptOpenDeur')?.value?.trim() || '',
          puzzelFirstQuestion: document.getElementById('settingPresenterScriptPuzzel')?.value?.trim() || '',
          galerijFirstQuestion: document.getElementById('settingPresenterScriptGalerij')?.value?.trim() || '',
          collectiefFirstQuestion: document.getElementById('settingPresenterScriptCollectief')?.value?.trim() || '',
          finaleFirstQuestion: document.getElementById('settingPresenterScriptFinale')?.value?.trim() || ''
        }
      },
      outro: {
        enabled: !!document.getElementById('settingIntroEnabled')?.checked
      },
      threeSixNine: {
        shuffle: !!document.getElementById('shuffle369').checked,
        maxQuestions: Math.max(1, parseInt(document.getElementById('maxQuestions369').value, 10) || 12),
        manualOptionReveal: !!document.getElementById('manualOptionReveal369')?.checked
      },
      opendeur: {
        shuffle: !!document.getElementById('shuffleOpenDeur').checked,
        animateQuestionerSelection: !!document.getElementById('animateOpenDeurQuestionerSelection').checked
      },
      puzzel: {
        shuffle: !!document.getElementById('shufflePuzzel').checked
      },
      galerij: {
        shuffle: !!document.getElementById('shuffleGalerij').checked,
        photoCount: Math.max(1, parseInt(document.getElementById('photoCountGalerij').value, 10) || 10),
        manualAssignment: !!document.getElementById('manualAssignmentGalerij').checked,
        onlyUnfoundForReview: !!document.getElementById('galerijOnlyUnfoundForReview').checked,
        showLobbyDuringFill: !!document.getElementById('galerijShowLobbyDuringFill').checked
      },
      collectief: {
        shuffle: !!document.getElementById('shuffleCollectief').checked,
        endOption: document.getElementById('settingCollectiefEndOption')?.value || 'lowestOut',
        manualAssignment: !!document.getElementById('manualAssignmentCollectief')?.checked
      },
      finale: {
        shuffle: !!document.getElementById('shuffleFinale').checked
      }
    };

    if (discordWebhookEnabled) {
      settings.discordWebhook.webhookUrl = normalizeDiscordWebhookUrl(
        document.getElementById('discordWebhookUrl')?.value
      );
    }

    const presenterPhotoPath = settingPresenterPhotoPath?.value?.trim() || '';
    if (presenterPhotoPath) {
      settings.presenter.photoUrl = normalizePath(presenterPhotoPath);
    }

    const juryPhotoPath = settingJuryPhotoPath?.value?.trim() || '';
    if (juryPhotoPath) {
      settings.jury.photoUrl = normalizePath(juryPhotoPath);
    }

    if (!settings.intro.text) {
      delete settings.intro.text;
    }

    const presenterScriptPhaseValues = settings.presenterScripts?.phases
      ? Object.values(settings.presenterScripts.phases).filter(Boolean)
      : [];

    if (!settings.presenterScripts.enabled && presenterScriptPhaseValues.length === 0) {
      delete settings.presenterScripts;
    }

    const playerMode = buildPlayerModeSettings();
    if (playerMode) {
      settings.playerMode = playerMode;
    }

    return settings;
  }

  function buildPlayerModeSettings() {
    const enabled = !!document.getElementById('prefillPlayersEnabled')?.checked;
    if (!enabled) {
      return null;
    }

    const playerCount = Math.max(1, Math.min(3, parseInt(document.getElementById('prefillPlayerCount')?.value, 10) || 3));
    const questionsPerRound = Math.max(1, parseInt(document.getElementById('prefillQuestionsPerRound')?.value, 10) || 1);

    const playerSlots = [];
    prefillPlayersList.querySelectorAll('.prefill-player-item').forEach((item, listIndex) => {
      if (listIndex >= playerCount) {
        return;
      }

      const name = item.querySelector('.field-prefill-name')?.value?.trim() || undefined;
      const photoPathRaw = item.querySelector('.field-prefill-photo')?.value?.trim() || '';
      const photoUrl = photoPathRaw ? normalizePath(photoPathRaw) : undefined;

      playerSlots.push({
        name,
        photoUrl
      });
    });

    return {
      playerCount,
      questionsPerRound,
      shufflePlayers: !!document.getElementById('prefillShufflePlayers')?.checked,
      players: playerSlots
    };
  }

  function buildThreeSixNine() {
    const items = [];
    threeSixNineList.querySelectorAll('.item').forEach((item, index) => {
      const question = item.querySelector('.field-369-question')?.value?.trim() || '';
      const type = item.querySelector('.field-369-type')?.value || 'classic';
      if (!question) {
        return;
      }

      const q = { text: question, type };
      const remarks = item.querySelector('.field-369-remarks')?.value?.trim();

      if (type === 'multiple-choice') {
        const optionCount = Number(item.querySelector('.field-369-option-count')?.value || 4);
        const optionKeys = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].slice(0, optionCount);
        const options = Object.fromEntries(optionKeys
          .map((key) => {
            const optionType = item.querySelector(`.field-369-option-type-${key.toLowerCase()}`)?.value;
            const value = optionType === 'image'
              ? normalizePath(item.querySelector(`.field-369-option-image-${key.toLowerCase()}`)?.value || '')
              : item.querySelector(`.field-369-option-${key.toLowerCase()}`)?.value?.trim() || '';
            return [
              key,
              value && optionType === 'image'
                ? { type: 'image', url: value }
                : value
            ];
          })
          .filter(([, value]) => value));
        if (Object.keys(options).length < 4) {
          throw new Error(`3-6-9 vraag ${index + 1}: vul minimaal vier meerkeuzeantwoorden in met tekst of een afbeelding.`);
        }
        q.options = options;
        if (optionCount >= 5) {
          q.separatedOptionsLayout =
            item.querySelector('.field-369-separated-options-layout')?.value === 'columns'
              ? 'columns'
              : 'vertical';
        }
        q.correctAnswer = item.querySelector('.field-369-correct')?.value || 'A';
        if (!options[q.correctAnswer]) {
          throw new Error(`3-6-9 vraag ${index + 1}: het juiste antwoord moet een ingevulde optie zijn.`);
        }
        q.shuffleOptions = !!item.querySelector('.field-369-shuffle-options')?.checked;
      }

      if (type === 'classic') {
        q.answers = Array.from(item.querySelectorAll('.field-369-answer'))
          .map((input) => input.value.trim())
          .filter(Boolean);
      }

      const media = Array.from(item.querySelectorAll('.field-369-media-row')).map((row) => ({
        type: row.querySelector('.field-369-media-type')?.value || 'photo',
        url: normalizePath(row.querySelector('.field-369-media-url')?.value || ''),
        note: row.querySelector('.field-369-media-note')?.value?.trim() || ''
      })).filter((entry) => entry.url);

      if (media.length > 0) {
        q.media = media;
      }

      // Backward compatibility velden voor oudere spelversies.
      const firstMediaOfType = (type) => media.find((entry) => entry.type === type)?.url;
      if (firstMediaOfType('photo')) q.photoUrl = firstMediaOfType('photo');
      if (firstMediaOfType('audio')) q.audioUrl = firstMediaOfType('audio');
      if (firstMediaOfType('video')) q.videoUrl = firstMediaOfType('video');

      const estimationAnswer = item.querySelector('.field-369-estimation-answer')?.value?.trim();

      if (type === 'estimation') {
        if (estimationAnswer) {
          q.correctAnswer = estimationAnswer;
        }
      }

      if (remarks) {
        q.remarks = remarks;
      }

      items.push(q);
    });

    return items;
  }

  function buildOpenDeur() {
    const items = [];
    openDeurList.querySelectorAll('.item').forEach((item, index) => {
      const from = item.querySelector('.field-open-from')?.value?.trim() || '';
      const question = item.querySelector('.field-open-question')?.value?.trim() || '';
      const answerValues = getFixedAnswerValues(item, 'field-open-answer', 4);
      const introVideo = item.querySelector('.field-open-video')?.value?.trim() || '';
      const introThumbnail = item.querySelector('.field-open-thumbnail')?.value?.trim() || '';
      const hideNameDuringSelection = item.querySelector('.field-open-hide-name')?.checked === true;
      const remarks = item.querySelector('.field-open-remarks')?.value?.trim() || '';

      if (!from && !question && !introVideo && !introThumbnail && !hasAnyValue(answerValues)) {
        return;
      }

      if (introVideo && !introThumbnail) {
        throw new Error(`Open Deur vraag ${index + 1}: voeg een thumbnail toe voor de introvideo.`);
      }

      if (!question) {
        throw new Error('Open Deur: vraagtekst is verplicht zodra dit item wordt gebruikt.');
      }

      const entry = {
        from: from || undefined,
        question,
        answers: readFixedAnswers(item, 'field-open-answer', 4, 'Open Deur')
      };

      if (introVideo) {
        entry.introVideoUrl = normalizePath(introVideo);
      }

      if (introThumbnail) {
        entry.introThumbnailUrl = normalizePath(introThumbnail);
      }

      if (hideNameDuringSelection && introThumbnail) {
        entry.hideNameDuringSelection = true;
      }

      if (remarks) {
        entry.remarks = remarks;
      }

      items.push(entry);
    });

    return items;
  }

  function buildPuzzel() {
    const items = [];
    puzzelList.querySelectorAll('.item').forEach((item, index) => {
      const link = item.querySelector('.field-puzzel-link')?.value?.trim() || '';
      const answers = Array.from({ length: 4 }, (_, answerIndex) => {
        const number = answerIndex + 1;
        const type = item.querySelector(`.field-puzzel-answer-type-${number}`)?.value;
        if (type === 'image') {
          const url = item.querySelector(`.field-puzzel-image-${number}`)?.value?.trim() || '';
          return url ? { type: 'image', url: normalizePath(url) } : '';
        }
        return item.querySelector(`.field-puzzel-answer-${number}`)?.value?.trim() || '';
      });
      const remarks = item.querySelector('.field-puzzel-remarks')?.value?.trim() || '';

      if (!link && !hasAnyValue(answers.map(answer => typeof answer === 'string' ? answer : answer.url))) {
        return;
      }

      if (!link) {
        throw new Error(`Puzzel ${index + 1}: antwoord is verplicht zodra dit item wordt gebruikt.`);
      }

      answers.forEach((answer, answerIndex) => {
        if (!answer) {
          throw new Error(`Puzzel ${index + 1}: puzzelwoord ${answerIndex + 1} is verplicht.`);
        }
      });
      const entry = { link, answers };
      if (remarks) {
        entry.remarks = remarks;
      }
      items.push(entry);
    });

    return items;
  }

  function buildGalerij() {
    const themes = [];
    const targetCount = getGalerijPhotoCount();

    galerijList.querySelectorAll(':scope > .item').forEach((themeItem, themeIndex) => {
      const theme = themeItem.querySelector('.field-galerij-theme')?.value?.trim() || 'Galerij';
      const images = [];
      const imageItems = themeItem.querySelectorAll(':scope .list > .item');

      if (imageItems.length !== targetCount) {
        throw new Error(`Galerij "${theme || `#${themeIndex + 1}`}": verwacht ${targetCount} foto('s), maar vond ${imageItems.length}.`);
      }

      imageItems.forEach((imgItem, imageIndex) => {
        const answer = imgItem.querySelector('.field-galerij-answer')?.value?.trim() || '';
        const src = imgItem.querySelector('.field-galerij-src')?.value?.trim() || '';
        const remarks = imgItem.querySelector('.field-galerij-remarks')?.value?.trim() || '';

        if (!answer && !src) {
          return;
        }

        if (!src) {
          throw new Error(`Galerij \"${theme || `#${themeIndex + 1}`}\" foto ${imageIndex + 1}: afbeelding-pad is verplicht.`);
        }

        const imageEntry = {
          src: normalizePath(src),
          answer: answer || 'Onbekend'
        };

        if (remarks) {
          imageEntry.remarks = remarks;
        }

        images.push(imageEntry);
      });

      if (images.length > 0) {
        themes.push({ theme, images });
      }
    });

    return themes;
  }

  function buildCollectief() {
    const items = [];
    collectiefList.querySelectorAll('.item').forEach((item, index) => {
      const video = item.querySelector('.field-collectief-video')?.value?.trim() || '';
      const answerValues = getFixedAnswerValues(item, 'field-collectief-answer', 5);
      const remarks = item.querySelector('.field-collectief-remarks')?.value?.trim() || '';

      if (!video && !hasAnyValue(answerValues)) {
        return;
      }

      if (!video) {
        throw new Error(`Collectief fragment ${index + 1}: video-pad is verplicht.`);
      }

      const answers = readFixedAnswers(item, 'field-collectief-answer', 5, 'Collectief Geheugen');

      const entry = {
        video: video ? normalizePath(video) : undefined,
        answers
      };

      if (remarks) {
        entry.remarks = remarks;
      }

      items.push(entry);
    });

    return items;
  }

  function buildFinale() {
    const items = [];
    finaleList.querySelectorAll('.item').forEach((item) => {
      const question = item.querySelector('.field-finale-question')?.value?.trim() || '';
      const remarks = item.querySelector('.field-finale-remarks')?.value?.trim() || '';
      if (!question) {
        return;
      }

      const entry = {
        question,
        answers: readFixedAnswers(item, 'field-finale-answer', 5, 'Finale')
      };

      if (remarks) {
        entry.remarks = remarks;
      }

      items.push(entry);
    });

    return items;
  }

  function buildConfig() {
    const metadata = getMetadata();
    const settings = getSettings();

    if (!metadata.author) {
      delete metadata.author;
    }

    return {
      metadata,
      settings,
      media: buildUniversalMedia(),
      threeSixNine: buildThreeSixNine(),
      opendeur: buildOpenDeur(),
      puzzel: buildPuzzel(),
      galerij: buildGalerij(),
      collectief: buildCollectief(),
      finale: buildFinale()
    };
  }

  function buildUniversalMedia() {
    const items = [];
    universalMediaList.querySelectorAll(':scope > .item').forEach((item, index) => {
      const url = item.querySelector('.field-universal-media-url')?.value?.trim() || '';
      const note = item.querySelector('.field-universal-media-note')?.value?.trim() || '';
      if (!url && !note) {
        return;
      }
      if (!url) {
        throw new Error(`Universele media ${index + 1}: bestandspad is verplicht.`);
      }

      items.push({
        type: item.querySelector('.field-universal-media-type')?.value || 'photo',
        url: normalizePath(url),
        ...(note ? { note } : {})
      });
    });
    return items;
  }

  function collectMediaFilesForZip() {
    const entries = [];
    document.querySelectorAll('input[type="file"][data-path-input-id]').forEach((fileInput) => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) {
        return;
      }

      const pathInput = document.getElementById(fileInput.dataset.pathInputId);
      const targetPath = normalizePath(pathInput?.value || '');
      if (!targetPath) {
        return;
      }

      entries.push({ file, targetPath, pathInput });
    });

    return entries;
  }

  function withUniquePaths(entries) {
    const used = new Set();

    return entries.map((entry) => {
      let targetPath = entry.targetPath;
      let counter = 1;

      while (used.has(targetPath.toLowerCase())) {
        const dotIndex = targetPath.lastIndexOf('.');
        if (dotIndex === -1) {
          targetPath = `${entry.targetPath}_${counter}`;
        } else {
          const base = entry.targetPath.slice(0, dotIndex);
          const ext = entry.targetPath.slice(dotIndex);
          targetPath = `${base}_${counter}${ext}`;
        }
        counter += 1;
      }

      used.add(targetPath.toLowerCase());
      if (entry.pathInput) {
        entry.pathInput.value = targetPath;
      }
      return { file: entry.file, targetPath };
    });
  }

  function importConfig(config) {
    if (document.getElementById('metaName')) document.getElementById('metaName').value = config?.metadata?.name || 'Mijn custom game';
    if (document.getElementById('metaAuthor')) document.getElementById('metaAuthor').value = config?.metadata?.author || '';
    if (document.getElementById('metaDescription')) document.getElementById('metaDescription').value = config?.metadata?.description || '';

    document.getElementById('brandingPrefix').value = config?.settings?.branding?.titlePrefix || 'de slimste mens';
    document.getElementById('brandingSuffix').value = config?.settings?.branding?.titleSuffix || '';
    if (brandingLogoPath) {
      brandingLogoPath.value = config?.settings?.branding?.logoPath || '';
    }

    setCheckboxValue('settingBumpersEnabled', config?.settings?.bumpers?.enabled !== false);
    setCheckboxValue('settingSafeRoundNavigation', !!config?.settings?.safeRoundNavigation?.enabled);
    setCheckboxValue(
      'settingAutomaticSceneChanges',
      config?.settings?.automaticSceneChanges?.enabled !== false
    );
    setCheckboxValue(
      'settingAdvancedAutomaticSceneChanges',
      config?.settings?.advancedAutomaticSceneChanges?.enabled === true
    );
    const forceStreamerBot = config?.settings?.hostCheats?.forceStreamerBot === true;
    setCheckboxValue(
      'settingHostCheatsEnabled',
      !!config?.settings?.hostCheats?.enabled || forceStreamerBot
    );
    setCheckboxValue('settingForceStreamerBot', forceStreamerBot);
    setCheckboxValue(
      'settingStreamerBotDonationTracking',
      forceStreamerBot && config?.settings?.streamerBotDonations?.enabled === true
    );
    const donationStartTime = config?.settings?.streamerBotDonations?.startTime;
    setCheckboxValue(
      'settingStreamerBotDonationStartTimeEnabled',
      typeof donationStartTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(donationStartTime)
    );
    const donationStartTimeInput = document.getElementById('settingStreamerBotDonationStartTime');
    if (donationStartTimeInput) {
      donationStartTimeInput.value =
        typeof donationStartTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(donationStartTime)
          ? donationStartTime
          : '18:00';
    }
    const streamerBotUrlInput = document.getElementById('settingStreamerBotUrl');
    if (streamerBotUrlInput) {
      streamerBotUrlInput.value = config?.settings?.hostCheats?.streamerBotUrl || 'ws://127.0.0.1:8080/';
    }
    setCheckboxValue(
      'allowUniversalMediaUploads',
      config?.settings?.universalMedia?.allowRuntimeUploads === true
    );
    setCheckboxValue('discordWebhookEnabled', config?.settings?.discordWebhook?.enabled === true);
    const discordWebhookUrlInput = document.getElementById('discordWebhookUrl');
    if (discordWebhookUrlInput) {
      discordWebhookUrlInput.value = config?.settings?.discordWebhook?.webhookUrl || '';
    }
    const startSecondsInput = document.getElementById('settingStartSeconds');
    if (startSecondsInput) {
      startSecondsInput.value = config?.settings?.game?.startSeconds || 60;
    }
    setCheckboxValue('settingPresenterEnabled', !!config?.settings?.presenter?.enabled);
    setCheckboxValue('settingJuryEnabled', !!config?.settings?.jury?.enabled);
    setCheckboxValue(
      'settingJuryStandardMedia',
      config?.settings?.jury?.standardImageInMedia === true
    );
    const juryTypeInput = document.getElementById('settingJuryType');
    if (juryTypeInput) {
      juryTypeInput.value = config?.settings?.jury?.type === 'custom' ? 'custom' : 'standard';
    }
    if (settingJuryPhotoPath) {
      settingJuryPhotoPath.value = config?.settings?.jury?.photoUrl || config?.settings?.jury?.photoData || '';
    }
    setCheckboxValue('settingScoreboardEnabled', config?.settings?.scoreboard?.enabled !== false);
    const combinedIntroOutroEnabled = !!config?.settings?.intro?.enabled || !!config?.settings?.outro?.enabled;
    setCheckboxValue('settingIntroEnabled', combinedIntroOutroEnabled);
    const introTextInput = document.getElementById('settingIntroText');
    if (introTextInput) {
      introTextInput.value = config?.settings?.intro?.text || '';
    }
    setCheckboxValue('settingPresenterScriptsEnabled', !!config?.settings?.presenterScripts?.enabled);
    const presenterScriptPhases = config?.settings?.presenterScripts?.phases || {};
    const scriptLobbyInput = document.getElementById('settingPresenterScriptLobby');
    if (scriptLobbyInput) {
      scriptLobbyInput.value = presenterScriptPhases.lobbyBeforeThreeSixNine || '';
    }
    const script369Input = document.getElementById('settingPresenterScript369');
    if (script369Input) {
      script369Input.value = presenterScriptPhases.threeSixNineFirstQuestion || '';
    }
    const scriptOpenDeurInput = document.getElementById('settingPresenterScriptOpenDeur');
    if (scriptOpenDeurInput) {
      scriptOpenDeurInput.value = presenterScriptPhases.openDeurFirstQuestion || '';
    }
    const scriptPuzzelInput = document.getElementById('settingPresenterScriptPuzzel');
    if (scriptPuzzelInput) {
      scriptPuzzelInput.value = presenterScriptPhases.puzzelFirstQuestion || '';
    }
    const scriptGalerijInput = document.getElementById('settingPresenterScriptGalerij');
    if (scriptGalerijInput) {
      scriptGalerijInput.value = presenterScriptPhases.galerijFirstQuestion || '';
    }
    const scriptCollectiefInput = document.getElementById('settingPresenterScriptCollectief');
    if (scriptCollectiefInput) {
      scriptCollectiefInput.value = presenterScriptPhases.collectiefFirstQuestion || '';
    }
    const scriptFinaleInput = document.getElementById('settingPresenterScriptFinale');
    if (scriptFinaleInput) {
      scriptFinaleInput.value = presenterScriptPhases.finaleFirstQuestion || '';
    }
    const collectiefEndOption = document.getElementById('settingCollectiefEndOption');
    if (collectiefEndOption) {
      collectiefEndOption.value = config?.settings?.collectief?.endOption || 'lowestOut';
    }
    if (settingPresenterPhotoPath) {
      settingPresenterPhotoPath.value = config?.settings?.presenter?.photoUrl || config?.settings?.presenter?.photoData || '';
    }

    setCheckboxValue('shuffle369', config?.settings?.threeSixNine?.shuffle !== false);
    const hasLegacyManualOptionReveal = Array.isArray(config?.threeSixNine) &&
      config.threeSixNine.some((question) => question?.manualOptionReveal === true);
    const threeSixNineSettings = config?.settings?.threeSixNine;
    const hasGlobalManualOptionRevealSetting = threeSixNineSettings &&
      Object.prototype.hasOwnProperty.call(threeSixNineSettings, 'manualOptionReveal');
    setCheckboxValue(
      'manualOptionReveal369',
      hasGlobalManualOptionRevealSetting
        ? threeSixNineSettings.manualOptionReveal === true
        : hasLegacyManualOptionReveal
    );
    setCheckboxValue('shuffleOpenDeur', config?.settings?.opendeur?.shuffle !== false);
    setCheckboxValue('animateOpenDeurQuestionerSelection', config?.settings?.opendeur?.animateQuestionerSelection !== false);
    setCheckboxValue('shufflePuzzel', config?.settings?.puzzel?.shuffle !== false);
    setCheckboxValue('shuffleGalerij', config?.settings?.galerij?.shuffle !== false);
    setCheckboxValue('shuffleCollectief', config?.settings?.collectief?.shuffle !== false);
    setCheckboxValue('shuffleFinale', config?.settings?.finale?.shuffle !== false);

    const maxQuestionsInput = document.getElementById('maxQuestions369');
    if (maxQuestionsInput) {
      maxQuestionsInput.value = config?.settings?.threeSixNine?.maxQuestions || 12;
    }
    const photoCountInput = document.getElementById('photoCountGalerij');
    if (photoCountInput) {
      photoCountInput.value = config?.settings?.galerij?.photoCount || 10;
    }
    setCheckboxValue('manualAssignmentGalerij', !!config?.settings?.galerij?.manualAssignment);
    setCheckboxValue('galerijOnlyUnfoundForReview', config?.settings?.galerij?.onlyUnfoundForReview === true);
    setCheckboxValue('galerijShowLobbyDuringFill', config?.settings?.galerij?.showLobbyDuringFill === true);
    setCheckboxValue('manualAssignmentCollectief', !!config?.settings?.collectief?.manualAssignment);

    const importedPlayerMode = config?.settings?.playerMode || {};
    const importedPlayers = Array.isArray(importedPlayerMode.players) ? importedPlayerMode.players : [];
    setCheckboxValue('prefillPlayersEnabled', !!config?.settings?.playerMode);
    const prefillPlayerCountInput = document.getElementById('prefillPlayerCount');
    if (prefillPlayerCountInput) {
      prefillPlayerCountInput.value = String(importedPlayerMode.playerCount || 3);
    }
    const prefillQuestionsPerRoundInput = document.getElementById('prefillQuestionsPerRound');
    if (prefillQuestionsPerRoundInput) {
      prefillQuestionsPerRoundInput.value = String(importedPlayerMode.questionsPerRound || 1);
    }
    setCheckboxValue('prefillShufflePlayers', importedPlayerMode.shufflePlayers === true);

    prefillPlayersList.innerHTML = '';
    for (let i = 0; i < 3; i += 1) {
      addPrefillPlayerItem(i, importedPlayers[i] || {});
    }

    threeSixNineList.innerHTML = '';
    openDeurList.innerHTML = '';
    puzzelList.innerHTML = '';
    galerijList.innerHTML = '';
    collectiefList.innerHTML = '';
    finaleList.innerHTML = '';
    universalMediaList.innerHTML = '';

    (config?.threeSixNine || []).forEach(addThreeSixNineItem);
    (config?.opendeur || []).forEach(addOpenDeurItem);
    (config?.puzzel || []).forEach(addPuzzelItem);
    (config?.galerij || []).forEach(addGalerijTheme);
    (config?.collectief || []).forEach(addCollectiefItem);
    (config?.finale || []).forEach(addFinaleItem);
    (config?.media || []).forEach(addUniversalMediaItem);

    if (threeSixNineList.children.length === 0) addThreeSixNineItem();
    if (openDeurList.children.length === 0) addOpenDeurItem();
    if (puzzelList.children.length === 0) addPuzzelItem();
    if (galerijList.children.length === 0) addGalerijTheme();
    if (collectiefList.children.length === 0) addCollectiefItem();
    if (finaleList.children.length === 0) addFinaleItem();

    syncAllGalerijThemes();
    updateSettingsVisibility();

    setStatus('Config geimporteerd.');
  }

  addThreeSixNineBtn.addEventListener('click', () => addThreeSixNineItem());
  addOpenDeurBtn.addEventListener('click', () => addOpenDeurItem());
  addPuzzelBtn.addEventListener('click', () => addPuzzelItem());
  addGalerijBtn.addEventListener('click', () => addGalerijTheme());
  addCollectiefBtn.addEventListener('click', () => addCollectiefItem());
  addFinaleBtn.addEventListener('click', () => addFinaleItem());
  addUniversalMediaBtn.addEventListener('click', () => addUniversalMediaItem());

  document.getElementById('photoCountGalerij')?.addEventListener('change', syncAllGalerijThemes);
  document.getElementById('settingIntroEnabled')?.addEventListener('change', updateSettingsVisibility);
  document.getElementById('settingPresenterEnabled')?.addEventListener('change', updateSettingsVisibility);
  document.getElementById('settingJuryEnabled')?.addEventListener('change', updateSettingsVisibility);
  document.getElementById('settingJuryType')?.addEventListener('change', updateSettingsVisibility);
  document.getElementById('settingPresenterScriptsEnabled')?.addEventListener('change', updateSettingsVisibility);
  document.getElementById('settingAutomaticSceneChanges')?.addEventListener('change', updateSettingsVisibility);
  document.getElementById('settingHostCheatsEnabled')?.addEventListener('change', event => {
    if (!event.currentTarget.checked) {
      document.getElementById('settingForceStreamerBot').checked = false;
    }
    updateSettingsVisibility();
  });
  document.getElementById('settingForceStreamerBot')?.addEventListener('change', event => {
    if (event.currentTarget.checked) {
      document.getElementById('settingHostCheatsEnabled').checked = true;
    }
    updateSettingsVisibility();
  });
  document.getElementById('settingStreamerBotDonationTracking')?.addEventListener('change', updateSettingsVisibility);
  document.getElementById('settingStreamerBotDonationStartTimeEnabled')?.addEventListener('change', updateSettingsVisibility);
  document.getElementById('prefillPlayersEnabled')?.addEventListener('change', updateSettingsVisibility);
  document.getElementById('prefillPlayerCount')?.addEventListener('change', updateSettingsVisibility);
  document.getElementById('discordWebhookEnabled')?.addEventListener('change', updateSettingsVisibility);

  downloadBuilderZipBtn.addEventListener('click', async () => {
    try {
      if (typeof JSZip === 'undefined') {
        throw new Error('JSZip ontbreekt.');
      }

      const zip = new JSZip();
      const mediaFiles = withUniquePaths(collectMediaFilesForZip());
      const config = buildConfig();
      zip.file('game-config.json', JSON.stringify(config, null, 2));
      mediaFiles.forEach(({ file, targetPath }) => {
        zip.file(targetPath, file);
      });

      const blob = await zip.generateAsync({ type: 'blob' });
      const safeName = slugify(config.metadata.name || 'custom-game');
      downloadBlob(blob, `${safeName}.zip`);

      setStatus(`ZIP gedownload met ${mediaFiles.length} mediabestand(en).`);
    } catch (error) {
      setStatus(`Fout bij ZIP export: ${error.message}`, true);
    }
  });

  builderImportInput.addEventListener('change', async (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) {
      return;
    }

    try {
      clearImportedMediaInputs();

      if (file.name.toLowerCase().endsWith('.zip') || /zip/i.test(file.type)) {
        if (typeof JSZip === 'undefined') {
          throw new Error('JSZip ontbreekt.');
        }

        const zip = await JSZip.loadAsync(await file.arrayBuffer());
        const configEntry = zip.file(/(^|\/)game-config\.json$/i)?.[0] || zip.file('game-config.json');
        if (!configEntry) {
          throw new Error('ZIP bevat geen game-config.json.');
        }

        const raw = await configEntry.async('string');
        const config = JSON.parse(raw);
        importConfig(config);
        await hydrateMediaInputsFromZip(zip);
        setStatus('ZIP geimporteerd, inclusief media.');
      } else {
        const raw = await file.text();
        const config = JSON.parse(raw);
        importConfig(config);
      }
    } catch (error) {
      setStatus(`Import mislukt: ${error.message}`, true);
    }
  });

  addThreeSixNineItem();
  addOpenDeurItem();
  addPuzzelItem();
  addGalerijTheme();
  addCollectiefItem();
  addFinaleItem();
  wirePresenterPhotoUpload();
  wireBrandingLogoUpload();
  for (let i = 0; i < 3; i += 1) {
    addPrefillPlayerItem(i);
  }
  syncAllGalerijThemes();
  updateSettingsVisibility();
  wireJuryPhotoUpload();
})();
