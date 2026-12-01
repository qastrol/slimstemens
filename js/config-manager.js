/**
 * Config Manager - Beheert aangepaste quizdata per ronde
 * Laadt game-config.json en voorziet fallback naar standaard vragen
 */

let gameConfig = null;
let configLoaded = false;
let activeConfigBlobUrls = [];

const DEFAULT_BRANDING_SETTINGS = Object.freeze({
  titlePrefix: 'de slimste mens',
  titleSuffix: '',
  logoPath: 'assets/slimstemens.png'
});

const CUSTOM_QUESTION_ROUND_KEYS = ['threeSixNine', 'opendeur', 'puzzel', 'galerij', 'collectief', 'finale'];

function normalizeBrandingSettings(branding) {
  const merged = {
    ...DEFAULT_BRANDING_SETTINGS,
    ...(branding || {})
  };

  return {
    titlePrefix: String(merged.titlePrefix || DEFAULT_BRANDING_SETTINGS.titlePrefix).trim() || DEFAULT_BRANDING_SETTINGS.titlePrefix,
    titleSuffix: String(merged.titleSuffix ?? DEFAULT_BRANDING_SETTINGS.titleSuffix).trim(),
    logoPath: String(merged.logoPath || DEFAULT_BRANDING_SETTINGS.logoPath).trim() || DEFAULT_BRANDING_SETTINGS.logoPath
  };
}

function getUniversalMediaItems() {
  const items = (Array.isArray(gameConfig?.media) ? gameConfig.media : []).reduce((items, media, configIndex) => {
    if (
      media &&
      ['photo', 'video', 'audio'].includes(media.type) &&
      typeof media.url === 'string' &&
      media.url.trim()
    ) {
      items.push({
        ...media,
        url: media.url.trim(),
        _configIndex: configIndex
      });
    }
    return items;
  }, []);

  const jurySettings = gameConfig?.settings?.jury;
  if (
    jurySettings?.enabled === true &&
    jurySettings.type === 'custom' &&
    (jurySettings.standardImageInMedia === true || streamerBotStandardJuryMediaAvailable)
  ) {
    items.push({
      type: 'photo',
      url: 'assets/jury.png',
      note: 'Standaardjury',
      _builtInId: 'standard-jury',
      _locked: true,
      _borderless: true
    });
  }

  return items;
}

let streamerBotStandardJuryMediaAvailable = false;

function setStreamerBotStandardJuryMediaAvailable(available) {
  streamerBotStandardJuryMediaAvailable = available;
  if (typeof window.renderUniversalMediaControls === 'function') {
    window.renderUniversalMediaControls();
  }
}

function isUniversalMediaRuntimeUploadEnabled() {
  return configLoaded && gameConfig?.settings?.universalMedia?.allowRuntimeUploads === true;
}

function getBrandingSettings() {
  const branding = gameConfig?.settings?.branding;
  const normalized = normalizeBrandingSettings(branding);
  const hasCustomQuestions = CUSTOM_QUESTION_ROUND_KEYS.some((roundKey) => (
    Array.isArray(gameConfig?.[roundKey]) && gameConfig[roundKey].length > 0
  ));

  if (hasCustomQuestions && !Object.prototype.hasOwnProperty.call(branding || {}, 'titleSuffix')) {
    normalized.titleSuffix = 'van twitch';
  } else if (!hasCustomQuestions && normalized.titleSuffix.toLowerCase() === 'van twitch') {
    normalized.titleSuffix = '';
  }

  return normalized;
}

function getBrandingFullTitle() {
  const branding = getBrandingSettings();
  const combined = `${branding.titlePrefix} ${branding.titleSuffix}`.replace(/\s+/g, ' ').trim();
  if (!combined) {
    return 'De Slimste Mens';
  }
  return combined.charAt(0).toUpperCase() + combined.slice(1);
}

function setPendingUiConfig(config) {
  if (typeof window === 'undefined') {
    return;
  }

  window.pendingUiConfig = config;
  
  // Pas config instellingen toe
  if (typeof window.applyUiSettingsFromConfig === 'function') {
    window.applyUiSettingsFromConfig(config);
  }
}

function clearActiveConfigBlobUrls() {
  if (!Array.isArray(activeConfigBlobUrls) || activeConfigBlobUrls.length === 0) {
    activeConfigBlobUrls = [];
    return;
  }

  activeConfigBlobUrls.forEach((url) => {
    try {
      URL.revokeObjectURL(url);
    } catch (error) {
      // Negeer ongeldige of al vrijgegeven blob-URL's.
    }
  });

  activeConfigBlobUrls = [];
}

function setActiveConfigBlobUrls(urls) {
  clearActiveConfigBlobUrls();
  activeConfigBlobUrls = Array.isArray(urls) ? urls.slice() : [];
}

function normalizeZipPath(path) {
  if (typeof path !== 'string') {
    return '';
  }

  return path
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '');
}

function pickFirstNonEmptyString(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return '';
}

