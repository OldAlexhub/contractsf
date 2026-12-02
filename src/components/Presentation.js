import { useCallback, useEffect, useRef, useState } from 'react';

const PLAYER = 'https://www.youtube-nocookie.com';
const PLAYING = 1;
const ENDED = 0;

const left = (s) => (s >= 90 ? `${Math.round(s / 60)} minutes left` : 'Less than 2 minutes left');
const read = (key) => { try { return Number(localStorage.getItem(key)) || 0; } catch { return 0; } };
const write = (key, v) => { try { localStorage.setItem(key, String(Math.floor(v))); } catch { /* private window */ } };

/**
 * The contract presentation, shown full screen before the service agreement.
 * It talks to YouTube's player with messages, so no YouTube code runs on the signing page.
 * Going back is fine. Jumping ahead of what has played is not, unless "required" is off.
 */
export default function Presentation({ video, firstName, required, saveAs, pages, onResult, onContinue }) {
  const frame = useRef(null);
  const key = `bigstar.presentation.${saveAs}.${video}`;
  const [from] = useState(() => read(key)); // carries on where they stopped
  const [load, setLoad] = useState({ startAt: from, tries: 0 });
  const track = useRef({ furthest: from, length: 0, at: 0, playing: false, tries: 0 });
  const [time, setTime] = useState({ now: from, length: 0 });
  const [started, setStarted] = useState(false);
  const [phase, setPhase] = useState('loading'); // loading | showing | ended | failed
  const [replay, setReplay] = useState(false);
  const report = useRef(onResult);
  report.current = onResult;

  const tell = useCallback((func, ...args) => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), PLAYER), []);

  useEffect(() => {
    const t = track.current;
    const onMessage = (e) => {
      if (e.origin !== PLAYER || e.source !== frame.current?.contentWindow) return;
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      if (msg.event === 'onError') {
        // Error 5 is a passing player fault: load it again from the same place, twice at most.
        // Every other error means the video is private, removed or not allowed here.
        t.playing = false;
        if (msg.info === 5 && t.tries < 2) { t.tries += 1; setLoad({ startAt: t.furthest, tries: t.tries }); } else setPhase('failed');
        return;
      }
      setPhase((p) => (p === 'loading' || p === 'failed' ? 'showing' : p));
      const info = msg.info;
      if (!info || typeof info !== 'object') return;
      if (info.duration) t.length = info.duration;

      if (typeof info.currentTime === 'number') {
        const now = info.currentTime;
        // How far it can really have played since the last report, up to double speed.
        const reach = t.furthest + 2 + (t.playing ? ((Date.now() - t.at) / 1000) * 2 : 0);
        if (required && now > reach) tell('seekTo', t.furthest, true);
        else if (now > t.furthest) { t.furthest = now; write(key, now); }
        t.at = Date.now();
        setTime({ now: Math.min(now, t.furthest), length: t.length });
      }
      if (typeof info.playerState === 'number') {
        t.playing = info.playerState === PLAYING;
        t.at = Date.now();
        if (t.playing) setStarted(true);
        if (info.playerState === ENDED) {
          if (!required || t.furthest >= t.length - 4) { write(key, 0); setPhase('ended'); } else { tell('seekTo', t.furthest, true); tell('playVideo'); }
        }
      }
    };
    window.addEventListener('message', onMessage);
    // A blocked or missing video must never stop someone from signing.
    const late = setTimeout(() => setPhase((p) => (p === 'loading' ? 'failed' : p)), 15000);
    return () => { window.removeEventListener('message', onMessage); clearTimeout(late); };
  }, [key, required, tell]);

  // On record the moment it ends, even if they close the page on the last card.
  useEffect(() => { if (phase === 'ended') report.current('played'); }, [phase]);

  const listen = () => {
    frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 'presentation', channel: 'widget' }), PLAYER);
    tell('addEventListener', 'onError');
  };
  const again = () => { track.current = { ...track.current, furthest: track.current.length, playing: false, at: Date.now() }; setTime((t) => ({ ...t, now: 0 })); setLoad((l) => ({ ...l, startAt: 0 })); setReplay(true); setPhase('showing'); };
  const leave = () => { onResult(phase === 'failed' ? 'failed' : 'skipped'); onContinue(); };

  const share = time.length ? Math.min(1, time.now / time.length) : 0;
  const ended = phase === 'ended';
  const src = `${PLAYER}/embed/${video}?autoplay=1&playsinline=1&rel=0&iv_load_policy=3&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}${load.startAt > 5 ? `&start=${Math.floor(load.startAt)}` : ''}`;

  return (
    <div className="stage">
      <div className="stage-frame">
        {ended ? (
          <div className="stage-end">
            <span className="seal" aria-hidden="true" />
            <h1>Thank you, {firstName}</h1>
            <p>Next is your service agreement. It is {pages} pages, and you can read it at your own pace.</p>
            <button type="button" className="btn sign big" autoFocus onClick={onContinue}>Open service agreement</button>
            <button type="button" className="link" onClick={again}>Watch again</button>
          </div>
        ) : (
          /* The referrer setting sends YouTube this site's name only, never the private link. */
          <iframe key={load.tries} ref={frame} title="Contract presentation" src={src} onLoad={listen} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
        )}
      </div>

      {!ended && (
        <footer className="stage-foot">
          <div className="stage-line" role="progressbar" aria-label="Presentation" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}><i style={{ width: `${share * 100}%` }} /></div>
          <div className="stage-words">
            <h1>Welcome to Big Star, {firstName}</h1>
            <p aria-live="polite">{phase === 'failed'
              ? 'The presentation did not load. You can try again, or go on to your service agreement.'
              : phase === 'showing' && !started ? 'Press play if it does not start by itself. Your service agreement opens after the presentation.'
                : `Your contract, explained.${time.length ? ` ${left(time.length - time.now)}, then your service agreement opens.` : ''}`}</p>
          </div>
          {phase === 'failed' && <button type="button" className="btn" onClick={() => window.location.reload()}>Try again</button>}
          {(phase === 'failed' || !required || replay) && <button type="button" className="btn sign" onClick={replay ? onContinue : leave}>Open service agreement</button>}
        </footer>
      )}
    </div>
  );
}
