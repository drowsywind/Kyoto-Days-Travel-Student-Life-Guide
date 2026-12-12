(() => {
  'use strict';

  const motion = window.KyotoDaysMotion;
  const cards = [...document.querySelectorAll('[data-spot]')];
  const spots = new Map(cards.map(card => [card.dataset.spot, {
    card,
    name: card.querySelector('h3').textContent,
    href: card.querySelector('h3 a').getAttribute('href'),
    area: card.querySelector('.area').textContent,
    min: Number(card.dataset.min),
    max: Number(card.dataset.max)
  }]));
  const browse = document.querySelector('#browse');
  const favorites = document.querySelector('#favorites');
  const filters = [...document.querySelectorAll('.filter-btn')];
  const area = document.querySelector('#area');
  const duration = document.querySelector('#duration');
  const reset = document.querySelector('#reset-filters');
  const empty = document.querySelector('.spot-empty');
  const status = document.querySelector('#spot-status');
  const plan = document.querySelector('#plan');
  const list = document.querySelector('#stops');
  const storageKey = 'kyoto-days.spots.v1';
  const warning = document.querySelector('#storage-warning');
  let saved = new Set();
  let route = [];
  let savedOnly = false;
  let category = 'all';

  function validIds(ids) {
    if (!Array.isArray(ids)) return [];
    return [...new Set(ids.filter(id => spots.has(id)))];
  }

  function restore() {
    if (!warning.hidden) return;
    try {
      const data = JSON.parse(localStorage.getItem(storageKey));
      saved = new Set(validIds(data?.saved));
      route = validIds(data?.route);
    } catch (error) {
      if (!(error instanceof SyntaxError)) warning.hidden = false;
    }
  }

  function persist() {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ saved: [...saved], route }));
    } catch {
      warning.hidden = false;
    }
  }

  function matches(card) {
    const spot = spots.get(card.dataset.spot);
    if (savedOnly && !saved.has(card.dataset.spot)) return false;
    if (category !== 'all' && category !== card.dataset.category) return false;
    if (area.value && area.value !== spot.area) return false;
    // A shorter walk can fit the time budget even if the full route takes longer.
    if (duration.value === 'half') return spot.max >= 180;
    return !duration.value || spot.min <= Number(duration.value);
  }

  function updateResults(animate = false) {
    const visible = cards.filter(matches);
    const entering = visible.filter(card => card.hidden);
    const update = () => {
      browse.setAttribute('aria-pressed', String(!savedOnly));
      favorites.setAttribute('aria-pressed', String(savedOnly));
      filters.forEach(button => {
        const active = button.dataset.filter === category;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
      });
      cards.forEach(card => { card.hidden = !visible.includes(card); });
      reset.hidden = category === 'all' && !area.value && !duration.value;
      document.querySelector('#result-count').textContent = visible.length + '件';
      document.querySelector('#time-note').hidden = !duration.value
        || !visible.includes(spots.get('fushimi').card);
      empty.hidden = visible.length > 0;
      if (!empty.hidden) {
        const noFavorites = savedOnly && !saved.size;
        empty.querySelector('h2').textContent = noFavorites
          ? 'お気に入りはまだありません' : '条件に合うスポットがありません';
        empty.querySelector('p').textContent = noFavorites
          ? '写真の右上のしおりを押すと、ここに保存されます。' : '別のエリアや所要時間を選んでみてください。';
      }
    };
    if (!animate || !motion.canAnimate()) {
      update();
      return;
    }
    motion.flip(visible.filter(card => !card.hidden), update);
    entering.forEach((card, index) => {
      motion.animate(card, [
        { opacity: .72, transform: 'translateY(10px)' },
        { opacity: 1, transform: 'translateY(0)' }
      ], { duration: 380, delay: index * 40, easing: 'cubic-bezier(.22,.62,.26,1)' });
    });
  }

  function resetFilters(onlyFavorites) {
    const switchingViews = savedOnly !== onlyFavorites;
    savedOnly = onlyFavorites;
    category = 'all';
    area.value = '';
    duration.value = '';
    updateResults(!switchingViews);
    const tools = document.querySelector('.spot-tools');
    const section = tools.parentElement;
    if (section.getBoundingClientRect().top < tools.getBoundingClientRect().top) {
      section.scrollIntoView({ block: 'start' });
    }
  }

  function time(minutes) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (!hours) return minutes + '分';
    return hours + '時間' + (rest ? rest + '分' : '');
  }

  function range(min, max) {
    return min === max ? time(min) : time(min) + '〜' + time(max);
  }

  function renderPlan() {
    let min = 0;
    let max = 0;
    const rows = route.map((id, index) => {
      const spot = spots.get(id);
      min += spot.min;
      max += spot.max;
      const row = document.querySelector('#stop').content.firstElementChild.cloneNode(true);
      row.dataset.id = id;
      const link = row.querySelector('a');
      link.href = spot.href;
      link.textContent = spot.name;
      row.querySelector('.stop-info span').textContent = spot.area + '　約' + range(spot.min, spot.max);
      const labels = { up: '上へ移動', down: '下へ移動', remove: 'プランから削除' };
      row.querySelectorAll('button').forEach(button => {
        const action = button.dataset.action;
        const label = spot.name + 'を' + labels[action];
        button.setAttribute('aria-label', label);
        button.title = label;
        button.disabled = (action === 'up' && index === 0)
          || (action === 'down' && index === route.length - 1);
      });
      return row;
    });
    list.replaceChildren(...rows);
    const total = route.length ? '約' + range(min, max) : '0分';
    document.querySelector('#plan-count').textContent = route.length;
    document.querySelector('#plan-duration').textContent = route.length ? total : '';
    document.querySelector('#empty-plan').hidden = route.length > 0;
    document.querySelector('#stop-count').textContent = route.length + 'か所の合計';
    document.querySelector('#total').textContent = total;
  }

  function refresh() {
    document.querySelector('#favorite-count').textContent = saved.size;
    spots.forEach(({ card, name }, id) => {
      const favorite = card.querySelector('.save-spot');
      favorite.setAttribute('aria-pressed', String(saved.has(id)));
      favorite.title = saved.has(id) ? 'お気に入りから外す' : 'お気に入りに保存';
      const toggle = card.querySelector('.toggle-plan');
      const included = route.includes(id);
      toggle.setAttribute('aria-pressed', String(included));
      toggle.querySelector('span').textContent = included ? '追加済み' : 'プランに追加';
      toggle.title = included ? 'プランから外す' : 'プランに追加';
      toggle.setAttribute('aria-label', name + 'を' + toggle.title);
    });
    renderPlan();
    updateResults();
  }

  function toggleFavorite(id) {
    const { name, card } = spots.get(id);
    const removing = saved.has(id);
    const index = cards.filter(item => !item.hidden).indexOf(card);
    if (removing) saved.delete(id);
    else saved.add(id);
    persist();
    refresh();
    status.textContent = name + (removing ? 'をお気に入りから外しました' : 'をお気に入りに保存しました');
    if (card.hidden) {
      const visible = cards.filter(item => !item.hidden);
      const next = visible[index] || visible[index - 1];
      (next?.querySelector('.save-spot') || empty.querySelector('button')).focus();
    }
  }

  function toggleStop(id) {
    const index = route.indexOf(id);
    const removing = index !== -1;
    if (removing) route.splice(index, 1);
    else route.push(id);
    persist();
    refresh();
    status.textContent = spots.get(id).name + (removing ? 'をプランから外しました' : 'をプランに追加しました');
  }

  list.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const id = button.closest('li').dataset.id;
    const index = route.indexOf(id);
    const action = button.dataset.action;
    if (action === 'remove') {
      toggleStop(id);
      const next = list.children[index] || list.lastElementChild;
      (next?.querySelector('[data-action="remove"]') || plan.querySelector('.btn')).focus();
      return;
    }
    const target = index + (action === 'up' ? -1 : 1);
    [route[index], route[target]] = [route[target], route[index]];
    persist();
    renderPlan();
    const row = list.children[target];
    const control = row.querySelector('[data-action="' + action + '"]');
    (control.disabled ? row.querySelector('button:enabled') : control).focus();
  });

  spots.forEach(({ card, name, area: district }, id) => {
    if (![...area.options].some(option => option.value === district)) {
      area.add(new Option(district, district));
    }
    const actions = document.querySelector('#spot-actions').content.cloneNode(true);
    const bookmark = actions.querySelector('.save-spot');
    bookmark.setAttribute('aria-label', name + 'のお気に入り登録');
    bookmark.addEventListener('click', () => toggleFavorite(id));
    card.append(bookmark);
    const toggle = actions.querySelector('.toggle-plan');
    toggle.addEventListener('click', () => toggleStop(id));
    card.querySelector('.spot-links').append(toggle);
  });

  filters.forEach(button => button.addEventListener('click', () => {
    category = button.dataset.filter;
    updateResults(true);
  }));
  area.addEventListener('change', () => updateResults(true));
  duration.addEventListener('change', () => updateResults(true));
  browse.addEventListener('click', () => resetFilters(false));
  favorites.addEventListener('click', () => resetFilters(true));
  reset.addEventListener('click', () => {
    resetFilters(savedOnly);
    filters[0].focus();
  });
  empty.querySelector('button').addEventListener('click', () => {
    resetFilters(false);
    browse.focus();
  });
  document.querySelector('#open-plan').addEventListener('click', () => {
    plan.showModal();
    document.body.classList.add('modal-open');
  });
  plan.querySelectorAll('.plan-close').forEach(button => button.addEventListener('click', () => plan.close()));
  plan.addEventListener('close', () => document.body.classList.remove('modal-open'));

  function sync() {
    restore();
    refresh();
  }
  window.addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) sync();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) sync();
  });
  document.querySelector('.spot-tools').hidden = false;
  document.querySelector('.spot-filters').hidden = false;
  sync();
})();
