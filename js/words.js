// The few words on the screen: what people say to you, which keys do what the first time you need them, and how your run went.
// Nothing here counts down, points at anything or asks you to choose.
// The same lettering as Coldsmoke's signs. It arrives when it arrives; until then, or offline, the system's own will do.
const LETTERS = 'https://fonts.googleapis.com/css2?family=Anybody:wdth,wght@50..150,800&family=Overpass:wght@600..700&display=swap';
const el = (cls, parent) => { const e = document.createElement('div'); e.className = cls; parent.append(e); return e; };

export class Words {
  constructor(root) {
    document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: LETTERS }));
    this.root = root; this.told = new Set(); this.queue = [];
    this.trick = el('trick', root); this.run = el('run', root); this.line = el('line', root); this.hint = el('hint', root); this.card = el('card', root); this.card.hidden = true;
    this.card.innerHTML = `<table><tr><th colspan="2">On foot</th></tr><tr><td>Walk</td><td>W A S D or arrows</td></tr><tr><td>Hurry</td><td>Shift</td></tr><tr><td>Look around</td><td>Mouse (click first)</td></tr><tr><td>Board on, board off</td><td>E</td></tr>
      <tr><th colspan="2">On the board</th></tr><tr><td>Push off</td><td>W</td></tr><tr><td>Steer, spin</td><td>A D</td></tr><tr><td>Tuck, brake, flip</td><td>W S</td></tr><tr><td>Jump</td><td>Hold Space, let go</td></tr><tr><td>Grab</td><td>J K L I, or Z X C V</td></tr><tr><td>Boost</td><td>Shift</td></tr><tr><td>Stop and step out</td><td>E</td></tr>
      <tr><th colspan="2">Any time</th></tr><tr><td>Closer, further</td><td>Q</td></tr><tr><td>Sound</td><td>M</td></tr><tr><td>This card</td><td>H</td></tr></table>`;
  }
  // Shown the first time only.
  tell(id, text, secs = 7) { if (this.told.has(id)) return; this.told.add(id); this.show(this.hint, text, secs); }
  say(who, text, secs = 4.5) { this.show(this.line, `${who ? `<i>${who}</i> ` : ''}${text}`, secs); }
  did(name, points) { this.show(this.trick, `${name}<b>${points.toLocaleString('en')}</b>`, 1.8); }
  rode({ time, points, finished }) { const m = Math.floor(time / 60), s = (time % 60).toFixed(1).padStart(4, '0'); this.show(this.run, `${finished ? 'Down in' : 'Rode for'} <b>${m}:${s}</b> with <b>${points.toLocaleString('en')}</b> points`, 9); }
  show(e, html, secs) { e.innerHTML = html; e.classList.add('on'); clearTimeout(e.t); e.t = setTimeout(() => e.classList.remove('on'), secs * 1000); }
  hush(e) { e.classList.remove('on'); }
  help() { this.card.hidden = !this.card.hidden; }
}
