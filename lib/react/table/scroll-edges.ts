/** Which sides of a sideways-scrolling box hold content scrolled out of view. */
type Edges = { start: boolean; end: boolean };

const NO_EDGES: Edges = { start: false, end: false };

/** The sides of `element` with content out of view. */
const edgesOf = (element: HTMLElement): Edges => {
  // `scrollLeft` is negative in a right-to-left box; the distance is what counts. 1px of slack:
  // a fractional layout never adds up exactly.
  const offset = Math.abs(element.scrollLeft);
  return {
    start: offset > 1,
    end: offset + element.clientWidth < element.scrollWidth - 1,
  };
};

/** The same edges kept (no new state) when nothing changed. */
const nextEdges = (previous: Edges, now: Edges): Edges =>
  previous.start === now.start && previous.end === now.end ? previous : now;

export type { Edges };
export { edgesOf, nextEdges, NO_EDGES };