function normalizeAnswerList(value) {
  if (Array.isArray(value)) {
    return value
      .map((item) => String(item || '').trim())
      .filter(Boolean);
  }

  if (typeof value === 'string') {
    return value
      .split(/\r?\n|,|;/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return [];
}

function normalizeRemarksValue(...values) {
  const remark = pickFirstNonEmptyString(...values);
  return remark || undefined;
}

function guessMimeType(filePath) {
  const normalized = normalizeZipPath(filePath).toLowerCase();

    if (/\.mp3$/i.test(normalized)) return 'audio/mpeg';
    if (/\.wav$/i.test(normalized)) return 'audio/wav';
    if (/\.ogg$/i.test(normalized)) return 'audio/ogg';
    if (/\.m4a$/i.test(normalized)) return 'audio/mp4';
    if (/\.aac$/i.test(normalized)) return 'audio/aac';
    if (/\.flac$/i.test(normalized)) return 'audio/flac';
    if (/\.opus$/i.test(normalized)) return 'audio/opus';
  if (/(\.bmp)$/i.test(normalized)) return 'image/bmp';
  if (/(\.mp4)$/i.test(normalized)) return 'video/mp4';
  if (/(\.webm)$/i.test(normalized)) return 'video/webm';
  if (/(\.ogg)$/i.test(normalized)) return 'video/ogg';
  if (/(\.mov)$/i.test(normalized)) return 'video/quicktime';
  if (/(\.m4v)$/i.test(normalized)) return 'video/x-m4v';
  if (/(\.mkv)$/i.test(normalized)) return 'video/x-matroska';
  if (/(\.avi)$/i.test(normalized)) return 'video/x-msvideo';
  if (/(\.jpg|\.jpeg)$/i.test(normalized)) return 'image/jpeg';
  if (/(\.png)$/i.test(normalized)) return 'image/png';
  if (/(\.gif)$/i.test(normalized)) return 'image/gif';
  if (/(\.webp)$/i.test(normalized)) return 'image/webp';
  if (/(\.svg)$/i.test(normalized)) return 'image/svg+xml';

  return 'application/octet-stream';
}

function buildZipLookup(zip) {
  const byLowerExactPath = new Map();
  const byLowerBasename = new Map();

  Object.values(zip.files).forEach((zipEntry) => {
    if (!zipEntry || zipEntry.dir) {
      return;
    }

    const normalizedPath = normalizeZipPath(zipEntry.name);
    if (!normalizedPath) {
      return;
    }

    const lowerPath = normalizedPath.toLowerCase();
    byLowerExactPath.set(lowerPath, { path: normalizedPath, entry: zipEntry });

    const basename = normalizedPath.split('/').pop();
    if (!basename) {
      return;
    }

    const lowerBasename = basename.toLowerCase();
    const list = byLowerBasename.get(lowerBasename) || [];
    list.push({ path: normalizedPath, entry: zipEntry });
    byLowerBasename.set(lowerBasename, list);
  });

  return { byLowerExactPath, byLowerBasename };
}

function resolveZipMediaEntry(lookup, originalPath) {
  const normalizedOriginal = normalizeZipPath(originalPath);
  if (!normalizedOriginal) {
    return null;
  }

  const candidates = new Set();
  const basename = normalizedOriginal.split('/').pop();
  const withoutMediaPrefix = normalizedOriginal.replace(/^(media|galerij|collectief_geheugen|opendeur)\//i, '');

  candidates.add(normalizedOriginal);
  candidates.add(withoutMediaPrefix);

  if (basename) {
    candidates.add(basename);
    candidates.add(`media/${basename}`);
    candidates.add(`galerij/${basename}`);
    candidates.add(`collectief_geheugen/${basename}`);
    candidates.add(`opendeur/${basename}`);
  }

  candidates.add(`media/${withoutMediaPrefix}`);
  candidates.add(`galerij/${withoutMediaPrefix}`);
  candidates.add(`collectief_geheugen/${withoutMediaPrefix}`);
  candidates.add(`opendeur/${withoutMediaPrefix}`);

  for (const candidate of candidates) {
    const normalizedCandidate = normalizeZipPath(candidate);
    if (!normalizedCandidate) {
      continue;
    }

    const match = lookup.byLowerExactPath.get(normalizedCandidate.toLowerCase());
    if (match) {
      return match;
    }
  }

  if (!basename) {
    return null;
  }

  const basenameMatches = lookup.byLowerBasename.get(basename.toLowerCase()) || [];
  if (basenameMatches.length === 0) {
    return null;
  }

  // Kies de kortste match om onnodige diepe paden te vermijden.
  return basenameMatches
    .slice()
    .sort((a, b) => a.path.length - b.path.length)[0];
}

function findConfigEntryInZip(zip) {
  const files = Object.values(zip.files).filter(entry => entry && !entry.dir);
  if (files.length === 0) {
    return null;
  }

  const exact = files.find(entry => normalizeZipPath(entry.name).toLowerCase() === 'game-config.json');
  if (exact) {
    return exact;
  }

  const byName = files.find(entry => normalizeZipPath(entry.name).toLowerCase().endsWith('/game-config.json'));
  if (byName) {
    return byName;
  }

  return files.find(entry => normalizeZipPath(entry.name).toLowerCase().endsWith('.json')) || null;
}

async function remapConfigMediaFromZip(config, zip, electronZipImportId = null) {
  const lookup = buildZipLookup(zip);
  const mediaUrlByZipPath = new Map();
  const generatedBlobUrls = [];
  const unresolvedPaths = [];
  const desktopBridge = typeof window !== 'undefined' ? window.slimstemensDesktopBridge : null;
  const mapWithConcurrency = async (items, mapper) => {
    let nextIndex = 0;
    let firstError = null;
    const concurrency = desktopBridge ? 2 : 1;
    const workerCount = Math.min(concurrency, items.length);
    await Promise.all(Array.from({ length: workerCount }, async () => {
      while (nextIndex < items.length) {
        if (firstError) return;
        const index = nextIndex++;
        try {
          await mapper(items[index], index);
        } catch (error) {
          firstError = firstError || error;
          return;
        }
      }
    }));
    if (firstError) throw firstError;
  };
  const cacheZipEntryInElectron = async (entry, mimeType, electronZipImportId) => {
    if (electronZipImportId && typeof desktopBridge.cacheZipEntry === 'function') {
      return desktopBridge.cacheZipEntry(electronZipImportId, entry.name, mimeType);
    }

    const uploadId = await desktopBridge.beginMediaUpload(mimeType);
    const stream = entry.internalStream('uint8array');
    const maxChunkSize = 1024 * 1024;
    return new Promise((resolve, reject) => {
      let pendingChunks = [];
      let pendingBytes = 0;
      let isWriting = false;
      let isSettled = false;

      const takePendingBytes = (length) => {
        const output = new Uint8Array(length);
        let outputOffset = 0;
        while (outputOffset < length) {
          const firstChunk = pendingChunks[0];
          const copyLength = Math.min(firstChunk.byteLength, length - outputOffset);
          output.set(firstChunk.subarray(0, copyLength), outputOffset);
          outputOffset += copyLength;
          pendingBytes -= copyLength;
          if (copyLength === firstChunk.byteLength) {
            pendingChunks.shift();
          } else {
            pendingChunks[0] = firstChunk.subarray(copyLength);
          }
        }
        return output;
      };

      const fail = (error) => {
        if (isSettled) return;
        isSettled = true;
        stream.pause();
        desktopBridge.abortMediaUpload(uploadId)
          .catch((cleanupError) => {
            console.error('Mislukte Electron-media-upload kon niet worden afgebroken:', cleanupError);
          })
          .finally(() => reject(error));
      };

      const flushAvailableChunks = async () => {
        if (isWriting || isSettled) return;
        isWriting = true;
        try {
          while (pendingBytes >= maxChunkSize && !isSettled) {
            await desktopBridge.writeMediaUploadChunk(
              uploadId,
              takePendingBytes(maxChunkSize)
            );
          }
          if (!isSettled) stream.resume();
        } catch (error) {
          fail(error);
        } finally {
          isWriting = false;
        }
      };

      stream
        .on('data', (data) => {
          stream.pause();
          pendingChunks.push(data);
          pendingBytes += data.byteLength;
          void flushAvailableChunks();
        })
        .on('error', fail)
        .on('end', async () => {
          if (isSettled) return;
          try {
            while (pendingBytes > 0) {
              const chunkSize = Math.min(pendingBytes, maxChunkSize);
              await desktopBridge.writeMediaUploadChunk(
                uploadId,
                takePendingBytes(chunkSize)
              );
            }
            const mediaUrl = await desktopBridge.finishMediaUpload(uploadId);
            isSettled = true;
            resolve(mediaUrl);
          } catch (error) {
            fail(error);
          }
        })
        .resume();
    });
  };

  const getMediaUrlForMatch = async (match, cacheElectronVideo = false) => {
    if (!match || !match.path || !match.entry) {
      return null;
    }

    if (mediaUrlByZipPath.has(match.path)) {
      return mediaUrlByZipPath.get(match.path);
    }

    // De browserversie gebruikt data-URL's zodat media ook in display.html werkt
    // wanneer host en display als losse file:// documenten draaien.
    const mimeType = cacheElectronVideo && /\.(ogg|ogv)$/i.test(match.path)
      ? 'video/ogg'
      : guessMimeType(match.path);
    const mediaUrlPromise = (async () => {
      if (
        desktopBridge &&
        electronZipImportId &&
        typeof desktopBridge.cacheZipEntry === 'function'
      ) {
        return cacheZipEntryInElectron(match.entry, mimeType, electronZipImportId);
      }

      if (
        desktopBridge &&
        typeof desktopBridge.beginMediaUpload === 'function' &&
        typeof desktopBridge.writeMediaUploadChunk === 'function' &&
        typeof desktopBridge.finishMediaUpload === 'function' &&
        typeof desktopBridge.abortMediaUpload === 'function' &&
        /^(audio|image|video)\//.test(mimeType)
      ) {
        return cacheZipEntryInElectron(match.entry, mimeType, null);
      }

      const base64Data = await match.entry.async('base64');
      return `data:${mimeType};base64,${base64Data}`;
    })();
    mediaUrlByZipPath.set(match.path, mediaUrlPromise);

    try {
      const mediaUrl = await mediaUrlPromise;
      mediaUrlByZipPath.set(match.path, mediaUrl);
      return mediaUrl;
    } catch (error) {
      if (mediaUrlByZipPath.get(match.path) === mediaUrlPromise) {
        mediaUrlByZipPath.delete(match.path);
      }
      throw error;
    }
  };

  const tryMapPath = async (rawPath, label, cacheElectronVideo = false) => {
    const path = typeof rawPath === 'string' ? rawPath.trim() : '';
    if (!path || shouldSkipRemoteMediaPath(path)) {
      return { mapped: path, found: true };
    }

    const match = resolveZipMediaEntry(lookup, path);
    if (!match) {
      unresolvedPaths.push(`${label}: ${path}`);
      return { mapped: path, found: false };
    }

    const mediaUrl = await getMediaUrlForMatch(match, cacheElectronVideo);
    return { mapped: mediaUrl, found: true };
  };

  if (Array.isArray(config?.galerij)) {
    for (let galleryIndex = 0; galleryIndex < config.galerij.length; galleryIndex += 1) {
      const gallery = config.galerij[galleryIndex];
      if (!Array.isArray(gallery?.images)) {
        continue;
      }

      await mapWithConcurrency(gallery.images, async (image, imageIndex) => {
        if (!image || typeof image !== 'object') {
          return;
        }

        const result = await tryMapPath(
          image.src,
          `Galerij \"${gallery.theme || `#${galleryIndex + 1}`}\" foto ${imageIndex + 1}`
        );

        if (result.found && result.mapped) {
          image.src = result.mapped;
        }
      });
    }
  }

  if (Array.isArray(config?.puzzel)) {
    await mapWithConcurrency(config.puzzel, async (question, questionIndex) => {
      if (!Array.isArray(question?.answers)) {
        return;
      }

      await mapWithConcurrency(question.answers, async (answer, answerIndex) => {
        if (!answer || typeof answer !== 'object' || answer.type !== 'image') {
          return;
        }

        const result = await tryMapPath(
          answer.url || answer.src,
          `Puzzel ${questionIndex + 1} puzzelwoord ${answerIndex + 1}`
        );
        if (result.found && result.mapped) {
          answer.url = result.mapped;
          delete answer.src;
        }
      });
    });
  }

  if (Array.isArray(config?.threeSixNine)) {
    await mapWithConcurrency(config.threeSixNine, async (question, questionIndex) => {
      if (!question || typeof question !== 'object') {
        return;
      }

      if (Array.isArray(question.media) && question.media.length > 0) {
        for (let mediaIndex = 0; mediaIndex < question.media.length; mediaIndex += 1) {
          const media = question.media[mediaIndex];
          if (!media || typeof media !== 'object') {
            continue;
          }

          const result = await tryMapPath(
            media.url,
            `3-6-9 vraag ${questionIndex + 1} media ${mediaIndex + 1}`
          );
          if (result.found && result.mapped) {
            media.url = result.mapped;
          }
        }

        question.media.forEach((media) => {
          if (!media || !['photo', 'audio', 'video'].includes(media.type) || !media.url) {
            return;
          }
          const key = `question${media.type.charAt(0).toUpperCase()}${media.type.slice(1)}Url`;
          if (!question[key]) {
            question[key] = media.url;
          }
          if (!question[`${media.type}Url`]) {
            question[`${media.type}Url`] = media.url;
          }
        });
      } else {
        const questionPhotoResult = await tryMapPath(
          question.questionPhotoUrl || question.photoUrl,
          `3-6-9 vraag ${questionIndex + 1} vraagfoto`
        );
        if (questionPhotoResult.found && questionPhotoResult.mapped) {
          question.questionPhotoUrl = questionPhotoResult.mapped;
          question.photoUrl = questionPhotoResult.mapped;
        }

        const questionAudioResult = await tryMapPath(
          question.questionAudioUrl || question.audioUrl,
          `3-6-9 vraag ${questionIndex + 1} vraagaudio`
        );
        if (questionAudioResult.found && questionAudioResult.mapped) {
          question.questionAudioUrl = questionAudioResult.mapped;
          question.audioUrl = questionAudioResult.mapped;
        }

        const questionVideoResult = await tryMapPath(
          question.questionVideoUrl || question.videoUrl || question.clip,
          `3-6-9 vraag ${questionIndex + 1} vraagvideo`
        );
        if (questionVideoResult.found && questionVideoResult.mapped) {
          question.questionVideoUrl = questionVideoResult.mapped;
          question.videoUrl = questionVideoResult.mapped;
        }

        const afterPhotoResult = await tryMapPath(
          question.afterPhotoUrl || question.revealPhotoUrl,
          `3-6-9 vraag ${questionIndex + 1} media foto 2`
        );
        if (afterPhotoResult.found && afterPhotoResult.mapped) {
          question.afterPhotoUrl = afterPhotoResult.mapped;
        }

        const afterAudioResult = await tryMapPath(
          question.afterAudioUrl || question.revealAudioUrl,
          `3-6-9 vraag ${questionIndex + 1} media audio 2`
        );
        if (afterAudioResult.found && afterAudioResult.mapped) {
          question.afterAudioUrl = afterAudioResult.mapped;
        }

        const afterVideoResult = await tryMapPath(
          question.afterVideoUrl || question.revealVideoUrl,
          `3-6-9 vraag ${questionIndex + 1} media video 2`
        );
        if (afterVideoResult.found && afterVideoResult.mapped) {
          question.afterVideoUrl = afterVideoResult.mapped;
        }
      }

      if (question.options && typeof question.options === 'object' && !Array.isArray(question.options)) {
        await mapWithConcurrency(Object.entries(question.options), async ([optionKey, option]) => {
          const isImageObject = option && typeof option === 'object' && option.type === 'image';
          const isLegacyImageString = question.optionType === 'image' && typeof option === 'string';
          if (!isImageObject && !isLegacyImageString) {
            return;
          }

          const imagePath = isImageObject ? option.url || option.src : option;
          if (typeof imagePath !== 'string' || !imagePath.trim()) {
            return;
          }

          const result = await tryMapPath(
            imagePath,
            `3-6-9 vraag ${questionIndex + 1} antwoord ${optionKey} afbeelding`
          );
          if (!result.found || !result.mapped) {
            return;
          }

          if (isImageObject) {
            option.url = result.mapped;
            delete option.src;
          } else {
            question.options[optionKey] = result.mapped;
          }
        });
      }
    });
  }

  if (Array.isArray(config?.opendeur)) {
    await mapWithConcurrency(config.opendeur, async (question, questionIndex) => {
      if (!question || typeof question !== 'object') {
        return;
      }

      const introVideoResult = await tryMapPath(
        question.introVideoUrl || question.videoUrl || question.introVideo || question.video,
        `Open Deur vraag ${questionIndex + 1} introvideo`,
        true
      );

      if (introVideoResult.found && introVideoResult.mapped) {
        question.introVideoUrl = introVideoResult.mapped;
        if (typeof question.videoUrl === 'string') {
          question.videoUrl = introVideoResult.mapped;
        }
        if (typeof question.introVideo === 'string') {
          question.introVideo = introVideoResult.mapped;
        }
        if (typeof question.video === 'string') {
          question.video = introVideoResult.mapped;
        }
      }

      const introThumbnailResult = await tryMapPath(
        question.introThumbnailUrl || question.thumbnailUrl || question.introImageUrl || question.posterUrl,
        `Open Deur vraag ${questionIndex + 1} thumbnail`
      );

      if (introThumbnailResult.found && introThumbnailResult.mapped) {
        question.introThumbnailUrl = introThumbnailResult.mapped;
        if (typeof question.thumbnailUrl === 'string') {
          question.thumbnailUrl = introThumbnailResult.mapped;
        }
        if (typeof question.introImageUrl === 'string') {
          question.introImageUrl = introThumbnailResult.mapped;
        }
        if (typeof question.posterUrl === 'string') {
          question.posterUrl = introThumbnailResult.mapped;
        }
      }
    });
  }

  if (Array.isArray(config?.collectief)) {
    await mapWithConcurrency(config.collectief, async (entry, entryIndex) => {
      if (!entry || typeof entry !== 'object') {
        return;
      }

      const currentVideoPath = entry.video || entry.videoUrl || entry.clip;
      const result = await tryMapPath(
        currentVideoPath,
        `Collectief Geheugen fragment ${entryIndex + 1}`,
        true
      );

      if (result.found && result.mapped) {
        if (typeof entry.video === 'string') entry.video = result.mapped;
        if (typeof entry.videoUrl === 'string') entry.videoUrl = result.mapped;
        if (typeof entry.clip === 'string') entry.clip = result.mapped;
        if (!entry.video && !entry.videoUrl && !entry.clip) {
          entry.video = result.mapped;
        }
      }
    });
  }

  if (Array.isArray(config?.settings?.playerMode?.players)) {
    await mapWithConcurrency(config.settings.playerMode.players, async (player, playerIndex) => {
      if (!player || typeof player !== 'object') {
        return;
      }

      const result = await tryMapPath(player.photoUrl, `Spelerfoto ${playerIndex + 1}`);
      if (result.found && result.mapped) {
        player.photoUrl = result.mapped;
      }
    });
  }

  if (
    config?.settings?.branding &&
    typeof config.settings.branding === 'object' &&
    config.settings.branding.logoPath &&
    config.settings.branding.logoPath !== DEFAULT_BRANDING_SETTINGS.logoPath
  ) {
    const logoResult = await tryMapPath(
      config.settings.branding.logoPath,
      'Titel-logo'
    );
    if (logoResult.found && logoResult.mapped) {
      config.settings.branding.logoPath = logoResult.mapped;
    }
  }

  if (config?.settings?.presenter && typeof config.settings.presenter === 'object') {
    const presenterPhotoResult = await tryMapPath(
      config.settings.presenter.photoUrl || config.settings.presenter.photoData,
      'Presentatorfoto'
    );

    if (presenterPhotoResult.found && presenterPhotoResult.mapped) {
      config.settings.presenter.photoUrl = presenterPhotoResult.mapped;
      config.settings.presenter.photoData = presenterPhotoResult.mapped;
    }
  }

  if (config?.settings?.jury && typeof config.settings.jury === 'object') {
    const juryPhotoResult = await tryMapPath(
      config.settings.jury.photoUrl || config.settings.jury.photoData,
      'Aangepast jurylid'
    );

    if (juryPhotoResult.found && juryPhotoResult.mapped) {
      config.settings.jury.photoUrl = juryPhotoResult.mapped;
      config.settings.jury.photoData = juryPhotoResult.mapped;
    }
  }

  if (Array.isArray(config?.media)) {
    await mapWithConcurrency(config.media, async (media, mediaIndex) => {
      if (!media || typeof media !== 'object') {
        return;
      }

      const result = await tryMapPath(
        media.url,
        `Universele media ${mediaIndex + 1}`,
        media.type === 'video'
      );
      if (result.found && result.mapped) {
        media.url = result.mapped;
      }
    });
  }

  config._generatedBlobUrls = generatedBlobUrls;
  config._zipUnresolvedPaths = unresolvedPaths;

  return config;
}

async function parseConfigFromZip(file) {
  const desktopBridge = typeof window !== 'undefined' ? window.slimstemensDesktopBridge : null;
  if (
    desktopBridge &&
    typeof desktopBridge.beginZipImport === 'function' &&
    typeof desktopBridge.writeZipImportChunk === 'function' &&
    typeof desktopBridge.finishZipImport === 'function' &&
    typeof desktopBridge.cacheZipEntry === 'function' &&
    typeof desktopBridge.discardZipImport === 'function' &&
    typeof desktopBridge.abortZipImportUpload === 'function'
  ) {
    const maxZipSize = 1024 * 1024 * 1024;
    const chunkSize = 1024 * 1024;
    if (file.size > maxZipSize) {
      throw new Error('Het ZIP-bestand is groter dan de maximale Electron-uploadgrootte (1 GB).');
    }

    let uploadId = null;
    let importId = null;
    try {
      uploadId = await desktopBridge.beginZipImport();
      for (let offset = 0; offset < file.size; offset += chunkSize) {
        const bytes = new Uint8Array(
          await file.slice(offset, Math.min(offset + chunkSize, file.size)).arrayBuffer()
        );
        await desktopBridge.writeZipImportChunk(uploadId, bytes);
      }

      const importedZip = await desktopBridge.finishZipImport(uploadId);
      uploadId = null;
      importId = importedZip.importId;
      const parsedConfig = JSON.parse(importedZip.configJson);
      const files = Object.create(null);
      importedZip.entries.forEach((entry) => {
        files[entry.name] = { name: entry.name, dir: entry.dir };
      });
      const config = await remapConfigMediaFromZip(
        parsedConfig,
        { files },
        importId
      );
      config._electronMediaImportId = importId;
      return config;
    } catch (error) {
      if (importId) {
        await desktopBridge.discardZipImport(importId).catch((cleanupError) => {
          console.error('Mislukte Electron-ZIP-import kon niet worden opgeruimd:', cleanupError);
        });
      } else if (uploadId) {
        await desktopBridge.abortZipImportUpload(uploadId).catch((cleanupError) => {
          console.error('Onvolledige Electron-ZIP-upload kon niet worden afgebroken:', cleanupError);
        });
      }
      throw error;
    }
  }

  if (typeof JSZip === 'undefined') {
    throw new Error('ZIP ondersteuning is niet beschikbaar (JSZip ontbreekt).');
  }

  const zip = await JSZip.loadAsync(file);
  const configEntry = findConfigEntryInZip(zip);
  if (!configEntry) {
    throw new Error('Geen game-config.json gevonden in het ZIP bestand.');
  }

  const rawConfig = await configEntry.async('string');
  const parsedConfig = JSON.parse(rawConfig);
  return remapConfigMediaFromZip(parsedConfig, zip);
}

async function applyLoadedConfig(config) {
  const desktopBridge = typeof window !== 'undefined' ? window.slimstemensDesktopBridge : null;
  validateDiscordWebhookSettings(config);
  const mediaWarnings = await validateConfigMediaPaths(config);
  if (mediaWarnings.length > 0) {
    console.warn('⚠️ Config media-waarschuwingen:', mediaWarnings);
  }

  config._mediaWarnings = mediaWarnings;
  if (desktopBridge && typeof desktopBridge.commitConfigMediaImport === 'function') {
    await desktopBridge.commitConfigMediaImport(config._electronMediaImportId || null);
  }
  delete config._electronMediaImportId;

  setActiveConfigBlobUrls(config._generatedBlobUrls || []);
  gameConfig = config;
  configLoaded = true;
  if (typeof window !== 'undefined') {
    window.renderUniversalMediaControls?.();
  }
  console.log('Configuratie succesvol geladen:', getConfigLogSnapshot(config));

  // Update UI elementen a.d.h.v. config settings
  if (config.settings?.bumpers?.enabled !== undefined) {
    const bumperCheckbox = document.getElementById('bumpersEnabledCheckbox');
    if (bumperCheckbox) {
      bumperCheckbox.checked = config.settings.bumpers.enabled;
    }
  }

  if (config.settings?.intro?.enabled !== undefined) {
    const introCheckbox = document.getElementById('introEnabledCheckbox');
    if (introCheckbox) {
      introCheckbox.checked = config.settings.intro.enabled;
      const introOptions = document.getElementById('introOptions');
      if (introOptions) {
        introOptions.style.display = config.settings.intro.enabled ? 'block' : 'none';
      }
    }
  }

  if (config.settings?.intro?.text) {
    const introText = document.getElementById('introText');
    if (introText) {
      introText.value = config.settings.intro.text;
    }
  }

  setPendingUiConfig(config);
  storeConfigMediaWarnings(mediaWarnings);

  return config;
}

function collectMediaPathChecks(config) {
  const checks = [];

  if (Array.isArray(config?.media)) {
    config.media.forEach((media, mediaIndex) => {
      const path = typeof media?.url === 'string' ? media.url.trim() : '';
      if (path) {
        checks.push({
          round: 'media',
          label: `Universele media ${mediaIndex + 1}`,
          path
        });
      }
    });
  }

  const juryPhotoPath = config?.settings?.jury?.photoUrl || config?.settings?.jury?.photoData;
  if (typeof juryPhotoPath === 'string' && juryPhotoPath.trim()) {
    checks.push({
      round: 'jury',
      label: 'Aangepast jurylid',
      path: juryPhotoPath.trim()
    });
  }

  if (Array.isArray(config?.threeSixNine)) {
    config.threeSixNine.forEach((question, questionIndex) => {
      const questionMedia = Array.isArray(question?.media) && question.media.length > 0
        ? question.media.map((media, mediaIndex) => ({
            label: `media ${mediaIndex + 1}`,
            path: media?.url
          }))
        : [
            { label: 'vraagfoto', path: question?.questionPhotoUrl || question?.photoUrl },
            { label: 'vraagaudio', path: question?.questionAudioUrl || question?.audioUrl },
            { label: 'vraagvideo', path: question?.questionVideoUrl || question?.videoUrl || question?.clip },
            { label: 'media foto 2', path: question?.afterPhotoUrl || question?.revealPhotoUrl },
            { label: 'media audio 2', path: question?.afterAudioUrl || question?.revealAudioUrl },
            { label: 'media video 2', path: question?.afterVideoUrl || question?.revealVideoUrl }
          ];

      questionMedia.forEach((entry) => {
        const path = typeof entry.path === 'string' ? entry.path.trim() : '';
        if (!path) {
          return;
        }

        checks.push({
          round: 'threeSixNine',
          label: `3-6-9 vraag ${questionIndex + 1} ${entry.label}`,
          path
        });
      });

      if (question?.options && typeof question.options === 'object' && !Array.isArray(question.options)) {
        Object.entries(question.options).forEach(([optionKey, option]) => {
          const imagePath = option && typeof option === 'object' && option.type === 'image'
            ? option.url || option.src
            : question.optionType === 'image' && typeof option === 'string'
              ? option
              : '';
          if (typeof imagePath !== 'string' || !imagePath.trim()) {
            return;
          }

          checks.push({
            round: 'threeSixNine',
            label: `3-6-9 vraag ${questionIndex + 1} antwoord ${optionKey} afbeelding`,
            path: imagePath.trim()
          });
        });
      }
    });
  }

  if (Array.isArray(config?.opendeur)) {
    config.opendeur.forEach((question, questionIndex) => {
      const introVideoPath = typeof (question?.introVideoUrl || question?.videoUrl || question?.introVideo || question?.video) === 'string'
        ? (question.introVideoUrl || question.videoUrl || question.introVideo || question.video).trim()
        : '';

      const introThumbnailPath = typeof (question?.introThumbnailUrl || question?.thumbnailUrl || question?.introImageUrl || question?.posterUrl) === 'string'
        ? (question.introThumbnailUrl || question.thumbnailUrl || question.introImageUrl || question.posterUrl).trim()
        : '';

      if (introVideoPath) {
        checks.push({
          round: 'opendeur',
          label: `Open Deur vraag ${questionIndex + 1} introvideo`,
          path: introVideoPath
        });
      }

      if (introThumbnailPath) {
        checks.push({
          round: 'opendeur',
          label: `Open Deur vraag ${questionIndex + 1} thumbnail`,
          path: introThumbnailPath
        });
      }
    });
  }

  if (Array.isArray(config?.galerij)) {
    config.galerij.forEach((gallery, galleryIndex) => {
      if (!Array.isArray(gallery?.images)) {
        return;
      }

      gallery.images.forEach((img, imageIndex) => {
        const path = typeof img?.src === 'string' ? img.src.trim() : '';
        if (!path) {
          return;
        }

        checks.push({
          round: 'galerij',
          label: `Galerij \"${gallery?.theme || `#${galleryIndex + 1}`}\" foto ${imageIndex + 1}`,
          path
        });
      });
    });
  }

  if (Array.isArray(config?.puzzel)) {
    config.puzzel.forEach((question, questionIndex) => {
      if (!Array.isArray(question?.answers)) {
        return;
      }

      question.answers.forEach((answer, answerIndex) => {
        const rawPath = answer && typeof answer === 'object' && answer.type === 'image'
          ? answer.url || answer.src
          : '';
        const path = typeof rawPath === 'string' ? rawPath.trim() : '';
        if (!path) {
          return;
        }

        checks.push({
          round: 'puzzel',
          label: `Puzzel ${questionIndex + 1} puzzelwoord ${answerIndex + 1}`,
          path
        });
      });
    });
  }

  if (Array.isArray(config?.collectief)) {
    config.collectief.forEach((entry, entryIndex) => {
      const rawPath = entry?.video || entry?.videoUrl || entry?.clip;
      const path = typeof rawPath === 'string' ? rawPath.trim() : '';
      if (!path) {
        return;
      }

      checks.push({
        round: 'collectief',
        label: `Collectief Geheugen fragment ${entryIndex + 1}`,
        path
      });
    });
  }

  return checks;
}

function shouldSkipRemoteMediaPath(path) {
  return /^(https?:|data:|blob:)/i.test(path);
}

async function checkMediaPathExists(path) {
  if (!path || shouldSkipRemoteMediaPath(path)) {
    return true;
  }

  try {
    const headResponse = await fetch(path, {
      method: 'HEAD',
      cache: 'no-store'
    });

    if (headResponse.ok) {
      return true;
    }

    if (headResponse.status !== 405 && headResponse.status !== 501) {
      return false;
    }
  } catch (error) {
    // Fallback naar GET voor servers die HEAD niet ondersteunen.
  }

  try {
    const getResponse = await fetch(path, {
      method: 'GET',
      cache: 'no-store'
    });
    return getResponse.ok;
  } catch (error) {
    return false;
  }
}

async function validateConfigMediaPaths(config) {
  const checks = collectMediaPathChecks(config);
  if (checks.length === 0) {
    return [];
  }

  const availabilityByPath = new Map();
  const uniquePaths = [...new Set(checks.map(item => item.path))];

  await Promise.all(uniquePaths.map(async (path) => {
    const exists = await checkMediaPathExists(path);
    availabilityByPath.set(path, exists);
  }));

  const warnings = [];
  checks.forEach((item) => {
    if (!availabilityByPath.get(item.path)) {
      warnings.push(`${item.label}: pad niet gevonden (${item.path})`);
    }
  });

  return warnings;
}

function storeConfigMediaWarnings(warnings) {
  if (typeof window === 'undefined') {
    return;
  }

  window.configMediaWarnings = Array.isArray(warnings) ? warnings : [];
}

function validateDiscordWebhookSettings(config) {
  const webhookSettings = config?.settings?.discordWebhook;
  if (webhookSettings?.enabled !== true) {
    return;
  }

  let url;
  try {
    url = new URL(String(webhookSettings.webhookUrl || '').trim());
  } catch (error) {
    throw new Error('Discord webhookmodus is ingeschakeld, maar de webhook-URL ontbreekt of is ongeldig.');
  }

  if (
    url.protocol !== 'https:' ||
    !['discord.com', 'discordapp.com'].includes(url.hostname) ||
    !/^\/api\/webhooks\/\d+\/[^/]+\/?$/.test(url.pathname) ||
    url.username ||
    url.password
  ) {
    throw new Error('Discord webhookmodus vereist een HTTPS-webhook-URL van discord.com of discordapp.com.');
  }
}

function getConfigLogSnapshot(config) {
  const webhookSettings = config?.settings?.discordWebhook;
  if (!webhookSettings?.webhookUrl) {
    return config;
  }

  return {
    ...config,
    settings: {
      ...config.settings,
      discordWebhook: {
        ...webhookSettings,
        webhookUrl: '[verborgen]'
      }
    }
  };
}

/**
 * Laadt het configuratiebestand
 */
async function loadGameConfig() {
  try {
    const response = await fetch('game-config.json');
    if (!response.ok) {
      console.warn('game-config.json niet gevonden of fout bij laden');
      gameConfig = getDefaultConfig();
      return;
    }
    
    const config = await response.json();
    validateDiscordWebhookSettings(config);
    const mediaWarnings = await validateConfigMediaPaths(config);
    if (mediaWarnings.length > 0) {
      console.warn('⚠️ Config media-waarschuwingen:', mediaWarnings);
    }

    config._mediaWarnings = mediaWarnings;
    gameConfig = config;
    configLoaded = true;
    console.log('Game configuratie geladen:', getConfigLogSnapshot(config));
    storeConfigMediaWarnings(mediaWarnings);
    setPendingUiConfig(config);
  } catch (error) {
    console.warn('Fout bij laden van game-config.json:', error.message);
    gameConfig = getDefaultConfig();
  } finally {
    if (typeof window !== 'undefined') {
      window.renderUniversalMediaControls?.();
    }
  }
}

/**
 * Geeft standaard (lege) configuratie terug
 */
function getDefaultConfig() {
  return {
    metadata: {
      name: "Standaard Config",
      description: "Standaard configuratie (geen aangepaste vragen)"
    },
    settings: {
      branding: {
        titlePrefix: DEFAULT_BRANDING_SETTINGS.titlePrefix,
        titleSuffix: DEFAULT_BRANDING_SETTINGS.titleSuffix,
        logoPath: DEFAULT_BRANDING_SETTINGS.logoPath
      },
      scoreboard: {
        enabled: true
      },
      hostCheats: {
        enabled: false,
        forceStreamerBot: false,
        streamerBotUrl: "ws://127.0.0.1:8080/"
      },
      streamerBotDonations: {
        enabled: false,
        startTime: ""
      },
      galerij: {
        showLobbyDuringFill: false
      },
      universalMedia: {
        allowRuntimeUploads: false
      }
    },
    media: [],
    threeSixNine: [],
    opendeur: [],
    puzzel: [],
    galerij: [],
    collectief: [],
    finale: []
  };
}

/**
 * Haalt vragen op voor een ronde
 * @param {string} roundKey - Identifier van de ronde (bijv. 'threeSixNine', 'puzzel')
 * @param {array} defaultQuestions - Standaard vragen als fallback
 * @returns {array} - Custom vragen aangevuld met standaard vragen
 */
function getQuestionsForRound(roundKey, defaultQuestions = []) {
  if (!gameConfig) {
    return defaultQuestions;
  }
  
  const configQuestions = gameConfig[roundKey];
  
  // Als config vragen bevat en niet leeg is, begin daarmee
  if (Array.isArray(configQuestions) && configQuestions.length > 0) {
    console.log(`Gebruiken aangepaste vragen voor ${roundKey} (${configQuestions.length} vragen)`);
    
    // Normaliseer 3-6-9 vragen: zorg dat 'text' property bestaat
    let normalizedQuestions = configQuestions;
    if (roundKey === 'threeSixNine') {
      normalizedQuestions = configQuestions.map((q) => {
        const rawType = q.type || 'classic';
        const normalizedType = rawType === 'photo' || rawType === 'audio'
          ? 'classic'
          : rawType === 'photo-multiple-choice'
            ? 'multiple-choice'
            : rawType;

        return {
          ...q,
          text: q.text || q.question || 'Placeholdervraag',
          answers: normalizeAnswerList(q.answers),
          type: normalizedType || 'classic',
          remarks: normalizeRemarksValue(q.remarks, q.opmerking, q.comment, q.note),
          media: Array.isArray(q.media)
            ? q.media
              .filter((media) => media && ['photo', 'audio', 'video'].includes(media.type) && typeof media.url === 'string' && media.url.trim())
              .map((media) => ({
                type: media.type,
                url: media.url.trim(),
                note: pickFirstNonEmptyString(media.note, media.remarks)
              }))
            : q.media,
          questionPhotoUrl: q.questionPhotoUrl || q.photoUrl || undefined,
          questionAudioUrl: q.questionAudioUrl || q.audioUrl || undefined,
          questionVideoUrl: q.questionVideoUrl || q.videoUrl || q.clip || undefined,
          afterPhotoUrl: q.afterPhotoUrl || q.revealPhotoUrl || undefined,
          afterAudioUrl: q.afterAudioUrl || q.revealAudioUrl || undefined,
          afterVideoUrl: q.afterVideoUrl || q.revealVideoUrl || undefined,
          // Backward compatibility velden behouden voor oudere codepaden.
          photoUrl: q.questionPhotoUrl || q.photoUrl || undefined,
          audioUrl: q.questionAudioUrl || q.audioUrl || undefined,
          videoUrl: q.questionVideoUrl || q.videoUrl || q.clip || undefined
        };
      });

      // Per-vraag instelling heeft voorrang; de ronde-instelling blijft werken voor oudere configs.
      const legacyShuffleMcOptions = !!(gameConfig.settings && gameConfig.settings.threeSixNine && gameConfig.settings.threeSixNine.shuffleMultipleChoiceOptions);
      normalizedQuestions = normalizedQuestions.map(q => {
        if (q.type !== 'multiple-choice' || !q.options) {
          return q;
        }

        const shouldShuffleOptions = typeof q.shuffleOptions === 'boolean'
          ? q.shuffleOptions
          : legacyShuffleMcOptions;
        if (!shouldShuffleOptions) {
          return q;
        }

        const shuffled = shuffleMultipleChoiceOptions(q.options, q.correctAnswer);
        return {
          ...q,
          options: shuffled.options,
          correctAnswer: shuffled.correctAnswer
        };
      });
    }

    // Normaliseer Open Deur vragen
    if (roundKey === 'opendeur') {
      normalizedQuestions = configQuestions.map((q, index) => ({
        ...q,
        from: q.from || q.questioner || q.vragensteller || `Vragensteller ${index + 1}`,
        question: q.question || q.text || 'Open Deur vraag',
        answers: normalizeAnswerList(q.answers),
        introVideoUrl: q.introVideoUrl || q.videoUrl || q.introVideo || q.video || null,
        introThumbnailUrl: q.introThumbnailUrl || q.thumbnailUrl || q.introImageUrl || q.posterUrl || null,
        remarks: normalizeRemarksValue(q.remarks, q.opmerking, q.comment, q.note)
      }));
    }

    if (roundKey === 'puzzel') {
      normalizedQuestions = configQuestions.map((q, index) => ({
        ...q,
        link: pickFirstNonEmptyString(q.link, q.answer, q.question, q.text) || `Puzzel ${index + 1}`,
        answers: Array.isArray(q.answers)
          ? q.answers.map((answer) => {
            if (answer && typeof answer === 'object' && (answer.type === 'image' || answer.imageUrl)) {
              return {
                type: 'image',
                url: pickFirstNonEmptyString(answer.url, answer.src, answer.imageUrl)
              };
            }
            return String(answer || '').trim();
          }).filter((answer) => typeof answer === 'string' ? !!answer : !!answer.url)
          : normalizeAnswerList(q.answers),
        remarks: normalizeRemarksValue(q.remarks, q.opmerking, q.comment, q.note)
      }));
    }
    
    // Normaliseer galerij vragen: zorg dat 'images' array bestaat
    if (roundKey === 'galerij') {
      normalizedQuestions = configQuestions.map(gallery => {
        // Valideer dat images array bestaat
        if (!gallery.images || !Array.isArray(gallery.images)) {
          console.warn(`⚠️ Galerij "${gallery.theme || 'onbekend'}" heeft geen images array - wordt overgeslagen`);
          return null;
        }
        
        return {
          theme: gallery.theme || 'Galerij',
          folder: gallery.folder || '', // Optioneel veld
          images: gallery.images.map(img => ({
            src: img.src,
            answer: img.answer,
            remarks: normalizeRemarksValue(img.remarks, img.opmerking, img.comment, img.note)
          }))
        };
      }).filter(g => g !== null); // Verwijder ongeldige galerijen
      
      console.log(`✅ Galerij genormaliseerd: ${normalizedQuestions.length} galerijen met images`);
    }

    if (roundKey === 'collectief') {
      normalizedQuestions = configQuestions.map((q) => ({
        ...q,
        video: pickFirstNonEmptyString(q.video, q.videoUrl, q.clip),
        answers: normalizeAnswerList(q.answers),
        remarks: normalizeRemarksValue(q.remarks, q.opmerking, q.comment, q.note)
      }));
    }

    if (roundKey === 'finale') {
      normalizedQuestions = configQuestions.map((q) => ({
        ...q,
        question: pickFirstNonEmptyString(q.question, q.text),
        answers: normalizeAnswerList(q.answers),
        remarks: normalizeRemarksValue(q.remarks, q.opmerking, q.comment, q.note)
      })).filter((q) => q.question);
    }
    
    // Bepaal minimaal benodigde vragen per ronde (geen limiet voor finale)
    let minRequired = 0;
    if (roundKey === 'puzzel') minRequired = 9;
    else if (roundKey === 'galerij') minRequired = 3;
    else if (roundKey === 'collectief') minRequired = 3;
    else if (roundKey === 'opendeur') minRequired = 3;
    // FINALE: geen minRequired limiet meer
    
    // Controleer of config voldoende vragen heeft
    if (minRequired > 0 && normalizedQuestions.length < minRequired) {
      console.log(`Config heeft onvoldoende vragen voor ${roundKey}: ${normalizedQuestions.length}/${minRequired}. Aanvullen met standaard.`);
      // Voeg standaard vragen toe tot we minimaal genoeg hebben
      const combined = [...normalizedQuestions];
      const needed = minRequired - normalizedQuestions.length;
      combined.push(...defaultQuestions.slice(0, needed));
      return combined;
    }
    
    // Voor finale: altijd alle custom vragen + alle standaard vragen
    if (roundKey === 'finale' && defaultQuestions.length > 0) {
      console.log(`Finale: ${normalizedQuestions.length} custom vragen + ${defaultQuestions.length} standaard vragen`);
      // Beide arrays samenvoegen: custom EERST, dan standaard
      return [...normalizedQuestions, ...defaultQuestions];
    }
    
    // Voor andere rondes: gebruik alleen custom als genoeg
    return normalizedQuestions;
  }
  
  // Geen custom vragen: fallback naar standaard
  console.log(`Fallback naar standaard vragen voor ${roundKey}`);
  return defaultQuestions;
}

// Shuffle helper for multiple-choice options (A-H) while keeping correctAnswer aligned.
function shuffleMultipleChoiceOptions(options, correctAnswerKey) {
  const entries = Object.entries(options);
  shuffleArray(entries);

  const optionKeys = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const shuffledOptions = {};
  let newCorrectKey = null;

  entries.forEach((entry, index) => {
    const originalKey = entry[0];
    const label = entry[1];
    const newKey = optionKeys[index] || originalKey;
    shuffledOptions[newKey] = label;
    if (originalKey === correctAnswerKey) {
      newCorrectKey = newKey;
    }
  });

  return {
    options: shuffledOptions,
    correctAnswer: newCorrectKey || correctAnswerKey
  };
}

function shuffleArray(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

/**
 * Controleert of een ronde geshuffled moet worden
 * @param {string} roundKey - Identifier van de ronde
 * @returns {boolean} - true als shuffle aan staat (standaard), false voor sequentiële volgorde
 */
function shouldShuffleRound(roundKey) {
  if (!gameConfig || !gameConfig.settings) {
    return true; // Standaard: shuffle aan
  }
  
  const roundSettings = gameConfig.settings[roundKey];
  if (!roundSettings) {
    return true; // Geen settings: shuffle aan
  }
  
  // Als shuffle expliciet false is, dan niet shufflen
  if (roundSettings.shuffle === false) {
    console.log(`${roundKey}: Sequentiële volgorde (shuffle uit)`);
    return false;
  }
  
  // Anders wel shufflen
  return true;
}

/**
 * Haalt een specifieke setting op voor een ronde
 * @param {string} roundKey - Identifier van de ronde
 * @param {string} settingKey - De naam van de setting (bijv. 'maxQuestions', 'photoCount')
 * @param {*} defaultValue - Standaardwaarde als setting niet bestaat
 * @returns {*} - De waarde van de setting of de defaultValue
 */
function getRoundSetting(roundKey, settingKey, defaultValue = null) {
  if (!gameConfig || !gameConfig.settings || !gameConfig.settings[roundKey]) {
    return defaultValue;
  }
  
  const roundSettings = gameConfig.settings[roundKey];
  
  if (roundSettings.hasOwnProperty(settingKey)) {
    console.log(`${roundKey}.${settingKey}: ${roundSettings[settingKey]}`);
    return roundSettings[settingKey];
  }
  
  return defaultValue;
}

/**
 * Haalt player mode instellingen op
 * @returns {object} - Object met playerCount, questionsPerRound en optionele players array
 */
function getPlayerModeSettings() {
  const defaults = {
    playerCount: 3,
    questionsPerRound: 1,
    players: null
  };
  
  if (!gameConfig || !gameConfig.settings || !gameConfig.settings.playerMode) {
    return defaults;
  }
  
  const playerMode = gameConfig.settings.playerMode;
  return {
    playerCount: playerMode.playerCount || defaults.playerCount,
    questionsPerRound: playerMode.questionsPerRound || defaults.questionsPerRound,
    shufflePlayers: playerMode.shufflePlayers === true,
    players: Array.isArray(playerMode.players) ? playerMode.players : null
  };
}

/**
 * Stelt player mode instellingen in
 * @param {number} playerCount - Aantal spelers (1, 2, of 3)
 * @param {number} questionsPerRound - Vragen per ronde voor 1-speler modus (1 of 3)
 */
function setPlayerModeSettings(playerCount, questionsPerRound = 1) {
  if (!gameConfig) {
    gameConfig = getDefaultConfig();
  }
  
  if (!gameConfig.settings) {
    gameConfig.settings = {};
  }
  
  if (!gameConfig.settings.playerMode) {
    gameConfig.settings.playerMode = {};
  }
  
  gameConfig.settings.playerMode.playerCount = playerCount;
  gameConfig.settings.playerMode.questionsPerRound = questionsPerRound;
  
  console.log(`Player mode ingesteld: ${playerCount} speler(s), ${questionsPerRound} vraag/vragen per ronde`);
}


/**
 * Stelt vragen voor een ronde in via config
 * Nuttig voor dynamische updates
 * @param {string} roundKey - Identifier van de ronde
 * @param {array} questions - Nieuwe vragen
 */
function setQuestionsForRound(roundKey, questions) {
  if (!gameConfig) {
    gameConfig = getDefaultConfig();
  }
  
  if (gameConfig.hasOwnProperty(roundKey)) {
    gameConfig[roundKey] = questions;
    console.log(`Vragen voor ${roundKey} geüpdatet`);
  }
}

/**
 * Uploadt en laadt een aangepast config bestand
 * @param {File} file - Het geuploadde JSON bestand
 */
async function uploadConfigFile(file) {
  return new Promise((resolve, reject) => {
    const fileName = String(file?.name || '').toLowerCase();
    const isZip = fileName.endsWith('.zip') || file?.type === 'application/zip' || file?.type === 'application/x-zip-compressed';

    if (isZip) {
      parseConfigFromZip(file)
        .then(async (config) => {
          try {
            return await applyLoadedConfig(config);
          } catch (error) {
            const importId = config._electronMediaImportId;
            if (importId && window.slimstemensDesktopBridge?.discardZipImport) {
              await window.slimstemensDesktopBridge.discardZipImport(importId).catch((cleanupError) => {
                console.error('Mislukte Electron-mediaconfiguratie kon niet worden opgeruimd:', cleanupError);
              });
            }
            throw error;
          }
        })
        .then(resolve)
        .catch((error) => {
          console.error('Fout bij verwerken van ZIP configuratie:', error);
          reject(error);
        });
      return;
    }

    const reader = new FileReader();
    
    reader.onload = async (event) => {
      try {
        const config = JSON.parse(event.target.result);
        const loadedConfig = await applyLoadedConfig(config);
        resolve(loadedConfig);
      } catch (error) {
        console.error('Fout bij parsen van config bestand:', error);
        reject(error);
      }
    };
    
    reader.onerror = () => {
      reject(new Error('Fout bij lezen van bestand'));
    };
    
    reader.readAsText(file);
  });
}

/**
 * Downloadt de huidige configuratie als JSON bestand
 */
function downloadConfigFile() {
  if (!gameConfig) {
    alert('Geen configuratie beschikbaar');
    return;
  }
  
  const dataStr = JSON.stringify(gameConfig, null, 2);
  const dataBlob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(dataBlob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `game-config-${new Date().toISOString().split('T')[0]}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Exporteert de huidige vragen van een ronde naar config format
 * Handig om standaard vragen in te voeren
 * @param {string} roundKey - Identifier van de ronde
 * @param {array} currentQuestions - De huidige vragen om te exporteren
 */
function exportRoundToConfig(roundKey, currentQuestions) {
  if (!gameConfig) {
    gameConfig = getDefaultConfig();
  }
  
  gameConfig[roundKey] = currentQuestions;
  console.log(`Ronde '${roundKey}' geëxporteerd naar configuratie`);
}

/**
 * Haalt bumpers instelling op uit configuratie
 * @returns {boolean} - true als bumpers enabled zijn, false anders
 */
function getBumpersEnabled() {
  if (!gameConfig || !gameConfig.settings || !gameConfig.settings.bumpers) {
    return true; // Standaard aan
  }
  return gameConfig.settings.bumpers.enabled !== false;
}

// Laadt configuratie bij het laden van het script
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    loadGameConfig().then(() => {
      // Zet bumpers checkbox op basis van config
      const checkbox = document.getElementById('bumpersEnabledCheckbox');
      if (checkbox) {
        checkbox.checked = getBumpersEnabled();
      }
    });
  });
} else {
  loadGameConfig().then(() => {
    const checkbox = document.getElementById('bumpersEnabledCheckbox');
    if (checkbox) {
      checkbox.checked = getBumpersEnabled();
    }
  });
}
