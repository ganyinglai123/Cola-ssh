const one = (selector) => document.querySelector(selector);
const buttons = [...document.querySelectorAll('.switcher button')];
const words = [...document.querySelectorAll('[data-en]')];
const initial = words.map((node) => node.innerHTML);
const title = document.title;
const labels = [...document.querySelectorAll('[data-en-label]')];
const names = labels.map((node) => node.getAttribute('aria-label'));
let english = false;

function select(button) {
  buttons.forEach((node) => node.setAttribute('aria-pressed', String(node === button)));
  const path = 'preview/' + button.dataset.image + '.png';
  one('.screen img').src = path;
  one('.screen img').alt = 'Cola-ssh · ' + button.textContent;
  one('#full').href = one('.screen').href = path;
  one('#tip').textContent = english ? button.dataset.tip : button.dataset.zh;
}

function setLanguage(en) {
  english = en;
  document.documentElement.lang = en ? 'en' : 'zh-CN';
  document.title = en ? 'Cola-ssh · SSH terminal for macOS and Windows' : title;
  words.forEach((node, index) => {
    if (en) node.textContent = node.dataset.en;
    else node.innerHTML = initial[index];
  });
  labels.forEach((node, i) => node.setAttribute('aria-label', en ? node.dataset.enLabel : names[i]));
  one('.guide').href =
    'https://github.com/ganyinglai123/Cola-ssh' + (en ? '/blob/main/README.en.md' : '#从源码运行');
  one('#language span').textContent = en ? '中文' : 'EN';
  one('#language').setAttribute('aria-label', en ? '切换中文' : 'Switch to English');
  select(one('.switcher [aria-pressed=true]'));
  draw();
}

buttons.forEach((button) => button.addEventListener('click', () => select(button)));
one('#language').addEventListener('click', () => {
  setLanguage(!english);
  const url = new URL(location.href);
  url.searchParams.set('lang', english ? 'en' : 'zh');
  history.replaceState(null, '', url);
});

// Sample two undulating fields of dots. Keep the center clear for the headline.
function draw() {
  const canvas = one('canvas');
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const ratio = Math.min(2, devicePixelRatio);
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  const mobile = w < 740;
  const extent = w * (mobile ? 0.31 : 0.4);
  for (const side of [0, 1]) {
    ctx.fillStyle = side ? '#55e9b7' : '#66e993';
    for (let x = 0; x < extent; x += mobile ? 5 : 7) {
      const t = x / extent;
      for (let i = 0; i < 36; i++) {
        const u = i / 35;
        const wave = Math.sin(t * 5.2 + 1.8 * u + side * 0.8 - 0.85);
        const y = h * ((mobile ? 0.74 : 0.49) + 0.37 * u - 0.17 * wave + 0.05 * Math.sin(6 * u + 4 * t));
        ctx.globalAlpha =
          (mobile ? 0.37 : 0.85) * (1 - t * t) * (1 - t) * (0.12 + 0.88 * Math.sin(Math.PI * u));
        ctx.beginPath();
        ctx.arc(side ? w - x : x, y, (mobile ? 0.9 : 1.25) * (1 - 0.32 * t), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}
const preference = new URL(location.href).searchParams.get('lang');
setLanguage(preference ? preference === 'en' : !navigator.language.startsWith('zh'));
new ResizeObserver(draw).observe(one('.intro'));

// A direct share link opens on the first frame. Only a deliberate click starts playback.
const demo = one('dialog');
const video = one('video');
const trigger = one('.play');
const copy = one('#copy-demo');
const fallback = one('dialog input');
let copyTimer;
function openDemo(autoplay) {
  if (!demo.open) demo.showModal();
  video.preload = 'auto';
  if (autoplay) video.play().catch(() => {});
}
trigger.addEventListener('click', (event) => {
  if (
    typeof demo.showModal !== 'function' ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey
  )
    return;
  event.preventDefault();
  openDemo(true);
});
one('#dismiss').addEventListener('click', () => demo.close());
function resetCopy() {
  clearTimeout(copyTimer);
  copy.textContent = english ? copy.dataset.en : '复制演示链接';
  fallback.hidden = true;
}
demo.addEventListener('close', () => {
  video.pause();
  video.currentTime = 0;
  resetCopy();
  if (location.hash === '#demo') history.replaceState(null, '', location.pathname + location.search);
  trigger.focus({ preventScroll: true });
});
copy.addEventListener('click', async () => {
  const url = new URL(location.href);
  url.search = english ? '?lang=en' : '?lang=zh';
  url.hash = 'demo';
  resetCopy();
  try {
    await navigator.clipboard.writeText(url.href);
    copy.textContent = english ? 'Link copied' : '链接已复制';
    copyTimer = setTimeout(resetCopy, 2400);
  } catch {
    fallback.hidden = false;
    fallback.value = url.href;
    fallback.select();
  }
});
function syncDemo() {
  if (location.hash === '#demo' && typeof demo.showModal === 'function') openDemo(false);
  else if (demo.open) demo.close();
}
window.addEventListener('hashchange', syncDemo);
syncDemo();
