/** A thread that has no place on the opened screen moves this far, px. */
const OUT_OF_THE_WAY_PX = 220;

/**
 * Moves the threads of the home screen apart for the one that is opened: its thread goes to
 * where the slider is, its neighbors to where they will be shown, the others out of the way.
 * CSS moves them (`--go`), and brings them back when the home screen returns.
 *
 * @param {HTMLElement} home
 * @param {HTMLElement} one the screen of the opened sound
 * @param {string | null} id null leaves them all where they are
 */
export function partThreads(home, one, id) {
  /** @type {NodeListOf<HTMLElement>} */
  const threads = home.querySelectorAll("[data-thread]");
  const opened = [...threads].findIndex((thread) => thread.dataset.thread === id);
  threads.forEach((thread, index) => {
    const isOpened = index === opened;
    const twin = one.querySelector(
      isOpened ? ".rail-line" : `[data-beside="${thread.dataset.thread}"] .strand`,
    );
    /** @type {HTMLElement} */
    const strand = thread.querySelector(".strand");
    // From its row, which stays where it is, and not from where it may have moved already.
    const from = thread.parentElement.getBoundingClientRect().top + strand.offsetTop;
    let go = index < opened ? -OUT_OF_THE_WAY_PX : OUT_OF_THE_WAY_PX;
    if (id === null) go = 0;
    else if (twin) go = twin.getBoundingClientRect().top - from;
    thread.style.setProperty("--go", `${Math.round(go)}px`);
    thread.toggleAttribute("data-opened", isOpened);
  });
}
