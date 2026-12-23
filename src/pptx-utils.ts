export type AiChatSlide = {
  number: number;
  title: string;
  body: string[];
  notes: string[];
  visual?: {
    type: 'process' | 'timeline' | 'cycle' | 'bars';
    items: string[];
    bars?: { label: string; value: number; unit: string }[];
  };
};

/**
 * Parse the explicit slide structure used by StudyMate's AI presentation prompt.
 * Requiring the word "Slide" prevents numbered lists (1., 2., 3.) from becoming
 * accidental PowerPoint slides.
 */
export function parsePowerPointSlides(content: string): AiChatSlide[] {
  const slides: AiChatSlide[] = [];
  const slideByNumber = new Map<number, AiChatSlide>();
  let current: AiChatSlide | null = null;
  let inNotes = false;
  const clean = (value: string) => String(value || '')
    .replace(/^\s{0,3}#{1,6}\s*/, '')
    .replace(/^\s*[-*+]\s+/, '')
    .replace(/^\s*\d+[.)]\s+/, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/_(.*?)_/g, '$1')
    .replace(/\x60(.*?)\x60/g, '$1')
    .trim();
  const isGenericTitle = (value: string) => /^(title|title and company overview|company overview|presentation overview|overview)$/i.test(value.trim());

  for (const row of String(content || '').replace(/\r/g, '').split('\n')) {
    const raw = row.trim();
    const slideMatch = raw.match(/^(?:#{1,3}\s*)?slide\s*(\d{1,2})\s*[:.)—–-]\s*(.+)$/i);
    if (slideMatch) {
      const number = Number(slideMatch[1]);
      const nextTitle = clean(slideMatch[2]);
      const existing = slideByNumber.get(number);
      if (existing) {
        current = existing;
        if (isGenericTitle(existing.title) && nextTitle && !isGenericTitle(nextTitle)) existing.title = nextTitle;
      } else {
        current = { number, title: nextTitle, body: [], notes: [], visual: undefined };
        slideByNumber.set(number, current);
        slides.push(current);
      }
      inNotes = false;
      continue;
    }
    // Ignore conversational introductions and apologies before the first slide.
    if (!current) continue;
    const visualMatch = !inNotes ? raw.match(/^visual:\s*(process|timeline|cycle|bars)\s*\|\s*(.+)$/i) : null;
    if (visualMatch) {
      const visualType = visualMatch[1].toLowerCase() as 'process' | 'timeline' | 'cycle' | 'bars';
      const rawItems = visualType === 'bars'
        ? visualMatch[2].split(/\s*;\s*/)
        : visualMatch[2].split(/\s*(?:->|→|›|;)\s*/);
      const items = rawItems.map(clean).filter(Boolean).slice(0, 5);
      if (visualType === 'bars') {
        const parsedBars = items.map(item => {
          const match = item.match(/^(.+?)\s*:\s*(-?\d+(?:\.\d+)?)\s*(%|[A-Za-z]{1,8})?$/);
          return match ? { label: clean(match[1]), value: Number(match[2]), unit: String(match[3] || '') } : null;
        });
        const units = new Set(parsedBars.filter(Boolean).map(item => item!.unit.toLowerCase()));
        const hasValidComparableData = parsedBars.length >= 2
          && parsedBars.every(item => item && Number.isFinite(item.value) && item.value >= 0)
          && units.size === 1
          && Math.max(...parsedBars.map(item => item!.value)) > 0;
        if (hasValidComparableData) {
          current.visual = {
            type: 'bars',
            items,
            bars: parsedBars as { label: string; value: number; unit: string }[],
          };
        }
      } else if (items.length >= 2) {
        current.visual = { type: visualType, items };
      }
      continue;
    }
    const noteMatch = raw.match(/^(?:[-*+]\s*)?(?:\*\*)?speaker notes?(?:\*\*)?\s*:\s*(.*)$/i);
    if (noteMatch) {
      inNotes = true;
      if (noteMatch[1].trim()) current.notes.push(clean(noteMatch[1]));
      continue;
    }
    if (!raw) continue;
    if (inNotes) {
      current.notes.push(clean(raw));
      continue;
    }
    const bullet = clean(raw);
    if (!bullet || /^(on[- ]slide bullets?|slide content)\s*:?$/i.test(bullet)) continue;
    if (/^(?:slide )?title\s*:/i.test(bullet)) {
      const titleText = bullet.replace(/^(?:slide )?title\s*:/i, '').trim();
      if (titleText.toLowerCase() === current.title.toLowerCase()) continue;
      if (isGenericTitle(current.title) && titleText) { current.title = titleText; continue; }
    }
    if (bullet.toLowerCase() === current.title.toLowerCase()) continue;
    current.body.push(bullet);
  }
  // Refuse unstructured prose rather than silently exporting it as fake slides.
  return slides;
}
