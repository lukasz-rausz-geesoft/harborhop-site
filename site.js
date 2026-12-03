const hero = document.querySelector(".hero");
const heroTitle = hero.querySelector("#hero-title");
const motionToggle = hero.querySelector(".scene-motion");
motionToggle.hidden = false;
motionToggle.addEventListener("click", () => {
  const paused = hero.classList.toggle("motion-paused");
  const label = paused ? "Play harbor animation" : "Pause harbor animation";
  motionToggle.setAttribute("aria-label", label);
  motionToggle.title = label;
});
const heroObserver = new IntersectionObserver(([entry]) => {
  hero.classList.toggle("out-of-view", !entry.isIntersecting);
  heroTitle.classList.toggle("in-view", entry.isIntersecting);
});
heroObserver.observe(hero);

const rack = document.querySelector("#rack");
const cards = [...rack.querySelectorAll(".postcard")];
const previous = document.querySelector("#rack-prev");
const next = document.querySelector("#rack-next");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const letter = document.querySelector("#letter-dialog");
const trailer = document.querySelector("#trailer-dialog");
const video = trailer.querySelector("video");
const theme = document.querySelector("#theme");
const musicToggle = document.querySelector("#music-toggle");
const routeChoice = document.querySelector("#route-choice");
const stops = document.querySelector("#district-stops");
const turnCard = document.querySelector("#turn-postcard");
let currentWorld = "harbor";
let currentRoute = 0;
let currentScene = 0;

function updateRackControls() {
  previous.disabled = rack.scrollLeft < 2;
  next.disabled = rack.scrollLeft + rack.clientWidth >= rack.scrollWidth - 2;
  previous.parentElement.hidden = rack.scrollWidth <= rack.clientWidth;
}

function moveRack(direction) {
  const step = cards[1].offsetLeft - cards[0].offsetLeft;
  rack.scrollBy({ left: direction * step, behavior: reducedMotion.matches ? "instant" : "smooth" });
}

previous.addEventListener("click", () => moveRack(-1));
next.addEventListener("click", () => moveRack(1));
rack.addEventListener("scroll", updateRackControls, { passive: true });
new ResizeObserver(updateRackControls).observe(rack);
updateRackControls();

function showSide(picture) {
  letter.querySelector(".mail-picture").hidden = !picture;
  letter.querySelector(".mail-back").hidden = picture;
  turnCard.textContent = picture ? "Read the message" : "See picture side";
}

function showScene(index) {
  const { art, routes } = deliveryRoutes[currentWorld];
  const district = routes[currentRoute].district;
  const scenes = art[district];
  currentScene = index % scenes.length;
  const scene = scenes[currentScene];
  document.querySelector("#letter-image").src = scene.image;
  document.querySelector("#picture-district").textContent = district;
  document.querySelector("#picture-caption").textContent = scene.caption;
  document.querySelector("#picture-next span").textContent = (currentScene + 1) + " / " + scenes.length;
}

function visitRoute(index) {
  const { routes } = deliveryRoutes[currentWorld];
  const oldDistrict = routes[currentRoute].district;
  currentRoute = (index + routes.length) % routes.length;
  const route = routes[currentRoute];
  routeChoice.value = String(currentRoute);
  for (const stop of stops.children) {
    stop.setAttribute("aria-pressed", String(stop.textContent === route.district));
  }
  letter.style.setProperty("--stamp-x", (currentRoute % 4) * 100 / 3 + "%");
  letter.style.setProperty("--stamp-y", Math.floor(currentRoute / 4) * 50 + "%");
  showScene(oldDistrict === route.district ? currentScene : 0);
  document.querySelector("#postmark-place").textContent = route.district;
  document.querySelector("#route-challenge").textContent = route.challenge;
  document.querySelector("#letter-request").textContent = route.errand;
  document.querySelector("#letter-note").textContent = route.note;
  document.querySelector("#letter-from").textContent = "— " + route.signer;
  document.querySelector("#letter-keepsake").textContent = route.keepsake;
  document.querySelector("#current-route-name").textContent = route.title + ". ";
  document.querySelector("#current-route-position").textContent = route.district + " · " + (currentRoute + 1) + " of " + routes.length;
}

function openWorld(card) {
  currentWorld = card.dataset.world;
  currentRoute = 0;
  currentScene = 0;
  letter.dataset.world = currentWorld;
  const { routes, art } = deliveryRoutes[currentWorld];
  const title = document.querySelector("#letter-title");
  title.textContent = card.querySelector("strong").textContent;
  routeChoice.replaceChildren();
  stops.replaceChildren();
  for (const district of Object.keys(art)) {
    const group = document.createElement("optgroup");
    group.label = district;
    const stop = document.createElement("button");
    stop.type = "button";
    stop.textContent = district;
    const start = routes.findIndex(route => route.district === district);
    stop.addEventListener("click", () => visitRoute(start));
    stops.append(stop);
    routes.forEach((route, index) => {
      if (route.district === district) group.append(new Option(route.title, String(index)));
    });
    routeChoice.append(group);
  }
  visitRoute(0);
  showSide(false);
  letter.showModal();
  letter.scrollTop = 0;
  title.focus({ preventScroll: true });
}

