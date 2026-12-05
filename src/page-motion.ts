const layoutAnimations = new WeakMap<HTMLElement, Animation>();
const enteredCards = new WeakSet<HTMLElement>();
const enterEasing = 'cubic-bezier(0.22, 1, 0.36, 1)';
let activeStageTransition: ViewTransition | null = null;
let entranceObserver: IntersectionObserver | null = null;

function markEntered(card: HTMLElement) {
  enteredCards.add(card);
  entranceObserver?.unobserve(card);
}

function animateEntrance(card: HTMLElement, reduced: boolean, delay: number) {
  markEntered(card);
  layoutAnimations.set(card, card.animate(
    [{ opacity: 0, translate: reduced ? 'none' : '0 12px' }, { opacity: 1, translate: 'none' }],
    { duration: reduced ? 150 : 360, delay: reduced ? 0 : delay, easing: enterEasing, fill: 'backwards' },
  ));
}

export function playGalleryEntrance(prefersReduced: () => boolean) {
  if (entranceObserver) return;
  entranceObserver = new IntersectionObserver((observations) => {
    for (const { target, isIntersecting } of observations) {
      const card = target as HTMLElement;
      if (isIntersecting && !enteredCards.has(card) && !card.classList.contains('is-hidden')) {
        animateEntrance(card, prefersReduced(), 0);
      }
    }
  });

  const cards = document.querySelectorAll<HTMLElement>('.template-card');
  let index = 0;
  for (const card of cards) {
    if (enteredCards.has(card)) continue;
    const rect = card.getBoundingClientRect();
    if (!card.classList.contains('is-hidden') && rect.bottom > 0 && rect.top < window.innerHeight) {
      animateEntrance(card, prefersReduced(), 80 + index * 40);
      index += 1;
    } else {
      entranceObserver.observe(card);
    }
  }
}

export function stopPageMotion() {
  activeStageTransition?.skipTransition();
  document.querySelectorAll<HTMLElement>('.template-card').forEach((card) => {
    layoutAnimations.get(card)?.cancel();
  });
}

export function transitionStagePreview(
  source: HTMLElement | null,
  update: () => HTMLElement | null,
) {
  if (activeStageTransition) {
    activeStageTransition.skipTransition();
    return null;
  }
  if (!source || typeof document.startViewTransition !== 'function') return null;
  const bounds = source.getBoundingClientRect();
  if (!bounds.width || bounds.bottom <= 0 || bounds.top >= window.innerHeight) return null;

  let target: HTMLElement | null = null;
  source.style.viewTransitionName = 'stage-preview';
  document.documentElement.dataset.stageTransition = 'true';
  const transition = document.startViewTransition(() => {
    source.style.removeProperty('view-transition-name');
    target = update();
    if (target) target.style.viewTransitionName = 'stage-preview';
  });
  activeStageTransition = transition;
  void transition.ready.catch(() => {});
  void transition.finished.catch(() => {}).then(() => {
    target?.style.removeProperty('view-transition-name');
    delete document.documentElement.dataset.stageTransition;
    activeStageTransition = null;
  });
  return transition;
}

export function animateGalleryUpdate(update: () => void, reduced: boolean) {
  const cards = [...document.querySelectorAll<HTMLElement>('.template-card')];
  const previous = new Map<HTMLElement, DOMRect>();
  for (const card of cards) {
    if (!card.classList.contains('is-hidden')) previous.set(card, card.getBoundingClientRect());
    layoutAnimations.get(card)?.cancel();
  }

  update();

  for (const card of cards) {
    if (card.classList.contains('is-hidden')) continue;
    const after = card.getBoundingClientRect();
    if (after.bottom <= 0 || after.top >= window.innerHeight) continue;
    const before = previous.get(card);

    if (!before) {
      markEntered(card);
      layoutAnimations.set(card, card.animate(
        [{ opacity: 0.55, translate: reduced ? 'none' : '0 10px' }, { opacity: 1, translate: 'none' }],
        { duration: reduced ? 140 : 240, easing: enterEasing },
      ));
      continue;
    }

    const startX = Math.min(window.innerWidth, Math.max(-after.width, before.left));
    const startY = Math.min(window.innerHeight, Math.max(-after.height, before.top));
    const dx = startX - after.left;
    const dy = startY - after.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
    markEntered(card);
    const from = reduced
      ? { opacity: 0.74 }
      : { translate: `${dx}px ${dy}px`, opacity: 0.9 };
    layoutAnimations.set(card, card.animate(
      [from, { translate: 'none', opacity: 1 }],
      { duration: reduced ? 140 : 420, easing: enterEasing },
    ));
  }
}
