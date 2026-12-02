// Keep the audio element in the document while navigating between the public
// landings. Each landing owns its styles, DOM and a single set of handlers.
(() => {
  const keyFor = url => {
    if (url.origin !== location.origin) return null;
    if (url.pathname === '/' || url.pathname === '/index.html') return 'home';
    if (url.pathname === '/about/' || url.pathname === '/about' || url.pathname === '/about/index.html') return 'about';
    return null;
  };
  function readView(doc) {
    const root = doc.querySelector('[data-landing]');
    if (!root) throw Error('Missing landing');
    return {
      root, title:doc.title, theme:doc.querySelector('[name="theme-color"]').content,
      description:doc.querySelector('[name="description"]')?.content || '',
      styles:[...doc.querySelectorAll('link[data-landing-style]')].map(link => ({link,media:link.media})),
      scripts:[...doc.querySelectorAll('script[data-landing-init]')],
      scroll:0, bodyClass:'', overflow:'', deskEntry:false, ready:doc === document,
    };
  }
  let current = readView(document);
  const views = new Map([[current.root.dataset.landing, Promise.resolve(current)]]);
  async function loadView(key) {
    const response = await fetch(key === 'home' ? '/' : '/about/');
    if (!response.ok) throw Error('Landing unavailable');
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
    const view = readView(doc);
    if (view.root.dataset.landing !== key) throw Error('Unexpected landing');
    view.root.querySelectorAll('script, noscript').forEach(node => node.remove());
    await Promise.all(view.styles.map(style => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = style.link.getAttribute('href');
      link.media = 'not all';
      style.link = link;
      const local = new URL(link.href).origin === location.origin;
      const loaded = local && new Promise((resolve,reject) => {
        link.onload = resolve;
        link.onerror = () => reject(Error('Landing stylesheet unavailable'));
      });
      document.head.append(link);
      // The system font can render the page while the web font downloads.
      return loaded;
    }));
    return view;
  }
  function loadScripts(view) {
    // Parser-time scene selection runs before deferred dependencies on both
    // direct and in-document entry. Classic scripts execute in insertion order.
    const inline = view.scripts.filter(script => !script.hasAttribute('src'));
    for (const source of inline) {
      const script = document.createElement('script');
      script.textContent = source.textContent;
      document.head.append(script);
    }
    return Promise.all(view.scripts.filter(source => source.hasAttribute('src')).map(source => {
      const script = document.createElement('script');
      script.async = false;
      script.type = source.type || 'text/javascript';
      script.src = source.getAttribute('src');
      const loaded = new Promise((resolve,reject) => { script.onload = resolve; script.onerror = reject; });
      document.head.append(script);
      return loaded;
    }));
  }

  let generation = 0;
  let transition = Promise.resolve();
  function navigate(url, fromHistory) {
    const key = keyFor(url);
    const version = ++generation;
    if (!key || key === current.root.dataset.landing) return;
    transition = transition.then(async () => {
      if (version !== generation) return;
      if (!views.has(key)) views.set(key, loadView(key));
      const next = await views.get(key);
      if (version !== generation) return;
      closeMenu();
      document.dispatchEvent(new Event('bx:landing-leave'));
      current.scroll = window.scrollY;
      current.bodyClass = document.body.className;
      current.overflow = document.body.style.overflow;
      current.deskEntry = document.documentElement.classList.contains('desk-entry');
      if (!fromHistory) history.pushState(null, '', url);
      // Keep both sets loaded. Re-enabling a disabled link can fetch it again
      // and leave the incoming view without its CSS for a frame.
      current.styles.forEach(({link}) => { link.media = 'not all'; });
      next.styles.forEach(({link,media}) => { link.media = media; });
      current.root.replaceWith(next.root);
      current = next;
      document.body.className = next.bodyClass;
      document.body.style.overflow = next.overflow;
      document.documentElement.classList.toggle('desk-entry', next.deskEntry);
      document.title = next.title;
      document.querySelector('[name="theme-color"]').content = next.theme;
      let description = document.querySelector('meta[name="description"]');
      if (next.description) {
        if (!description) {
          description = document.createElement('meta');
          description.name = 'description';
          document.head.append(description);
        }
        description.content = next.description;
      } else description?.remove();
      placeSoundButton();
      if (!next.ready) {
        const loaded = loadScripts(next);
        // Early entry may move the home header to the desk before scripts load.
        await loaded;
        next.ready = true;
      } else document.dispatchEvent(new Event('bx:landing-return'));
      if (version === generation) {
        window.scrollTo({top:fromHistory ? next.scroll : 0, behavior:'instant'});
        if (!next.root.contains(document.activeElement) && !document.querySelector('dialog[open]')) {
          const main = next.root.querySelector('main');
          main.tabIndex = -1;
          main.focus({preventScroll:true});
        }
      }
    }).catch(() => {
      if (version === generation) location.replace(url.href);
    });
  }
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
    const url = new URL(link.href);
    const key = keyFor(url);
    if (key && key !== current.root.dataset.landing) {
      event.preventDefault();
      navigate(url, false);
    } else if (key === 'about' && !url.hash && url.search === location.search) {
      event.preventDefault();
      ++generation;
      window.scrollTo({top:0, behavior:'instant'});
    }
  });
  window.addEventListener('popstate', () => navigate(new URL(location.href), true));
})();
