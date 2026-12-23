import { useEffect } from 'react';
import type { PropsWithChildren, RefObject } from 'react';
import { animate, stagger } from 'motion';
import { MotionConfig, useReducedMotion } from 'motion/react';

export const MOTION_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const MOTION_TRANSITIONS = {
  page: { duration: 0.34, ease: MOTION_EASE },
  card: { duration: 0.32, ease: MOTION_EASE },
  spring: { type: 'spring' as const, stiffness: 380, damping: 34, mass: 0.82 },
  tap: { type: 'spring' as const, stiffness: 520, damping: 34, mass: 0.55 },
};

const PAGE_MOTION_ITEMS = [
  '.home-deadline-reminders',
  '.home-action-card',
  '.assignment-help-hub',
  '.sectionhead',
  '.course-picker-card',
  '.assignment-card',
  '.assignment-summary-row',
  '.assignment-category-group',
  '.assignment-help-tool',
  '.assignment-help-item',
  '.library-upload-panel',
  '.library-course-tools',
  '.library-course-folder',
  '.library-material-card',
  '.master-notes-document',
  '.master-note-section',
  '.settings-card',
  '.study-room-intro',
  '.study-personalization',
  '.study-flashcard',
  '.study-room-chapters',
  '.notice',
  '.authcard',
  '.connect',
  '.tile',
  '.sectiongrid > button',
].join(',');

export function StudyMateMotionProvider({ children }: PropsWithChildren) {
  return (
    <MotionConfig
      reducedMotion="user"
      transition={{ duration: 0.24, ease: MOTION_EASE }}
    >
      {children}
    </MotionConfig>
  );
}

/**
 * Animate only top-level screen cards as they enter the viewport.
 * Nested cards are left to their parent to avoid competing transforms.
 * The observer is disconnected on page changes and when reduced motion is enabled.
 */
export function useStaggeredEntrance<T extends HTMLElement>(
  containerRef: RefObject<T | null>,
  scopeKey: string,
  selector = PAGE_MOTION_ITEMS,
) {
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    const container = containerRef.current;
    if (!container || prefersReducedMotion) return;

    const candidates = Array.from(container.querySelectorAll<HTMLElement>(selector));
    const topLevel = candidates.filter(element => !element.parentElement?.closest(selector));
    if (topLevel.length === 0) return;

    const animated = new Set<HTMLElement>();
    const controls: Array<ReturnType<typeof animate>> = [];

    const animateGroup = (elements: HTMLElement[]) => {
      const fresh = elements.filter(element => !animated.has(element));
      if (fresh.length === 0) return;
      fresh.forEach(element => {
        animated.add(element);
        element.classList.add('sm-motion-entering');
      });

      const animation = animate(
        fresh,
        { opacity: [0, 1], y: [14, 0], scale: [0.99, 1] },
        {
          duration: MOTION_TRANSITIONS.card.duration,
          ease: MOTION_EASE,
          delay: stagger(0.034, { startDelay: 0.018 }),
        },
      );
      controls.push(animation);
      void animation.finished.then(() => {
        fresh.forEach(element => {
          element.style.removeProperty('transform');
          element.style.removeProperty('opacity');
          element.classList.remove('sm-motion-entering');
        });
      }).catch(() => {
        // A page change can stop an in-flight animation; that is expected.
      });
    };

    if (typeof IntersectionObserver === 'undefined') {
      animateGroup(topLevel.slice(0, 18));
      return () => controls.forEach(control => control.stop());
    }

    const observer = new IntersectionObserver(entries => {
      const entering = entries
        .filter(entry => entry.isIntersecting)
        .map(entry => entry.target as HTMLElement);
      entering.forEach(element => observer.unobserve(element));
      animateGroup(entering);
    }, {
      root: null,
      rootMargin: '0px 0px -5% 0px',
      threshold: 0.06,
    });

    topLevel.forEach(element => observer.observe(element));

    return () => {
      observer.disconnect();
      controls.forEach(control => control.stop());
      topLevel.forEach(element => element.classList.remove('sm-motion-entering'));
    };
  }, [containerRef, scopeKey, selector, prefersReducedMotion]);
}