cards.forEach(card => card.addEventListener("click", () => openWorld(card)));
routeChoice.addEventListener("change", () => visitRoute(Number(routeChoice.value)));
turnCard.addEventListener("click", () => showSide(letter.querySelector(".mail-picture").hidden));
document.querySelector("#picture-next").addEventListener("click", () => showScene(currentScene + 1));
document.querySelector("#prev-letter").addEventListener("click", () => visitRoute(currentRoute - 1));
document.querySelector("#next-letter").addEventListener("click", () => visitRoute(currentRoute + 1));

for (const dialog of [letter, trailer]) {
  dialog.querySelector(".close-dialog").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
}

const filmLinks = document.querySelectorAll("[data-trailer], .film-alt a");
const landscapeFilm = { ratio: 16 / 9, src: video.getAttribute("src"), poster: video.dataset.landscapePoster };
const portraitFilm = { ratio: 9 / 16, src: video.dataset.portrait, poster: video.dataset.portraitPoster };
let pendingResume;
let controlsTimer;
let filmSource = video.getAttribute("src");
let fileRequest;
let localMovie;

function releaseLocalMovie() {
  fileRequest?.abort();
  fileRequest = null;
  if (localMovie) URL.revokeObjectURL(localMovie);
  localMovie = null;
}

function showFilmControls() {
  clearTimeout(controlsTimer);
  trailer.classList.remove("quiet");
  if (!video.paused) controlsTimer = setTimeout(() => trailer.classList.add("quiet"), 2200);
}

function fitFilm(restart = false) {
  const ratio = window.innerWidth / window.innerHeight;
  const format = ratio < 1 ? portraitFilm : landscapeFilm;
  const width = Math.min(window.innerWidth, window.innerHeight * format.ratio);
  video.style.width = width + "px";
  video.style.height = width / format.ratio + "px";
  filmLinks.forEach(link => { link.href = format.src; });
  if (!trailer.open) return;
  if (video.getAttribute("poster") !== format.poster) video.poster = format.poster;
  if (filmSource !== format.src) {
    const resume = restart ? { time: 0, play: true }
      : pendingResume ?? { time: video.currentTime, play: !video.paused };
    releaseLocalMovie();
    filmSource = format.src;
    pendingResume = resume;
    video.src = format.src;
    video.preload = "auto";
    video.load();
    if (resume.time === 0 && resume.play) video.play().catch(() => {});
  } else if (restart) {
    pendingResume = null;
    video.currentTime = 0;
    video.play().catch(() => {});
  }
}

async function resumeFilm() {
  if (!pendingResume || !trailer.open) return;
  const { time, play } = pendingResume;
  if (time > 0 && Math.abs(video.currentTime - time) > 0.15) {
    if (video.seekable.length && video.seekable.end(video.seekable.length - 1) >= time) {
      video.currentTime = Math.min(time, video.duration);
      return;
    }
    // A static host can serve MP4s without byte ranges. Its downloaded file
    // is seekable as a Blob, so rotation can still resume on the same beat.
    if (video.readyState < 2 || fileRequest || localMovie) return;
    const request = new AbortController();
    fileRequest = request;
    try {
      const response = await fetch(filmSource, { signal: request.signal });
      if (!response.ok) throw new Error("Video unavailable");
      const blob = await response.blob();
      if (request.signal.aborted) return;
      localMovie = URL.createObjectURL(blob);
      video.src = localMovie;
      video.load();
    } catch {
      if (!request.signal.aborted) {
        fileRequest = null;
        pendingResume = null;
        showFilmControls();
      }
    }
    return;
  }
  if (video.seeking) return;
  pendingResume = null;
  if (play && video.paused) video.play().catch(() => {});
}
for (const event of ["loadedmetadata", "canplay", "seeked"]) video.addEventListener(event, resumeFilm);
window.addEventListener("resize", () => fitFilm());
fitFilm();
for (const event of ["pointermove", "pointerdown", "keydown"]) trailer.addEventListener(event, showFilmControls);
for (const event of ["play", "pause", "ended"]) video.addEventListener(event, showFilmControls);

document.querySelectorAll("[data-trailer]").forEach(link => {
  link.addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    theme.pause();
    trailer.showModal();
    fitFilm(true);
    showFilmControls();
  });
});
trailer.addEventListener("close", () => {
  pendingResume = null;
  video.pause();
  video.preload = "none";
  if (fileRequest || localMovie) {
    releaseLocalMovie();
    video.src = filmSource;
  }
  clearTimeout(controlsTimer);
});

musicToggle.hidden = false;
theme.volume = .55;
musicToggle.addEventListener("click", async () => {
  if (!theme.paused) {
    theme.pause();
    return;
  }
  try {
    await theme.play();
    document.querySelector("#sound-status").textContent = "";
  } catch {
    document.querySelector("#sound-status").textContent = "The harbor theme could not play.";
  }
});
function updateMusicControl() {
  musicToggle.setAttribute("aria-pressed", String(!theme.paused));
  musicToggle.title = theme.paused ? "Play Harbor theme" : "Pause Harbor theme";
}
theme.addEventListener("play", updateMusicControl);
theme.addEventListener("pause", updateMusicControl);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    theme.pause();
    video.pause();
  }
});
