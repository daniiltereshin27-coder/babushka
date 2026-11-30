'use strict';

(() => {
  const layer = document.createElement('div');
  layer.className = 'desk-flight';
  layer.setAttribute('aria-hidden', 'true');

  // Wide phones can cross the layout breakpoint when rotated.
  const wideLayout = matchMedia('(min-width: 901px)');
  const landscapePhone = matchMedia('(pointer: coarse) and (orientation: landscape) and (max-height: 540px)');
  const useFlight = () => wideLayout.matches && !landscapePhone.matches;
  const variants = [];

  function prepareFlight() {
    if (!useFlight() || variants.length || reducedMotion.matches) return;
    for (const [index, at] of [1.5, 3.5, 5.5].entries()) {
      const video = document.createElement('video');
      video.defaultMuted = video.muted = true;
      video.playsInline = true;
      video.preload = 'metadata';
      video.disablePictureInPicture = true;
      video.hidden = true;
      video.src = `/assets/motion/v1/desk-flight-${index + 1}-1600.mp4`;
      layer.append(video);
      variants.push({at, video});
    }
    hero.closest('[data-landing]').append(layer);
  }
  intro.addEventListener('timeupdate', () => {
    if (intro.currentTime >= REVEAL_AT) prepareFlight();
  });
  // Give the intro and the background loop first use of the connection.
  // Once the loop plays, buffer the three short clips so a click can start
  // the nearest one in the same gesture, even on browsers with autoplay limits.
  loop.addEventListener('playing', () => {
    if (!useFlight() || reducedMotion.matches || navigator.connection?.saveData) return;
    prepareFlight();
    for (const {video} of variants) video.preload = 'auto';
  }, {once:true});
  wideLayout.addEventListener('change', prepareFlight);
  landscapePhone.addEventListener('change', prepareFlight);

  let cancelCurrent;
  let playingVideo;

  function hideFlightLayer() {
    layer.classList.remove('is-visible', 'is-moving');
    document.body.classList.remove('bx-has-flight');
  }

  window.playDeskFlight = () => {
    if (!useFlight() || reducedMotion.matches) return Promise.resolve(true);
    prepareFlight();
    const available = variants.filter(({video}) => !video.error);
    if (!available.length || (state !== 'loop' && state !== 'static')) return Promise.resolve(true);
    const phase = state === 'loop' ? activeLoop.currentTime : 0;
    const nearest = available.reduce((a, b) => Math.abs(a.at - phase) <= Math.abs(b.at - phase) ? a : b);

    return new Promise(resolve => {
      let frame;
      let flightTimer;
      let done = false;
      let selected;
      const button = document.querySelector('#exchange-button span');
      const label = button.textContent;
      button.textContent = 'Сейчас посчитаем…';
      document.body.classList.add('bx-desk-pending');

      function finish(openDesk, keepFrame = false) {
        if (done) return;
        done = true;
        cancelAnimationFrame(frame);
        clearTimeout(flightTimer);
        reducedMotion.removeEventListener('change', onMotionChange);
        wideLayout.removeEventListener('change', onLayoutChange);
        landscapePhone.removeEventListener('change', onLayoutChange);
        if (selected) {
          selected.pause();
          selected.removeEventListener('ended', ended);
          selected.removeEventListener('error', failed);
        }
        button.textContent = label;
        document.body.classList.remove('bx-desk-pending', 'bx-camera-moving');
        cancelCurrent = undefined;
        if (!keepFrame) hideFlightLayer();
        if (!openDesk) {
          window.bxExchangeOpen = false;
          hero.inert = false;
          syncPlayback();
        }
        resolve(openDesk);
      }

      function ended() { finish(true, true); }
      function failed() { finish(true); }
      function onMotionChange(event) { if (event.matches) failed(); }

      function onLayoutChange() { if (!useFlight()) failed(); }

      async function start(variant) {
        const video = selected = playingVideo = variant.video;
        window.bxExchangeOpen = true;
        hero.inert = true;
        syncPlayback();
        variants.forEach(item => { item.video.hidden = item !== variant; });

        try {
          if (video.currentTime !== 0) video.currentTime = 0;
          video.addEventListener('ended', ended);
          video.addEventListener('error', failed);
          await playVideo(video, 900);
          if (done) return;
          layer.classList.add('is-visible');
          document.body.classList.add('bx-has-flight', 'bx-camera-moving');
          frame = requestAnimationFrame(() => layer.classList.add('is-moving'));
          flightTimer = setTimeout(failed, 14000);
        } catch (_) {
          failed();
        }
      }

      cancelCurrent = () => finish(false);
      reducedMotion.addEventListener('change', onMotionChange);
      wideLayout.addEventListener('change', onLayoutChange);
      landscapePhone.addEventListener('change', onLayoutChange);
      start(nearest);
    });
  };

  window.hideDeskFlight = () => {
    cancelCurrent?.();
    variants.forEach(({video}) => video.pause());
    hideFlightLayer();
    document.body.classList.remove('bx-camera-moving', 'bx-desk-pending');
  };

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') cancelCurrent?.();
  });
  document.addEventListener('visibilitychange', () => {
    if (!playingVideo || !layer.classList.contains('is-visible') || playingVideo.ended) return;
    if (document.hidden) playingVideo.pause();
    else if (document.body.classList.contains('bx-camera-moving')) playingVideo.play().catch(() => {});
  });
})();
