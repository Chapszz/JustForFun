// One demand-driven clock for CSS keyframes and Web Animations.
// The game engine, pointer decisions and audio keep their own time.
const period = 1000 / 30;
const playing = new Map();
const parked = new WeakSet();
let eco = false;
let timer = 0;
let due = 0;

function schedule() {
  if (timer || !playing.size || document.hidden) return;
  const now = performance.now();
  if (due <= now) due = now + period;
  timer = setTimeout(step, Math.ceil(due - now));
}

function step() {
  timer = 0;
  if (document.hidden) return;
  const now = performance.now();
  due += period;
  for (const [animation, track] of playing) {
    if (!track.node.isConnected || animation.playState === "idle") {
      playing.delete(animation);
      if (!track.node.isConnected) animation.cancel();
      continue;
    }
    const time = now - track.start;
    if (time >= track.end || animation.playState === "finished") {
      playing.delete(animation);
      // Native finish preserves animationend, onfinish and finished promises.
      animation.finish();
    } else {
      animation.currentTime = time;
    }
  }
  schedule();
}

function sample(animation, node) {
  if (!eco || !node || playing.has(animation) || parked.has(animation) ||
      animation.playState !== "running") return;
  const end = animation.effect?.getComputedTiming().endTime;
  if (!end) return;
  const current = animation.currentTime ?? 0;
  animation.pause();
  animation.currentTime = current;
  // Infinite ambient motion has no completion callback. Keep a static pose.
  if (!Number.isFinite(end)) {
    parked.add(animation);
    return;
  }
  playing.set(animation, {node, start: performance.now() - current, end});
  schedule();
}

export function animate(node, frames, options) {
  if (!node) return;
  const animation = node.animate(frames, options);
  sample(animation, node);
  return animation;
}

export function setPowerSaving(enabled) {
  if (eco === enabled) return;
  eco = enabled;
  document.body.classList.toggle("eco59", eco);
  if (!eco) {
    clearTimeout(timer);
    timer = due = 0;
  }
  for (const animation of document.getAnimations()) {
    if (eco) sample(animation, animation.effect?.target);
    else if (playing.has(animation) || parked.delete(animation)) {
      if (animation.playState === "paused") animation.play();
    }
  }
  if (!eco) playing.clear();
}

// CSS animations can start after a staggered delay, including on pseudo-elements.
document.addEventListener("animationstart", event => {
  if (!eco || !event.target.getAnimations) return;
  for (const animation of event.target.getAnimations({subtree: !!event.pseudoElement})) {
    if (animation.animationName === event.animationName)
      sample(animation, animation.effect?.target || event.target);
  }
}, true);

document.addEventListener("visibilitychange", () => {
  clearTimeout(timer);
  timer = due = 0;
  schedule();
});
